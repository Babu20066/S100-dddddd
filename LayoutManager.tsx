import React, { useState, useMemo, useRef } from 'react';
import { 
  Settings, PlusSquare, Trash2, Zap, LayoutGrid, Info, Loader2, Cpu, 
  CheckCircle2, Layers, Grid, Boxes, ShieldAlert, CheckSquare, Square, RefreshCw,
  ArrowRight, Database, ShieldCheck, AlertTriangle, Play, Server, HardDrive,
  Plus, Check, X, Sparkles, Hash, Layers3, QrCode, Search, Filter,
  Printer, Download, Copy, Edit3, Eye, FileSpreadsheet,
  FileText, CheckCircle, Smartphone, ExternalLink, HelpCircle,
  Lock, Unlock, Phone, User as UserIcon
} from 'lucide-react';
import { SeatType, Seat, SeatStatus, Booking, User, AppSettings } from './types';
import { MockDb } from './services/mockDb';
import { Card, Button, Badge, AppTheme, DialogType } from './UI';
import OfflineQrImg from './src/components/OfflineQrImg';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';

interface LayoutManagerProps {
  seats: Seat[];
  onUpdate: () => Promise<void>;
  theme: AppTheme;
  showDialog: (type: DialogType, title: string, message: string, onConfirm?: () => void) => void;
  bookings?: Booking[];
  users?: User[];
  appSettings?: AppSettings;
}

export interface PlannedSeatNode {
  cabinId: string;
  seatNumber: string;
  cleanSeatId: string;
  isExisting: boolean;
  status: 'NEW' | 'EXISTING_VACANT' | 'EXISTING_OCCUPIED' | 'EXISTING_MAINTENANCE';
  existingSeat?: Seat;
  occupantName?: string;
  occupantPhone?: string;
  type: SeatType;
  price: number;
}

type ActiveTab = 'SYNTHESIS' | 'QUICK_ADD' | 'INSPECTOR' | 'STICKERS' | 'TOOLS';

const LayoutManager: React.FC<LayoutManagerProps> = ({ 
  seats, 
  onUpdate, 
  theme, 
  showDialog,
  bookings = [],
  users = [],
  appSettings
}) => {
  // Main Tab Navigation
  const [currentTab, setCurrentTab] = useState<ActiveTab>('SYNTHESIS');

  // Batch Synthesis State
  const [data, setData] = useState({
    cabinIds: 'A', 
    start: 1, 
    end: 20,   
    type: SeatType.STANDARD,
    price: 800
  });
  
  const [mode, setMode] = useState<'APPEND' | 'RANGE'>('APPEND');
  const [appendCount, setAppendCount] = useState(10);
  const [preserveData, setPreserveData] = useState(true);

  // Live Synthesis Preview Filters & State
  const [previewFilter, setPreviewFilter] = useState<'ALL' | 'NEW_ONLY' | 'EXISTING_ONLY' | 'OCCUPIED_ONLY'>('ALL');
  const [previewCabinFilter, setPreviewCabinFilter] = useState<string>('ALL');
  const [previewSearch, setPreviewSearch] = useState<string>('');
  const [previewSelectedNode, setPreviewSelectedNode] = useState<PlannedSeatNode | null>(null);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState<boolean>(false);

  // Quick Single Node State
  const [singleNode, setSingleNode] = useState({
    cabinId: 'A',
    seatNumber: '1',
    type: SeatType.STANDARD,
    price: 800
  });

  // Processing & Progress Overlays
  const [loading, setLoading] = useState(false);
  const [activeAction, setActiveAction] = useState<'SYNTHESIS' | 'PURGE' | 'NORMALIZE' | null>(null);
  const [generationProgress, setGenerationProgress] = useState({ current: 0, total: 0, currentCabin: '' });
  
  // Purge State
  const [selectedCabinsToPurge, setSelectedCabinsToPurge] = useState<string[]>([]);
  const [purgeMode, setPurgeMode] = useState<'FULL' | 'RANGE'>('FULL');
  const [purgeRange, setPurgeRange] = useState({ start: 1, end: 10 });

  // Inspector & Matrix Filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCabin, setFilterCabin] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [selectedSeatForInspect, setSelectedSeatForInspect] = useState<Seat | null>(null);
  const [isEditingSeat, setIsEditingSeat] = useState(false);
  const [editSeatForm, setEditSeatForm] = useState<{
    seatNumber: string;
    cabinId: string;
    type: SeatType;
    price: number;
    status: SeatStatus;
  }>({
    seatNumber: '',
    cabinId: '',
    type: SeatType.STANDARD,
    price: 800,
    status: SeatStatus.ACTIVE
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Desk Stickers Print State
  const [stickerSector, setStickerSector] = useState<string>('ALL');
  const [selectedSeatsForStickers, setSelectedSeatsForStickers] = useState<string[]>([]);
  const printableStickersRef = useRef<HTMLDivElement>(null);
  const singleStickerRef = useRef<HTMLDivElement>(null);

  // Theme Styling
  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';
  const isLight = theme === 'LIGHT' || theme === 'STANDARD';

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
    tabActive: isRoyal
      ? 'bg-[#D4AF37] text-[#001033] shadow-md font-black'
      : isLuxury
      ? 'bg-amber-500 text-black shadow-md font-black'
      : isDark
      ? 'bg-indigo-600 text-white shadow-md font-black'
      : 'bg-indigo-600 text-white shadow-md font-black',
    tabInactive: isDark || isRoyal || isLuxury
      ? 'text-slate-400 hover:text-white hover:bg-white/5 font-bold'
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 font-bold'
  };

  const labelClass = `text-[11px] font-black uppercase tracking-wider block mb-1.5 ${colors.label}`;

  // Existing Cabins/Sectors in DB
  const existingCabins = useMemo(() => {
    return Array.from(new Set(seats.map(s => s?.cabinId))).filter(Boolean).sort();
  }, [seats]);

  // Counts per sector
  const cabinNodeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    seats.forEach(s => {
      if (s?.cabinId) {
        counts[s.cabinId] = (counts[s.cabinId] || 0) + 1;
      }
    });
    return counts;
  }, [seats]);

  // Detect Legacy IDs with random hash suffixes (e.g. s1787998452978-C-320-c1rlzs or 1787998452716-C-319-ovpod)
  const legacySeats = useMemo(() => {
    return seats.filter(s => {
      if (!s.id) return false;
      // If it ends with a 5-6 char random hash or has 4 segments (e.g., s123-C-320-abcde)
      const parts = s.id.split('-');
      if (parts.length >= 4) return true;
      return false;
    });
  }, [seats]);

  // Calculate next available seat number in a cabin
  const getNextSeatNumber = (cabinId: string) => {
    const cabinSeats = seats.filter(s => s?.cabinId === cabinId);
    if (cabinSeats.length === 0) return 1;
    const numbers = cabinSeats.map(s => {
      const parts = s.seatNumber.split('-');
      return parseInt(parts[parts.length - 1]) || 0;
    });
    return Math.max(0, ...numbers) + 1;
  };

  // Parsed cabins from comma-separated input
  const parsedCabins = useMemo(() => {
    return data.cabinIds.split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
  }, [data.cabinIds]);

  // Total seat count to synthesize
  const totalSynthesisCount = useMemo(() => {
    const count = parsedCabins.length;
    if (count === 0) return 0;
    if (mode === 'APPEND') {
      return count * Math.max(0, appendCount);
    } else {
      return count * Math.max(0, (data.end - data.start + 1));
    }
  }, [parsedCabins, mode, appendCount, data.start, data.end]);

  // Example Sample Clean ID to show the user
  const sampleCleanId = useMemo(() => {
    const targetCabin = parsedCabins[0] || 'C';
    const sampleNum = mode === 'APPEND' ? getNextSeatNumber(targetCabin) : (data.start || 1);
    return `s${Date.now()}-${targetCabin}-${sampleNum}`;
  }, [parsedCabins, mode, data.start]);

  const handleQuickAddCabin = (cabinId: string) => {
    const current = data.cabinIds.split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
    if (!current.includes(cabinId)) {
      setData({ ...data, cabinIds: [...current, cabinId].join(', ') });
    }
  };

  // 🔍 DETERMINISTIC PLANNED SEATS MATRIX CALCULATION (NEW VS ALREADY EXISTING)
  const plannedSeatsData = useMemo(() => {
    if (parsedCabins.length === 0) {
      return { list: [] as PlannedSeatNode[], newCount: 0, existingCount: 0, occupiedCount: 0, vacantCount: 0 };
    }

    const list: PlannedSeatNode[] = [];
    let newCount = 0;
    let existingCount = 0;
    let occupiedCount = 0;
    let vacantCount = 0;

    const baseTimestamp = Date.now();
    let indexOffset = 0;

    for (const cabinId of parsedCabins) {
      let startNum = 1;
      let endNum = 1;

      if (mode === 'APPEND') {
        startNum = getNextSeatNumber(cabinId);
        endNum = startNum + Math.max(0, appendCount) - 1;
      } else {
        startNum = Math.max(1, data.start);
        endNum = Math.max(startNum, data.end);
      }

      for (let i = startNum; i <= endNum; i++) {
        const seatNumber = `${cabinId}-${i}`;
        const existing = seats.find(s => s.seatNumber === seatNumber && s.cabinId === cabinId);
        const cleanSeatId = `s${baseTimestamp + indexOffset}-${cabinId}-${i}`;
        indexOffset++;

        if (existing) {
          existingCount++;
          const isOccupied = !!(existing.currentUserId || existing.seattemporaryuserid || existing.status === SeatStatus.BOOKED);
          const isMaint = existing.status === SeatStatus.MAINTENANCE;

          let occupantName: string | undefined;
          let occupantPhone: string | undefined;

          if (isOccupied) {
            occupiedCount++;
            const userId = existing.currentUserId || existing.seattemporaryuserid;
            const matchedUser = users.find(u => u.id === userId);
            occupantName = matchedUser?.name || existing.tempUserName || (userId ? `User #${userId.slice(0, 5)}` : 'Active Member');
            occupantPhone = matchedUser?.phone;
          } else {
            vacantCount++;
          }

          list.push({
            cabinId,
            seatNumber,
            cleanSeatId,
            isExisting: true,
            existingSeat: existing,
            status: isOccupied ? 'EXISTING_OCCUPIED' : (isMaint ? 'EXISTING_MAINTENANCE' : 'EXISTING_VACANT'),
            occupantName,
            occupantPhone,
            type: data.type,
            price: data.price
          });
        } else {
          newCount++;
          list.push({
            cabinId,
            seatNumber,
            cleanSeatId,
            isExisting: false,
            status: 'NEW',
            type: data.type,
            price: data.price
          });
        }
      }
    }

    return { list, newCount, existingCount, occupiedCount, vacantCount };
  }, [parsedCabins, mode, appendCount, data.start, data.end, data.type, data.price, seats, users]);

  // Filtered list for the Live Preview Matrix
  const filteredPreviewSeats = useMemo(() => {
    return plannedSeatsData.list.filter(item => {
      if (previewFilter === 'NEW_ONLY' && item.status !== 'NEW') return false;
      if (previewFilter === 'EXISTING_ONLY' && !item.isExisting) return false;
      if (previewFilter === 'OCCUPIED_ONLY' && item.status !== 'EXISTING_OCCUPIED') return false;

      if (previewCabinFilter !== 'ALL' && item.cabinId !== previewCabinFilter) return false;

      if (previewSearch.trim()) {
        const q = previewSearch.toLowerCase().trim();
        const matchNumber = String(item.seatNumber || '').toLowerCase().includes(q);
        const matchCabin = String(item.cabinId || '').toLowerCase().includes(q);
        const matchOccupant = String(item.occupantName || '').toLowerCase().includes(q);
        if (!matchNumber && !matchCabin && !matchOccupant) return false;
      }

      return true;
    });
  }, [plannedSeatsData.list, previewFilter, previewCabinFilter, previewSearch]);

  // 🚀 BULK CREATE / SYNTHESIZE SEATS WITH CLEAN ID FORMAT
  const handleBulkCreate = async () => {
    if (parsedCabins.length === 0) {
      showDialog('ERROR', 'Missing Info', 'Please provide valid Sector / Cabin IDs (e.g. A, B).');
      return;
    }

    if (mode === 'RANGE' && (data.start <= 0 || data.end <= 0 || data.end < data.start)) {
      showDialog('ERROR', 'Invalid Range', 'Please check your start and end sequence numbers.');
      return;
    }

    if (mode === 'APPEND' && appendCount <= 0) {
      showDialog('ERROR', 'Invalid Count', 'Please specify a positive number of nodes to append.');
      return;
    }

    const totalToGen = plannedSeatsData.list.length;
    const newCount = plannedSeatsData.newCount;
    const existingCount = plannedSeatsData.existingCount;
    const occupiedCount = plannedSeatsData.occupiedCount;
    
    showDialog(
      'CONFIRM', 
      'Initialize Hardware Synthesis?', 
      `Total Nodes in Scope: ${totalToGen} seats across ${parsedCabins.length} sector(s) (${parsedCabins.join(', ')}).\n\n✨ New Nodes to Generate: ${newCount} (नई सीटें जुड़ेंगी)\n⚡ Already in Registry: ${existingCount} (${occupiedCount} occupied member seats protected)\n\nMode: ${mode === 'APPEND' ? 'Sequential Append' : 'Fixed Range'}\nProtection: ${preserveData ? 'Active (Booked Member Nodes Safe)' : 'Disabled (Reset)'}\n\nProceed with hardware synthesis?`, 
      async () => {
        setLoading(true);
        setActiveAction('SYNTHESIS');
        setGenerationProgress({ current: 0, total: totalToGen, currentCabin: '' });

        try {
          const currentRegistry = MockDb.getSeats();
          let generatedCount = 0;
          const baseTimestamp = Date.now();

          for (const cabinId of parsedCabins) {
            setGenerationProgress(prev => ({ ...prev, currentCabin: cabinId }));
            
            let startNum = 1;
            let endNum = 1;

            if (mode === 'APPEND') {
              startNum = getNextSeatNumber(cabinId);
              endNum = startNum + appendCount - 1;
            } else {
              startNum = data.start;
              endNum = data.end;
            }

            for (let i = startNum; i <= endNum; i++) {
              const seatNumber = `${cabinId}-${i}`;
              const existingIdx = currentRegistry.findIndex(s => s.seatNumber === seatNumber && s?.cabinId === cabinId);
              
              // Clean ID generated strictly without random hash suffix:
              // Format: s1787998452978-C-320
              const cleanSeatId = `s${baseTimestamp + generatedCount}-${cabinId}-${i}`;

              let seatToSave: Seat;

              if (existingIdx !== -1) {
                const existingSeat = currentRegistry[existingIdx];
                if (preserveData && existingSeat.status !== SeatStatus.ACTIVE && existingSeat.status !== SeatStatus.MAINTENANCE) {
                  seatToSave = {
                    ...existingSeat,
                    type: data.type,
                    price: data.price || existingSeat.price || 0
                  };
                } else {
                  seatToSave = {
                    ...existingSeat,
                    type: data.type,
                    price: data.price || existingSeat.price || 0,
                    status: SeatStatus.ACTIVE,
                    currentUserId: undefined,
                    seattemporaryuserid: undefined,
                    tempUserName: undefined,
                    tempExpiry: undefined,
                    temporarytimestamp: undefined
                  };
                }
              } else {
                seatToSave = {
                  id: cleanSeatId,
                  cabinId, 
                  seatNumber, 
                  type: data.type, 
                  status: SeatStatus.ACTIVE, 
                  price: data.price || 800
                };
              }

              await MockDb.syncRecord('SEATS', seatToSave);
              generatedCount++;
              setGenerationProgress(prev => ({ ...prev, current: generatedCount }));
            }
          }
          await onUpdate();
          showDialog('SUCCESS', 'Hardware Matrix Synced', `Successfully synthesized ${generatedCount} hardware nodes with clean IDs into registry.`);
        } finally {
          setLoading(false); 
          setActiveAction(null);
        }
      }
    );
  };

  // ➕ CREATE SINGLE SEAT NODE WITH CLEAN ID
  const handleCreateSingleNode = async () => {
    const cabin = singleNode.cabinId.trim().toUpperCase();
    const num = singleNode.seatNumber.trim();
    if (!cabin || !num) {
      showDialog('ERROR', 'Missing Information', 'Please provide both Sector / Cabin ID and Seat Number.');
      return;
    }

    const seatNumber = num.includes('-') ? num : `${cabin}-${num}`;
    const cleanId = `s${Date.now()}-${cabin}-${num.replace(/^[A-Za-z]+-/, '')}`;

    const existing = seats.find(s => s.seatNumber === seatNumber && s.cabinId === cabin);
    if (existing) {
      showDialog('ERROR', 'Seat Already Exists', `Node "${seatNumber}" already exists in Sector ${cabin}. Please use a different seat number or edit the existing node.`);
      return;
    }

    setLoading(true);
    try {
      const newSeat: Seat = {
        id: cleanId,
        cabinId: cabin,
        seatNumber: seatNumber,
        type: singleNode.type,
        status: SeatStatus.ACTIVE,
        price: Number(singleNode.price) || 800
      };

      await MockDb.syncRecord('SEATS', newSeat);
      await onUpdate();
      showDialog('SUCCESS', 'Node Registered', `Physical hardware seat "${seatNumber}" registered successfully with Clean ID:\n${cleanId}`);
      
      // Auto increment next number for convenience
      const nextNum = (parseInt(num.replace(/^[A-Za-z]+-/, '')) || 0) + 1;
      setSingleNode(prev => ({ ...prev, seatNumber: nextNum > 1 ? `${nextNum}` : prev.seatNumber }));
    } catch (err: any) {
      showDialog('ERROR', 'Creation Failed', err?.message || 'Could not save seat node.');
    } finally {
      setLoading(false);
    }
  };

  // 🧹 1-CLICK LEGACY ID NORMALIZER
  // Strips random suffixes like -c1rlzs and updates linked bookings smoothly
  const handleNormalizeLegacyIds = async () => {
    if (legacySeats.length === 0) {
      showDialog('INFO', 'All IDs Normalized', 'All seats already follow the clean standard format without random suffixes.');
      return;
    }

    showDialog(
      'CONFIRM',
      'Normalize Legacy Seat IDs?',
      `Found ${legacySeats.length} seats with legacy random suffixes (e.g. "-c1rlzs").\n\nThis utility will convert them to the clean standard format "s{Timestamp}-{Cabin}-{Number}" while safely preserving all member bookings, user allocations, and history intact.\n\nProceed?`,
      async () => {
        setLoading(true);
        setActiveAction('NORMALIZE');
        setGenerationProgress({ current: 0, total: legacySeats.length, currentCabin: '' });

        try {
          const currentBookings = MockDb.getBookings();
          const baseTimestamp = Date.now();
          let count = 0;

          for (const oldSeat of legacySeats) {
            setGenerationProgress(prev => ({ ...prev, currentCabin: oldSeat.cabinId || '...' }));
            
            // Extract clean number
            const parts = oldSeat.seatNumber.split('-');
            const seatNumOnly = parts[parts.length - 1] || '1';
            const cabinId = oldSeat.cabinId || parts[0] || 'C';

            // Generate clean ID: s1787998452978-C-320
            const cleanId = `s${baseTimestamp + count}-${cabinId}-${seatNumOnly}`;

            // Create new seat record with clean ID
            const updatedSeat: Seat = {
              ...oldSeat,
              id: cleanId
            };

            // Update any bookings pointing to old seat ID
            const linkedBookings = currentBookings.filter(b => b.seatId === oldSeat.id);
            for (const b of linkedBookings) {
              await MockDb.syncRecord('BOOKINGS', { ...b, seatId: cleanId });
            }

            // Save new seat and delete old seat
            await MockDb.syncRecord('SEATS', updatedSeat);
            if (oldSeat.id !== cleanId) {
              await MockDb.deleteRecord('SEATS', oldSeat.id);
            }

            count++;
            setGenerationProgress(prev => ({ ...prev, current: count }));
          }

          await onUpdate();
          showDialog('SUCCESS', 'IDs Normalized', `Successfully cleaned and standardized ${count} seat IDs to the clean "s{Timestamp}-{Cabin}-{Number}" format.`);
        } catch (err: any) {
          showDialog('ERROR', 'Normalization Error', err?.message || 'Failed to normalize seat IDs.');
        } finally {
          setLoading(false);
          setActiveAction(null);
        }
      }
    );
  };

  // 🗑️ HARDWARE REGISTRY PURGE
  const handleSelectedPurge = async () => {
    if (selectedCabinsToPurge.length === 0) {
      showDialog('ERROR', 'Selection Required', 'Select at least one sector/cabin to purge from registry.');
      return;
    }

    if (purgeMode === 'RANGE' && (purgeRange.start <= 0 || purgeRange.end <= 0 || purgeRange.end < purgeRange.start)) {
      showDialog('ERROR', 'Invalid Range', 'Please check your start and end sequence numbers for purge.');
      return;
    }

    let seatsToPurge: Seat[] = [];
    if (purgeMode === 'FULL') {
      seatsToPurge = seats.filter(s => selectedCabinsToPurge.includes(s?.cabinId));
    } else {
      seatsToPurge = seats.filter(s => {
        if (!selectedCabinsToPurge.includes(s?.cabinId)) return false;
        const parts = s.seatNumber.split('-');
        const num = parseInt(parts[parts.length - 1]);
        return !isNaN(num) && num >= purgeRange.start && num <= purgeRange.end;
      });
    }

    const totalNodes = seatsToPurge.length;

    if (totalNodes === 0) {
      showDialog('INFO', 'No Nodes Found', 'No seat records found matching the selected range and cabins.');
      return;
    }

    showDialog(
      'CONFIRM', 
      'CRITICAL: PURGE HARDWARE REGISTRY?', 
      `Are you absolutely sure? This will permanently delete ${totalNodes} hardware nodes from ${selectedCabinsToPurge.length} sectors (${selectedCabinsToPurge.join(', ')}).\n\nMode: ${purgeMode === 'FULL' ? 'Full Sector Purge' : `Range Purge (${purgeRange.start}-${purgeRange.end})`}\nThis action is irreversible.`, 
      async () => {
        setLoading(true);
        setActiveAction('PURGE');
        setGenerationProgress({ current: 0, total: totalNodes, currentCabin: '' });

        try {
          let deletedCount = 0;
          const seatsByCabin: Record<string, Seat[]> = {};
          seatsToPurge.forEach(s => {
            if (!seatsByCabin[s?.cabinId]) seatsByCabin[s?.cabinId] = [];
            seatsByCabin[s?.cabinId].push(s);
          });

          for (const cabinId of Object.keys(seatsByCabin)) {
            setGenerationProgress(prev => ({ ...prev, currentCabin: cabinId }));
            const cabinSeats = seatsByCabin[cabinId];
            
            for (const seat of cabinSeats) {
              await MockDb.deleteRecord('SEATS', seat.id);
              deletedCount++;
              setGenerationProgress(prev => ({ ...prev, current: deletedCount }));
            }
          }
          await onUpdate();
          setSelectedCabinsToPurge([]);
          showDialog('INFO', 'Purge Complete', `Hardware registry updated: ${totalNodes} nodes successfully removed.`);
        } finally {
          setLoading(false);
          setActiveAction(null);
        }
      }
    );
  };

  // Node Inspector Functions
  const handleOpenInspect = (seat: Seat) => {
    setSelectedSeatForInspect(seat);
    setIsEditingSeat(false);
    setEditSeatForm({
      seatNumber: seat.seatNumber,
      cabinId: seat.cabinId,
      type: seat.type,
      price: seat.price || 800,
      status: seat.status
    });
  };

  const handleSaveEditedSeat = async () => {
    if (!selectedSeatForInspect) return;
    setLoading(true);
    try {
      const updatedSeat: Seat = {
        ...selectedSeatForInspect,
        seatNumber: editSeatForm.seatNumber,
        cabinId: editSeatForm.cabinId,
        type: editSeatForm.type,
        price: Number(editSeatForm.price) || 0,
        status: editSeatForm.status
      };
      await MockDb.syncRecord('SEATS', updatedSeat);
      await onUpdate();
      setSelectedSeatForInspect(updatedSeat);
      setIsEditingSeat(false);
      showDialog('SUCCESS', 'Node Updated', `Hardware node ${updatedSeat.seatNumber} updated successfully.`);
    } catch (err: any) {
      showDialog('ERROR', 'Update Failed', err?.message || 'Could not update seat node.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSingleSeat = async (seat: Seat) => {
    showDialog(
      'CONFIRM',
      'Delete Hardware Node?',
      `Are you sure you want to permanently delete node "${seat.seatNumber}" (ID: ${seat.id})?`,
      async () => {
        setLoading(true);
        try {
          await MockDb.deleteRecord('SEATS', seat.id);
          await onUpdate();
          setSelectedSeatForInspect(null);
          showDialog('INFO', 'Node Removed', `Seat node ${seat.seatNumber} removed from hardware matrix.`);
        } finally {
          setLoading(false);
        }
      }
    );
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Export CSV Manifest
  const handleExportCsv = () => {
    if (seats.length === 0) {
      showDialog('INFO', 'No Data', 'No seat records to export.');
      return;
    }
    const headers = ['Seat ID', 'Sector / Cabin', 'Seat Number', 'Hardware Class', 'Base Price', 'Status', 'Occupant ID', 'Occupant Name'];
    const rows = seats.map(s => {
      const occupant = users.find(u => u.id === s.currentUserId || u.id === s.seattemporaryuserid);
      return [
        `"${s.id}"`,
        `"${s.cabinId}"`,
        `"${s.seatNumber}"`,
        `"${s.type}"`,
        s.price || 0,
        `"${s.status}"`,
        `"${s.currentUserId || s.seattemporaryuserid || ''}"`,
        `"${s.tempUserName || occupant?.name || ''}"`
      ];
    });

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Hardware_Matrix_Manifest_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Filtered Seats for Inspector & Matrix
  const filteredSeats = useMemo(() => {
    return seats.filter(s => {
      // Cabin filter
      if (filterCabin !== 'ALL' && s.cabinId !== filterCabin) return false;
      // Status filter
      if (filterStatus === 'ACTIVE' && s.status !== SeatStatus.ACTIVE) return false;
      if (filterStatus === 'BOOKED' && (s.status !== SeatStatus.BOOKED && s.status !== SeatStatus.TEMPORARY_BOOKED && !s.currentUserId && !s.seattemporaryuserid)) return false;
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchNumber = String(s.seatNumber || '').toLowerCase().includes(q);
        const matchId = String(s.id || '').toLowerCase().includes(q);
        const matchCabin = String(s.cabinId || '').toLowerCase().includes(q);
        return matchNumber || matchId || matchCabin;
      }
      return true;
    });
  }, [seats, filterCabin, filterStatus, searchQuery]);

  // Seats for Stickers
  const stickerSeats = useMemo(() => {
    if (stickerSector === 'ALL') {
      if (selectedSeatsForStickers.length > 0) {
        return seats.filter(s => selectedSeatsForStickers.includes(s.id));
      }
      return seats;
    }
    return seats.filter(s => s.cabinId === stickerSector);
  }, [seats, stickerSector, selectedSeatsForStickers]);

  // Direct Print A4 Desk Stickers Sheet
  const handlePrintStickersSheet = () => {
    if (!printableStickersRef.current) return;
    printHtmlElementDirect('layout-printable-stickers', {
      title: `Desk_QR_Stickers_${stickerSector}`,
      format: 'A4',
      inkSafe: true,
      extraCss: `
        @page { size: A4 portrait; margin: 6mm; }
        #layout-printable-stickers > div,
        #layout-printable-stickers [class*="rounded"] {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
      `
    });
  };

  const toggleCabinSelection = (id: string) => {
    setSelectedCabinsToPurge(prev => prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]);
  };

  const selectAllCabins = () => {
    setSelectedCabinsToPurge([...existingCabins]);
  };

  const getStatusBadge = (seat: Seat) => {
    if (seat.status === SeatStatus.MAINTENANCE) {
      return <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30">Deactivated</span>;
    }
    if (seat.currentUserId || seat.status === SeatStatus.BOOKED) {
      return <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">Permanent Booked</span>;
    }
    if (seat.seattemporaryuserid || seat.status === SeatStatus.TEMPORARY_BOOKED) {
      return <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">Temporary Occupied</span>;
    }
    return <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">Vacant / Active</span>;
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 sm:space-y-8 animate-in fade-in duration-300 pb-24">
      
      {/* 🚀 DYNAMIC ACTION PROGRESS OVERLAY */}
      {loading && (
        <div className="fixed inset-0 z-[10002] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-300">
          <div className="w-full max-w-md space-y-6 text-center bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-700 shadow-2xl">
            <div className="relative inline-block mx-auto">
              <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white/5 border-2 flex items-center justify-center shadow-2xl relative overflow-hidden ${
                activeAction === 'PURGE' ? 'border-rose-500/40 text-rose-500' :
                activeAction === 'NORMALIZE' ? 'border-amber-500/40 text-amber-400' :
                'border-indigo-500/40 text-indigo-400'
              }`}>
                {activeAction === 'PURGE' ? <Trash2 className="w-8 h-8 sm:w-10 sm:h-10 animate-pulse" /> : 
                 activeAction === 'NORMALIZE' ? <RefreshCw className="w-8 h-8 sm:w-10 sm:h-10 animate-spin text-amber-400" /> :
                 <Cpu className="w-8 h-8 sm:w-10 sm:h-10 animate-pulse" />}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">
                {activeAction === 'PURGE' ? 'Registry Purge in Progress' : 
                 activeAction === 'NORMALIZE' ? 'Normalizing Hardware Seat IDs' :
                 'Hardware Node Synthesis'}
              </h3>
              <p className={`text-xs font-black uppercase tracking-wider ${
                activeAction === 'PURGE' ? 'text-rose-400' : 
                activeAction === 'NORMALIZE' ? 'text-amber-400' : 
                'text-indigo-400'
              }`}>
                Processing Sector: Cabin {generationProgress.currentCabin || '...'}
              </p>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex justify-between items-end">
                <div className="text-left">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Operation Progress</p>
                  <p className="text-3xl sm:text-4xl font-black font-mono text-white">
                    {Math.round((generationProgress.current / (generationProgress.total || 1)) * 100)}%
                  </p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase font-mono tracking-wider ${
                  activeAction === 'PURGE' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 
                  activeAction === 'NORMALIZE' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                  'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                }`}>
                  {activeAction === 'PURGE' ? 'Purging' : 
                   activeAction === 'NORMALIZE' ? 'Normalizing' : 
                   'Synthesizing'}
                </span>
              </div>

              <div className="h-3 w-full bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-700">
                <div 
                  className={`h-full rounded-full transition-all duration-300 ${
                    activeAction === 'PURGE' ? 'bg-rose-500' : 
                    activeAction === 'NORMALIZE' ? 'bg-amber-500' : 
                    'bg-indigo-500'
                  }`} 
                  style={{ width: `${(generationProgress.current / (generationProgress.total || 1)) * 100}%` }}
                />
              </div>

              <p className="text-xs font-bold text-slate-400 uppercase tracking-wide">
                {generationProgress.current} of {generationProgress.total} Nodes Managed
              </p>
            </div>
          </div>
        </div>
      )}

      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3.5">
          <div className={`p-3 sm:p-3.5 rounded-2xl shadow-md ${
            isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
            isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
            isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
            'bg-indigo-600 text-white'
          }`}>
            <Server className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className={`text-xl sm:text-2xl md:text-3xl font-black uppercase tracking-tight leading-none ${colors.heading}`}>
                Hardware Setup (हार्डवेयर सेटअप)
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${colors.badge}`}>
                Clean ID Matrix v5.2
              </span>
            </div>
            <p className={`text-xs sm:text-sm font-semibold uppercase tracking-wider mt-1.5 flex items-center gap-1.5 ${colors.description}`}>
              <Cpu className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
              <span>Deterministic Hardware Node Synthesis & Physical Seat Infrastructure</span>
            </p>
          </div>
        </div>

        {/* Global Registry Summary Badges & Quick CSV */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${colors.cardBorder} ${colors.cardBg}`}>
            <HardDrive className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
            <div className="text-left">
              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Total Nodes</p>
              <p className={`text-sm font-black font-mono leading-none ${colors.subheading}`}>{seats.length}</p>
            </div>
          </div>

          <div className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${colors.cardBorder} ${colors.cardBg}`}>
            <Layers3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <div className="text-left">
              <p className={`text-[9px] font-black uppercase tracking-wider ${colors.label}`}>Sectors</p>
              <p className={`text-sm font-black font-mono leading-none ${colors.subheading}`}>{existingCabins.length}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className={`px-3 py-2 rounded-xl border flex items-center gap-1.5 text-xs font-black uppercase transition-all cursor-pointer shadow-sm ${
              isRoyal ? 'bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/30' :
              isLuxury ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/30' :
              isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700' :
              'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>CSV Export</span>
          </button>
        </div>
      </div>

      {/* ⚠️ LEGACY ID CLEANER BANNER (If any seat has -c1rlzs or messy tail) */}
      {legacySeats.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in slide-in-from-top-2">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-500 text-black shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-black uppercase tracking-tight text-amber-800 dark:text-amber-200">
                Legacy Seat IDs Detected ({legacySeats.length} Nodes)
              </p>
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300/80 leading-relaxed mt-0.5">
                Some seats in your database contain random hash suffixes (e.g. <span className="font-mono font-bold bg-amber-500/20 px-1 py-0.5 rounded">{legacySeats[0]?.id}</span>). You can normalize all of them to the clean <span className="font-mono font-bold bg-emerald-500/20 px-1 py-0.5 rounded text-emerald-700 dark:text-emerald-300">s&#123;Timestamp&#125;-&#123;Cabin&#125;-&#123;Number&#125;</span> format with 1 click.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleNormalizeLegacyIds}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-black shrink-0 flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Normalize {legacySeats.length} IDs</span>
          </button>
        </div>
      )}

      {/* NAVIGATION TABS */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setCurrentTab('SYNTHESIS')}
          className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
            currentTab === 'SYNTHESIS' ? colors.tabActive : colors.tabInactive
          }`}
        >
          <Cpu className="w-4 h-4" />
          <span>Batch Synthesis (बैच सिंथेसिस)</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('QUICK_ADD')}
          className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
            currentTab === 'QUICK_ADD' ? colors.tabActive : colors.tabInactive
          }`}
        >
          <PlusSquare className="w-4 h-4" />
          <span>Single Node (सिंगल नोड)</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('INSPECTOR')}
          className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
            currentTab === 'INSPECTOR' ? colors.tabActive : colors.tabInactive
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Node Matrix & Inspector (लाइव ग्रिड)</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('STICKERS')}
          className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
            currentTab === 'STICKERS' ? colors.tabActive : colors.tabInactive
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Desk QR Stickers (डेस्क स्टिकर)</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('TOOLS')}
          className={`px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
            currentTab === 'TOOLS' ? colors.tabActive : colors.tabInactive
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Sector Purge & Registry Tools</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: BATCH NODE SYNTHESIS */}
      {/* ========================================================================= */}
      {currentTab === 'SYNTHESIS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start animate-in fade-in">
          
          {/* LEFT: NODE SYNTHESIS ENGINE (Span 5) */}
          <div className="lg:col-span-5">
            <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-indigo-600 shadow-md ${colors.cardBorder} ${colors.cardBg} space-y-6`}>
              
              {/* Panel Header */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className={`text-base sm:text-lg font-black uppercase tracking-tight ${colors.heading}`}>
                      Node Synthesis Engine
                    </h4>
                    <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
                      Batch Generate Hardware Nodes with Clean ID Protocol
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${colors.badge}`}>
                  Synthesis
                </span>
              </div>

              {/* Clean ID Notification Box */}
              <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                    Clean ID Protocol Active
                  </p>
                  <span className="text-[9px] font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    s&#123;Timestamp&#125;-&#123;Cabin&#125;-&#123;Number&#125;
                  </span>
                </div>
                <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                  Sample ID: <span className="text-emerald-600 dark:text-emerald-400">{sampleCleanId}</span>
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Strictly deterministic format. No random hashes (e.g. -c1rlzs) will be appended.
                </p>
              </div>

              {/* Target Sectors / Cabins Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Target Sectors / Cabins (Comma Separated)</label>
                  <span className={`text-[10px] font-bold uppercase ${colors.description}`}>e.g. A, B, C or VIP</span>
                </div>
                
                <div className="relative">
                  <LayoutGrid className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="text" 
                    className={`w-full pl-10 pr-4 py-3 rounded-xl font-mono font-bold text-sm uppercase tracking-wider outline-none transition-all ${colors.inputBg}`} 
                    placeholder="A, B, C" 
                    value={data.cabinIds} 
                    onChange={e => setData({ ...data, cabinIds: e.target.value })} 
                  />
                </div>

                {/* Quick Add Existing Cabin Tags */}
                {existingCabins.length > 0 && (
                  <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${colors.label}`}>Quick Add:</span>
                    {existingCabins.map(c => {
                      const isIncluded = parsedCabins.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => handleQuickAddCabin(c)}
                          disabled={isIncluded}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1 border ${
                            isIncluded 
                              ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30 opacity-75 cursor-default'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer'
                          }`}
                        >
                          {isIncluded ? <Check className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                          <span>Cabin {c}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mode Selector Tabs */}
              <div className="p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-1">
                <button 
                  type="button"
                  onClick={() => setMode('APPEND')} 
                  className={`py-2.5 rounded-lg text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    mode === 'APPEND' ? colors.tabActive : colors.tabInactive
                  }`}
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>Sequential Append (क्रमबद्ध जोड़ें)</span>
                </button>
                <button 
                  type="button"
                  onClick={() => setMode('RANGE')} 
                  className={`py-2.5 rounded-lg text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    mode === 'RANGE' ? colors.tabActive : colors.tabInactive
                  }`}
                >
                  <Grid className="w-4 h-4" />
                  <span>Fixed Range (निश्चित सीमा)</span>
                </button>
              </div>

              {/* Parameter Inputs & Summary Card */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                
                {/* Numeric Config */}
                <div className="sm:col-span-7 space-y-4">
                  {mode === 'APPEND' ? (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className={labelClass}>Nodes to Generate (per sector)</label>
                        <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-cyan-400">+{appendCount} Nodes</span>
                      </div>
                      <div className="relative">
                        <Hash className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="number" 
                          min="1"
                          className={`w-full pl-10 pr-4 py-2.5 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                          value={appendCount} 
                          onChange={e => setAppendCount(parseInt(e.target.value) || 0)} 
                        />
                      </div>
                      
                      {/* 1-Tap Quick Batch Presets */}
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        <span className={`text-[9px] font-bold uppercase tracking-wider ${colors.label}`}>Quick Presets:</span>
                        {[5, 10, 20, 25, 50, 100].map(cnt => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setAppendCount(cnt)}
                            className={`px-2 py-0.5 rounded-lg text-[9.5px] font-mono font-bold transition-all border cursor-pointer ${
                              appendCount === cnt
                                ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                            }`}
                          >
                            +{cnt}
                          </button>
                        ))}
                      </div>

                      <p className={`text-[10px] font-medium mt-1.5 leading-tight ${colors.description}`}>
                        Auto-detects highest existing node in each sector and appends {appendCount} new seats sequentially.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Start Number</label>
                        <input 
                          type="number" 
                          min="1"
                          className={`w-full px-3 py-2.5 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                          value={data.start} 
                          onChange={e => setData({ ...data, start: parseInt(e.target.value) || 0 })} 
                        />
                      </div>
                      <div>
                        <label className={labelClass}>End Number</label>
                        <input 
                          type="number" 
                          min="1"
                          className={`w-full px-3 py-2.5 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                          value={data.end} 
                          onChange={e => setData({ ...data, end: parseInt(e.target.value) || 0 })} 
                        />
                      </div>
                    </div>
                  )}

                  {/* Hardware Class & Monthly Price */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Hardware Class</label>
                      <select 
                        className={`w-full px-3 py-2.5 rounded-xl font-bold text-xs outline-none transition-all ${colors.inputBg}`} 
                        value={data.type} 
                        onChange={e => setData({ ...data, type: e.target.value as SeatType })}
                      >
                        {Object.values(SeatType).map(t => (
                          <option key={t} value={t} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Base Price (₹/Month)</label>
                      <input 
                        type="number" 
                        min="0"
                        className={`w-full px-3 py-2.5 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                        value={data.price} 
                        onChange={e => setData({ ...data, price: parseInt(e.target.value) || 0 })} 
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Synthesis Calculation Box */}
                <div className="sm:col-span-5">
                  <div className={`h-full p-4 rounded-2xl border flex flex-col justify-center items-center text-center space-y-1.5 ${
                    isRoyal 
                      ? 'bg-[#001438]/80 border-[#D4AF37]/30' 
                      : isLuxury 
                      ? 'bg-[#15151c]/80 border-amber-500/30' 
                      : isDark 
                      ? 'bg-slate-800/40 border-slate-700' 
                      : 'bg-indigo-50/50 border-indigo-100'
                  }`}>
                    <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <p className={`text-[10px] font-black uppercase tracking-wider ${colors.label}`}>
                      Total in Scope
                    </p>
                    <p className="text-3xl sm:text-4xl font-black font-mono text-indigo-600 dark:text-cyan-400 leading-none">
                      {plannedSeatsData.list.length}
                    </p>
                    <div className="flex flex-col gap-0.5 pt-1 font-mono text-[9px] font-bold">
                      <span className="text-emerald-500 flex items-center justify-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        ✨ {plannedSeatsData.newCount} New Nodes
                      </span>
                      <span className="text-amber-500 flex items-center justify-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        ⚡ {plannedSeatsData.existingCount} In Registry
                      </span>
                    </div>
                    <p className="text-[9px] font-mono text-slate-400 pt-0.5">
                      Rate: ₹{data.price || 0}/seat
                    </p>
                  </div>
                </div>

              </div>

              {/* Protection Toggle */}
              <div 
                onClick={() => setPreserveData(!preserveData)}
                className={`p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between gap-3 ${
                  preserveData 
                    ? 'bg-emerald-500/10 border-emerald-500/30' 
                    : 'bg-rose-500/10 border-rose-500/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`p-2.5 rounded-xl shrink-0 text-white ${preserveData ? 'bg-emerald-600' : 'bg-rose-600'}`}>
                    {preserveData ? <ShieldCheck className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className={`text-xs sm:text-sm font-black uppercase tracking-tight ${colors.subheading}`}>
                        {preserveData ? 'Active Node Protection' : 'Overwrite Mode Enabled'}
                      </p>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded font-mono ${
                        preserveData ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                      }`}>
                        {preserveData ? 'PROTECTED' : 'OVERWRITE'}
                      </span>
                    </div>
                    <p className={`text-[11px] font-medium leading-tight mt-0.5 ${colors.description}`}>
                      {preserveData 
                        ? 'Safeguards existing member bookings & allocations from being modified.' 
                        : 'WARNING: Resets status of existing nodes in the selected range.'}
                    </p>
                  </div>
                </div>

                <div className={`w-13 h-7.5 rounded-full relative transition-all shadow-inner shrink-0 ${
                  preserveData ? 'bg-emerald-600' : 'bg-rose-600'
                }`}>
                  <div className={`absolute top-1 w-5.5 h-5.5 bg-white rounded-full transition-all shadow-md flex items-center justify-center ${
                    preserveData ? 'right-1' : 'left-1'
                  }`}>
                    {preserveData ? <ShieldCheck className="w-3 h-3 text-emerald-600" /> : <AlertTriangle className="w-3 h-3 text-rose-600" />}
                  </div>
                </div>
              </div>

              {/* Execute Button */}
              <button
                type="button"
                onClick={handleBulkCreate}
                disabled={loading || plannedSeatsData.list.length === 0}
                className={`w-full py-3.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md disabled:opacity-50 disabled:cursor-not-allowed ${
                  isRoyal ? 'bg-[#D4AF37] text-[#001033] hover:bg-[#e6bf47]' :
                  isLuxury ? 'bg-amber-500 text-black hover:bg-amber-400' :
                  isDark ? 'bg-indigo-600 text-white hover:bg-indigo-500' :
                  'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              >
                <Play className="w-4 h-4" />
                <span>Execute Synthesis ({plannedSeatsData.newCount} New • {plannedSeatsData.list.length} Total Scope)</span>
              </button>

            </Card>
          </div>

          {/* RIGHT: LIVE NODE GENERATION PREVIEW MATRIX (Span 7) */}
          <div className="lg:col-span-7 space-y-6">
            <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-2 shadow-lg ${colors.cardBorder} ${colors.cardBg} space-y-4`}>
              
              {/* Preview Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <Eye className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className={`text-base sm:text-lg font-black uppercase tracking-tight ${colors.heading}`}>
                        Live Synthesis Preview (लाइव प्रीव्यू)
                      </h4>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                        Real-Time Diff
                      </span>
                    </div>
                    <p className={`text-xs font-semibold mt-0.5 ${colors.description}`}>
                      देखें कौन सी सीटें नई बनेंगी vs कौन सी पहले से डेटाबेस में मौजूद हैं
                    </p>
                  </div>
                </div>

                {/* Quick Synthesis Button directly on Preview Header */}
                <button
                  type="button"
                  onClick={handleBulkCreate}
                  disabled={loading || plannedSeatsData.list.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md cursor-pointer transition-all active:scale-95 disabled:opacity-50 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Synthesize ({plannedSeatsData.newCount} New)</span>
                </button>
              </div>

              {/* 4 LIVE SUMMARY STATS CARDS */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {/* Stat 1: Total Target */}
                <div className="p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/40 text-left">
                  <p className="text-[9px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Total Scope
                  </p>
                  <p className="text-xl sm:text-2xl font-black font-mono text-indigo-900 dark:text-white leading-tight mt-0.5">
                    {plannedSeatsData.list.length}
                  </p>
                  <p className="text-[9px] font-bold text-slate-500 truncate">
                    {parsedCabins.length} Sector(s)
                  </p>
                </div>

                {/* Stat 2: New Nodes to Generate */}
                <div className="p-3 rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/40 text-left shadow-xs">
                  <div className="flex items-center justify-between">
                    <p className="text-[9px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      ✨ New to Generate
                    </p>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <p className="text-xl sm:text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 leading-tight mt-0.5">
                    +{plannedSeatsData.newCount}
                  </p>
                  <p className="text-[9px] font-bold text-emerald-600/80 truncate">
                    नई सीटें जुड़ेंगी
                  </p>
                </div>

                {/* Stat 3: Already Existing Nodes */}
                <div className="p-3 rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 text-left shadow-xs">
                  <div className="flex items-center justify-between">
                    <p className="text-[9px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      ⚡ Already in DB
                    </p>
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                  </div>
                  <p className="text-xl sm:text-2xl font-black font-mono text-amber-600 dark:text-amber-400 leading-tight mt-0.5">
                    {plannedSeatsData.existingCount}
                  </p>
                  <p className="text-[9px] font-bold text-amber-700/80 dark:text-amber-300/80 truncate">
                    पहले से मौजूद हैं
                  </p>
                </div>

                {/* Stat 4: Occupied / Protected Nodes */}
                <div className="p-3 rounded-2xl bg-rose-500/10 border-2 border-rose-500/30 text-left shadow-xs">
                  <div className="flex items-center justify-between">
                    <p className="text-[9px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                      🔒 Booked/Protected
                    </p>
                    <Lock className="w-3 h-3 text-rose-500" />
                  </div>
                  <p className="text-xl sm:text-2xl font-black font-mono text-rose-600 dark:text-rose-400 leading-tight mt-0.5">
                    {plannedSeatsData.occupiedCount}
                  </p>
                  <p className="text-[9px] font-bold text-rose-700/80 dark:text-rose-300/80 truncate">
                    सुरक्षित सदस्य सीटें
                  </p>
                </div>
              </div>

              {/* FILTER & SEARCH TOOLBAR */}
              <div className="space-y-2 pt-1">
                {/* Status Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[11px] font-mono font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewFilter('ALL')}
                    className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
                      previewFilter === 'ALL'
                        ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    All ({plannedSeatsData.list.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewFilter('NEW_ONLY')}
                    className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer shrink-0 flex items-center gap-1 ${
                      previewFilter === 'NEW_ONLY'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>✨ New Only ({plannedSeatsData.newCount})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewFilter('EXISTING_ONLY')}
                    className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer shrink-0 flex items-center gap-1 ${
                      previewFilter === 'EXISTING_ONLY'
                        ? 'bg-amber-600 text-white border-amber-500 shadow-xs'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span>⚡ Already in DB ({plannedSeatsData.existingCount})</span>
                  </button>

                  {plannedSeatsData.occupiedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setPreviewFilter('OCCUPIED_ONLY')}
                      className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer shrink-0 flex items-center gap-1 ${
                        previewFilter === 'OCCUPIED_ONLY'
                          ? 'bg-rose-600 text-white border-rose-500 shadow-xs'
                          : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20'
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      <span>🔒 Booked ({plannedSeatsData.occupiedCount})</span>
                    </button>
                  )}
                </div>

                {/* Search & Sector Filter */}
                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <div className="relative flex-1 w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={previewSearch}
                      onChange={e => setPreviewSearch(e.target.value)}
                      placeholder="Search preview seat # (e.g. A-12, B-5) or student name..."
                      className={`w-full pl-9 pr-7 py-2 rounded-xl text-xs font-mono font-bold transition-all outline-none ${colors.inputBg}`}
                    />
                    {previewSearch && (
                      <button
                        type="button"
                        onClick={() => setPreviewSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Sector Filter Chips */}
                  {parsedCabins.length > 1 && (
                    <div className="flex items-center gap-1 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setPreviewCabinFilter('ALL')}
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase border cursor-pointer ${
                          previewCabinFilter === 'ALL'
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-black border-transparent'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        All Sectors
                      </button>
                      {parsedCabins.map(cab => (
                        <button
                          key={cab}
                          type="button"
                          onClick={() => setPreviewCabinFilter(cab)}
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase border cursor-pointer ${
                            previewCabinFilter === cab
                              ? 'bg-indigo-600 text-white border-indigo-500'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          Cabin {cab}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* VISUAL SEAT PREVIEW MATRIX GRID */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-3 bg-slate-50/50 dark:bg-black/20">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-slate-800/80 text-[10px] font-mono font-bold text-slate-500">
                  <span>Displaying {filteredPreviewSeats.length} of {plannedSeatsData.list.length} Nodes</span>
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      New Node
                    </span>
                    <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      In DB (Free)
                    </span>
                    <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                      <Lock className="w-2.5 h-2.5 text-rose-500" />
                      In DB (Booked)
                    </span>
                  </div>
                </div>

                {filteredPreviewSeats.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[440px] overflow-y-auto pr-1 custom-scrollbar">
                    {filteredPreviewSeats.map((node) => {
                      const isNew = node.status === 'NEW';
                      const isOccupied = node.status === 'EXISTING_OCCUPIED';
                      const isVacant = node.status === 'EXISTING_VACANT';
                      const isMaint = node.status === 'EXISTING_MAINTENANCE';

                      return (
                        <div
                          key={node.seatNumber}
                          onClick={() => setPreviewSelectedNode(node)}
                          className={`p-3 rounded-2xl border-2 transition-all relative overflow-hidden flex flex-col justify-between cursor-pointer group shadow-xs hover:scale-[1.02] active:scale-95 ${
                            isNew 
                              ? 'bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent border-emerald-500/60 hover:border-emerald-400 hover:shadow-[0_0_15px_rgba(16,185,129,0.3)]' 
                              : isOccupied 
                                ? 'bg-gradient-to-br from-rose-500/15 via-rose-500/5 to-transparent border-rose-500/60 hover:border-rose-400 hover:shadow-[0_0_15px_rgba(244,63,94,0.3)]' 
                                : isMaint 
                                  ? 'bg-gradient-to-br from-orange-500/15 via-orange-500/5 to-transparent border-orange-500/50 hover:border-orange-400'
                                  : 'bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent border-amber-500/40 hover:border-amber-400'
                          }`}
                        >
                          {/* Top Tag & Status */}
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[8px] font-black uppercase font-mono tracking-wider ${
                              isNew
                                ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-xs'
                                : isOccupied
                                  ? 'bg-rose-500 text-white font-extrabold shadow-xs'
                                  : isMaint
                                    ? 'bg-orange-500 text-slate-950 font-extrabold shadow-xs'
                                    : 'bg-amber-500 text-slate-950 font-extrabold shadow-xs'
                            }`}>
                              {isNew ? (
                                <>
                                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                                  <span>+ NEW NODE</span>
                                </>
                              ) : isOccupied ? (
                                <>
                                  <Lock className="w-2.5 h-2.5 shrink-0" />
                                  <span>🔒 BOOKED</span>
                                </>
                              ) : isMaint ? (
                                <>
                                  <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                  <span>INACTIVE</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-2.5 h-2.5 shrink-0" />
                                  <span>✓ IN SYSTEM</span>
                                </>
                              )}
                            </span>

                            <span className="text-[9px] font-mono font-bold text-slate-400 dark:text-slate-500">
                              Sector {node.cabinId}
                            </span>
                          </div>

                          {/* Large Seat Number Display */}
                          <div className="py-1">
                            <div className="flex items-baseline gap-1.5">
                              <h5 className="text-xl sm:text-2xl font-black font-mono tracking-tight text-slate-900 dark:text-white leading-none">
                                {node.seatNumber}
                              </h5>
                              <span className="text-[9px] font-mono text-slate-500 uppercase">
                                {node.type}
                              </span>
                            </div>
                            
                            {/* Contextual Status Sub-Label */}
                            {isNew ? (
                              <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-1 leading-tight flex items-center gap-1">
                                <span>✨ नई सीट तैयार होगी</span>
                              </p>
                            ) : isOccupied ? (
                              <div className="mt-1 space-y-0.5">
                                <p className="text-[10.5px] font-black text-rose-600 dark:text-rose-400 truncate flex items-center gap-1">
                                  <UserIcon className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{node.occupantName}</span>
                                </p>
                                {node.occupantPhone && (
                                  <p className="text-[9px] font-mono text-slate-500 truncate flex items-center gap-1">
                                    <Phone className="w-2.5 h-2.5" />
                                    <span>{node.occupantPhone}</span>
                                  </p>
                                )}
                              </div>
                            ) : (
                              <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-1 leading-tight">
                                ⚡ पहले से खाली मौजूद है
                              </p>
                            )}
                          </div>

                          {/* Bottom Rate & Protection Pill */}
                          <div className="pt-2 mt-1 border-t border-black/5 dark:border-white/10 flex items-center justify-between text-[9px] font-mono">
                            <span className="font-bold text-slate-600 dark:text-slate-400">
                              ₹{node.price}/mo
                            </span>
                            <span className={`font-bold ${
                              isNew 
                                ? 'text-emerald-600 dark:text-emerald-400' 
                                : isOccupied 
                                  ? 'text-rose-600 dark:text-rose-400' 
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}>
                              {isNew ? 'Will Generate' : (isOccupied ? 'Safe Protected' : 'Will Update')}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-12 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-800">
                    <Search className="w-7 h-7 text-slate-400 mx-auto mb-1.5" />
                    <p className={`text-xs font-bold uppercase ${colors.description}`}>No nodes match the selected filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewFilter('ALL');
                        setPreviewCabinFilter('ALL');
                        setPreviewSearch('');
                      }}
                      className="mt-2 text-[10px] font-mono font-bold text-indigo-600 dark:text-cyan-400 underline cursor-pointer"
                    >
                      Clear Preview Filters
                    </button>
                  </div>
                )}
              </div>

              {/* Collapsible Sector Matrix Overview */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-600 dark:text-cyan-400" />
                    <span className={`text-xs font-black uppercase tracking-tight ${colors.heading}`}>
                      Current Sectors in System ({existingCabins.length})
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 font-bold">
                    Total Existing: {seats.length} Nodes
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {existingCabins.map(cabinId => {
                    const count = cabinNodeCounts[cabinId] || 0;
                    const cabinSeats = seats.filter(s => s.cabinId === cabinId);
                    const occupied = cabinSeats.filter(s => s.currentUserId || s.seattemporaryuserid || s.status === SeatStatus.BOOKED).length;
                    const vacant = count - occupied;
                    const nextNum = getNextSeatNumber(cabinId);

                    return (
                      <div 
                        key={cabinId}
                        className={`p-2.5 rounded-xl border flex items-center justify-between text-left ${
                          isDark || isRoyal || isLuxury ? 'bg-slate-800/40 border-slate-700/60' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-indigo-600/10 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center font-black text-xs">
                            {cabinId}
                          </div>
                          <div>
                            <p className={`text-xs font-black uppercase leading-tight ${colors.subheading}`}>Cabin {cabinId}</p>
                            <p className="text-[9px] text-slate-400 font-mono">Next: #{nextNum}</p>
                          </div>
                        </div>

                        <div className="text-right leading-tight">
                          <p className="text-xs font-mono font-black text-slate-800 dark:text-slate-200">{count}</p>
                          <p className="text-[8.5px] font-bold text-emerald-600">{vacant} free</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </Card>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: SINGLE NODE QUICK ADD */}
      {/* ========================================================================= */}
      {currentTab === 'QUICK_ADD' && (
        <div className="max-w-2xl mx-auto animate-in fade-in space-y-6">
          <Card theme={theme} className={`p-6 sm:p-8 rounded-3xl border-t-4 border-t-emerald-600 shadow-md ${colors.cardBorder} ${colors.cardBg} space-y-6`}>
            <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                <PlusSquare className="w-5 h-5" />
              </div>
              <div>
                <h4 className={`text-lg font-black uppercase tracking-tight ${colors.heading}`}>
                  Add Single Hardware Node (सिंगल सीट जोड़ें)
                </h4>
                <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
                  Create a standalone seat with auto-generated Clean ID
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Sector / Cabin ID</label>
                  <input 
                    type="text" 
                    className={`w-full px-3.5 py-2.5 rounded-xl font-bold font-mono text-sm uppercase outline-none transition-all ${colors.inputBg}`} 
                    placeholder="e.g. A, B, VIP" 
                    value={singleNode.cabinId} 
                    onChange={e => {
                      const cab = e.target.value.toUpperCase();
                      setSingleNode({ ...singleNode, cabinId: cab });
                    }} 
                  />
                </div>

                <div>
                  <label className={labelClass}>Seat Number</label>
                  <input 
                    type="text" 
                    className={`w-full px-3.5 py-2.5 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                    placeholder="e.g. 21 or A-21" 
                    value={singleNode.seatNumber} 
                    onChange={e => setSingleNode({ ...singleNode, seatNumber: e.target.value })} 
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Hardware Class</label>
                  <select 
                    className={`w-full px-3.5 py-2.5 rounded-xl font-bold text-xs outline-none transition-all ${colors.inputBg}`} 
                    value={singleNode.type} 
                    onChange={e => setSingleNode({ ...singleNode, type: e.target.value as SeatType })}
                  >
                    {Object.values(SeatType).map(t => (
                      <option key={t} value={t} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Monthly Price (₹)</label>
                  <input 
                    type="number" 
                    min="0"
                    className={`w-full px-3.5 py-2.5 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                    value={singleNode.price} 
                    onChange={e => setSingleNode({ ...singleNode, price: parseInt(e.target.value) || 0 })} 
                  />
                </div>
              </div>

              {/* ID Preview */}
              <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Auto-Generated Node ID</p>
                <p className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  s{Date.now()}-{String(singleNode.cabinId ?? '').toUpperCase() || 'C'}-{String(singleNode.seatNumber ?? '').replace(/^[A-Za-z]+-/, '') || '1'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCreateSingleNode}
                disabled={loading}
                className="w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
              >
                <Plus className="w-4 h-4" />
                <span>Register Hardware Node</span>
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: NODE MATRIX & LIVE INSPECTOR */}
      {/* ========================================================================= */}
      {currentTab === 'INSPECTOR' && (
        <div className="space-y-6 animate-in fade-in">
          
          {/* Filter Bar */}
          <div className="p-4 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-sm">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text"
                placeholder="Search seat number (e.g. C-320) or Node ID..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className={`w-full pl-10 pr-4 py-2 rounded-xl text-xs font-bold outline-none ${colors.inputBg}`}
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Cabin Filter */}
              <select
                value={filterCabin}
                onChange={e => setFilterCabin(e.target.value)}
                className={`px-3 py-2 rounded-xl text-xs font-bold outline-none ${colors.inputBg}`}
              >
                <option value="ALL">All Sectors ({seats.length})</option>
                {existingCabins.map(c => (
                  <option key={c} value={c}>Cabin {c} ({cabinNodeCounts[c] || 0})</option>
                ))}
              </select>

              {/* Status Filter */}
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className={`px-3 py-2 rounded-xl text-xs font-bold outline-none ${colors.inputBg}`}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Vacant / Available</option>
                <option value="BOOKED">Booked / Occupied</option>
              </select>
            </div>
          </div>

          {/* Results Summary */}
          <div className="flex items-center justify-between px-1 text-xs font-bold text-slate-500">
            <span>Showing {filteredSeats.length} of {seats.length} Hardware Nodes</span>
            {searchQuery && (
              <button 
                type="button"
                onClick={() => setSearchQuery('')} 
                className="text-indigo-600 hover:underline cursor-pointer"
              >
                Clear Search
              </button>
            )}
          </div>

          {/* Seat Grid */}
          {filteredSeats.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {filteredSeats.map(seat => {
                const isOccupied = !!seat.currentUserId || seat.status === SeatStatus.BOOKED;
                const isTemp = !!seat.seattemporaryuserid || seat.status === SeatStatus.TEMPORARY_BOOKED;
                const isMaint = seat.status === SeatStatus.MAINTENANCE;

                return (
                  <div
                    key={seat.id}
                    onClick={() => handleOpenInspect(seat)}
                    className={`p-3 rounded-2xl border-2 transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between h-32 hover:scale-[1.02] hover:shadow-md ${
                      isMaint ? 'bg-rose-500/10 border-rose-500/30' :
                      isOccupied ? 'bg-indigo-500/10 border-indigo-500/30' :
                      isTemp ? 'bg-amber-500/10 border-amber-500/30' :
                      'bg-emerald-500/10 border-emerald-500/30'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <span className="px-1.5 py-0.5 rounded font-mono text-[9px] font-black uppercase bg-black/10 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                        {seat.cabinId}
                      </span>
                      <span className={`w-2.5 h-2.5 rounded-full ${
                        isMaint ? 'bg-rose-500' :
                        isOccupied ? 'bg-indigo-600' :
                        isTemp ? 'bg-amber-500' :
                        'bg-emerald-500'
                      }`} />
                    </div>

                    <div className="my-auto text-center">
                      <p className="text-base sm:text-lg font-black font-mono tracking-tight text-slate-900 dark:text-white leading-tight">
                        {seat.seatNumber}
                      </p>
                      <p className="text-[9px] font-bold text-slate-500 uppercase truncate">
                        {seat.type}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-black/5 dark:border-white/5 text-[9px] font-mono text-slate-500">
                      <span>₹{seat.price || 0}</span>
                      <span className="truncate max-w-[70px]">{seat.id.substring(0, 10)}...</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-16 text-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-800">
              <LayoutGrid className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <p className={`text-sm font-bold uppercase ${colors.description}`}>No matching hardware nodes found.</p>
              <p className="text-xs text-slate-500 mt-1">Try adjusting your filters or search keywords.</p>
            </div>
          )}

          {/* NODE INSPECTOR MODAL */}
          {selectedSeatForInspect && (
            <div className="fixed inset-0 z-[10001] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
              <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95">
                
                {/* Modal Header */}
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-black uppercase text-slate-900 dark:text-white">
                        Node Inspector: {selectedSeatForInspect.seatNumber}
                      </h4>
                      <p className="text-xs text-slate-500 font-mono">Sector {selectedSeatForInspect.cabinId}</p>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setSelectedSeatForInspect(null)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
                  
                  {/* Clean Hardware ID Pill with 1-Click Copy */}
                  <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-300">Hardware Node Unique ID</span>
                      <button
                        type="button"
                        onClick={() => handleCopyId(selectedSeatForInspect.id)}
                        className="px-2 py-1 rounded-lg text-[10px] font-black uppercase bg-indigo-600 text-white flex items-center gap-1 hover:bg-indigo-700 transition-all cursor-pointer"
                      >
                        {copiedId === selectedSeatForInspect.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === selectedSeatForInspect.id ? 'Copied!' : 'Copy ID'}</span>
                      </button>
                    </div>
                    <p className="text-sm font-mono font-black text-slate-900 dark:text-white break-all">
                      {selectedSeatForInspect.id}
                    </p>
                  </div>

                  {/* Status & Quick Stats */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <p className="text-[9px] font-black uppercase text-slate-400">Current Status</p>
                      <div className="mt-1">{getStatusBadge(selectedSeatForInspect)}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <p className="text-[9px] font-black uppercase text-slate-400">Base Price</p>
                      <p className="text-base font-black font-mono text-slate-900 dark:text-white mt-0.5">
                        ₹{selectedSeatForInspect.price || 0} / mo
                      </p>
                    </div>
                  </div>

                  {/* Edit Form Toggle */}
                  {isEditingSeat ? (
                    <div className="p-4 rounded-2xl border-2 border-indigo-500/40 bg-indigo-50/20 dark:bg-indigo-950/20 space-y-4">
                      <p className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400">Edit Hardware Parameters</p>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Seat Number</label>
                          <input 
                            type="text"
                            value={editSeatForm.seatNumber}
                            onChange={e => setEditSeatForm({ ...editSeatForm, seatNumber: e.target.value })}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-bold ${colors.inputBg}`}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Sector / Cabin</label>
                          <input 
                            type="text"
                            value={editSeatForm.cabinId}
                            onChange={e => setEditSeatForm({ ...editSeatForm, cabinId: e.target.value.toUpperCase() })}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-bold ${colors.inputBg}`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Hardware Tier</label>
                          <select
                            value={editSeatForm.type}
                            onChange={e => setEditSeatForm({ ...editSeatForm, type: e.target.value as SeatType })}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-bold ${colors.inputBg}`}
                          >
                            {Object.values(SeatType).map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Price (₹)</label>
                          <input 
                            type="number"
                            value={editSeatForm.price}
                            onChange={e => setEditSeatForm({ ...editSeatForm, price: parseInt(e.target.value) || 0 })}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-bold ${colors.inputBg}`}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={handleSaveEditedSeat}
                          disabled={loading}
                          className="flex-1 py-2 rounded-xl text-xs font-black uppercase bg-indigo-600 text-white hover:bg-indigo-700 transition-all cursor-pointer"
                        >
                          Save Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingSeat(false)}
                          className="px-4 py-2 rounded-xl text-xs font-bold uppercase bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingSeat(true)}
                        className="flex-1 py-2.5 rounded-xl text-xs font-black uppercase bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-slate-300 dark:border-slate-700"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Parameters</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSingleSeat(selectedSeatForInspect)}
                        className="px-3.5 py-2.5 rounded-xl text-xs font-black uppercase bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 border border-rose-500/30 flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Node</span>
                      </button>
                    </div>
                  )}

                  {/* Mini Desk QR Sticker Preview */}
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-center space-y-3 bg-white dark:bg-slate-800/40">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Physical Desk QR Code Token
                    </p>
                    <div className="inline-block p-2 bg-white rounded-xl border-2 border-slate-900 shadow-sm">
                      <OfflineQrImg
                        value={`S100-SEAT-${selectedSeatForInspect.id}`}
                        size={120}
                        darkColor="#000000"
                        lightColor="#ffffff"
                        alt={`QR-${selectedSeatForInspect.seatNumber}`}
                        className="w-24 h-24 mx-auto"
                      />
                    </div>
                    <p className="text-xs font-black font-mono text-slate-900 dark:text-white">
                      Desk: {selectedSeatForInspect.seatNumber}
                    </p>
                  </div>

                </div>

              </div>
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: DESK QR STICKERS PRINT STUDIO */}
      {/* ========================================================================= */}
      {currentTab === 'STICKERS' && (
        <div className="space-y-6 animate-in fade-in">
          <Card theme={theme} className={`p-6 rounded-3xl border shadow-md ${colors.cardBorder} ${colors.cardBg} space-y-6`}>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h4 className={`text-lg font-black uppercase tracking-tight ${colors.heading}`}>
                    Desk QR Stickers Print Studio (डेस्क क्यूआर स्टिकर)
                  </h4>
                  <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
                    Print physical QR stickers to attach on study desks
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                {/* Sector Filter */}
                <select
                  value={stickerSector}
                  onChange={e => setStickerSector(e.target.value)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold outline-none ${colors.inputBg}`}
                >
                  <option value="ALL">All Sectors ({seats.length} Stickers)</option>
                  {existingCabins.map(c => (
                    <option key={c} value={c}>Sector {c} ({cabinNodeCounts[c] || 0} Stickers)</option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handlePrintStickersSheet}
                  disabled={stickerSeats.length === 0}
                  className="px-4 py-2 rounded-xl text-xs font-black uppercase bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-2 transition-all cursor-pointer shadow-md disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>Direct Print Sticker Sheet ({stickerSeats.length})</span>
                </button>
              </div>
            </div>

            {/* Printable Stickers Preview Area */}
            <div className="p-4 sm:p-6 rounded-2xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <div 
                id="layout-printable-stickers"
                ref={printableStickersRef}
                className="bg-white text-slate-900 p-6 sm:p-8 rounded-2xl shadow-inner grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4"
              >
                {stickerSeats.slice(0, 48).map(seat => (
                  <div 
                    key={seat.id}
                    className="p-3 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 flex flex-col items-center justify-between text-center space-y-2"
                  >
                    <div className="w-full border-b border-slate-300 pb-1">
                      <p className="text-[9px] font-black uppercase tracking-wider text-indigo-700 truncate">
                        {appSettings?.app_name || 'Super 100 Smart Library'}
                      </p>
                      <p className="text-xs font-black font-mono text-slate-900">
                        SEAT: {seat.seatNumber}
                      </p>
                    </div>

                    <div className="p-1 bg-white rounded-lg border border-slate-300">
                      <OfflineQrImg
                        value={`S100-SEAT-${seat.id}`}
                        size={96}
                        darkColor="#000000"
                        lightColor="#ffffff"
                        alt={`QR-${seat.seatNumber}`}
                        className="w-16 h-16 mx-auto"
                      />
                    </div>

                    <div className="w-full border-t border-slate-300 pt-1">
                      <p className="text-[8px] font-bold text-slate-500 uppercase">
                        Sector {seat.cabinId} • {seat.type}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {stickerSeats.length > 48 && (
                <p className="text-center text-xs font-bold text-slate-500 mt-4">
                  Showing preview of first 48 stickers. Filter by sector to print specific batches.
                </p>
              )}
            </div>

          </Card>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: SECTOR TOOLS & PURGE */}
      {/* ========================================================================= */}
      {currentTab === 'TOOLS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start animate-in fade-in">
          
          {/* REGISTRY PURGE (Full Width) */}
          <div className="lg:col-span-12">
            <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-rose-500 shadow-md ${colors.cardBorder} ${colors.cardBg} space-y-5`}>
              
              {/* Purge Header */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className={`text-base sm:text-lg font-black uppercase tracking-tight ${colors.heading}`}>
                      Registry Purge
                    </h4>
                    <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
                      Managed Decommission of Sectors
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${colors.badge}`}>
                  Purge
                </span>
              </div>

              {/* Purge Mode Tabs */}
              <div className="p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-1">
                <button 
                  type="button"
                  onClick={() => setPurgeMode('FULL')} 
                  className={`py-2 rounded-lg text-[11px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    purgeMode === 'FULL' ? 'bg-rose-600 text-white font-black shadow-md' : colors.tabInactive
                  }`}
                >
                  <span>Full Sector</span>
                </button>
                <button 
                  type="button"
                  onClick={() => setPurgeMode('RANGE')} 
                  className={`py-2 rounded-lg text-[11px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    purgeMode === 'RANGE' ? 'bg-rose-600 text-white font-black shadow-md' : colors.tabInactive
                  }`}
                >
                  <span>Node Range</span>
                </button>
              </div>

              {/* Range Inputs if RANGE mode */}
              {purgeMode === 'RANGE' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 animate-in fade-in">
                  <div>
                    <label className={labelClass}>Start Node #</label>
                    <input 
                      type="number" 
                      min="1"
                      className={`w-full px-3 py-2 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                      value={purgeRange.start} 
                      onChange={e => setPurgeRange({ ...purgeRange, start: parseInt(e.target.value) || 0 })} 
                    />
                  </div>
                  <div>
                    <label className={labelClass}>End Node #</label>
                    <input 
                      type="number" 
                      min="1"
                      className={`w-full px-3 py-2 rounded-xl font-bold font-mono text-sm outline-none transition-all ${colors.inputBg}`} 
                      value={purgeRange.end} 
                      onChange={e => setPurgeRange({ ...purgeRange, end: parseInt(e.target.value) || 0 })} 
                    />
                  </div>
                </div>
              )}

              {/* Target Sectors Selector */}
              <div className="space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className={labelClass}>
                    Select Sectors ({selectedCabinsToPurge.length}/{existingCabins.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button 
                      type="button"
                      onClick={selectAllCabins} 
                      className="text-[10px] font-black uppercase text-indigo-600 dark:text-cyan-400 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    {selectedCabinsToPurge.length > 0 && (
                      <>
                        <span className="text-slate-400">•</span>
                        <button 
                          type="button"
                          onClick={() => setSelectedCabinsToPurge([])} 
                          className="text-[10px] font-black uppercase text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {existingCabins.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[220px] overflow-y-auto pr-1">
                    {existingCabins.map(cabinId => {
                      const isSelected = selectedCabinsToPurge.includes(cabinId);
                      const count = cabinNodeCounts[cabinId] || 0;
                      return (
                        <button 
                          key={cabinId} 
                          type="button"
                          onClick={() => toggleCabinSelection(cabinId)} 
                          className={`p-3 rounded-xl border-2 transition-all flex flex-col items-center justify-center gap-1 text-center cursor-pointer ${
                            isSelected 
                              ? 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300 shadow-sm' 
                              : isDark || isRoyal || isLuxury
                              ? 'bg-slate-800/40 border-slate-700 text-slate-300 hover:border-slate-600'
                              : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="text-xs font-black uppercase">Cabin {cabinId}</span>
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 opacity-40 shrink-0" />
                            )}
                          </div>
                          <p className={`text-[10px] font-mono font-bold ${isSelected ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'}`}>
                            {count} Nodes
                          </p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 text-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-800">
                    <p className={`text-xs font-bold uppercase ${colors.description}`}>No registered cabins found in database.</p>
                  </div>
                )}
              </div>

              {/* Warning Box & Purge Button */}
              <div className="space-y-3 pt-2">
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300 uppercase leading-relaxed tracking-tight">
                    WARNING: Registry purge permanently deletes physical node links and allocated records for selected sectors.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSelectedPurge}
                  disabled={loading || selectedCabinsToPurge.length === 0}
                  className="w-full py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Bulk Purge Selected ({selectedCabinsToPurge.length} Sectors)</span>
                </button>
              </div>

            </Card>
          </div>

        </div>
      )}

    </div>
  );
};

export default LayoutManager;
