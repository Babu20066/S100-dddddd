import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Edit3, Eye, MessageCircle, Phone, X, ShieldCheck, 
  Smartphone, Search, Zap, Filter, AlertCircle, User as UserIcon, Briefcase,
  Calendar, MapPin, Shield, Wifi, Zap as PowerIcon, Lock as LockIcon, Camera as CameraIcon,
  History, ArrowRight, CheckCircle, LogOut, Download, FileText,
  Trash2, AlertTriangle, CheckCircle2, Loader2, Database, ShieldAlert, Sparkles, RefreshCw,
  SlidersHorizontal, ArrowUpDown, UserCheck, RotateCcw, Layers, LayoutGrid, IdCard, Image as ImageIcon, ZoomIn, Copy, Check,
  QrCode, Scan, Table as TableIcon
} from 'lucide-react';
import { User, Booking, Seat, Role, AppSettings, DeleteMemberSummary } from './types';
import { Card, Button, Badge, AppTheme } from './UI';
import { MemberDirectorySkeleton, PhotoSkeletonLoader } from './src/components/SkeletonLoader';
import { useFastSearch, fastMultiMatch } from './src/hooks/useFastSearch';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';
import { SearchSuggestionsPopover } from './src/components/SearchSuggestionsPopover';
import { MockDb } from './services/mockDb';
import { safeHtml2Canvas, safeHtml2Jpg, getSafeHtml2CanvasOptions } from './src/utils/pdfExportHelper';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';
import ReceiptModal from './ReceiptModal';
import { generateIDCardHinglishWhatsApp, openWhatsAppDirect } from './src/utils/whatsappHelper';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { StudentPhotoUploadBox } from './src/components/StudentPhotoUploadBox';
import { convertGoogleDriveUrlToDirect, handleStudentPhotoError } from './src/utils/studentPhotoHelper';
import {
  getTodayISTStr,
  toISTDateStr,
  normalizePhone10,
  isBookingCancelledOrRejected,
  getBookingDueAmount,
  getBookingPaidAmount
} from './src/utils/bookingHelper';
import {
  getHtml5QrcodeClass,
  startHtml5Camera,
  findMemberByIdOrPhone,
  findSeatByIdOrNumber,
  findReceiptByQuery,
  parseScannedText
} from './src/utils/scannerHelper';

const DirectoryPhotoThumbnail: React.FC<{
    photoUrl?: string | null;
    name: string;
    theme?: AppTheme;
    className?: string;
    onClick?: (e: React.MouseEvent) => void;
}> = ({ photoUrl, name, theme = 'STANDARD', className = '', onClick }) => {
    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState(false);

    useEffect(() => {
        setLoaded(false);
        setError(false);
    }, [photoUrl]);

    const directUrl = useMemo(() => {
        return photoUrl ? convertGoogleDriveUrlToDirect(photoUrl) : '';
    }, [photoUrl]);

    if (!directUrl || error) {
        return (
            <div onClick={onClick} className={`flex items-center justify-center font-black ${className}`}>
                {String(name || '?').charAt(0)}
            </div>
        );
    }

    return (
        <div onClick={onClick} className={`relative overflow-hidden shrink-0 ${className}`}>
            {!loaded && (
                <PhotoSkeletonLoader 
                    theme={theme} 
                    aspectRatio="square" 
                    className="absolute inset-0 w-full h-full"
                    label=""
                    showIcon={false}
                />
            )}
            <img 
                src={directUrl} 
                alt={name} 
                loading="lazy" 
                referrerPolicy="no-referrer"
                onLoad={() => setLoaded(true)}
                onError={(e) => {
                    if (handleStudentPhotoError(e, photoUrl)) return;
                    setError(true);
                    setLoaded(true);
                }}
                className={`w-full h-full object-cover select-none transition-opacity duration-300 ${
                    loaded ? 'opacity-100' : 'opacity-0'
                }`} 
            />
        </div>
    );
};

interface MemberDirectoryViewProps {
    users: User[];
    bookings: Booking[];
    seats: Seat[];
    onEdit: (u: User) => void;
    theme: AppTheme;
    currentUser: User;
    appSettings: AppSettings | null;
    onOpenActivation?: (u: User) => void;
    onOpenMembershipEditor?: (u: User) => void;
    onRefresh?: () => Promise<void> | void;
}

const MemberDirectoryView: React.FC<MemberDirectoryViewProps> = ({ 
    users, bookings, seats, onEdit, theme, currentUser, appSettings, onOpenActivation, onOpenMembershipEditor, onRefresh 
}) => {
    const [previewUser, setPreviewUser] = useState<User | null>(null);
    const {
        inputValue: searchTerm,
        debouncedQuery: debouncedSearchTerm,
        isSearching,
        setInputValue: setSearchTerm,
        clearSearch,
        setDirectValue: setDirectSearchTerm
    } = useFastSearch('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'NEW_RENEW' | 'ACTIVE' | 'PERMANENT_ACTIVE' | 'TEMPORARY_ACTIVE' | 'EXPIRING' | 'OVERDUE' | 'INACTIVE'>(() => {
        try {
            return (localStorage.getItem('s100_member_dir_status_filter_v1') as any) || 'ALL';
        } catch {
            return 'ALL';
        }
    });
    const [roleFilter, setRoleFilter] = useState<'ALL' | 'MEMBERS' | 'ADMINS' | 'OWNERS'>(() => {
        try {
            return (localStorage.getItem('s100_member_dir_role_filter_v1') as any) || 'ALL';
        } catch {
            return 'ALL';
        }
    });
    const [viewMode, setViewMode] = useState<'PERSONAL' | 'PROFESSIONAL'>(() => {
        try {
            return (localStorage.getItem('s100_member_dir_view_mode_v1') as any) || 'PERSONAL';
        } catch {
            return 'PERSONAL';
        }
    });
    const [cardStyleMode, setCardStyleMode] = useState<'COMPACT' | 'STANDARD' | 'BIG_PORTRAIT' | 'SPLIT_ID_PASS' | 'PHOTO_GALLERY' | 'EXECUTIVE_TABLE'>(() => {
        try {
            return (localStorage.getItem('s100_member_directory_card_style_v2') as any) || 'COMPACT';
        } catch {
            return 'COMPACT';
        }
    });
    const [photoUploadTargetUser, setPhotoUploadTargetUser] = useState<User | null>(null);
    const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
    const [shieldNotice, setShieldNotice] = useState<string | null>(null);
    const [isQrScanOpen, setIsQrScanOpen] = useState(false);
    const [qrScanError, setQrScanError] = useState<string | null>(null);
    const [qrManualInput, setQrManualInput] = useState('');
    const qrScannerRef = useRef<any>(null);

    const stopDirQrScanner = async () => {
        if (qrScannerRef.current) {
            try {
                await qrScannerRef.current.stop();
            } catch {}
            try {
                qrScannerRef.current.clear();
            } catch {}
            qrScannerRef.current = null;
        }
    };

    const handleResolveScannedMemberQuery = (rawQuery: string) => {
        const clean = String(rawQuery || '').trim();
        if (!clean) return;

        // 1. Direct Member match (ID, Phone, Name, Username)
        let matched = findMemberByIdOrPhone(clean, users, bookings);

        // 2. Receipt match fallback
        if (!matched) {
            const matchedBk = findReceiptByQuery(clean, bookings, users);
            if (matchedBk) {
                matched = users.find(u => u.id === matchedBk.userId) || null;
            }
        }

        // 3. Seat match fallback
        if (!matched) {
            const matchedSeat = findSeatByIdOrNumber(clean, seats, users);
            if (matchedSeat) {
                const occId = matchedSeat.currentUserId || matchedSeat.seattemporaryuserid;
                if (occId) {
                    matched = users.find(u => u.id === occId || (u.phone && u.phone === occId)) || null;
                }
            }
        }

        if (matched) {
            setDirectSearchTerm(matched.phone || matched.name || clean);
            setIsQrScanOpen(false);
            setQrScanError(null);
            setQrManualInput('');
            setPreviewUser(matched);
        } else {
            const parsed = parseScannedText(clean);
            const fallbackQ = parsed.extractedPhone || parsed.extractedId || parsed.cleaned || clean;
            setDirectSearchTerm(fallbackQ);
            setQrScanError(`स्कैन डेटा "${fallbackQ}" से कोई सटीक सदस्य नहीं मिला, फिर भी सर्च में फ़िल्टर कर दिया गया है।`);
            setIsQrScanOpen(false);
        }
    };

    useEffect(() => {
        if (!isQrScanOpen) {
            stopDirQrScanner();
            return;
        }
        let cancelled = false;
        const initCam = async () => {
            setQrScanError(null);
            await new Promise(r => setTimeout(r, 120));
            if (cancelled) return;
            const el = document.getElementById('member-dir-qr-reader');
            if (!el) return;
            try {
                const Html5QrcodeCls = getHtml5QrcodeClass();
                const instance = new Html5QrcodeCls('member-dir-qr-reader');
                qrScannerRef.current = instance;
                await startHtml5Camera(instance, async (decodedText) => {
                    if (cancelled) return;
                    await stopDirQrScanner();
                    handleResolveScannedMemberQuery(decodedText);
                });
            } catch (err: any) {
                if (!cancelled) {
                    setQrScanError(err?.message || 'कैमरा शुरू नहीं हो सका। कृपया नीचे QR कोड नंबर या फ़ोन नंबर टाइप करें।');
                }
            }
        };
        initCam();
        return () => {
            cancelled = true;
            stopDirQrScanner();
        };
    }, [isQrScanOpen]);

    // Save selected card style, viewMode, and filters to localStorage so they persist across visits
    useEffect(() => {
        try {
            localStorage.setItem('s100_member_directory_card_style_v2', cardStyleMode);
        } catch {}
    }, [cardStyleMode]);

    useEffect(() => {
        try {
            localStorage.setItem('s100_member_dir_view_mode_v1', viewMode);
        } catch {}
    }, [viewMode]);

    useEffect(() => {
        try {
            localStorage.setItem('s100_member_dir_status_filter_v1', statusFilter);
        } catch {}
    }, [statusFilter]);

    useEffect(() => {
        try {
            localStorage.setItem('s100_member_dir_role_filter_v1', roleFilter);
        } catch {}
    }, [roleFilter]);

    const handleCopyText = (text: string, id: string) => {
        navigator.clipboard.writeText(text).catch(() => {});
        setCopiedPhoneId(id);
        setTimeout(() => setCopiedPhoneId(null), 2000);
    };

    const [activeModalTab, setActiveModalTab] = useState<'LEDGER' | 'SEAT_HISTORY'>('LEDGER');
    const [seatHistorySearch, setSeatHistorySearch] = useState('');
    const [showSearchDropdown, setShowSearchDropdown] = useState(false);
    const membersGridRef = useRef<HTMLDivElement>(null);

    // Filters & View Drawer States (Cabin, Manager, Sequence)
    const [isFilterBoxOpen, setIsFilterBoxOpen] = useState(false);
    const [cabinFilter, setCabinFilter] = useState<string>('ALL');
    const [managerFilter, setManagerFilter] = useState<string>('ALL');
    const [sequenceFilter, setSequenceFilter] = useState<
        'NEW_RENEW_FIRST' | 'NAME_ASC' | 'NAME_DESC' | 'SEAT_ASC' | 'SEAT_DESC' | 'JOINED_DESC' | 'JOINED_ASC' | 'EXPIRY_ASC' | 'EXPIRY_DESC'
    >(() => {
        try {
            return (localStorage.getItem('s100_member_dir_sequence_v2') as any) || 'NEW_RENEW_FIRST';
        } catch {
            return 'NEW_RENEW_FIRST';
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem('s100_member_dir_sequence_v2', sequenceFilter);
        } catch {}
    }, [sequenceFilter]);
    const filterBoxRef = useRef<HTMLDivElement>(null);
    const filterButtonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                filterBoxRef.current && 
                !filterBoxRef.current.contains(event.target as Node) &&
                filterButtonRef.current &&
                !filterButtonRef.current.contains(event.target as Node)
            ) {
                setIsFilterBoxOpen(false);
            }
        };
        if (isFilterBoxOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isFilterBoxOpen]);

    // Available Cabins list across seats, appSettings, and assigned cabins
    const availableCabins = useMemo(() => {
        const set = new Set<string>();
        (seats || []).forEach(s => {
            if (s?.cabinId && String(s.cabinId).trim()) {
                set.add(String(s.cabinId).trim());
            }
        });
        const customCabins = (appSettings as any)?.cabins;
        if (customCabins && Array.isArray(customCabins)) {
            customCabins.forEach((c: any) => {
                const id = typeof c === 'string' ? c : c?.id || c?.name;
                if (id && String(id).trim()) set.add(String(id).trim());
            });
        }
        (users || []).forEach(u => {
            if (Array.isArray(u.assignedCabins)) {
                u.assignedCabins.forEach(c => {
                    if (c && String(c).trim()) set.add(String(c).trim());
                });
            }
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    }, [seats, appSettings, users]);

    // Available Managers list across admin users and parentId/parentIdname
    const availableManagers = useMemo(() => {
        const map = new Map<string, { id: string; name: string; role?: string }>();
        (users || []).forEach(u => {
            if (u && (u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER)) {
                map.set(u.id, { id: u.id, name: u.name || u.username || 'Admin', role: u.role });
            }
        });
        (users || []).forEach(u => {
            if (u?.parentId && !map.has(u.parentId)) {
                map.set(u.parentId, { id: u.parentId, name: u.parentIdname || u.parentId, role: 'MANAGER' });
            } else if (u?.parentIdname && !Array.from(map.values()).some(m => m.name.toLowerCase() === u.parentIdname?.toLowerCase())) {
                map.set(`name_${u.parentIdname}`, { id: `name_${u.parentIdname}`, name: u.parentIdname, role: 'MANAGER' });
            }
        });
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [users]);

    const activeFiltersCount = (cabinFilter !== 'ALL' ? 1 : 0) + 
                               (managerFilter !== 'ALL' ? 1 : 0) + 
                               (roleFilter !== 'ALL' ? 1 : 0) +
                               (sequenceFilter !== 'NEW_RENEW_FIRST' ? 1 : 0);

    // Member Deletion States
    const [userToDelete, setUserToDelete] = useState<User | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleteSummary, setDeleteSummary] = useState<DeleteMemberSummary | null>(null);

    // Permission check for member deletion
    const canDeleteMember = (targetUser: User | null | undefined): boolean => {
        if (!targetUser || !currentUser) return false;
        // Cannot delete self
        if (targetUser.id === currentUser.id || (targetUser.phone && targetUser.phone === currentUser.phone)) {
            return false;
        }
        // Master can delete anyone except self
        if (currentUser.role === Role.MASTER) return true;
        // Owner can delete Admin and Users
        if (currentUser.role === Role.OWNER) return targetUser.role !== Role.MASTER;
        // Admin can delete regular Users
        if (currentUser.role === Role.ADMIN) return targetUser.role === Role.USER;
        return false;
    };

    const initiateDeleteMember = (targetUser: User) => {
        setDeleteError(null);
        setUserToDelete(targetUser);
    };

    // Pre-computed summary of items that will be deleted with this member
    const deleteTargetMeta = useMemo(() => {
        if (!userToDelete) return null;
        const targetSeat = seats.find(s => 
            s.currentUserId === userToDelete.id || 
            s.seattemporaryuserid === userToDelete.id ||
            (userToDelete.phone && (s.currentUserId === userToDelete.phone || s.seattemporaryuserid === userToDelete.phone))
        );
        const userBks = (bookings || []).filter(b => 
            b.userId === userToDelete.id || 
            (userToDelete.phone && b.userId === userToDelete.phone)
        );
        const receiptNos = userBks.map(b => b.receiptNo).filter(Boolean) as string[];
        const allInst = MockDb.getAllInstallments ? MockDb.getAllInstallments() : [];
        const directInstCount = allInst.filter((inst: any) => 
            inst && (
                inst.userId === userToDelete.id ||
                (userToDelete.phone && (inst.userId === userToDelete.phone || inst.phone === userToDelete.phone || inst.memberPhone === userToDelete.phone)) ||
                (userToDelete.name && (inst.studentName === userToDelete.name || inst.name === userToDelete.name)) ||
                userBks.some(b => b.id === inst.bookingId || (b.receiptNo && b.receiptNo === inst.receiptNo))
            )
        ).length;
        const embeddedInstCount = userBks.reduce((sum, b) => sum + (Array.isArray(b.installments) ? b.installments.length : 0), 0);
        const totalInstCount = Math.max(directInstCount, embeddedInstCount);

        const seatHistCount = MockDb.getSeatHistory().filter(h => 
            h.userId === userToDelete.id || 
            (userToDelete.phone && (h.userId === userToDelete.phone || (h as any).userPhone === userToDelete.phone)) ||
            (userToDelete.name && h.userName === userToDelete.name)
        ).length;

        const hasDrivePhoto = Boolean(userToDelete.photoUrl || userToDelete.drivePhotoUrl || userToDelete.drivePhotoId);

        return {
            seat: targetSeat,
            bookingsCount: userBks.length,
            receipts: receiptNos,
            installmentsCount: totalInstCount,
            seatHistoryCount: seatHistCount,
            hasDrivePhoto
        };
    }, [userToDelete, seats, bookings]);

    const handleConfirmDelete = async () => {
        if (!userToDelete || isDeleting) return;
        setIsDeleting(true);
        setDeleteError(null);
        try {
            const summary = await MockDb.deleteMemberFullCascade(userToDelete.id, currentUser.id);
            setUserToDelete(null);
            setDeleteSummary(summary);
            if (onRefresh) {
                await onRefresh();
            }
        } catch (err: any) {
            console.error("Cascade deletion error:", err);
            setDeleteError(err?.message || "सदस्य व संबंधित डेटा को हटाने में त्रुटि आई। कृपया पुनः प्रयास करें।");
        } finally {
            setIsDeleting(false);
        }
    };

    // Receipt states for dynamic download modal
    const [selectedReceipt, setSelectedReceipt] = useState<Booking | null>(null);
    const [receiptUser, setReceiptUser] = useState<User | null>(null);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    // Auto-reconciliation on directory mount: ensure any member with approved booking is restored to ACTIVE
    useEffect(() => {
        MockDb.autoReconcileApprovedMembers('MEMBER_DIRECTORY_MOUNT').catch(err => {
            console.error("Directory auto-reconcile error:", err);
        });
    }, []);


    const isLuxury = theme === 'LUXURY';
    const isRoyal = theme === 'ROYAL';
    const isDark = theme === 'DARK' || isLuxury || isRoyal;

    const searchSuggestions = useMemo(() => {
        if (!debouncedSearchTerm.trim()) return [];
        const query = debouncedSearchTerm.toLowerCase();
        const seen = new Set<string>();
        let visibleUsers = (users || []).filter(u => {
            if (!u) return false;
            if (currentUser.role === Role.MASTER) return true;
            if (currentUser.role === Role.OWNER) return u.role === Role.ADMIN || u.role === Role.USER || u.role === Role.OWNER;
            if (currentUser.role === Role.ADMIN) return u.role === Role.USER || u.role === Role.ADMIN;
            return u.role === Role.USER;
        }).filter(u => {
            if (!u.id || seen.has(u.id)) return false;
            seen.add(u.id);
            return true;
        });
        return visibleUsers.filter(u => 
            String(u.name || '').toLowerCase().includes(query) || 
            String(u.phone || '').includes(query) || 
            String(u.parentIdname || '').toLowerCase().includes(query)
        ).slice(0, 6);
    }, [debouncedSearchTerm, users, currentUser.role]);

    const normalizeCabinKey = (raw?: string | null): string => {
        return String(raw || '')
            .trim()
            .toUpperCase()
            .replace(/^CABIN[-_\s]*/i, '')
            .replace(/\s+/g, '');
    };

    // Pre-indexed O(N + B + S) metadata lookup to eliminate main-thread freezes when viewing ALL members
    const memberMetaMap = useMemo(() => {
        const todayStr = getTodayISTStr();
        const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

        const parseSafeMs = (val?: string | number | null): number => {
            if (!val) return 0;
            const t = new Date(val).getTime();
            return Number.isFinite(t) ? t : 0;
        };

        // 1. Index eligible bookings by userId and 10-digit phone in one pass
        const bookingsById = new Map<string, Booking[]>();
        const bookingsByPhone = new Map<string, Booking[]>();
        for (const b of (bookings || [])) {
            if (!b || isBookingCancelledOrRejected(b)) continue;
            const st = String(b.status || '').toUpperCase().trim();
            if (st !== 'APPROVED' && st !== 'ACTIVE' && st !== 'COMING_SOON' && st !== 'EXPIRED') continue;

            if (b.userId) {
                let list = bookingsById.get(b.userId);
                if (!list) { list = []; bookingsById.set(b.userId, list); }
                list.push(b);
                const idPhone = normalizePhone10(b.userId);
                if (idPhone) {
                    let pList = bookingsByPhone.get(idPhone);
                    if (!pList) { pList = []; bookingsByPhone.set(idPhone, pList); }
                    pList.push(b);
                }
            }
            const up10 = normalizePhone10((b as any).userPhone);
            if (up10) {
                let pList = bookingsByPhone.get(up10);
                if (!pList) { pList = []; bookingsByPhone.set(up10, pList); }
                pList.push(b);
            }
            const p10 = normalizePhone10((b as any).phone);
            if (p10 && p10 !== up10) {
                let pList = bookingsByPhone.get(p10);
                if (!pList) { pList = []; bookingsByPhone.set(p10, pList); }
                pList.push(b);
            }
        }

        // 2. Index seats by occupant, id, and seatNumber in one pass
        const seatByOccupant = new Map<string, Seat>();
        const seatById = new Map<string, Seat>();
        const seatByNumber = new Map<string, Seat>();
        for (const s of (seats || [])) {
            if (!s) continue;
            if (s.id) seatById.set(s.id, s);
            if (s.seatNumber !== undefined && s.seatNumber !== null) {
                seatByNumber.set(String(s.seatNumber), s);
            }
            if (s.currentUserId) {
                if (!seatByOccupant.has(s.currentUserId)) seatByOccupant.set(s.currentUserId, s);
                const p = normalizePhone10(s.currentUserId);
                if (p && !seatByOccupant.has(`p:${p}`)) seatByOccupant.set(`p:${p}`, s);
            }
            if (s.seattemporaryuserid) {
                if (!seatByOccupant.has(s.seattemporaryuserid)) seatByOccupant.set(s.seattemporaryuserid, s);
                const p = normalizePhone10(s.seattemporaryuserid);
                if (p && !seatByOccupant.has(`p:${p}`)) seatByOccupant.set(`p:${p}`, s);
            }
        }

        // 3. Index users by id for O(1) parent manager lookup
        const userById = new Map<string, User>();
        for (const usr of (users || [])) {
            if (usr?.id) userById.set(usr.id, usr);
        }

        const result = new Map<string, {
            latest: Booking | undefined;
            seat: Seat | undefined;
            approverName: string;
            isMembershipCurrentlyActive: boolean;
            activeMembershipType: 'PERMANENT' | 'TEMPORARY' | null;
            latestActivityMs: number;
            daysSinceActivity: number;
            activityTag: 'NEW' | 'RENEWED' | null;
            activityRelativeLabel: string;
            bookingsCount: number;
        }>();

        for (const u of (users || [])) {
            if (!u || !u.id || result.has(u.id)) continue;
            const uPhone10 = normalizePhone10(u.phone);

            // Merge candidate bookings with fast dedupe by booking id
            const byIdList = bookingsById.get(u.id);
            const byPhoneList = uPhone10 ? bookingsByPhone.get(uPhone10) : undefined;
            let userBookings: Booking[] = [];
            if (byIdList && !byPhoneList) {
                userBookings = byIdList;
            } else if (!byIdList && byPhoneList) {
                userBookings = byPhoneList;
            } else if (byIdList && byPhoneList) {
                const seenB = new Set<string>();
                for (const b of byIdList) {
                    if (!seenB.has(b.id)) { seenB.add(b.id); userBookings.push(b); }
                }
                for (const b of byPhoneList) {
                    if (!seenB.has(b.id)) { seenB.add(b.id); userBookings.push(b); }
                }
            }

            let latest: Booking | undefined;
            let latestEndStr = '';
            let latestTs = 0;
            for (const b of userBookings) {
                const eStr = toISTDateStr(b.endDate) || '';
                const bTs = parseSafeMs(b.timestamp);
                if (!latest || (eStr !== latestEndStr ? eStr > latestEndStr : bTs > latestTs)) {
                    latest = b;
                    latestEndStr = eStr;
                    latestTs = bTs;
                }
            }

            const seat =
                seatByOccupant.get(u.id) ||
                (uPhone10 ? seatByOccupant.get(`p:${uPhone10}`) : undefined) ||
                (latest?.seatId ? (seatById.get(latest.seatId) || seatByNumber.get(String(latest.seatId))) : undefined) ||
                (latest?.seatNumber ? seatByNumber.get(String(latest.seatNumber)) : undefined);

            const parentMgr = u.parentId ? userById.get(u.parentId) : undefined;
            const approverName =
                u.parentIdname ||
                parentMgr?.name ||
                latest?.approvedBy ||
                (latest as any)?.recordedByName ||
                'Super 100 💯 Root';

            const expiryDateStr = toISTDateStr(latest?.endDate || u.expiryDate);
            let isMembershipCurrentlyActive = false;

            if (u.status !== 'INACTIVE' && expiryDateStr) {
                const endMs = new Date(`${expiryDateStr}T00:00:00Z`).getTime();
                const diffDays = Math.round((endMs - todayMs) / (1000 * 60 * 60 * 24));
                if (diffDays >= 0 && String(latest?.status || '').toUpperCase() !== 'EXPIRED') {
                    isMembershipCurrentlyActive = true;
                }
            } else if (u.status !== 'INACTIVE' && seat) {
                isMembershipCurrentlyActive = true;
            }

            let activeMembershipType: 'PERMANENT' | 'TEMPORARY' | null = null;
            if (isMembershipCurrentlyActive) {
                const rawPlanType = String(latest?.memberstypetp || latest?.bookingType || (u as any).memberstypetp || '').toUpperCase();
                const isTempSeatOnly = Boolean(
                    seat &&
                    (seat.seattemporaryuserid === u.id || (uPhone10 && normalizePhone10(seat.seattemporaryuserid) === uPhone10)) &&
                    seat.currentUserId !== u.id &&
                    (!uPhone10 || normalizePhone10(seat.currentUserId) !== uPhone10)
                );
                if (rawPlanType.includes('TEMP') || isTempSeatOnly || Boolean((u as any).isTemporary && (u as any).memberstypetp !== 'PERMANENT')) {
                    activeMembershipType = 'TEMPORARY';
                } else {
                    activeMembershipType = 'PERMANENT';
                }
            }

            const latestTimestampMs = parseSafeMs(latest?.timestamp);
            const latestStartStr = toISTDateStr(latest?.startDate);
            const latestStartMs = latestStartStr ? parseSafeMs(`${latestStartStr}T00:00:00Z`) : 0;
            const joinedStr = toISTDateStr(u.joinedDate);
            const joinedMs = parseSafeMs(u.joinedDate) || (joinedStr ? parseSafeMs(`${joinedStr}T00:00:00Z`) : 0);

            const latestActivityMs = Math.max(latestTimestampMs, latestStartMs, joinedMs);
            const latestActivityDateStr =
                (latestTimestampMs > 0 ? toISTDateStr(new Date(latestTimestampMs).toISOString()) : '') ||
                latestStartStr ||
                joinedStr ||
                '';

            let daysSinceActivity = 999;
            if (latestActivityDateStr) {
                const actDayMs = new Date(`${latestActivityDateStr}T00:00:00Z`).getTime();
                if (Number.isFinite(actDayMs)) {
                    daysSinceActivity = Math.max(0, Math.round((todayMs - actDayMs) / (1000 * 60 * 60 * 24)));
                }
            }

            let activityTag: 'NEW' | 'RENEWED' | null = null;
            let activityRelativeLabel = '';
            if (u.role === Role.USER && u.status !== 'INACTIVE' && daysSinceActivity <= 7) {
                const joinedDaysAgo = joinedStr
                    ? Math.max(0, Math.round((todayMs - new Date(`${joinedStr}T00:00:00Z`).getTime()) / (1000 * 60 * 60 * 24)))
                    : 999;
                const isRenewal = userBookings.length >= 2 || (joinedDaysAgo > 7 && Boolean(latest));
                activityTag = isRenewal ? 'RENEWED' : 'NEW';
                activityRelativeLabel =
                    daysSinceActivity === 0
                        ? 'Today'
                        : daysSinceActivity === 1
                            ? 'Yesterday'
                            : `${daysSinceActivity}d ago`;
            }

            result.set(u.id, {
                latest,
                seat,
                approverName,
                isMembershipCurrentlyActive,
                activeMembershipType,
                latestActivityMs,
                daysSinceActivity,
                activityTag,
                activityRelativeLabel,
                bookingsCount: userBookings.length
            });
        }

        return result;
    }, [users, bookings, seats]);

    const getMemberMeta = (u: User) => {
        const cached = u?.id ? memberMetaMap.get(u.id) : undefined;
        if (cached) return cached;
        return {
            latest: undefined as Booking | undefined,
            seat: undefined as Seat | undefined,
            approverName: u?.parentIdname || 'Super 100 💯 Root',
            isMembershipCurrentlyActive: false,
            activeMembershipType: null as 'PERMANENT' | 'TEMPORARY' | null,
            latestActivityMs: 0,
            daysSinceActivity: 999,
            activityTag: null as 'NEW' | 'RENEWED' | null,
            activityRelativeLabel: '',
            bookingsCount: 0
        };
    };

    // Calculates badge status based on membership (IST-aware): Active=Emerald, Expiring=Amber, Overdue=Rose, Inactive=Slate
    const getMemberMembershipStatus = (u: User, latestBooking?: Booking | null) => {
        if (u.status === 'INACTIVE') {
            return {
                key: 'INACTIVE' as const,
                label: 'INACTIVE',
                sublabel: undefined,
                badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
                dotClass: 'bg-slate-500',
                textClass: 'text-slate-700 dark:text-slate-300'
            };
        }

        const todayStr = getTodayISTStr();
        const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
        const expiryDateStr = toISTDateStr(latestBooking?.endDate || u.expiryDate);

        if (expiryDateStr) {
            const endMs = new Date(`${expiryDateStr}T00:00:00Z`).getTime();
            const diffDays = Math.round((endMs - todayMs) / (1000 * 60 * 60 * 24));

            const isFeeOverdue = Boolean(
                latestBooking &&
                getBookingDueAmount(latestBooking) > 0 &&
                latestBooking.nextDueDate &&
                toISTDateStr(latestBooking.nextDueDate) < todayStr
            );

            // Overdue: Plan expired or fee installment overdue (Rose)
            if (diffDays < 0 || String(latestBooking?.status || '').toUpperCase() === 'EXPIRED' || isFeeOverdue) {
                return {
                    key: 'OVERDUE' as const,
                    label: 'OVERDUE',
                    sublabel: diffDays < 0 ? `${Math.abs(diffDays)}d` : isFeeOverdue ? 'Fee Due' : undefined,
                    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30',
                    dotClass: 'bg-rose-500',
                    textClass: 'text-rose-700 dark:text-rose-400'
                };
            }

            // Expiring: 0 to 7 days remaining (Amber)
            if (diffDays >= 0 && diffDays <= 7) {
                return {
                    key: 'EXPIRING' as const,
                    label: 'EXPIRING',
                    sublabel: diffDays === 0 ? 'Today' : `${diffDays}d`,
                    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/30',
                    dotClass: 'bg-amber-500',
                    textClass: 'text-amber-800 dark:text-amber-400'
                };
            }

            // Active: More than 7 days remaining (Emerald)
            return {
                key: 'ACTIVE' as const,
                label: 'ACTIVE',
                sublabel: diffDays < 999 ? `${diffDays}d` : undefined,
                badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
                dotClass: 'bg-emerald-500',
                textClass: 'text-emerald-700 dark:text-emerald-300'
            };
        }

        // If no explicit expiry recorded, check user status
        if (u.status === 'ACTIVE') {
            return {
                key: 'ACTIVE' as const,
                label: 'ACTIVE',
                sublabel: undefined,
                badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
                dotClass: 'bg-emerald-500',
                textClass: 'text-emerald-700 dark:text-emerald-300'
            };
        }

        return {
            key: 'INACTIVE' as const,
            label: 'INACTIVE',
            sublabel: undefined,
            badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
            dotClass: 'bg-slate-500',
            textClass: 'text-slate-700 dark:text-slate-300'
        };
    };

    // Pre-computed counts for membership status filters
    const statusFilterCounts = useMemo(() => {
        const counts = {
            ALL: 0,
            NEW_RENEW: 0,
            NEW_ONLY: 0,
            RENEWED_ONLY: 0,
            ACTIVE: 0,
            PERMANENT_ACTIVE: 0,
            TEMPORARY_ACTIVE: 0,
            EXPIRING: 0,
            OVERDUE: 0,
            INACTIVE: 0
        };
        const seen = new Set<string>();
        (users || []).forEach(u => {
            if (!u || !u.id || seen.has(u.id)) return;
            let isVisible = false;
            if (currentUser.role === Role.MASTER) isVisible = true;
            else if (currentUser.role === Role.OWNER) isVisible = u.role === Role.ADMIN || u.role === Role.USER || u.role === Role.OWNER;
            else if (currentUser.role === Role.ADMIN) isVisible = u.role === Role.USER || u.role === Role.ADMIN;
            else isVisible = u.role === Role.USER;
            if (!isVisible) return;

            if (roleFilter === 'MEMBERS' && u.role !== Role.USER) return;
            if (roleFilter === 'ADMINS' && u.role !== Role.ADMIN) return;
            if (roleFilter === 'OWNERS' && u.role !== Role.OWNER && u.role !== Role.MASTER) return;

            seen.add(u.id);
            counts.ALL++;

            if (u.role === Role.USER) {
                const { latest, isMembershipCurrentlyActive, activeMembershipType, activityTag } = getMemberMeta(u);
                const memStatus = getMemberMembershipStatus(u, latest);

                if (activityTag) {
                    counts.NEW_RENEW++;
                    if (activityTag === 'NEW') counts.NEW_ONLY++;
                    else counts.RENEWED_ONLY++;
                }
                if (isMembershipCurrentlyActive) {
                    counts.ACTIVE++;
                    if (activeMembershipType === 'PERMANENT') counts.PERMANENT_ACTIVE++;
                    if (activeMembershipType === 'TEMPORARY') counts.TEMPORARY_ACTIVE++;
                }
                if (memStatus.key === 'EXPIRING') counts.EXPIRING++;
                if (memStatus.key === 'OVERDUE') counts.OVERDUE++;
                if (!isMembershipCurrentlyActive && memStatus.key !== 'OVERDUE') counts.INACTIVE++;
            }
        });
        return counts;
    }, [users, bookings, seats, currentUser.role, roleFilter]);

    const filteredUsers = useMemo(() => {
        const s = (searchTerm || debouncedSearchTerm).toLowerCase().trim();
        const seen = new Set<string>();
        const targetCabinNorm = cabinFilter !== 'ALL' && cabinFilter !== 'UNASSIGNED' ? normalizeCabinKey(cabinFilter) : '';

        return (users || []).filter(u => {
            if (!u) return false;
            let isVisible = false;
            if (currentUser.role === Role.MASTER) isVisible = true;
            else if (currentUser.role === Role.OWNER) isVisible = u.role === Role.ADMIN || u.role === Role.USER || u.role === Role.OWNER;
            else if (currentUser.role === Role.ADMIN) isVisible = u.role === Role.USER || u.role === Role.ADMIN;
            else isVisible = u.role === Role.USER;
            if (!isVisible) return false;

            // Apply Role Filter for Master, Owner, and Admin
            if (roleFilter === 'MEMBERS' && u.role !== Role.USER) return false;
            if (roleFilter === 'ADMINS' && u.role !== Role.ADMIN) return false;
            if (roleFilter === 'OWNERS' && u.role !== Role.OWNER && u.role !== Role.MASTER) return false;

            const { latest, seat, approverName, isMembershipCurrentlyActive, activeMembershipType, activityTag } = getMemberMeta(u);
            const memStatus = getMemberMembershipStatus(u, latest);

            // Apply membership status filtering: ALL / NEW_RENEW / ACTIVE / PERMANENT_ACTIVE / TEMPORARY_ACTIVE / EXPIRING / OVERDUE / INACTIVE
            if (statusFilter !== 'ALL') {
                if (u.role !== Role.USER) return false;
                if (statusFilter === 'NEW_RENEW' && !activityTag) return false;
                if (statusFilter === 'ACTIVE' && !isMembershipCurrentlyActive) return false;
                if (statusFilter === 'PERMANENT_ACTIVE' && (!isMembershipCurrentlyActive || activeMembershipType !== 'PERMANENT')) return false;
                if (statusFilter === 'TEMPORARY_ACTIVE' && (!isMembershipCurrentlyActive || activeMembershipType !== 'TEMPORARY')) return false;
                if (statusFilter === 'EXPIRING' && memStatus.key !== 'EXPIRING') return false;
                if (statusFilter === 'OVERDUE' && memStatus.key !== 'OVERDUE') return false;
                if (statusFilter === 'INACTIVE' && (isMembershipCurrentlyActive || memStatus.key === 'OVERDUE')) return false;
            }

            // Deduplicate by ID
            if (!u.id || seen.has(u.id)) return false;
            seen.add(u.id);

            const rawCabin = seat?.cabinId || u.cabinId || (latest as any)?.cabinId || '';
            const userCabinNorm = normalizeCabinKey(rawCabin);

            // 1. Cabin Filter (Normalized matching across seat, user profile, latest booking, and assignedCabins)
            if (cabinFilter !== 'ALL') {
                const assignedNorms = Array.isArray(u.assignedCabins)
                    ? u.assignedCabins.map(c => normalizeCabinKey(c)).filter(Boolean)
                    : [];
                if (cabinFilter === 'UNASSIGNED') {
                    if (userCabinNorm || assignedNorms.length > 0) return false;
                } else {
                    const matchPrimary = userCabinNorm === targetCabinNorm || String(rawCabin).trim().toUpperCase() === cabinFilter.toUpperCase();
                    const matchAssigned = assignedNorms.includes(targetCabinNorm);
                    if (!matchPrimary && !matchAssigned) return false;
                }
            }

            // 2. Manager Filter (Matches parentId, parentIdname, latest.approvedBy, and recordedByName)
            if (managerFilter !== 'ALL') {
                if (managerFilter === 'DIRECT') {
                    const isDirect = !u.parentId && (!u.parentIdname || u.parentIdname.includes('Root') || u.parentIdname.includes('Super 100'));
                    if (!isDirect) return false;
                } else if (managerFilter.startsWith('name_')) {
                    const targetName = managerFilter.replace('name_', '').toLowerCase();
                    const uMgr = String(u.parentIdname || approverName || '').toLowerCase();
                    if (uMgr !== targetName) return false;
                } else {
                    const targetMgr = (users || []).find(mgr => mgr.id === managerFilter);
                    const targetMgrNameLow = targetMgr?.name?.toLowerCase() || '';
                    const matchesId = u.parentId === managerFilter || latest?.approvedBy === managerFilter;
                    const matchesName = Boolean(
                        targetMgrNameLow && (
                            (u.parentIdname && u.parentIdname.toLowerCase() === targetMgrNameLow) ||
                            (latest?.approvedBy && latest.approvedBy.toLowerCase() === targetMgrNameLow) ||
                            ((latest as any)?.recordedByName && String((latest as any).recordedByName).toLowerCase() === targetMgrNameLow)
                        )
                    );
                    const isManagerSelf = u.id === managerFilter;
                    if (!matchesId && !matchesName && !isManagerSelf) return false;
                }
            }

            if (s) {
                return fastMultiMatch([
                    u.id,
                    u.name,
                    u.phone,
                    u.pin,
                    u.parentIdname,
                    approverName,
                    u.username,
                    u.role,
                    u.status,
                    memStatus.key,
                    memStatus.label,
                    activityTag || '',
                    latest?.receiptNo,
                    seat?.seatNumber,
                    seat?.cabinId,
                    u.cabinId
                ], s);
            }
            return true;
        }).sort((a, b) => {
            switch (sequenceFilter) {
                case 'NEW_RENEW_FIRST': {
                    const metaA = getMemberMeta(a);
                    const metaB = getMemberMeta(b);
                    const prioA = metaA.activityTag ? 1 : 0;
                    const prioB = metaB.activityTag ? 1 : 0;
                    if (prioA !== prioB) return prioB - prioA;
                    if (metaB.latestActivityMs !== metaA.latestActivityMs) {
                        return metaB.latestActivityMs - metaA.latestActivityMs;
                    }
                    return String(a.name || '').localeCompare(String(b.name || ''));
                }
                case 'NAME_ASC':
                    return String(a.name || '').localeCompare(String(b.name || ''));
                case 'NAME_DESC':
                    return String(b.name || '').localeCompare(String(a.name || ''));
                case 'SEAT_ASC': {
                    const metaA = getMemberMeta(a);
                    const metaB = getMemberMeta(b);
                    const numA = metaA.seat ? parseInt(String(metaA.seat.seatNumber).replace(/\D/g, '') || '0', 10) : 999999;
                    const numB = metaB.seat ? parseInt(String(metaB.seat.seatNumber).replace(/\D/g, '') || '0', 10) : 999999;
                    if (numA !== numB) return numA - numB;
                    return String(a.name || '').localeCompare(String(b.name || ''));
                }
                case 'SEAT_DESC': {
                    const metaA = getMemberMeta(a);
                    const metaB = getMemberMeta(b);
                    const numA = metaA.seat ? parseInt(String(metaA.seat.seatNumber).replace(/\D/g, '') || '0', 10) : -1;
                    const numB = metaB.seat ? parseInt(String(metaB.seat.seatNumber).replace(/\D/g, '') || '0', 10) : -1;
                    if (numA !== numB) return numB - numA;
                    return String(a.name || '').localeCompare(String(b.name || ''));
                }
                case 'JOINED_DESC': {
                    const timeA = a.joinedDate ? new Date(a.joinedDate).getTime() : 0;
                    const timeB = b.joinedDate ? new Date(b.joinedDate).getTime() : 0;
                    if (timeB !== timeA) return timeB - timeA;
                    return String(a.name || '').localeCompare(String(b.name || ''));
                }
                case 'JOINED_ASC': {
                    const timeA = a.joinedDate ? new Date(a.joinedDate).getTime() : 0;
                    const timeB = b.joinedDate ? new Date(b.joinedDate).getTime() : 0;
                    if (timeA !== timeB) return timeA - timeB;
                    return String(a.name || '').localeCompare(String(b.name || ''));
                }
                case 'EXPIRY_ASC': {
                    const metaA = getMemberMeta(a);
                    const metaB = getMemberMeta(b);
                    const expA = metaA.latest?.endDate ? new Date(metaA.latest.endDate).getTime() : 9999999999999;
                    const expB = metaB.latest?.endDate ? new Date(metaB.latest.endDate).getTime() : 9999999999999;
                    if (expA !== expB) return expA - expB;
                    return String(a.name || '').localeCompare(String(b.name || ''));
                }
                case 'EXPIRY_DESC': {
                    const metaA = getMemberMeta(a);
                    const metaB = getMemberMeta(b);
                    const expA = metaA.latest?.endDate ? new Date(metaA.latest.endDate).getTime() : 0;
                    const expB = metaB.latest?.endDate ? new Date(metaB.latest.endDate).getTime() : 0;
                    if (expB !== expA) return expB - expA;
                    return String(a.name || '').localeCompare(String(b.name || ''));
                }
                default:
                    return String(a.name || '').localeCompare(String(b.name || ''));
            }
        });
    }, [users, currentUser.role, searchTerm, debouncedSearchTerm, statusFilter, roleFilter, cabinFilter, managerFilter, sequenceFilter, memberMetaMap]);

    const directoryBatch = useIncrementalBatchList(filteredUsers, {
        batchSize: 10,
        searchQuery: searchTerm || debouncedSearchTerm,
        resetKey: `${statusFilter}|${roleFilter}|${cabinFilter}|${managerFilter}|${sequenceFilter}|${cardStyleMode}`
    });

    const handleWhatsAppDispatch = (u: User) => {
        const { latest } = getMemberMeta(u);
        const seat = seats.find(s => s.currentUserId === u.id);
        const msg = generateIDCardHinglishWhatsApp({
            user: u,
            seat,
            activeBooking: latest || null,
            appSettings
        });
        openWhatsAppDirect(u.phone, msg);
    };

    const handleDownloadJpg = async () => {
        const element = document.getElementById('receipt-printable-area');
        if (!element) {
            alert("Please open the receipt view first by clicking the view icon.");
            return;
        }
        
        setIsGenerating(true);
        try {
            await safeHtml2Jpg(element, {
                filename: `Receipt_${selectedReceipt?.receiptNo || 'Sync'}.jpg`,
                scale: 2,
                quality: 0.92,
                backgroundColor: '#ffffff'
            });
        } catch (err) {
            console.error("JPG Download Error:", err);
            alert("JPG generation failed.");
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDownloadSimple = () => {
        printHtmlElementDirect('receipt-printable-area', {
            title: `Receipt_${selectedReceipt?.receiptNo || 'Member'}`,
            format: 'A4',
            inkSafe: true
        });
    };

    const handleOpenReceiptModal = (u: User) => {
        const { latest } = getMemberMeta(u);
        if (!latest) {
            alert("No active or approved subscription receipt found for this member.");
            return;
        }
        setSelectedReceipt(latest);
        setReceiptUser(u);
    };

    if (isLoading) {
        return (
            <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-300 pb-20 px-1 sm:px-4">
                <MemberDirectorySkeleton theme={theme} />
            </div>
        );
    }

    const surfaceCardClass = isLuxury
        ? 'bg-[#16110c] border-amber-500/30 text-amber-50'
        : isRoyal
            ? 'bg-[#04112e] border-[#D4AF37]/30 text-slate-100'
            : isDark
                ? 'bg-slate-900/95 border-slate-800 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900 shadow-xs';

    const subSurfaceClass = isLuxury
        ? 'bg-[#1f1811] border-amber-500/20'
        : isRoyal
            ? 'bg-[#081b45] border-[#D4AF37]/20'
            : isDark
                ? 'bg-slate-950/75 border-slate-800'
                : 'bg-slate-50 border-slate-200/90';

    const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

    const activeAccentBtn = isRoyal
        ? 'bg-[#D4AF37] text-slate-950 border-[#D4AF37] font-bold'
        : isLuxury
            ? 'bg-amber-400 text-slate-950 border-amber-400 font-bold'
            : isDark
                ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-bold'
                : 'bg-teal-600 text-white border-teal-600 font-bold';

    const inactiveFilterBtn = isDark
        ? 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300';

    const quickTabs = [
        { id: 'ALL' as const, label: 'All', count: statusFilterCounts.ALL },
        { id: 'NEW_RENEW' as const, label: 'New & Renew', count: statusFilterCounts.NEW_RENEW },
        { id: 'ACTIVE' as const, label: 'Active', count: statusFilterCounts.ACTIVE },
        { id: 'EXPIRING' as const, label: 'Expiring', count: statusFilterCounts.EXPIRING },
        { id: 'OVERDUE' as const, label: 'Overdue', count: statusFilterCounts.OVERDUE },
        { id: 'INACTIVE' as const, label: 'Inactive', count: statusFilterCounts.INACTIVE }
    ];

    const sequenceLabelMap: Record<typeof sequenceFilter, string> = {
        NEW_RENEW_FIRST: 'New & Renewed First',
        NAME_ASC: 'Name A → Z',
        NAME_DESC: 'Name Z → A',
        SEAT_ASC: 'Seat Low → High',
        SEAT_DESC: 'Seat High → Low',
        JOINED_DESC: 'Recently Joined',
        JOINED_ASC: 'Oldest Joined',
        EXPIRY_ASC: 'Expiring Soonest',
        EXPIRY_DESC: 'Expiring Latest'
    };

    const resetAllFilters = () => {
        clearSearch();
        setStatusFilter('ALL');
        setRoleFilter('ALL');
        setCabinFilter('ALL');
        setManagerFilter('ALL');
        setSequenceFilter('NEW_RENEW_FIRST');
    };

    return (
        <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-300 pb-20 max-w-full overflow-x-hidden sm:overflow-x-visible">
            {/* CLEAN EXECUTIVE DIRECTORY COMMAND BAR */}
            <div className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${surfaceCardClass}`}>
                {/* Row 1: Title, Unboxed Live Metrics, QR Scan & Filters Drawer Button */}
                <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isRoyal
                                ? 'bg-[#D4AF37]/15 text-[#FFE885]'
                                : isLuxury
                                    ? 'bg-amber-500/15 text-amber-400'
                                    : isDark
                                        ? 'bg-cyan-500/15 text-cyan-400'
                                        : 'bg-teal-50 text-teal-700'
                        }`}>
                            <IdCard className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                                <h3 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                                    Member Directory
                                </h3>
                                <span className={`font-mono text-xs font-semibold tabular-nums ${mutedText}`}>
                                    {filteredUsers.length}/{statusFilterCounts.ALL}
                                </span>
                            </div>
                            <p className={`text-[11px] font-medium truncate mt-0.5 ${mutedText}`}>
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                    {statusFilterCounts.ACTIVE} Active
                                </span>
                                {' · '}
                                <span className="text-sky-600 dark:text-sky-400 font-semibold">
                                    {statusFilterCounts.NEW_RENEW} New/Renew
                                </span>
                                {' · '}
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                    {statusFilterCounts.EXPIRING} Expiring
                                </span>
                                {' · '}
                                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                    {statusFilterCounts.OVERDUE} Overdue
                                </span>
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => setIsQrScanOpen(true)}
                            className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 ${
                                isDark
                                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25'
                                    : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                            }`}
                            title="QR कोड स्कैन से सदस्य खोजें"
                        >
                            <QrCode className="w-4 h-4 shrink-0" />
                            <span className="hidden sm:inline">Scan QR</span>
                        </button>

                        <button
                            ref={filterButtonRef}
                            type="button"
                            onClick={() => setIsFilterBoxOpen(prev => !prev)}
                            className={`relative min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 ${
                                isFilterBoxOpen || activeFiltersCount > 0 ? activeAccentBtn : inactiveFilterBtn
                            }`}
                            title="View Style, Role, Cabin, Manager & Sorting"
                        >
                            <SlidersHorizontal className="w-4 h-4 shrink-0" />
                            <span className="hidden xs:inline">Filters</span>
                            {activeFiltersCount > 0 && (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                                    {activeFiltersCount}
                                </span>
                            )}
                        </button>
                    </div>
                </div>

                {/* Row 2: Clean Full-Width Instant Search */}
                <div className="relative">
                    <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${mutedText}`} />
                    <input 
                        type="text" 
                        placeholder="Search name, phone, seat #, receipt..." 
                        className={`w-full min-h-[42px] pl-10 pr-10 py-2 rounded-xl border text-xs sm:text-sm font-medium outline-none transition-colors ${
                            isRoyal
                                ? 'bg-[#020c24] border-[#D4AF37]/25 text-slate-100 placeholder:text-slate-400 focus:border-[#D4AF37]'
                                : isLuxury
                                    ? 'bg-[#120d08] border-amber-500/25 text-amber-50 placeholder:text-amber-200/40 focus:border-amber-400'
                                    : isDark
                                        ? 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-400'
                                        : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600'
                        }`} 
                        value={searchTerm} 
                        onChange={e => {
                            setSearchTerm(e.target.value);
                            setShowSearchDropdown(true);
                        }} 
                        onFocus={() => setShowSearchDropdown(true)}
                    />
                    {searchTerm && (
                        <button 
                            type="button"
                            onClick={() => {
                                clearSearch();
                                setShowSearchDropdown(false);
                            }} 
                            className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer z-10 ${mutedText} hover:text-rose-500`}
                            title="Clear search"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    )}

                    <SearchSuggestionsPopover
                        isOpen={showSearchDropdown && Boolean(searchTerm.trim())}
                        isLoading={isSearching}
                        theme={theme}
                        title="Member Suggestions"
                        totalCount={searchSuggestions.length}
                        onClose={() => setShowSearchDropdown(false)}
                        onViewDetailsBelow={() => {
                            setShowSearchDropdown(false);
                            membersGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                    >
                        {searchSuggestions.map((u, idx) => (
                            <button
                                key={`${u.id}-${idx}`}
                                type="button"
                                onClick={() => {
                                    setDirectSearchTerm(u.name);
                                    setShowSearchDropdown(false);
                                }}
                                className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold transition-colors flex flex-col gap-0.5 cursor-pointer border-b last:border-b-0 ${
                                    isDark ? 'hover:bg-slate-800 text-white border-slate-800' : 'hover:bg-slate-50 text-slate-900 border-slate-100'
                                }`}
                            >
                                <div className="flex justify-between items-center w-full gap-2">
                                    <span className="font-bold truncate">{u.name}</span>
                                    <span className={`font-mono text-[11px] tabular-nums shrink-0 ${mutedText}`}>{u.phone}</span>
                                </div>
                                {u.parentIdname && (
                                    <span className={`text-[10px] ${mutedText}`}>
                                        Manager: {u.parentIdname}
                                    </span>
                                )}
                            </button>
                        ))}
                    </SearchSuggestionsPopover>
                </div>

                {/* Row 3: Essential Quick Status Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
                    {quickTabs.map(tab => {
                        const isSelected = statusFilter === tab.id;
                        const isPriorityTab = tab.id === 'NEW_RENEW';
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setStatusFilter(tab.id)}
                                className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                    isSelected
                                        ? isPriorityTab
                                            ? 'bg-emerald-600 border-emerald-600 text-white'
                                            : tab.id === 'EXPIRING'
                                                ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold'
                                                : tab.id === 'OVERDUE'
                                                    ? 'bg-rose-600 border-rose-600 text-white'
                                                    : activeAccentBtn
                                        : inactiveFilterBtn
                                }`}
                            >
                                {isPriorityTab && <Sparkles className="w-3.5 h-3.5 shrink-0" />}
                                <span>{tab.label}</span>
                                <span className={`font-mono text-[10.5px] tabular-nums ${isSelected ? 'opacity-90' : mutedText}`}>
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Inline Auto-Active Shield Feedback */}
            {shieldNotice && (
                <div className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                    isDark ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}>
                    <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span className="truncate">{shieldNotice}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShieldNotice(null)}
                        className="p-1 rounded-lg hover:bg-black/10 cursor-pointer shrink-0"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* UNIFIED FILTERS & VIEW DRAWER (Slide-Up Sheet on Mobile, Crisp Popover Modal on Desktop) */}
            {isFilterBoxOpen && (
                <div
                    className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
                    onClick={() => setIsFilterBoxOpen(false)}
                >
                    <div
                        ref={filterBoxRef}
                        onClick={(e) => e.stopPropagation()}
                        className={`w-full sm:max-w-lg max-h-[86vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border shadow-2xl ${surfaceCardClass}`}
                    >
                        {/* Mobile Handle */}
                        <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
                            <span className={`w-10 h-1 rounded-full ${isDark ? 'bg-white/20' : 'bg-slate-300'}`} />
                        </div>

                        {/* Drawer Header */}
                        <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <div className="flex items-center gap-2.5">
                                <SlidersHorizontal className="w-4 h-4 text-teal-500" />
                                <div>
                                    <h4 className="font-display text-sm font-bold tracking-tight">
                                        Filters &amp; View Options
                                    </h4>
                                    <p className={`text-[11px] ${mutedText}`}>
                                        Sort order, card layout, role, cabin &amp; manager
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsFilterBoxOpen(false)}
                                className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer ${
                                    isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-slate-100 text-slate-600'
                                }`}
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Drawer Content */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                            {/* 1. Sort Sequence */}
                            <div className="space-y-1.5">
                                <label className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
                                    <ArrowUpDown className="w-3.5 h-3.5 text-amber-500" />
                                    <span>Sort Order · क्रम</span>
                                </label>
                                <select
                                    value={sequenceFilter}
                                    onChange={e => setSequenceFilter(e.target.value as any)}
                                    className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold outline-none cursor-pointer ${
                                        isDark
                                            ? 'bg-slate-950 border-slate-700 text-white'
                                            : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                >
                                    <option value="NEW_RENEW_FIRST">New &amp; Renewed First (Priority · Default)</option>
                                    <option value="JOINED_DESC">Recently Joined First</option>
                                    <option value="EXPIRY_ASC">Expiring Soonest</option>
                                    <option value="EXPIRY_DESC">Expiring Latest</option>
                                    <option value="NAME_ASC">Name A → Z</option>
                                    <option value="NAME_DESC">Name Z → A</option>
                                    <option value="SEAT_ASC">Seat Low → High</option>
                                    <option value="SEAT_DESC">Seat High → Low</option>
                                    <option value="JOINED_ASC">Oldest Joined First</option>
                                </select>
                            </div>

                            {/* 2. Card Layout Style */}
                            <div className="space-y-1.5">
                                <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
                                    <LayoutGrid className="w-3.5 h-3.5 text-teal-500" />
                                    <span>Card &amp; List Style</span>
                                </span>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                    {([
                                        { id: 'COMPACT', label: 'Compact Cards' },
                                        { id: 'STANDARD', label: 'Standard Cards' },
                                        { id: 'EXECUTIVE_TABLE', label: 'Table View' },
                                        { id: 'BIG_PORTRAIT', label: 'Big Photo' },
                                        { id: 'SPLIT_ID_PASS', label: 'Split ID Pass' },
                                        { id: 'PHOTO_GALLERY', label: 'Photo Gallery' }
                                    ] as const).map(st => (
                                        <button
                                            key={st.id}
                                            type="button"
                                            onClick={() => setCardStyleMode(st.id)}
                                            className={`min-h-[38px] px-2.5 rounded-xl border text-xs transition-colors cursor-pointer truncate ${
                                                cardStyleMode === st.id ? activeAccentBtn : inactiveFilterBtn
                                            }`}
                                        >
                                            {st.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 3. Active Plan Sub-Filter + Detail Density */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <span className={`text-[11px] font-bold uppercase tracking-wider block ${mutedText}`}>
                                        Active Plan Type
                                    </span>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setStatusFilter(statusFilter === 'PERMANENT_ACTIVE' ? 'ACTIVE' : 'PERMANENT_ACTIVE')}
                                            className={`min-h-[38px] px-2 rounded-xl border text-[11px] transition-colors cursor-pointer ${
                                                statusFilter === 'PERMANENT_ACTIVE' ? activeAccentBtn : inactiveFilterBtn
                                            }`}
                                        >
                                            Permanent ({statusFilterCounts.PERMANENT_ACTIVE})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setStatusFilter(statusFilter === 'TEMPORARY_ACTIVE' ? 'ACTIVE' : 'TEMPORARY_ACTIVE')}
                                            className={`min-h-[38px] px-2 rounded-xl border text-[11px] transition-colors cursor-pointer ${
                                                statusFilter === 'TEMPORARY_ACTIVE' ? activeAccentBtn : inactiveFilterBtn
                                            }`}
                                        >
                                            Temporary ({statusFilterCounts.TEMPORARY_ACTIVE})
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <span className={`text-[11px] font-bold uppercase tracking-wider block ${mutedText}`}>
                                        Detail Level
                                    </span>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('PERSONAL')}
                                            className={`min-h-[38px] px-2 rounded-xl border text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
                                                viewMode === 'PERSONAL' ? activeAccentBtn : inactiveFilterBtn
                                            }`}
                                        >
                                            <UserIcon className="w-3.5 h-3.5" />
                                            <span>Clean</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('PROFESSIONAL')}
                                            className={`min-h-[38px] px-2 rounded-xl border text-[11px] flex items-center justify-center gap-1 cursor-pointer ${
                                                viewMode === 'PROFESSIONAL' ? activeAccentBtn : inactiveFilterBtn
                                            }`}
                                        >
                                            <Briefcase className="w-3.5 h-3.5" />
                                            <span>Detailed</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* 4. Role Filter */}
                            {(currentUser.role === Role.MASTER || currentUser.role === Role.OWNER || currentUser.role === Role.ADMIN) && (
                                <div className="space-y-1.5">
                                    <span className={`text-[11px] font-bold uppercase tracking-wider block ${mutedText}`}>
                                        Role Filter
                                    </span>
                                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                                        {[
                                            { id: 'ALL', label: 'All' },
                                            { id: 'MEMBERS', label: 'Members' },
                                            { id: 'ADMINS', label: 'Admins' },
                                            ...(currentUser.role === Role.MASTER ? [{ id: 'OWNERS', label: 'Owners' }] : [])
                                        ].map(r => (
                                            <button
                                                key={r.id}
                                                type="button"
                                                onClick={() => setRoleFilter(r.id as any)}
                                                className={`min-h-[36px] px-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                                                    roleFilter === r.id ? activeAccentBtn : inactiveFilterBtn
                                                }`}
                                            >
                                                {r.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* 5. Cabin & Manager Selects */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <label className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
                                        <Layers className="w-3.5 h-3.5 text-indigo-400" />
                                        <span>Cabin</span>
                                    </label>
                                    <select
                                        value={cabinFilter}
                                        onChange={e => setCabinFilter(e.target.value)}
                                        className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold outline-none cursor-pointer ${
                                            isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                        }`}
                                    >
                                        <option value="ALL">All Cabins</option>
                                        {availableCabins.map(cab => (
                                            <option key={cab} value={cab}>Cabin {cab}</option>
                                        ))}
                                        <option value="UNASSIGNED">No Cabin</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
                                        <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                                        <span>Manager</span>
                                    </label>
                                    <select
                                        value={managerFilter}
                                        onChange={e => setManagerFilter(e.target.value)}
                                        className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold outline-none cursor-pointer ${
                                            isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                        }`}
                                    >
                                        <option value="ALL">All Managers</option>
                                        <option value="DIRECT">Direct / Root</option>
                                        {availableManagers.map(mgr => (
                                            <option key={mgr.id} value={mgr.id}>{mgr.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* 6. Auto-Active Shield Tool */}
                            <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${subSurfaceClass}`}>
                                <div className="min-w-0">
                                    <div className="text-xs font-semibold flex items-center gap-1.5">
                                        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                                        <span>Auto-Active Shield</span>
                                    </div>
                                    <p className={`text-[10.5px] mt-0.5 ${mutedText}`}>
                                        Restores members with approved bookings to Active status.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const reactivated = await MockDb.autoReconcileApprovedMembers('MANUAL_AUDIT_CLICK');
                                        setShieldNotice(
                                            reactivated.length > 0
                                                ? `Auto-Active Shield restored ${reactivated.length} member(s) to Active.`
                                                : 'All members with approved bookings are verified Active.'
                                        );
                                        setIsFilterBoxOpen(false);
                                    }}
                                    className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
                                >
                                    Run Check
                                </button>
                            </div>
                        </div>

                        {/* Drawer Footer */}
                        <div className={`px-4 py-3 pb-safe border-t flex items-center justify-between gap-2 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={resetAllFilters}
                                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 flex items-center gap-1.5 cursor-pointer"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset All</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsFilterBoxOpen(false)}
                                className={`min-h-[40px] px-5 rounded-xl border text-xs cursor-pointer ${activeAccentBtn}`}
                            >
                                Show {filteredUsers.length} Members
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* PRIORITY CUE & ACTIVE FILTER SUMMARY STRIP */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className={`font-semibold flex items-center gap-1.5 ${mutedText}`}>
                        <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                        <span>{sequenceLabelMap[sequenceFilter]}</span>
                    </span>
                    {sequenceFilter === 'NEW_RENEW_FIRST' && statusFilterCounts.NEW_RENEW > 0 && statusFilter !== 'INACTIVE' && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            · {statusFilterCounts.NEW_ONLY} New, {statusFilterCounts.RENEWED_ONLY} Renewed (7d)
                        </span>
                    )}
                    {cabinFilter !== 'ALL' && (
                        <button
                            type="button"
                            onClick={() => setCabinFilter('ALL')}
                            className="inline-flex items-center gap-1 text-indigo-500 font-semibold cursor-pointer hover:underline"
                        >
                            <span>· Cabin {cabinFilter}</span>
                            <X className="w-3 h-3" />
                        </button>
                    )}
                    {managerFilter !== 'ALL' && (
                        <button
                            type="button"
                            onClick={() => setManagerFilter('ALL')}
                            className="inline-flex items-center gap-1 text-emerald-500 font-semibold cursor-pointer hover:underline"
                        >
                            <span>· Manager filtered</span>
                            <X className="w-3 h-3" />
                        </button>
                    )}
                    {roleFilter !== 'ALL' && (
                        <button
                            type="button"
                            onClick={() => setRoleFilter('ALL')}
                            className="inline-flex items-center gap-1 text-sky-500 font-semibold cursor-pointer hover:underline"
                        >
                            <span>· {roleFilter}</span>
                            <X className="w-3 h-3" />
                        </button>
                    )}
                </div>

                {activeFiltersCount > 0 && (
                    <button
                        type="button"
                        onClick={resetAllFilters}
                        className="text-rose-500 font-semibold hover:underline cursor-pointer flex items-center gap-1"
                    >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                    </button>
                )}
            </div>

            <div ref={membersGridRef} className="scroll-mt-4" />
            {filteredUsers.length === 0 ? (
                <div className={`p-10 rounded-2xl border text-center space-y-3 ${
                    isDark ? 'bg-slate-900/60 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
                }`}>
                    <Search className="w-8 h-8 text-amber-500 mx-auto opacity-80" />
                    <h4 className="text-sm font-black uppercase">कोई सदस्य नहीं मिला (No Matching Members)</h4>
                    <p className="text-xs opacity-75">कृपया सर्च या सक्रिय फ़िल्टर को बदलकर देखें।</p>
                    <button
                        type="button"
                        onClick={() => {
                            clearSearch();
                            setStatusFilter('ALL');
                            setRoleFilter('ALL');
                            setCabinFilter('ALL');
                            setManagerFilter('ALL');
                        }}
                        className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-black text-xs uppercase cursor-pointer"
                    >
                        सभी फ़िल्टर रीसेट करें
                    </button>
                </div>
            ) : cardStyleMode === 'EXECUTIVE_TABLE' ? (
                /* EXECUTIVE ROSTER TABLE VIEW */
                <div className={`rounded-2xl border overflow-hidden shadow-lg ${
                    isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
                }`}>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className={`border-b text-[10px] font-black uppercase tracking-wider ${
                                    isDark ? 'bg-slate-950 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                                }`}>
                                    <th className="p-3">Member &amp; Contact</th>
                                    <th className="p-3">Role / Status</th>
                                    <th className="p-3">Seat &amp; Cabin</th>
                                    <th className="p-3">Plan Dates</th>
                                    <th className="p-3 text-right">Fee / Due</th>
                                    <th className="p-3">Manager</th>
                                    <th className="p-3 text-right">Quick Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                                {directoryBatch.visibleItems.map((u, idx) => {
                                    const { latest, seat, approverName, activityTag, activityRelativeLabel } = getMemberMeta(u);
                                    const memStatus = getMemberMembershipStatus(u, latest);
                                    const paidAmt = latest ? getBookingPaidAmount(latest) : 0;
                                    const dueAmt = latest ? getBookingDueAmount(latest) : 0;
                                    return (
                                        <tr key={`exec-row-${u.id}-${idx}`} className={isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'}>
                                            <td className="p-3 min-w-[200px]">
                                                <div className="flex items-center gap-2.5">
                                                    <div
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            openStudentPhotoLightbox({
                                                                photoUrl: u.photoUrl || '',
                                                                studentName: u.name,
                                                                studentPhone: u.phone,
                                                                user: u,
                                                                status: memStatus.key,
                                                                expiryDate: latest?.endDate || u.expiryDate,
                                                                seatNumber: seat?.seatNumber || u.assignedSeat,
                                                                cabinId: seat?.cabinId || u.cabinId
                                                            });
                                                        }}
                                                        className="w-10 h-10 rounded-xl overflow-hidden border border-amber-500/40 bg-slate-800 shrink-0 cursor-pointer"
                                                    >
                                                        <DirectoryPhotoThumbnail
                                                            photoUrl={u.photoUrl}
                                                            name={u.name}
                                                            theme={theme}
                                                            className="w-full h-full text-sm text-white"
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="font-bold text-xs truncate max-w-[150px]">{u.name}</span>
                                                            {activityTag && (
                                                                <span className={`text-[9.5px] font-bold shrink-0 ${
                                                                    activityTag === 'NEW'
                                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                                        : 'text-sky-600 dark:text-sky-400'
                                                                }`}>
                                                                    {activityTag === 'NEW' ? 'New' : 'Renewed'} · {activityRelativeLabel}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[10.5px] font-mono opacity-70">{u.phone || u.username}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                <div className="flex flex-col gap-1 items-start">
                                                    <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border ${memStatus.badgeClass}`}>
                                                        {memStatus.label} {memStatus.sublabel ? `(${memStatus.sublabel})` : ''}
                                                    </span>
                                                    <span className="text-[9px] font-bold opacity-65 uppercase">{u.role}</span>
                                                </div>
                                            </td>
                                            <td className="p-3 whitespace-nowrap tabular-nums">
                                                {seat ? (
                                                    <span className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-500 border border-amber-500/30 font-black text-[10px]">
                                                        #{seat.seatNumber} {seat.cabinId ? `• ${seat.cabinId}` : ''}
                                                    </span>
                                                ) : (
                                                    <span className="text-[10px] opacity-55">Unassigned</span>
                                                )}
                                            </td>
                                            <td className="p-3 whitespace-nowrap font-mono text-[10.5px] tabular-nums">
                                                <div>{latest?.startDate ? toISTDateStr(latest.startDate) : (u.joinedDate ? toISTDateStr(u.joinedDate) : '-')}</div>
                                                <div className="font-bold text-amber-500">
                                                    → {latest?.endDate ? toISTDateStr(latest.endDate) : (u.expiryDate ? toISTDateStr(u.expiryDate) : 'No Plan')}
                                                </div>
                                            </td>
                                            <td className="p-3 text-right whitespace-nowrap font-mono tabular-nums">
                                                {latest ? (
                                                    <div>
                                                        <div className="font-black text-emerald-500">₹{paidAmt.toLocaleString()}</div>
                                                        {dueAmt > 0 && (
                                                            <div className="text-[10px] font-black text-rose-500">Due: ₹{dueAmt.toLocaleString()}</div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="opacity-50">—</span>
                                                )}
                                            </td>
                                            <td className="p-3 whitespace-nowrap text-[10.5px] font-bold opacity-80 max-w-[130px] truncate">
                                                {approverName}
                                            </td>
                                            <td className="p-3 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewUser(u)}
                                                        className="p-2 rounded-lg bg-slate-500/15 hover:bg-indigo-600 text-indigo-400 hover:text-white cursor-pointer"
                                                        title="View Member Dossier"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleWhatsAppDispatch(u)}
                                                        className="p-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-500 hover:text-white cursor-pointer"
                                                        title="WhatsApp Dispatch"
                                                    >
                                                        <MessageCircle className="w-3.5 h-3.5" />
                                                    </button>
                                                    {onOpenActivation && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onOpenActivation(u)}
                                                            className="p-2 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-500 hover:text-slate-950 cursor-pointer"
                                                            title="Activate / Renew"
                                                        >
                                                            <Zap className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenReceiptModal(u)}
                                                        className="p-2 rounded-lg bg-indigo-500/15 hover:bg-indigo-600 text-indigo-400 hover:text-white cursor-pointer"
                                                        title="Open Receipt"
                                                    >
                                                        <FileText className="w-3.5 h-3.5" />
                                                    </button>
                                                    {onOpenMembershipEditor && !(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onOpenMembershipEditor(u)}
                                                            className="p-2 rounded-lg bg-violet-500/15 hover:bg-violet-600 text-violet-500 hover:text-white cursor-pointer"
                                                            title="Membership Editor"
                                                        >
                                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onEdit(u)}
                                                            className="p-2 rounded-lg bg-slate-500/15 hover:bg-slate-600 hover:text-white cursor-pointer"
                                                            title="Edit Member"
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    {canDeleteMember(u) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => initiateDeleteMember(u)}
                                                            className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-600 text-rose-500 hover:text-white cursor-pointer"
                                                            title="Delete Member"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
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
            ) : (
            <div className={
                cardStyleMode === 'PHOTO_GALLERY'
                    ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5'
                    : cardStyleMode === 'SPLIT_ID_PASS'
                        ? 'grid grid-cols-1 lg:grid-cols-2 gap-4'
                        : cardStyleMode === 'COMPACT'
                            ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3'
                            : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
            }>
                {directoryBatch.visibleItems.map((u, idx) => {
                    const {
                        latest,
                        seat,
                        approverName,
                        isMembershipCurrentlyActive,
                        activeMembershipType,
                        activityTag,
                        activityRelativeLabel
                    } = getMemberMeta(u);
                    const isProfessional = viewMode === 'PROFESSIONAL';
                    const memStatus = getMemberMembershipStatus(u, latest);

                    const openZoomPhoto = (e: React.MouseEvent) => {
                        e.stopPropagation();
                        openStudentPhotoLightbox({
                            photoUrl: u.photoUrl || '',
                            studentName: u.name,
                            studentPhone: u.phone,
                            user: u,
                            status: memStatus.key,
                            expiryDate: latest?.endDate || u.expiryDate,
                            shiftName: u.shift,
                            timeSlot: u.timeSlot,
                            seatNumber: seat?.seatNumber || u.assignedSeat,
                            cabinId: seat?.cabinId || u.cabinId
                        });
                    };

                    // STYLE 0 (DEFAULT): CLEAN COMPACT 1-TAP ACTION CARD
                    if (cardStyleMode === 'COMPACT') {
                        const dueAmt = latest ? getBookingDueAmount(latest) : 0;
                        const paidAmt = latest ? getBookingPaidAmount(latest) : 0;
                        const expiryStr = toISTDateStr(latest?.endDate || u.expiryDate);
                        const canEditMember = !(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN);
                        const priorityBorder =
                            activityTag === 'NEW'
                                ? isDark
                                    ? 'border-emerald-500/40'
                                    : 'border-emerald-300'
                                : activityTag === 'RENEWED'
                                    ? isDark
                                        ? 'border-sky-500/40'
                                        : 'border-sky-300'
                                    : '';

                        return (
                            <div
                                key={`compact-card-${u.id}-${idx}`}
                                className={`rounded-2xl border p-3 sm:p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${surfaceCardClass} ${priorityBorder}`}
                            >
                                {/* Top Member Identity Row */}
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className="relative shrink-0">
                                        <div
                                            onClick={openZoomPhoto}
                                            title="Tap to view photo"
                                            className={`w-12 h-12 rounded-xl overflow-hidden border cursor-pointer flex items-center justify-center ${
                                                isDark ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-slate-100 text-slate-700'
                                            }`}
                                        >
                                            <DirectoryPhotoThumbnail
                                                photoUrl={u.photoUrl}
                                                name={u.name}
                                                theme={theme}
                                                className="w-full h-full text-base"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setPhotoUploadTargetUser(u);
                                            }}
                                            title="Update photo"
                                            className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-md border flex items-center justify-center cursor-pointer ${
                                                isDark
                                                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                                                    : 'bg-white border-slate-300 text-slate-600 hover:text-teal-700 shadow-xs'
                                            }`}
                                        >
                                            <CameraIcon className="w-2.5 h-2.5" />
                                        </button>
                                    </div>

                                    <div className="min-w-0 flex-1 space-y-1">
                                        {/* Name + Priority Cue + Status */}
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <button
                                                    type="button"
                                                    onClick={() => setPreviewUser(u)}
                                                    className="font-display text-sm font-bold leading-tight truncate block max-w-full text-left hover:underline cursor-pointer"
                                                >
                                                    {u.name || 'Unnamed Member'}
                                                </button>
                                                {activityTag && (
                                                    <div className={`text-[10.5px] font-bold leading-tight mt-0.5 flex items-center gap-1 ${
                                                        activityTag === 'NEW'
                                                            ? 'text-emerald-600 dark:text-emerald-400'
                                                            : 'text-sky-600 dark:text-sky-400'
                                                    }`}>
                                                        <Sparkles className="w-3 h-3 shrink-0" />
                                                        <span>
                                                            {activityTag === 'NEW' ? 'New Admission' : 'Renewed'} · {activityRelativeLabel}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>

                                            <span className={`text-[10.5px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1 ${memStatus.textClass}`}>
                                                <span className={`w-1.5 h-1.5 rounded-full ${memStatus.dotClass}`} />
                                                <span>
                                                    {memStatus.label === 'ACTIVE'
                                                        ? 'Active'
                                                        : memStatus.label === 'EXPIRING'
                                                            ? 'Expiring'
                                                            : memStatus.label === 'OVERDUE'
                                                                ? 'Overdue'
                                                                : 'Inactive'}
                                                    {memStatus.sublabel ? ` · ${memStatus.sublabel}` : ''}
                                                </span>
                                            </span>
                                        </div>

                                        {/* Clean Unboxed Metadata Line */}
                                        <div className={`text-xs font-mono tabular-nums flex items-center flex-wrap gap-x-1.5 gap-y-0.5 ${mutedText}`}>
                                            {u.phone && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyText(u.phone, u.id)}
                                                    className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                                                    title="Copy phone number"
                                                >
                                                    <span>{u.phone}</span>
                                                    {copiedPhoneId === u.id ? (
                                                        <Check className="w-3 h-3 text-emerald-500" />
                                                    ) : (
                                                        <Copy className="w-2.5 h-2.5 opacity-60" />
                                                    )}
                                                </button>
                                            )}
                                            <span>·</span>
                                            <span className="font-semibold text-current">
                                                {seat ? `Seat #${seat.seatNumber}` : 'No seat'}
                                            </span>
                                            {dueAmt > 0 && (
                                                <>
                                                    <span>·</span>
                                                    <span className="font-bold text-rose-500">
                                                        Due ₹{dueAmt.toLocaleString()}
                                                    </span>
                                                </>
                                            )}
                                        </div>

                                        {/* Secondary Line: Expiry + Detailed Info when enabled */}
                                        {(expiryStr || isProfessional) && (
                                            <div className={`text-[11px] truncate ${mutedText}`}>
                                                {expiryStr ? `Valid till ${expiryStr}` : 'No active plan'}
                                                {activeMembershipType ? ` · ${activeMembershipType === 'PERMANENT' ? 'Permanent' : 'Temp'}` : ''}
                                                {isProfessional && paidAmt > 0 ? ` · Paid ₹${paidAmt.toLocaleString()}` : ''}
                                                {isProfessional && approverName ? ` · ${approverName}` : ''}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Immediate 1-Tap Action Strip */}
                                <div className={`pt-2 border-t flex items-center gap-1.5 ${isDark ? 'border-slate-800/90' : 'border-slate-100'}`}>
                                    {u.phone && (
                                        <a
                                            href={`tel:${u.phone}`}
                                            className={`min-h-[38px] min-w-[38px] px-2.5 rounded-xl border flex items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                                                isDark
                                                    ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                            }`}
                                            title={`Call ${u.name}`}
                                        >
                                            <Phone className="w-3.5 h-3.5" />
                                            <span className="hidden xs:inline">Call</span>
                                        </a>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => handleWhatsAppDispatch(u)}
                                        className={`min-h-[38px] min-w-[38px] px-2.5 rounded-xl border flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                                            isDark
                                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-600 hover:text-white'
                                                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                                        }`}
                                        title="Send WhatsApp"
                                    >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                        <span className="hidden xs:inline">WA</span>
                                    </button>

                                    {onOpenActivation && (
                                        <button
                                            type="button"
                                            onClick={() => onOpenActivation(u)}
                                            className={`flex-1 min-h-[38px] px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                                isRoyal
                                                    ? 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#FFE885] hover:bg-[#D4AF37] hover:text-slate-950'
                                                    : isLuxury
                                                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-400 hover:text-slate-950'
                                                        : isDark
                                                            ? 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300 hover:bg-cyan-400 hover:text-slate-950'
                                                            : 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-600 hover:text-white'
                                            }`}
                                            title="Renew or Activate Membership"
                                        >
                                            <Zap className="w-3.5 h-3.5 shrink-0" />
                                            <span>{isMembershipCurrentlyActive ? 'Renew' : 'Activate'}</span>
                                        </button>
                                    )}

                                    {canEditMember && (
                                        <button
                                            type="button"
                                            onClick={() => onEdit(u)}
                                            className={`min-h-[38px] w-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${inactiveFilterBtn}`}
                                            title="Edit Member"
                                        >
                                            <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => setPreviewUser(u)}
                                        className={`min-h-[38px] w-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${inactiveFilterBtn}`}
                                        title="View Full Profile & Ledger"
                                    >
                                        <Eye className="w-3.5 h-3.5" />
                                    </button>

                                    {latest && (
                                        <button
                                            type="button"
                                            onClick={() => handleOpenReceiptModal(u)}
                                            className={`min-h-[38px] w-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${inactiveFilterBtn}`}
                                            title="View Receipt"
                                        >
                                            <FileText className="w-3.5 h-3.5" />
                                        </button>
                                    )}

                                    {canDeleteMember(u) && (
                                        <button
                                            type="button"
                                            onClick={() => initiateDeleteMember(u)}
                                            className={`min-h-[38px] w-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                                isDark
                                                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400 hover:bg-rose-600 hover:text-white'
                                                    : 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-600 hover:text-white'
                                            }`}
                                            title="Delete Member"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    }

                    // STYLE 4: PHOTO GALLERY WALL (Mega Portrait Grid)
                    if (cardStyleMode === 'PHOTO_GALLERY') {
                        return (
                            <Card
                                key={`${u.id}-${idx}`}
                                theme={theme}
                                className={`p-0 overflow-hidden border-2 group transition-all shadow-lg flex flex-col justify-between rounded-2xl ${
                                    isDark ? 'hover:border-brand-400/70 bg-slate-900 border-slate-800' : 'hover:border-brand-500/70 bg-white border-slate-200'
                                }`}
                            >
                                <div
                                    onClick={openZoomPhoto}
                                    className="relative w-full aspect-[3/4] bg-slate-950 overflow-hidden cursor-pointer group/galphoto"
                                    title="बड़ा फोटो और पूरी जानकारी देखने के लिए क्लिक करें"
                                >
                                    <DirectoryPhotoThumbnail
                                        photoUrl={u.photoUrl}
                                        name={u.name}
                                        theme={theme}
                                        className="w-full h-full text-4xl sm:text-5xl text-white/80 bg-gradient-to-br from-indigo-900 via-slate-900 to-brand-900 group-hover/galphoto:scale-105 transition-transform duration-300"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent pointer-events-none" />

                                    {/* Top Badges */}
                                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1">
                                        {seat ? (
                                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/90 text-slate-950 font-black text-[9px] uppercase shadow-md backdrop-blur-xs">
                                                🪑 #{seat.seatNumber} {seat.cabinId ? `(${seat.cabinId})` : ''}
                                            </span>
                                        ) : (
                                            <span className="px-2 py-0.5 rounded-lg bg-black/60 text-white/80 font-bold text-[8.5px] uppercase backdrop-blur-xs">
                                                No Seat
                                            </span>
                                        )}
                                        <span className={`px-2 py-0.5 rounded-lg text-[8.5px] uppercase font-black border backdrop-blur-md ${memStatus.badgeClass}`}>
                                            {memStatus.label}
                                        </span>
                                    </div>

                                    {/* Quick Camera Upload Button on Top Right below status */}
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setPhotoUploadTargetUser(u);
                                        }}
                                        title="छात्र की फोटो बदलें / अपलोड करें"
                                        className="absolute top-10 right-2.5 p-1.5 rounded-xl bg-black/65 hover:bg-brand-600 text-white border border-white/20 shadow-md transition-all cursor-pointer z-10"
                                    >
                                        <CameraIcon className="w-3.5 h-3.5" />
                                    </button>

                                    {/* Bottom Overlay Info */}
                                    <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white space-y-1">
                                        {isMembershipCurrentlyActive && activeMembershipType && (
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[8px] font-black uppercase ${
                                                activeMembershipType === 'PERMANENT'
                                                    ? 'bg-indigo-600/90 text-white'
                                                    : 'bg-cyan-500/90 text-slate-950'
                                            }`}>
                                                {activeMembershipType === 'PERMANENT' ? '👑 Permanent Active' : '⏱️ Temporary Active'}
                                            </span>
                                        )}
                                        <h4 className="font-black text-xs sm:text-sm uppercase tracking-tight truncate drop-shadow">
                                            {u.name}
                                        </h4>
                                        <div className="flex items-center justify-between text-[9.5px] text-white/85 font-mono font-bold">
                                            <span>📞 {u.phone}</span>
                                            <span>PIN: {u.pin || '••••'}</span>
                                        </div>
                                        {latest?.endDate && (
                                            <p className="text-[8.5px] font-bold text-amber-300 truncate">
                                                📅 Exp: {new Date(latest.endDate).toLocaleDateString()}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Compact Action Bar */}
                                <div className={`p-2 flex items-center justify-between gap-1 border-t ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                                    <button
                                        onClick={() => setPreviewUser(u)}
                                        className={`flex-1 py-1.5 rounded-lg text-[8.5px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer ${
                                            isDark ? 'bg-slate-800 text-white hover:bg-slate-700' : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-100'
                                        }`}
                                        title="View Dossier"
                                    >
                                        <Eye className="w-3 h-3 text-brand-500" /> View
                                    </button>
                                    <button
                                        onClick={() => handleWhatsAppDispatch(u)}
                                        className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                                        title="WhatsApp Dispatch"
                                    >
                                        <MessageCircle className="w-3 h-3" />
                                    </button>
                                    {onOpenActivation && (
                                        <button
                                            onClick={() => onOpenActivation(u)}
                                            className="p-1.5 rounded-lg bg-amber-500/20 text-amber-500 border border-amber-500/30 hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                                            title="Activate / Renew"
                                        >
                                            <Zap className="w-3 h-3" />
                                        </button>
                                    )}
                                    {onOpenMembershipEditor && !(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                        <button
                                            onClick={() => onOpenMembershipEditor(u)}
                                            className="p-1.5 rounded-lg bg-violet-500/20 text-violet-500 border border-violet-500/30 hover:bg-violet-600 hover:text-white cursor-pointer"
                                            title="Membership Editor"
                                        >
                                            <SlidersHorizontal className="w-3 h-3" />
                                        </button>
                                    )}
                                    {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                        <button
                                            onClick={() => onEdit(u)}
                                            className={`p-1.5 rounded-lg border cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'}`}
                                            title="Edit Member"
                                        >
                                            <Edit3 className="w-3 h-3" />
                                        </button>
                                    )}
                                    {canDeleteMember(u) && (
                                        <button
                                            onClick={() => initiateDeleteMember(u)}
                                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-500 border border-rose-500/30 hover:bg-rose-600 hover:text-white cursor-pointer"
                                            title="Delete Member"
                                        >
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    )}
                                </div>
                            </Card>
                        );
                    }

                    // STYLE 2: BIG PORTRAIT SHOWCASE CARD (Large Top Portrait Photo + Full Details)
                    if (cardStyleMode === 'BIG_PORTRAIT') {
                        return (
                            <Card
                                key={`${u.id}-${idx}`}
                                theme={theme}
                                className={`p-0 overflow-hidden border-2 group transition-all shadow-lg flex flex-col justify-between rounded-2xl ${
                                    isDark
                                        ? 'hover:border-brand-400/60 bg-slate-900/95 border-slate-800'
                                        : 'hover:border-brand-500/60 bg-white border-slate-200 text-slate-900'
                                }`}
                            >
                                {/* Top Hero Portrait Banner */}
                                <div className={`relative p-4 flex flex-col items-center text-center border-b ${
                                    isDark ? 'bg-gradient-to-b from-indigo-950/60 via-slate-900 to-slate-900 border-slate-800' : 'bg-gradient-to-b from-indigo-50/80 via-white to-slate-50 border-slate-200'
                                }`}>
                                    {/* Top Row Badges */}
                                    <div className="w-full flex items-center justify-between gap-2 mb-3">
                                        {isMembershipCurrentlyActive && activeMembershipType ? (
                                            <span className={`px-2.5 py-0.5 rounded-lg text-[8.5px] font-black uppercase tracking-wider border shadow-xs ${
                                                activeMembershipType === 'PERMANENT'
                                                    ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40'
                                                    : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40'
                                            }`}>
                                                {activeMembershipType === 'PERMANENT' ? '👑 Permanent Active' : '⏱️ Temporary Active'}
                                            </span>
                                        ) : (
                                            <span className="text-[8.5px] font-mono font-bold opacity-60 uppercase">
                                                ID: {u.phone}
                                            </span>
                                        )}

                                        <span className={`px-2.5 py-0.5 rounded-lg text-[9px] uppercase font-black tracking-wider border flex items-center gap-1.5 shadow-xs ${memStatus.badgeClass}`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${memStatus.dotClass}`} />
                                            <span>{memStatus.label}</span>
                                            {memStatus.sublabel && <span className="text-[8px] font-mono">({memStatus.sublabel})</span>}
                                        </span>
                                    </div>

                                    {/* Large Passport Portrait Frame */}
                                    <div className="relative group/bigphoto">
                                        <div
                                            onClick={openZoomPhoto}
                                            title="बड़ा फोटो देखने के लिए क्लिक करें (Click to Zoom)"
                                            className={`w-28 h-36 sm:w-32 sm:h-40 rounded-2xl overflow-hidden border-2 shadow-xl cursor-pointer transition-transform group-hover/bigphoto:scale-[1.03] flex items-center justify-center text-3xl font-black ${
                                                isDark ? 'bg-slate-800 border-indigo-400/50 text-brand-300' : 'bg-indigo-50 border-indigo-300 text-indigo-700'
                                            }`}
                                        >
                                            <DirectoryPhotoThumbnail
                                                photoUrl={u.photoUrl}
                                                name={u.name}
                                                theme={theme}
                                                className="w-full h-full"
                                            />
                                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/bigphoto:opacity-100 transition-opacity flex items-center justify-center">
                                                <span className="px-2.5 py-1 rounded-lg bg-black/75 text-white text-[9px] font-black uppercase flex items-center gap-1">
                                                    <ZoomIn className="w-3.5 h-3.5 text-amber-300" /> Zoom
                                                </span>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setPhotoUploadTargetUser(u);
                                            }}
                                            title="फोटो अपलोड या अपडेट करें"
                                            className="absolute -bottom-2 -right-2 p-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white shadow-lg border-2 border-white dark:border-slate-900 cursor-pointer transition-transform hover:scale-110"
                                        >
                                            <CameraIcon className="w-3.5 h-3.5" />
                                        </button>
                                    </div>

                                    <h4 className={`mt-3 font-black text-sm sm:text-base uppercase tracking-tight truncate max-w-full ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                        {u.name}
                                    </h4>
                                    <div className="flex items-center justify-center gap-2 mt-1 flex-wrap">
                                        <span className={`text-[10px] font-mono font-bold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                                            📞 {u.phone}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleCopyText(u.phone, u.id)}
                                            className="p-1 rounded hover:bg-slate-500/20 text-slate-400 hover:text-brand-400 cursor-pointer"
                                            title="Copy Phone Number"
                                        >
                                            {copiedPhoneId === u.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                        </button>
                                        {u.parentIdname && (
                                            <span className="text-[9px] font-black uppercase text-amber-500">
                                                • Ref: {u.parentIdname}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Details & Actions */}
                                <div className="p-3.5 space-y-3">
                                    <div className={`p-3 rounded-xl border grid grid-cols-2 gap-2.5 text-left ${
                                        isDark ? 'bg-slate-800/60 border-slate-700/70 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
                                    }`}>
                                        <div>
                                            <p className="text-[7.5px] font-black uppercase tracking-wider opacity-60">आवंटित सीट (Seat)</p>
                                            <p className="text-[10.5px] font-black uppercase truncate mt-0.5 text-amber-500">
                                                {seat ? `🪑 Seat #${seat.seatNumber} (${seat.cabinId || 'Main'})` : 'UNASSIGNED'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-[7.5px] font-black uppercase tracking-wider opacity-60">समाप्ति तिथि (Expiry)</p>
                                            <p className="text-[10.5px] font-black uppercase truncate mt-0.5">
                                                {latest?.endDate ? new Date(latest.endDate).toLocaleDateString() : 'NO ACTIVE PLAN'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-[7.5px] font-black uppercase tracking-wider opacity-60">Access PIN</p>
                                            <p className="text-[10.5px] font-mono font-black tracking-widest mt-0.5">{u.pin || '••••'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[7.5px] font-black uppercase tracking-wider opacity-60">प्रबंधक (Manager)</p>
                                            <p className="text-[10px] font-bold truncate mt-0.5">{approverName}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 w-full">
                                        <button
                                            onClick={() => setPreviewUser(u)}
                                            className={`flex-1 flex items-center justify-center gap-1 py-2 px-2 rounded-xl border text-[9.5px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                isDark ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100 shadow-xs'
                                            }`}
                                        >
                                            <Eye className="w-3.5 h-3.5 text-brand-500" />
                                            <span>View</span>
                                        </button>
                                        <button
                                            onClick={() => handleWhatsAppDispatch(u)}
                                            className="flex-1 flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[9.5px] uppercase tracking-wider transition-all cursor-pointer shadow-xs"
                                        >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                            <span>WhatsApp</span>
                                        </button>
                                        {onOpenActivation && (
                                            <button
                                                onClick={() => onOpenActivation(u)}
                                                className={`p-2 rounded-xl border transition-all cursor-pointer ${
                                                    isDark ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30' : 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200'
                                                }`}
                                                title="Activate or Renew Membership"
                                            >
                                                <Zap className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleOpenReceiptModal(u)}
                                            className={`p-2 rounded-xl border transition-all cursor-pointer ${
                                                isDark ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/30' : 'bg-indigo-100 border-indigo-300 text-indigo-900 hover:bg-indigo-200'
                                            }`}
                                            title="Receipt"
                                        >
                                            <FileText className="w-3.5 h-3.5" />
                                        </button>
                                        {onOpenMembershipEditor && !(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                            <button
                                                onClick={() => onOpenMembershipEditor(u)}
                                                className={`p-2 rounded-xl border transition-all cursor-pointer ${
                                                    isDark ? 'bg-violet-500/20 border-violet-500/40 text-violet-300 hover:bg-violet-500/30' : 'bg-violet-100 border-violet-300 text-violet-900 hover:bg-violet-200'
                                                }`}
                                                title="Membership Editor"
                                            >
                                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                            <button
                                                onClick={() => onEdit(u)}
                                                className={`p-2 rounded-xl border transition-all cursor-pointer ${
                                                    isDark ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                                                }`}
                                                title="Edit Member"
                                            >
                                                <Edit3 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {canDeleteMember(u) && (
                                            <button
                                                onClick={() => initiateDeleteMember(u)}
                                                className={`p-2 rounded-xl border transition-all cursor-pointer ${
                                                    isDark ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30' : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                                }`}
                                                title="Delete Member"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    }

                    // STYLE 3: SPLIT ID PASS (Horizontal VIP Card with Large Left Photo Panel)
                    if (cardStyleMode === 'SPLIT_ID_PASS') {
                        return (
                            <Card
                                key={`${u.id}-${idx}`}
                                theme={theme}
                                className={`p-0 overflow-hidden border-2 group transition-all shadow-md flex flex-row rounded-2xl ${
                                    isDark ? 'hover:border-brand-400/60 bg-slate-900 border-slate-800' : 'hover:border-brand-500/60 bg-white border-slate-200 text-slate-900'
                                }`}
                            >
                                {/* Left Large Passport Photo Panel */}
                                <div
                                    onClick={openZoomPhoto}
                                    title="बड़ा फोटो देखने के लिए क्लिक करें"
                                    className="relative w-28 sm:w-36 shrink-0 bg-slate-950 overflow-hidden cursor-pointer group/splitphoto flex items-center justify-center border-r border-slate-200 dark:border-slate-800"
                                >
                                    <DirectoryPhotoThumbnail
                                        photoUrl={u.photoUrl}
                                        name={u.name}
                                        theme={theme}
                                        className="w-full h-full min-h-[155px] text-3xl font-black text-white bg-gradient-to-br from-indigo-900 to-slate-900 group-hover/splitphoto:scale-105 transition-transform"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setPhotoUploadTargetUser(u);
                                        }}
                                        title="फोटो बदलें / अपलोड करें"
                                        className="absolute top-2 left-2 p-1.5 rounded-lg bg-black/65 hover:bg-brand-600 text-white border border-white/20 shadow-md cursor-pointer z-10"
                                    >
                                        <CameraIcon className="w-3 h-3" />
                                    </button>
                                    <span className="absolute bottom-2 left-2 right-2 text-center text-[8.5px] font-mono font-black text-amber-300 bg-black/60 py-0.5 rounded backdrop-blur-xs">
                                        PIN: {u.pin || '••••'}
                                    </span>
                                </div>

                                {/* Right Details Panel */}
                                <div className="flex-1 p-3.5 flex flex-col justify-between min-w-0">
                                    <div>
                                        <div className="flex items-start justify-between gap-2 mb-1.5">
                                            <div className="min-w-0">
                                                <h4 className={`font-black text-sm sm:text-base truncate uppercase ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                                    {u.name}
                                                </h4>
                                                <p className={`text-[10px] font-mono font-bold truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                                    📞 {u.phone} {u.parentIdname ? `• Ref: ${u.parentIdname}` : ''}
                                                </p>
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-lg text-[8.5px] uppercase font-black border shrink-0 flex items-center gap-1 ${memStatus.badgeClass}`}>
                                                <span className={`w-1.5 h-1.5 rounded-full ${memStatus.dotClass}`} />
                                                <span>{memStatus.label}</span>
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 my-2">
                                            {seat ? (
                                                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-500 border border-amber-500/30 text-[9px] font-black uppercase">
                                                    🪑 Seat #{seat.seatNumber} {seat.cabinId ? `(${seat.cabinId})` : ''}
                                                </span>
                                            ) : (
                                                <span className="px-2 py-0.5 rounded-md bg-slate-500/10 text-slate-400 text-[9px] font-bold uppercase">
                                                    No Seat
                                                </span>
                                            )}
                                            {isMembershipCurrentlyActive && activeMembershipType && (
                                                <span className={`px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase border ${
                                                    activeMembershipType === 'PERMANENT'
                                                        ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                                                        : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                                                }`}>
                                                    {activeMembershipType === 'PERMANENT' ? '👑 Permanent' : '⏱️ Temporary'}
                                                </span>
                                            )}
                                            {latest?.endDate && (
                                                <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 text-[9px] font-mono font-bold">
                                                    📅 {new Date(latest.endDate).toLocaleDateString()}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className={`flex items-center gap-1.5 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                                        <button
                                            onClick={() => setPreviewUser(u)}
                                            className={`flex-1 py-1.5 px-2 rounded-xl border text-[9px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer ${
                                                isDark ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700' : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                                            }`}
                                        >
                                            <Eye className="w-3 h-3 text-brand-500" /> View
                                        </button>
                                        <button
                                            onClick={() => handleWhatsAppDispatch(u)}
                                            className="flex-1 py-1.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer"
                                        >
                                            <MessageCircle className="w-3 h-3" /> WA
                                        </button>
                                        {onOpenActivation && (
                                            <button
                                                onClick={() => onOpenActivation(u)}
                                                className="p-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                                                title="Activate / Renew"
                                            >
                                                <Zap className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleOpenReceiptModal(u)}
                                            className="p-1.5 rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-400 hover:bg-indigo-500 hover:text-white cursor-pointer"
                                            title="Receipt"
                                        >
                                            <FileText className="w-3.5 h-3.5" />
                                        </button>
                                        {onOpenMembershipEditor && !(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                            <button
                                                onClick={() => onOpenMembershipEditor(u)}
                                                className="p-1.5 rounded-xl bg-violet-500/20 border border-violet-500/40 text-violet-400 hover:bg-violet-600 hover:text-white cursor-pointer"
                                                title="Membership Editor"
                                            >
                                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                            <button
                                                onClick={() => onEdit(u)}
                                                className={`p-1.5 rounded-xl border cursor-pointer ${isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'}`}
                                                title="Edit"
                                            >
                                                <Edit3 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {canDeleteMember(u) && (
                                            <button
                                                onClick={() => initiateDeleteMember(u)}
                                                className="p-1.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400 hover:bg-rose-600 hover:text-white cursor-pointer"
                                                title="Delete"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    }

                    // STYLE 1 (DEFAULT): UPGRADED STANDARD CARD WITH LARGER PASSPORT PHOTO (w-16 h-20)
                    return (
                        <Card 
                            key={`${u.id}-${idx}`} 
                            theme={theme} 
                            className={`p-3.5 border-2 group transition-all shadow-md flex flex-col justify-between ${
                                isDark 
                                    ? 'hover:border-brand-400/60' 
                                    : 'hover:border-brand-500/60 bg-white border-slate-200/90 text-slate-900'
                            }`}
                        >
                            <div className="flex items-start gap-3.5 mb-3">
                                <div className="relative group/stdphoto shrink-0">
                                    <div 
                                        onClick={openZoomPhoto}
                                        title="बड़ा फोटो देखने के लिए क्लिक करें (Click to view full photo and details)"
                                        className={`w-16 h-20 rounded-2xl overflow-hidden flex items-center justify-center font-black text-lg border-2 shrink-0 cursor-pointer hover:scale-105 hover:border-indigo-400 transition-all shadow-md ${
                                        isDark 
                                            ? 'bg-slate-800 text-brand-300 border-slate-700' 
                                            : isProfessional 
                                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
                                                : 'bg-brand-50 text-brand-700 border-brand-200'
                                    }`}>
                                        <DirectoryPhotoThumbnail
                                            photoUrl={u.photoUrl}
                                            name={u.name}
                                            theme={theme}
                                            className="w-full h-full"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setPhotoUploadTargetUser(u);
                                        }}
                                        title="छात्र की फोटो बदलें / अपलोड करें"
                                        className="absolute -bottom-1.5 -right-1.5 p-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white shadow-md border border-white dark:border-slate-900 cursor-pointer transition-transform hover:scale-110"
                                    >
                                        <CameraIcon className="w-3 h-3" />
                                    </button>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-1.5">
                                        <h4 className={`font-black text-xs sm:text-sm truncate uppercase ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                            {u.name}
                                        </h4>
                                        {u.role !== Role.USER ? (
                                            <span 
                                                className={`px-2 py-0.5 rounded-lg text-[9px] uppercase font-black tracking-wider border flex items-center gap-1 shrink-0 shadow-xs ${
                                                    u.role === Role.MASTER 
                                                        ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' 
                                                        : u.role === Role.OWNER 
                                                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' 
                                                        : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                                }`}
                                                title={`Staff Role: ${u.role}`}
                                            >
                                                <ShieldCheck className="w-3 h-3" />
                                                <span>{u.role === Role.ADMIN ? 'ADMIN' : u.role}</span>
                                            </span>
                                        ) : (
                                            <span 
                                                className={`px-2 py-0.5 rounded-lg text-[8.5px] sm:text-[9.5px] uppercase font-black tracking-wider border flex items-center gap-1 shrink-0 shadow-xs ${memStatus.badgeClass}`}
                                                title={`Membership: ${memStatus.label}${memStatus.sublabel ? ` (${memStatus.sublabel})` : ''}`}
                                            >
                                                <span className={`w-1.5 h-1.5 rounded-full ${memStatus.dotClass}`} />
                                                <span>{memStatus.label}</span>
                                                {memStatus.sublabel && (
                                                    <span className="text-[7.5px] opacity-80 font-mono font-bold lowercase">
                                                        ({memStatus.sublabel})
                                                    </span>
                                                )}
                                            </span>
                                        )}
                                    </div>
                                    <p className={`text-[9.5px] font-mono font-bold uppercase tracking-wider truncate mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                                        📞 {u.phone}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                        {seat && (
                                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-500 border border-amber-500/30 text-[8.5px] font-black uppercase">
                                                🪑 Seat #{seat.seatNumber} {seat.cabinId ? `(${seat.cabinId})` : ''}
                                            </span>
                                        )}
                                        {isMembershipCurrentlyActive && activeMembershipType && (
                                            <span className={`px-2 py-0.5 rounded-md text-[8px] font-black uppercase border ${
                                                activeMembershipType === 'PERMANENT'
                                                    ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                                                    : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                                            }`}>
                                                {activeMembershipType === 'PERMANENT' ? '👑 Permanent' : '⏱️ Temporary'}
                                            </span>
                                        )}
                                        {u.parentIdname && (
                                            <span className="text-[8px] font-extrabold uppercase text-amber-600 dark:text-amber-400 truncate">
                                                Ref: {u.parentIdname}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* CONDITIONAL CONTENT BASED ON VIEW MODE & ROLE */}
                            <div className={`mb-3.5 p-3 rounded-xl border ${
                                isDark 
                                    ? 'bg-slate-800/60 border-slate-700/70 text-slate-200' 
                                    : 'bg-slate-50 border-slate-200 text-slate-800'
                            }`}>
                                {u.role !== Role.USER ? (
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                System Role
                                            </p>
                                            <div className="flex items-center gap-1.5">
                                                <Shield className="w-3 h-3 text-sky-400 shrink-0" />
                                                <p className="text-[9.5px] font-black uppercase truncate text-sky-500 dark:text-sky-400">
                                                    {u.role === Role.ADMIN ? 'System Admin' : u.role}
                                                </p>
                                            </div>
                                        </div>
                                        <div>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Security PIN
                                            </p>
                                            <div className="flex items-center gap-1.5">
                                                <LockIcon className="w-3 h-3 text-amber-500 shrink-0" />
                                                <p className={`text-[9.5px] font-black font-mono tracking-widest truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                                    {u.pin || '••••'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`col-span-2 pt-2 border-t ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Assigned Cabins
                                            </p>
                                            <p className={`text-[8.5px] font-extrabold uppercase truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                                {Array.isArray(u.assignedCabins) && u.assignedCabins.length > 0 ? u.assignedCabins.join(', ') : 'All Cabins / System Authority'}
                                            </p>
                                        </div>
                                    </div>
                                ) : isProfessional ? (
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Assigned Node
                                            </p>
                                            <div className="flex items-center gap-1.5">
                                                <MapPin className="w-3 h-3 text-indigo-500 shrink-0" />
                                                <p className={`text-[9.5px] font-black uppercase truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                                    {seat?.seatNumber || 'UNASSIGNED'}
                                                </p>
                                            </div>
                                        </div>
                                        <div>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Plan Expiry
                                            </p>
                                            <div className="flex items-center gap-1.5">
                                                <Calendar className="w-3 h-3 text-amber-500 shrink-0" />
                                                <p className={`text-[9.5px] font-black uppercase truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                                    {latest ? new Date(latest.endDate).toLocaleDateString() : 'EXPIRED'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`col-span-2 pt-2 border-t ${isDark ? 'border-slate-700/60' : 'border-slate-200'}`}>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Auth Authority
                                            </p>
                                            <div className="flex items-center gap-1.5">
                                                <Shield className="w-3 h-3 text-emerald-500 shrink-0" />
                                                <p className={`text-[8.5px] font-extrabold uppercase truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                                    {approverName}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-3 gap-2 items-center">
                                        <div>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Access PIN
                                            </p>
                                            <p className={`text-[11px] font-black font-mono tracking-widest ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                                {u.pin || '••••'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Expiry Date
                                            </p>
                                            <p className={`text-[9.5px] font-mono font-bold truncate ${isDark ? 'text-amber-300' : 'text-indigo-700'}`}>
                                                {latest?.endDate ? new Date(latest.endDate).toLocaleDateString() : 'No Plan'}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className={`text-[7px] font-black uppercase tracking-wider mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                Role Level
                                            </p>
                                            <p className="text-[9px] font-black uppercase text-brand-600 dark:text-brand-400">
                                                {u.role}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className={`flex items-center gap-1.5 w-full pt-2 border-t mt-1 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                                <button 
                                    onClick={() => setPreviewUser(u)} 
                                    className={`p-1.5 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                                        isDark 
                                            ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700' 
                                            : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100 shadow-sm'
                                    }`}
                                    title="View Member Dossier"
                                    aria-label="View Member Dossier"
                                >
                                    <Eye className="w-3.5 h-3.5 text-brand-500" />
                                </button>

                                <button 
                                    onClick={() => handleWhatsAppDispatch(u)} 
                                    className="p-1.5 rounded-xl border border-emerald-500/40 bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-all cursor-pointer shadow-sm"
                                    title="Dispatch WA Credentials"
                                    aria-label="Dispatch WA Credentials"
                                >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                </button>

                                {onOpenActivation && (
                                    <button 
                                        onClick={() => onOpenActivation(u)} 
                                        className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                                            isDark 
                                                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30' 
                                                : 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200 shadow-sm'
                                        }`}
                                        title="Active or Renew Membership"
                                    >
                                        <Zap className="w-3.5 h-3.5" />
                                    </button>
                                )}

                                <button 
                                    onClick={() => handleOpenReceiptModal(u)} 
                                    className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                                        isDark 
                                            ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/30' 
                                            : 'bg-indigo-100 border-indigo-300 text-indigo-900 hover:bg-indigo-200 shadow-sm'
                                    }`}
                                    title="Download Latest Receipt"
                                >
                                    <FileText className="w-3.5 h-3.5" />
                                </button>

                                {onOpenMembershipEditor && !(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                    <button 
                                        onClick={() => onOpenMembershipEditor(u)} 
                                        className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                                            isDark 
                                                ? 'bg-violet-500/20 border-violet-500/40 text-violet-300 hover:bg-violet-500/30' 
                                                : 'bg-violet-100 border-violet-300 text-violet-900 hover:bg-violet-200 shadow-sm'
                                        }`}
                                        title="Membership Editor"
                                    >
                                        <SlidersHorizontal className="w-3.5 h-3.5" />
                                    </button>
                                )}

                                {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                    <button 
                                        onClick={() => onEdit(u)} 
                                        className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                                            isDark 
                                                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700' 
                                                : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200 shadow-sm'
                                        }`}
                                        title="Edit Member"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                )}

                                {canDeleteMember(u) && (
                                    <button 
                                        onClick={() => initiateDeleteMember(u)} 
                                        className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                                            isDark 
                                                ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30' 
                                                : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 shadow-sm'
                                        }`}
                                        title="Delete Member & All Data (स्थायी रूप से हटाएं)"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </Card>
                    );
                })}
            </div>
            )}

            <LoadNextBatchBar
                shownCount={directoryBatch.shownCount}
                totalCount={directoryBatch.totalCount}
                remainingCount={directoryBatch.remainingCount}
                nextBatchSize={directoryBatch.nextBatchSize}
                hasMore={directoryBatch.hasMore}
                isSearchBypassActive={directoryBatch.isSearchBypassActive}
                canCollapse={directoryBatch.canCollapse}
                batchSize={directoryBatch.batchSize}
                itemLabel="members"
                theme={theme}
                isDark={isDark}
                onLoadNext={directoryBatch.loadNextBatch}
                onCollapse={directoryBatch.resetToInitial}
            />

            {previewUser && (() => {
                const { latest, seat } = getMemberMeta(previewUser);
                const memStatus = getMemberMembershipStatus(previewUser, latest);
                const userBookings = (bookings || []).filter(b => b.userId === previewUser.id)
                    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                const totalPaid = userBookings.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
                
                return (
                    <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
                        <div className="w-full max-w-2xl rounded-[32px] overflow-hidden shadow-2xl border border-slate-700 flex flex-col max-h-[85vh] bg-slate-900 text-white">
                            {/* Header banner */}
                            <div className="p-6 bg-gradient-to-r from-indigo-700 via-brand-600 to-indigo-800 text-white flex justify-between items-start">
                                <div className="flex items-center gap-4">
                                    <div 
                                        onClick={() => {
                                            openStudentPhotoLightbox({
                                                photoUrl: previewUser.photoUrl || '',
                                                studentName: previewUser.name,
                                                studentPhone: previewUser.phone,
                                                user: previewUser,
                                                status: memStatus.key,
                                                expiryDate: latest?.endDate || previewUser.expiryDate,
                                                shiftName: previewUser.shift,
                                                timeSlot: previewUser.timeSlot,
                                                seatNumber: seat?.seatNumber || previewUser.assignedSeat,
                                                cabinId: seat?.cabinId || previewUser.cabinId
                                            });
                                        }}
                                        title="Click to view large full-screen photo & details"
                                        className="w-14 h-14 rounded-2xl bg-white/20 border border-white/30 overflow-hidden flex items-center justify-center font-black text-2xl text-white shrink-0 cursor-pointer hover:scale-105 transition-all shadow-lg"
                                    >
                                        <DirectoryPhotoThumbnail
                                            photoUrl={previewUser.photoUrl}
                                            name={previewUser.name}
                                            theme={theme}
                                            className="w-full h-full"
                                        />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">{previewUser.name}</h4>
                                            <span 
                                                className={`px-2 py-0.5 rounded-lg text-[9px] uppercase font-black tracking-wider border flex items-center gap-1.5 shadow-xs ${memStatus.badgeClass}`}
                                            >
                                                <span className={`w-1.5 h-1.5 rounded-full ${memStatus.dotClass}`} />
                                                <span>{memStatus.label}</span>
                                            </span>
                                        </div>
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">{previewUser.role} • PIN Account: {previewUser.pin}</p>
                                    </div>
                                </div>
                                <button 
                                    onClick={() => setPreviewUser(null)}
                                    className="p-2 bg-white/15 hover:bg-white/30 rounded-xl transition-all cursor-pointer"
                                    title="Close Window"
                                >
                                    <X className="w-5 h-5 text-white" />
                                </button>
                            </div>
                            
                            {/* Body layout */}
                            <div className="flex-1 p-6 space-y-6 overflow-y-auto custom-scrollbar">
                                
                                {/* Top info chips & Active seat */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700 space-y-1">
                                        <p className="text-[8px] font-black uppercase tracking-widest text-indigo-400">Network & Access</p>
                                        <div className="flex items-center gap-2">
                                            <span className={`w-2.5 h-2.5 rounded-full ${memStatus.dotClass}`}></span>
                                            <span className={`text-xs font-black uppercase ${memStatus.textClass}`}>
                                                {memStatus.label} Membership {memStatus.sublabel && `(${memStatus.sublabel})`}
                                            </span>
                                        </div>
                                        <p className="text-[9.5px] text-slate-300 font-bold uppercase mt-0.5">Joined on: {previewUser.joinedDate ? new Date(previewUser.joinedDate).toLocaleDateString() : 'N/A'}</p>
                                        <p className="text-[9.5px] text-slate-300 font-bold uppercase">System ID: {previewUser.phone}</p>
                                    </div>
                                    
                                    <div className="p-4 rounded-2xl bg-slate-800/80 border border-slate-700 space-y-1">
                                        <p className="text-[8px] font-black uppercase tracking-widest text-amber-400">Workspace Node</p>
                                        {seat ? (
                                            <div className="flex justify-between items-center">
                                                <div>
                                                    <span className="text-xs font-black uppercase block leading-none text-white">Seat Code: {seat.seatNumber}</span>
                                                    <span className="text-[8px] font-black uppercase text-amber-300 mt-0.5 block">Cabin {seat?.cabinId} • {seat.type} TYPE</span>
                                                </div>
                                                <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold text-[8.5px] uppercase">LINKED</span>
                                            </div>
                                        ) : (
                                            <div>
                                                <span className="text-xs font-bold uppercase block text-slate-300">No Reserved Seat</span>
                                                <span className="text-[8px] text-slate-400 uppercase font-medium">Guest / Hybrid Access Only</span>
                                            </div>
                                        )}
                                        <p className="text-[9.5px] text-slate-300 font-bold uppercase mt-0.5">Plan Valid to: {latest ? new Date(latest.endDate).toLocaleDateString() : 'No Plan Assigned'}</p>
                                    </div>
                                </div>
                                
                                {/* Tab Selector and stats */}
                                <div className="flex border-b border-slate-700 pb-2 justify-between items-center">
                                    <div className="flex gap-2">
                                        <button 
                                            type="button"
                                            onClick={() => setActiveModalTab('LEDGER')}
                                            className={`px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                activeModalTab === 'LEDGER' 
                                                    ? 'bg-indigo-600 text-white shadow-md' 
                                                    : 'bg-slate-800 text-slate-300 hover:text-white border border-slate-700'
                                            }`}
                                        >
                                            💳 Subscription Ledger
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={() => setActiveModalTab('SEAT_HISTORY')}
                                            className={`px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                activeModalTab === 'SEAT_HISTORY' 
                                                    ? 'bg-amber-600 text-white shadow-md' 
                                                    : 'bg-slate-800 text-slate-300 hover:text-white border border-slate-700'
                                            }`}
                                        >
                                            🛰️ Seat History ({MockDb.getSeatHistory().filter(h => h.userId === previewUser.id).length})
                                        </button>
                                    </div>
                                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] hidden sm:inline">
                                        Operator Link
                                    </span>
                                </div>

                                {activeModalTab === 'LEDGER' ? (
                                    /* Ledger & Booking list Section */
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <Zap className="w-4 h-4 text-brand-400" />
                                                <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">Unified Payment Ledger & receipts</h4>
                                            </div>
                                            <span className="text-[10.5px] font-black text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                                                Total Paid: ₹{totalPaid}
                                            </span>
                                        </div>
                                        
                                        <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                                            {userBookings.length > 0 ? userBookings.map((bk) => {
                                                const now = new Date();
                                                const expired = new Date(bk.endDate) < now;
                                                return (
                                                    <div key={bk.id} className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700 space-y-2 text-xs">
                                                        <div className="flex justify-between items-start">
                                                            <div>
                                                                <span className="font-black uppercase text-[10.5px] block text-white">
                                                                    {bk.bookingType} ({seats.find(s => s.id === bk.seatId)?.seatNumber || bk.seatId || 'COWORKING'})
                                                                </span>
                                                                <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wide">
                                                                    Receipt #{bk.receiptNo || 'N/A'} • Book {bk.receiptBookName || 'N/A'}
                                                                </span>
                                                            </div>
                                                            <span className={`px-2.5 py-0.5 rounded-lg text-[8.5px] font-black uppercase border ${
                                                                expired ? 'bg-rose-500/20 text-rose-300 border-rose-500/30' : 
                                                                bk.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                                            }`}>
                                                                {expired ? 'EXPIRED' : bk.status}
                                                            </span>
                                                        </div>
                                                        
                                                        <div className="grid grid-cols-2 gap-2 text-[9.5px] pb-1.5 border-b border-dashed border-slate-700 text-slate-300">
                                                            <div>
                                                                <span className="font-black text-slate-400 uppercase tracking-widest block text-[7.5px]">Start Date</span>
                                                                <span className="font-bold text-white uppercase">{bk.startDate?.split('T')[0]}</span>
                                                            </div>
                                                            <div>
                                                                <span className="font-black text-slate-400 uppercase tracking-widest block text-[7.5px]">End Date</span>
                                                                <span className="font-bold text-white uppercase">{bk.endDate?.split('T')[0]}</span>
                                                            </div>
                                                        </div>
                                                        
                                                        <div className="flex justify-between items-center pt-0.5 text-[10px]">
                                                            <span className="font-bold text-slate-300">Subscription: <b className="font-black text-white">₹{bk.amount}</b> ({bk.paymentMode || 'N/A'})</span>
                                                            <span className="text-[8.5px] font-bold text-slate-400">Approved By: {bk.approvedBy || 'ROOT'}</span>
                                                        </div>
                                                    </div>
                                                );
                                            }) : (
                                                <div className="p-6 text-center text-xs text-slate-400 font-black uppercase border border-dashed border-slate-700 rounded-xl">
                                                    No receipts exist in the system ledger for this user.
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    /* Seat History Section */
                                    <div className="space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <History className="w-4 h-4 text-amber-400" />
                                                <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">Space Allocation & Operations Logs</h4>
                                            </div>
                                            <div className="relative w-full sm:w-48 shrink-0">
                                                <Search className="absolute left-2.5 top-2.5 w-3 h-3 text-slate-400" />
                                                <input 
                                                    type="text" 
                                                    placeholder="Search node, action..." 
                                                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-700 text-[9.5px] font-bold outline-none bg-slate-800 text-white placeholder-slate-400 focus:border-amber-400" 
                                                    value={seatHistorySearch} 
                                                    onChange={e => setSeatHistorySearch(e.target.value)} 
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                                            {(() => {
                                                const rawLogs = MockDb.getSeatHistory().filter(h => h.userId === previewUser.id);
                                                const term = seatHistorySearch.toLowerCase();
                                                const filteredLogs = rawLogs.filter(h => 
                                                    String(h.action || '').toLowerCase().includes(term) ||
                                                    String(h.seatId || '').toLowerCase().includes(term) ||
                                                    String(h.previousSeatId || '').toLowerCase().includes(term) ||
                                                    String(h.actionByName || '').toLowerCase().includes(term)
                                                ).sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

                                                if (filteredLogs.length === 0) {
                                                    return (
                                                        <div className="p-8 text-center text-xs text-slate-400 font-black uppercase border border-dashed border-slate-700 rounded-2xl">
                                                            No seat history records match the search parameters.
                                                        </div>
                                                    );
                                                }

                                                return filteredLogs.map((h) => {
                                                    const logSeat = seats.find(s => s.id === h.seatId || s.seatNumber === h.seatId);
                                                    const sDisplay = logSeat ? `Cabin ${logSeat.cabinId} - Seat ${logSeat.seatNumber}` : `Seat #${h.seatId}`;
                                                    const badgeBg = h.action === 'ASSIGNED' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' :
                                                                    h.action === 'MANUAL_ASSIGNED' ? 'bg-teal-500/20 text-teal-300 border-teal-500/30' :
                                                                    h.action === 'VACATED' ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' :
                                                                    h.action === 'MANUAL_VACATED' ? 'bg-orange-500/20 text-orange-300 border-orange-500/30 font-bold' :
                                                                    h.action === 'EXPIRED' ? 'bg-rose-500/20 text-rose-300 border-rose-500/30 font-bold' :
                                                                    h.action === 'TECHNICAL_ERROR' ? 'bg-red-500/30 text-red-200 border-red-500/50 font-black' :
                                                                    'bg-indigo-500/20 text-indigo-300 border-indigo-500/30';

                                                    const actionLabel = h.action === 'ASSIGNED' ? '🟢 ASSIGNED' :
                                                                        h.action === 'MANUAL_ASSIGNED' ? '👤 MANUAL ASSIGN' :
                                                                        h.action === 'VACATED' ? '🟡 VACATED' :
                                                                        h.action === 'MANUAL_VACATED' ? '✋ MANUAL VACATE' :
                                                                        h.action === 'EXPIRED' ? '🔴 AUTO-EXPIRED' :
                                                                        h.action === 'TECHNICAL_ERROR' ? '⚠️ TECHNICAL ERROR' :
                                                                        h.action;

                                                    return (
                                                        <div key={h.id} className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700 text-xs flex justify-between items-start transition-all hover:bg-slate-800 gap-3">
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                    <span className="font-black uppercase text-[10.5px] text-white">
                                                                        {sDisplay}
                                                                    </span>
                                                                    <span className={`px-2 py-0.5 rounded text-[7.5px] font-black uppercase tracking-wider border ${badgeBg}`}>
                                                                        {actionLabel}
                                                                    </span>
                                                                </div>
                                                                {h.notes && (
                                                                    <p className="text-[9px] text-slate-300 font-medium mt-1 bg-slate-900/60 p-1.5 rounded border border-slate-700/60">
                                                                        <span className="text-slate-400 font-bold mr-1">विवरण:</span>
                                                                        <span>{h.notes}</span>
                                                                    </p>
                                                                )}
                                                                <p className="text-[8.5px] font-bold text-slate-400 uppercase mt-1">
                                                                    {new Date(h.timestamp).toLocaleString()}
                                                                </p>
                                                            </div>
                                                            <div className="text-right shrink-0">
                                                                <span className="text-[7.5px] font-black uppercase tracking-widest text-slate-400 block">OPERATOR</span>
                                                                <span className="text-[9.5px] font-black text-amber-300">{h.actionByName}</span>
                                                            </div>
                                                        </div>
                                                    );
                                                });
                                            })()}
                                        </div>
                                    </div>
                                )}
                            </div>
                            
                            {/* Footer links */}
                            <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row gap-3">
                                <button 
                                    className="flex-1 py-3 bg-brand-600 hover:bg-brand-500 text-white rounded-xl uppercase text-[9.5px] font-black tracking-widest shadow-xl text-center flex items-center justify-center gap-1.5 cursor-pointer transition-all" 
                                    onClick={() => handleWhatsAppDispatch(previewUser)}
                                >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    Dispatch Credentials ID to WhatsApp
                                </button>
                                {onOpenMembershipEditor && !(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                    <button 
                                        className="py-3 px-4 uppercase text-[9.5px] font-black tracking-widest text-violet-300 bg-violet-950/70 hover:bg-violet-900 border border-violet-500/40 rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1.5" 
                                        onClick={() => {
                                            const target = previewUser;
                                            setPreviewUser(null);
                                            onOpenMembershipEditor(target);
                                        }}
                                    >
                                        <SlidersHorizontal className="w-3.5 h-3.5" />
                                        Edit Membership
                                    </button>
                                )}
                                {!(appSettings?.gov?.membershipEditPageLock && currentUser.role === Role.ADMIN) && (
                                    <button 
                                        className="py-3 px-5 uppercase text-[9.5px] font-black tracking-widest text-amber-300 bg-slate-800 hover:bg-slate-700 border border-amber-500/40 rounded-xl cursor-pointer transition-all" 
                                        onClick={() => {
                                            setPreviewUser(null);
                                            onEdit(previewUser);
                                        }}
                                    >
                                        Edit Profile
                                    </button>
                                )}
                                {canDeleteMember(previewUser) && (
                                    <button 
                                        className="py-3 px-5 uppercase text-[9.5px] font-black tracking-widest text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-600/50 rounded-xl cursor-pointer transition-all flex items-center justify-center gap-1.5" 
                                        onClick={() => {
                                            const target = previewUser;
                                            setPreviewUser(null);
                                            initiateDeleteMember(target);
                                        }}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Delete Member (हटाएं)
                                    </button>
                                )}
                                <button 
                                    className="py-3 px-5 uppercase text-[9.5px] font-black tracking-widest text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl cursor-pointer transition-all" 
                                    onClick={() => setPreviewUser(null)}
                                >
                                    Dismiss
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {selectedReceipt && receiptUser && (
                <ReceiptModal
                    isOpen={!!selectedReceipt}
                    onClose={() => {
                        setSelectedReceipt(null);
                        setReceiptUser(null);
                    }}
                    booking={selectedReceipt}
                    user={receiptUser}
                    users={users}
                    seats={seats}
                    appSettings={appSettings}
                    theme={theme}
                    isGenerating={isGenerating}
                    onDownload={handleDownloadSimple}
                    onDownloadJpg={handleDownloadJpg}
                />
            )}

            {/* Member Deletion Confirmation Dialog */}
            {userToDelete && (
                <div className="fixed inset-0 z-[250] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className={`w-full max-w-xl rounded-[28px] overflow-hidden shadow-2xl border ${
                        isDark ? 'bg-slate-900 border-rose-500/30 text-white' : 'bg-white border-rose-200 text-slate-900'
                    }`}>
                        {/* Header */}
                        <div className="p-5 bg-gradient-to-r from-rose-700 via-rose-600 to-red-800 text-white flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center shadow-inner">
                                    <AlertTriangle className="w-6 h-6 text-amber-200" />
                                </div>
                                <div>
                                    <h3 className="text-base font-black tracking-wide">सदस्य व समस्त डेटा स्थायी रूप से हटाएं</h3>
                                    <p className="text-[10px] text-rose-100 font-medium tracking-wider uppercase">Permanent Member Deletion & Cascade Purge</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => !isDeleting && setUserToDelete(null)}
                                disabled={isDeleting}
                                className="p-2 rounded-xl bg-black/20 hover:bg-black/40 text-white/80 hover:text-white transition-all cursor-pointer disabled:opacity-50"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
                            {/* Warning Banner */}
                            <div className={`p-4 rounded-2xl border flex items-start gap-3 ${
                                isDark ? 'bg-rose-950/40 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-900'
                            }`}>
                                <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                                <div className="text-xs leading-relaxed">
                                    <strong className="font-black text-rose-500 uppercase tracking-wider block mb-1">अति आवश्यक सूचना (Warning):</strong>
                                    यह क्रिया पूर्ववत (Undo) नहीं की जा सकती। इस सदस्य से संबंधित सभी डेटा—आवंटित सीट, सदस्यता रसीदें, किश्तें, और सीट इतिहास—Google Sheets और डेटाबेस से पूरी तरह हटा दिए जाएंगे।
                                </div>
                            </div>

                            {/* Member Details */}
                            <div className={`p-4 rounded-2xl border space-y-2 ${
                                isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-50 border-slate-200'
                            }`}>
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">लक्षित सदस्य (Target Member)</span>
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                                        userToDelete.role === Role.ADMIN 
                                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' 
                                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                    }`}>
                                        {userToDelete.role}
                                    </span>
                                </div>
                                <div className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                                    <UserIcon className="w-4 h-4 text-brand-500" />
                                    {userToDelete.name}
                                </div>
                                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-2">
                                    <Smartphone className="w-3.5 h-3.5" />
                                    {userToDelete.phone || 'No Phone'}
                                    <span className="text-slate-400">•</span>
                                    <span>ID: {userToDelete.id}</span>
                                </div>
                            </div>

                            {/* Cascade Items Breakdown */}
                            <div className="space-y-2">
                                <div className="text-[11px] font-black uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                                    <Database className="w-3.5 h-3.5" />
                                    हटाए जाने वाले रिकॉर्ड्स का विवरण (Items to be Purged)
                                </div>
                                <div className={`rounded-2xl border divide-y overflow-hidden text-xs ${
                                    isDark ? 'bg-slate-950 border-slate-800 divide-slate-800 text-slate-200' : 'bg-white border-slate-200 divide-slate-100 text-slate-800'
                                }`}>
                                    <div className="p-3 flex items-center justify-between">
                                        <span className="font-semibold flex items-center gap-2">
                                            🪑 <span>आवंटित सीट (Assigned Seat):</span>
                                        </span>
                                        <span className="font-mono font-bold text-amber-500">
                                            {deleteTargetMeta?.seat 
                                                ? `Seat #${deleteTargetMeta.seat.seatNumber} (${deleteTargetMeta.seat.cabinId || 'Main'}) → तुरंत खाली (Available)` 
                                                : 'कोई सीट आवंटित नहीं है'}
                                        </span>
                                    </div>
                                    <div className="p-3 flex items-center justify-between">
                                        <span className="font-semibold flex items-center gap-2">
                                            📜 <span>सदस्यताएँ / रसीदें (Bookings):</span>
                                        </span>
                                        <span className="font-mono font-bold text-rose-400">
                                            {deleteTargetMeta?.bookingsCount || 0} रिकॉर्ड्स 
                                            {deleteTargetMeta?.receipts.length ? ` (${deleteTargetMeta.receipts.join(', ')})` : ''}
                                        </span>
                                    </div>
                                    <div className="p-3 flex items-center justify-between">
                                        <span className="font-semibold flex items-center gap-2">
                                            💰 <span>किश्तें (Fee Installments):</span>
                                        </span>
                                        <span className="font-mono font-bold text-rose-400">
                                            {deleteTargetMeta?.installmentsCount || 0} किश्त प्रविष्टियां
                                        </span>
                                    </div>
                                    <div className="p-3 flex items-center justify-between">
                                        <span className="font-semibold flex items-center gap-2">
                                            ⏱️ <span>सीट इतिहास (Seat History):</span>
                                        </span>
                                        <span className="font-mono font-bold text-rose-400">
                                            {deleteTargetMeta?.seatHistoryCount || 0} आवंटन इतिहास रिकॉर्ड्स
                                        </span>
                                    </div>
                                    <div className="p-3 flex items-center justify-between">
                                        <span className="font-semibold flex items-center gap-2">
                                            🖼️ <span>Google Drive छात्र फोटो:</span>
                                        </span>
                                        <span className="font-mono font-bold text-rose-400">
                                            {deleteTargetMeta?.hasDrivePhoto ? 'Drive व ऐप से स्थायी रूप से डिलीट होगी' : 'Drive में फोटो उपलब्ध हो तो स्वतः डिलीट होगी'}
                                        </span>
                                    </div>
                                    <div className="p-3 flex items-center justify-between bg-slate-500/5">
                                        <span className="font-semibold flex items-center gap-2">
                                            📊 <span>Google Spreadsheets & Drive सिंक:</span>
                                        </span>
                                        <span className="font-mono text-[10.5px] font-bold text-emerald-400">
                                            USERS, BOOKINGS, INSTALLMENTS, SEAT_HISTORY, SEATS, DRIVE PHOTO
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {deleteError && (
                                <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{deleteError}</span>
                                </div>
                            )}
                        </div>

                        {/* Footer Buttons */}
                        <div className="p-4 bg-slate-950 border-t border-slate-800 flex gap-3">
                            <button
                                onClick={() => setUserToDelete(null)}
                                disabled={isDeleting}
                                className={`flex-1 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                    isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                                } disabled:opacity-50`}
                            >
                                रद्द करें (Cancel)
                            </button>
                            <button
                                onClick={handleConfirmDelete}
                                disabled={isDeleting}
                                className="flex-[2] py-3 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-rose-900/40 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
                            >
                                {isDeleting ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>हटाया जा रहा है और सिंक हो रहा है...</span>
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="w-4 h-4" />
                                        <span>हाँ, स्थायी रूप से हटाएं (Confirm Delete)</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Post-Deletion Detailed Notification Dialog */}
            {deleteSummary && (
                <div className="fixed inset-0 z-[260] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className={`w-full max-w-lg rounded-[28px] overflow-hidden shadow-2xl border ${
                        isDark ? 'bg-slate-900 border-emerald-500/30 text-white' : 'bg-white border-emerald-200 text-slate-900'
                    }`}>
                        {/* Header */}
                        <div className="p-5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center shadow-inner">
                                    <CheckCircle2 className="w-6 h-6 text-white" />
                                </div>
                                <div>
                                    <h3 className="text-base font-black tracking-wide">सदस्य व डेटा सफलतापूर्वक हटाया गया</h3>
                                    <p className="text-[10px] text-emerald-100 font-medium tracking-wider uppercase">Deletion & Sheet Synchronization Report</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setDeleteSummary(null)}
                                className="p-2 rounded-xl bg-black/20 hover:bg-black/40 text-white/80 hover:text-white transition-all cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Body report */}
                        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar text-xs">
                            <div className={`p-4 rounded-2xl border space-y-2 ${
                                isDark ? 'bg-slate-950/60 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
                            }`}>
                                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                                    <ShieldCheck className="w-4 h-4" />
                                    हटाए गए डेटा की विस्तृत रिपोर्ट (Deletion Summary)
                                </div>
                                <div className="space-y-2 pt-1 divide-y divide-slate-800/40">
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">👤 सदस्य:</span>
                                        <span className="font-bold font-mono">{deleteSummary.member.name} ({deleteSummary.member.phone || deleteSummary.member.id})</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">🪑 खाली की गई सीट:</span>
                                        <span className="font-bold text-amber-400 font-mono">
                                            {deleteSummary.vacatedSeats.length > 0 ? deleteSummary.vacatedSeats.join(', ') : 'कोई सीट नहीं थी (None)'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">📜 हटाई गई सदस्यताएँ / रसीदें:</span>
                                        <span className="font-bold font-mono text-rose-400">
                                            {deleteSummary.deletedBookingsCount} रिकॉर्ड्स 
                                            {deleteSummary.deletedReceipts.length > 0 ? ` (${deleteSummary.deletedReceipts.join(', ')})` : ''}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">💰 हटाई गई किश्तें (Installments):</span>
                                        <span className="font-bold font-mono text-rose-400">{deleteSummary.deletedInstallmentsCount} रिकॉर्ड्स</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">⏱️ हटाया गया सीट इतिहास:</span>
                                        <span className="font-bold font-mono text-rose-400">{deleteSummary.deletedSeatHistoryCount} रिकॉर्ड्स</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">🖼️ Google Drive फोटो:</span>
                                        <span className="font-bold font-mono text-emerald-400">
                                            {deleteSummary.deletedDrivePhoto ? 'Google Drive से फोटो हटा दी गई (Deleted)' : 'जांच पूरी (Cleaned)'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">📊 अद्यतित Google Sheets & Drive:</span>
                                        <span className="font-bold font-mono text-emerald-400 text-[10px]">USERS, BOOKINGS, INSTALLMENTS, SEAT_HISTORY, SEATS, DRIVE</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                        <span className="text-slate-400">👮 निष्पादक (Admin):</span>
                                        <span className="font-bold font-mono">{deleteSummary.performedBy} • {deleteSummary.timestamp}</span>
                                    </div>
                                </div>
                            </div>

                            <div className={`p-3 rounded-xl border flex items-center gap-2 ${
                                isDark ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            }`}>
                                <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                                <span className="text-[11px] font-medium">
                                    सिस्टम ब्रॉडकास्ट नोटिफिकेशन व ऑडिट लॉग में सभी विवरण सफलतापूर्वक दर्ज कर दिए गए हैं।
                                </span>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="p-4 bg-slate-950 border-t border-slate-800">
                            <button
                                onClick={() => setDeleteSummary(null)}
                                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2 cursor-pointer transition-all"
                            >
                                <CheckCircle className="w-4 h-4" />
                                <span>समझ गया / बंद करें (Done)</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Quick Student Photo Upload / Update Modal from Registry */}
            {photoUploadTargetUser && (
                <div
                    className="fixed inset-0 z-[270] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setPhotoUploadTargetUser(null)}
                >
                    <div
                        className={`w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border p-5 space-y-4 ${
                            isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                        }`}
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-slate-700/40 pb-3">
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                                    <CameraIcon className="w-4 h-4 text-brand-500" />
                                    <span>छात्र पासपोर्ट फोटो अपडेट करें</span>
                                </h3>
                                <p className="text-[11px] font-bold opacity-70 mt-0.5">
                                    {photoUploadTargetUser.name} ({photoUploadTargetUser.phone})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPhotoUploadTargetUser(null)}
                                className="p-1.5 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <StudentPhotoUploadBox
                            currentPhotoUrl={photoUploadTargetUser.photoUrl}
                            studentName={photoUploadTargetUser.name}
                            studentPhone={photoUploadTargetUser.phone}
                            userId={photoUploadTargetUser.id}
                            drivePhotoId={photoUploadTargetUser.drivePhotoId}
                            drivePhotoUrl={photoUploadTargetUser.drivePhotoUrl}
                            theme={theme}
                            onPhotoChanged={async (newUrl, driveFileId, driveUrl) => {
                                await MockDb.updateUser(photoUploadTargetUser.id, {
                                    photoUrl: newUrl,
                                    drivePhotoId: driveFileId || '',
                                    drivePhotoUrl: driveUrl || newUrl
                                });
                                setPhotoUploadTargetUser(prev => prev ? {
                                    ...prev,
                                    photoUrl: newUrl,
                                    drivePhotoId: driveFileId || '',
                                    drivePhotoUrl: driveUrl || newUrl
                                } : null);
                                if (onRefresh) await onRefresh();
                            }}
                        />

                        <div className="flex justify-end pt-2">
                            <button
                                type="button"
                                onClick={() => setPhotoUploadTargetUser(null)}
                                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-black uppercase tracking-wider cursor-pointer shadow-md"
                            >
                                सेव एवं बंद करें (Done)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Built-in QR Scan Search Modal for Member Directory */}
            {isQrScanOpen && (
                <div
                    className="fixed inset-0 z-[280] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
                    onClick={() => setIsQrScanOpen(false)}
                >
                    <div
                        className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${
                            isDark ? 'bg-slate-900 border-amber-500/40 text-white' : 'bg-white border-slate-200 text-slate-900'
                        }`}
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="p-4 border-b border-white/10 bg-amber-500/10 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-xl bg-amber-500 text-slate-950">
                                    <QrCode className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase">QR स्कैन से सदस्य खोजें</h3>
                                    <p className="text-[10px] opacity-75">ID Card, Receipt या Seat QR कोड स्कैन करें</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsQrScanOpen(false)}
                                className="p-2 rounded-xl hover:bg-white/10 text-slate-400 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-4 space-y-3">
                            <div className="rounded-2xl overflow-hidden border-2 border-amber-500/40 bg-black min-h-[240px] flex items-center justify-center">
                                <div id="member-dir-qr-reader" className="w-full" />
                            </div>

                            {qrScanError && (
                                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>{qrScanError}</span>
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black uppercase tracking-wider opacity-70 block">
                                    या स्कैन डेटा / रसीद नं / फ़ोन दर्ज करें:
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={qrManualInput}
                                        onChange={e => setQrManualInput(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter' && qrManualInput.trim()) {
                                                handleResolveScannedMemberQuery(qrManualInput);
                                            }
                                        }}
                                        placeholder="S100-MEMBER-... या फोन / रसीद नं"
                                        className={`flex-1 px-3 py-2.5 rounded-xl border text-xs font-bold outline-none ${
                                            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                        }`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleResolveScannedMemberQuery(qrManualInput)}
                                        className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
                                    >
                                        खोजें
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MemberDirectoryView;