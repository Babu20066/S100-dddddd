import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Megaphone, Send, X, Pin, Clock, Users, Shield, User as UserIcon, 
  Tag, AlertCircle, RefreshCw, Trash2, MessageSquare, Wifi, 
  Sparkles, Check, Copy, ExternalLink, Calendar, CheckCircle, 
  ShieldAlert, Eye, Filter, Search, ChevronRight, Share2, 
  Layers, Bell, Smartphone, Radio, FileText, Zap, Phone, 
  SlidersHorizontal, ArrowRight, CornerDownRight, CheckSquare, Square,
  QrCode, Camera, Upload, Loader2
} from 'lucide-react';
import { Role, Broadcast, User, Booking } from '../../types';
import { Card, Button, Badge, AppTheme, formatIST } from '../../UI';
import { MockDb } from '../../services/mockDb';
import { Html5Qrcode } from 'html5-qrcode';
import { parseWifiQrString, startHtml5Camera } from '../utils/scannerHelper';
import { openWhatsAppMessage } from '../utils/whatsappHelper';

interface BroadcastManagerProps {
  theme: AppTheme;
  currentUser: User;
  broadcast?: Broadcast;
  users?: User[];
  bookings?: Booking[];
  onRefresh: () => void;
  onClose: () => void;
}

type ConsoleTab = 'COMPOSER' | 'TEMPLATES' | 'PREVIEW' | 'WHATSAPP_QUEUE' | 'HISTORY';
type PriorityLevel = 'NORMAL' | 'HIGH' | 'CRITICAL_EMERGENCY';

interface TemplateItem {
  id: string;
  title: string;
  category: Broadcast['type'];
  priority: PriorityLevel;
  targetRoles: Role[];
  message: string;
  wifiName?: string;
  wifiPassword?: string;
  isPinned?: boolean;
  expiryDays?: number;
  tagHindi: string;
  icon: any;
}

export const PRESET_TEMPLATES: TemplateItem[] = [
  {
    id: 'tpl-wifi',
    title: 'High-Speed WiFi Access Credentials (वाई-फाई पासवर्ड)',
    category: 'WIFI',
    priority: 'NORMAL',
    targetRoles: [Role.USER, Role.ADMIN],
    wifiName: 'Super100_HighSpeed_5G',
    wifiPassword: 'Study@Super100#2026',
    message: 'सभी सदस्यों को सूचित किया जाता है कि लाइब्रेरी में 5GHz हाई-स्पीड वाई-फाई नेटवर्क सक्रिय है। कृपया नीचे दिए गए क्रेडेंशियल्स का उपयोग कर अध्ययन हेतु कनेक्ट करें।',
    isPinned: true,
    expiryDays: 30,
    tagHindi: 'वाई-फाई लॉगिन',
    icon: Wifi
  },
  {
    id: 'tpl-maintenance',
    title: 'Electricity & Inverter Maintenance Alert (बिजली / मेंटेनेंस सूचना)',
    category: 'ALERT',
    priority: 'HIGH',
    targetRoles: [Role.USER, Role.ADMIN, Role.OWNER],
    message: 'आज दोपहर 02:00 PM से 03:00 PM तक मुख्य पावर ग्रिड एवं बैकअप जनरेटर का नियमित मेंटेनेंस कार्य रहेगा। इस दौरान एसी की गति धीमी रह सकती है। असुविधा के लिए खेद है।',
    isPinned: false,
    expiryDays: 1,
    tagHindi: 'बिजली/रखरखाव',
    icon: Zap
  },
  {
    id: 'tpl-holiday',
    title: 'Holiday Notice & Revised Library Timings (अवकाश व समय सारिणी)',
    category: 'ANNOUNCEMENT',
    priority: 'NORMAL',
    targetRoles: [Role.USER],
    message: 'आगामी त्योहार के उपलक्ष्य में लाइब्रेरी का समय सुबह 06:00 AM से रात्रि 11:00 PM तक रहेगा। विशेष अध्ययन कक्ष एवं वाई-फाई सुविधा 24/7 सुचारू रहेगी।',
    isPinned: true,
    expiryDays: 7,
    tagHindi: 'समय व अवकाश',
    icon: Calendar
  },
  {
    id: 'tpl-silence',
    title: 'Strict Silence & Code of Conduct (शांति व अनुशासन नियम)',
    category: 'ALERT',
    priority: 'HIGH',
    targetRoles: [Role.USER],
    message: 'कृपया ध्यान दें: मुख्य रीडिंग हॉल में फोन पर बात करना सख्त वर्जित है। फोन को साइलेंट मोड पर रखें और ईयरफोन/हेडफोन का वॉल्यूम नियंत्रित रखें। शांति बनाए रखें।',
    isPinned: true,
    expiryDays: 14,
    tagHindi: 'शांति व्यवस्था',
    icon: AlertCircle
  },
  {
    id: 'tpl-offer',
    title: 'Early Bird Membership Renewal Special Offer (रिन्यूअल विशेष छूट)',
    category: 'OFFER',
    priority: 'NORMAL',
    targetRoles: [Role.USER],
    message: 'अपनी सीट सुरक्षित रखें! समय से पहले सदस्यता नवीनीकरण (Renewal) कराने पर फ्लैट ₹200 की अतिरिक्त छूट एवं मनपसंद सीट लॉक करने की सुविधा उपलब्ध है। डेस्क पर संपर्क करें।',
    isPinned: false,
    expiryDays: 10,
    tagHindi: 'विशेष छूट ऑफर',
    icon: Tag
  },
  {
    id: 'tpl-audit',
    title: 'Seat Allocation Verification & ID Card Audit (सीट सत्यापन सूचना)',
    category: 'UPDATE',
    priority: 'NORMAL',
    targetRoles: [Role.USER, Role.ADMIN],
    message: 'सभी अध्ययनरत सदस्यों से अनुरोध है कि अपनी आवंटित सीट पर ही बैठें तथा डिजिटल/भौतिक ID कार्ड अपने पास रखें। आज शाम सीट ऑडिट एवं सत्यापन अभियान चलेगा।',
    isPinned: false,
    expiryDays: 3,
    tagHindi: 'सीट सत्यापन',
    icon: ShieldAlert
  },
  {
    id: 'tpl-amenities',
    title: 'RO Water & Air Conditioning Service Complete (पेयजल व एसी अपडेट)',
    category: 'UPDATE',
    priority: 'NORMAL',
    targetRoles: [Role.USER],
    message: 'RO वॉटर प्यूरीफायर एवं सभी केबिन के एयर कंडीशनर्स की सर्विसिंग और फिल्टर रिप्लेसमेंट पूर्ण हो चुकी है। स्वच्छ शीतल जल व सुखद वातावरण का लाभ लें।',
    isPinned: false,
    expiryDays: 5,
    tagHindi: 'सुविधा अपडेट',
    icon: Sparkles
  }
];

const BroadcastManager: React.FC<BroadcastManagerProps> = ({ 
  theme, 
  currentUser, 
  broadcast, 
  users = [], 
  bookings = [],
  onRefresh, 
  onClose 
}) => {
  const [activeTab, setActiveTab] = useState<ConsoleTab>(broadcast ? 'COMPOSER' : 'COMPOSER');

  // Parse WiFi credentials and clean message if encoded in the message field
  const wifiMatch = broadcast?.message?.match(/\[WIFI_HOTSPOT:SSID="([^"]*)" PASS="([^"]*)"\]/);
  const initialWifiName = wifiMatch ? wifiMatch[1] : (broadcast?.wifiName || '');
  const initialWifiPassword = wifiMatch ? wifiMatch[2] : (broadcast?.wifiPassword || '');
  const initialCleanMessage = broadcast?.message 
    ? broadcast.message.replace(/\[WIFI_HOTSPOT:SSID="[^"]*" PASS="[^"]*"\]/, '').trim()
    : '';

  // Form states
  const [title, setTitle] = useState(broadcast?.title || '');
  const [message, setMessage] = useState(initialCleanMessage || broadcast?.message || '');
  const [type, setType] = useState<Broadcast['type']>(broadcast?.type || 'ANNOUNCEMENT');
  const [priority, setPriority] = useState<PriorityLevel>('NORMAL');
  const [targetRoles, setTargetRoles] = useState<Role[]>(broadcast?.targetRoles || [Role.USER]);
  const [targetCabin, setTargetCabin] = useState<string>('ALL');
  const [isPinned, setIsPinned] = useState(broadcast?.isPinned || false);
  const [sendToMessenger, setSendToMessenger] = useState(true);
  const [sendWhatsAppDossier, setSendWhatsAppDossier] = useState(false);
  const [expiryDate, setExpiryDate] = useState(
    broadcast?.expiryDate ? new Date(broadcast.expiryDate).toISOString().split('T')[0] : ''
  );
  
  const [wifiName, setWifiName] = useState(initialWifiName || 'Super100_Study_5G');
  const [wifiPassword, setWifiPassword] = useState(initialWifiPassword || 'Study@2026');

  // Custom node / member selection state
  const [selectedAudienceType, setSelectedAudienceType] = useState<'ROLES' | 'ACTIVE_ONLY' | 'EXPIRING' | 'CABIN'>('ROLES');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [sentUserIds, setSentUserIds] = useState<string[]>([]);
  const [queueSearch, setQueueSearch] = useState('');

  // History & Archive State
  const [historySearchTerm, setHistorySearchTerm] = useState('');
  const [historyFilterType, setHistoryFilterType] = useState<string>('ALL');
  const [editingBroadcastId, setEditingBroadcastId] = useState<string | null>(broadcast?.id || null);

  // WiFi QR Scanner State
  const [showWifiScannerModal, setShowWifiScannerModal] = useState(false);
  const [scannerLoading, setScannerLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccessBanner, setScanSuccessBanner] = useState<string | null>(null);
  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const startWifiScanner = async () => {
    setShowWifiScannerModal(true);
    setScannerLoading(true);
    setScanError(null);

    setTimeout(async () => {
      try {
        const qrCode = new Html5Qrcode('broadcast-wifi-reader');
        html5QrCodeRef.current = qrCode;
        await startHtml5Camera(qrCode, (decodedText: string) => {
          handleDecodedWifi(decodedText);
        });
      } catch (err: any) {
        setScanError(err.message || 'Camera permission denied or camera not found.');
      } finally {
        setScannerLoading(false);
      }
    }, 300);
  };

  const closeWifiScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        await html5QrCodeRef.current.clear();
      } catch (e) {}
      html5QrCodeRef.current = null;
    }
    setShowWifiScannerModal(false);
    setScanError(null);
  };

  const handleDecodedWifi = (decodedText: string) => {
    try {
      const parsed = parseWifiQrString(decodedText);
      if (parsed.ssid || parsed.password) {
        setWifiName(parsed.ssid || 'Super100_5G');
        setWifiPassword(parsed.password || '');
        setType('WIFI');
        if (!title || title.includes('WiFi') || title.includes('वाई-फाई') || title === '') {
          setTitle(`High-Speed WiFi Access (${parsed.ssid || 'Library 5G'})`);
        }
        setMessage(`सभी सदस्यों को सूचित किया जाता है कि लाइब्रेरी में 5GHz हाई-स्पीड वाई-फाई नेटवर्क सक्रिय है। कृपया नीचे दिए गए क्रेडेंशियल्स का उपयोग कर अध्ययन हेतु कनेक्ट करें।\n\nSSID: ${parsed.ssid || 'Super100_5G'}\nPassword: ${parsed.password || ''}`);
        setScanSuccessBanner(`WiFi QR Scanned Successfully: ${parsed.ssid} (Auto-filled!)`);
        setTimeout(() => setScanSuccessBanner(null), 4000);
        closeWifiScanner();
      } else {
        setScanError('QR code detected, but not a valid WiFi QR standard.');
      }
    } catch (err: any) {
      setScanError(err.message || 'Failed to parse QR code');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setScannerLoading(true);
      const html5QrCode = new Html5Qrcode('broadcast-wifi-reader-file');
      const decodedText = await html5QrCode.scanFile(file, true);
      handleDecodedWifi(decodedText);
    } catch (err: any) {
      setScanError('Could not decode WiFi QR from image. Try another photo.');
    } finally {
      setScannerLoading(false);
    }
  };

  const handleLoadLibraryWifiSettings = () => {
    const st = MockDb.getSettings();
    if (st?.wifiConfig) {
      setWifiName(st.wifiConfig.ssid || 'Super100_5G');
      setWifiPassword(st.wifiConfig.password || 'Study@2026');
      setType('WIFI');
      setTitle(`High-Speed WiFi Access (${st.wifiConfig.ssid || 'Library 5G'})`);
      setMessage(`सभी सदस्यों को सूचित किया जाता है कि लाइब्रेरी में 5GHz हाई-स्पीड वाई-फाई नेटवर्क सक्रिय है। कृपया नीचे दिए गए क्रेडेंशियल्स का उपयोग कर अध्ययन हेतु कनेक्ट करें।\n\nSSID: ${st.wifiConfig.ssid}\nPassword: ${st.wifiConfig.password}`);
      setScanSuccessBanner(`Loaded active library WiFi: ${st.wifiConfig.ssid}`);
      setTimeout(() => setScanSuccessBanner(null), 3000);
    }
  };

  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        html5QrCodeRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  // Active Broadcasts from DB
  const existingBroadcasts = useMemo(() => {
    return MockDb.getBroadcasts().sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [isSubmitting]);

  // Cabins list for target filtering
  const cabinsList = useMemo(() => {
    const seats = MockDb.getSeats();
    return Array.from(new Set(seats.map(s => s?.cabinId))).filter(Boolean).sort() as string[];
  }, []);

  // Filtered history list
  const filteredHistory = useMemo(() => {
    return existingBroadcasts.filter(b => {
      const matchSearch = b.title.toLowerCase().includes(historySearchTerm.toLowerCase()) || 
                          b.message.toLowerCase().includes(historySearchTerm.toLowerCase()) ||
                          b.senderName.toLowerCase().includes(historySearchTerm.toLowerCase());
      const matchType = historyFilterType === 'ALL' || b.type === historyFilterType;
      return matchSearch && matchType;
    });
  }, [existingBroadcasts, historySearchTerm, historyFilterType]);

  // Resolved target recipients based on selectedAudienceType
  const targetAudienceUsers = useMemo(() => {
    const allUsers = users.length > 0 ? users : MockDb.getUsers();
    if (selectedAudienceType === 'ROLES') {
      return allUsers.filter(u => u.status === 'ACTIVE' && targetRoles.includes(u.role));
    }
    if (selectedAudienceType === 'ACTIVE_ONLY') {
      return allUsers.filter(u => u.status === 'ACTIVE' && u.role === Role.USER);
    }
    if (selectedAudienceType === 'EXPIRING') {
      const allBookings = bookings.length > 0 ? bookings : MockDb.getBookings();
      const now = new Date();
      const next7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const expiringUserIds = new Set(
        allBookings
          .filter(b => b.status === 'APPROVED' && b.endDate && new Date(b.endDate) > now && new Date(b.endDate) <= next7Days)
          .map(b => b.userId)
      );
      return allUsers.filter(u => expiringUserIds.has(u.id));
    }
    if (selectedAudienceType === 'CABIN') {
      const seats = MockDb.getSeats();
      const cabinSeats = targetCabin === 'ALL' ? seats : seats.filter(s => s.cabinId === targetCabin);
      const occupiedUserIds = new Set(cabinSeats.map(s => s.currentUserId || s.seattemporaryuserid).filter(Boolean));
      return allUsers.filter(u => occupiedUserIds.has(u.id));
    }
    return allUsers;
  }, [users, bookings, selectedAudienceType, targetRoles, targetCabin]);

  const estimatedAudienceCount = targetAudienceUsers.length;

  const toggleRole = (role: Role) => {
    if (targetRoles.includes(role)) {
      if (targetRoles.length > 1) {
        setTargetRoles(targetRoles.filter(r => r !== role));
      }
    } else {
      setTargetRoles([...targetRoles, role]);
    }
  };

  const applyTemplate = (tpl: TemplateItem) => {
    setTitle(tpl.title);
    setMessage(tpl.message);
    setType(tpl.category);
    setPriority(tpl.priority);
    setTargetRoles(tpl.targetRoles);
    setIsPinned(tpl.isPinned || false);
    if (tpl.wifiName) setWifiName(tpl.wifiName);
    if (tpl.wifiPassword) setWifiPassword(tpl.wifiPassword);
    if (tpl.expiryDays) {
      const exp = new Date(Date.now() + tpl.expiryDays * 24 * 60 * 60 * 1000);
      setExpiryDate(exp.toISOString().split('T')[0]);
    } else {
      setExpiryDate('');
    }
    setActiveTab('COMPOSER');
  };

  const setExpiryQuickDays = (days: number) => {
    if (days === 0) {
      setExpiryDate('');
    } else {
      const exp = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      setExpiryDate(exp.toISOString().split('T')[0]);
    }
  };

  const confirmDeleteBroadcast = async (id: string) => {
    setIsSubmitting(true);
    setFormFeedback(null);
    try {
      await MockDb.deleteBroadcast(id);
      setPendingDeleteId(null);
      setFormFeedback({ type: 'success', text: 'Broadcast removed successfully.' });
      onRefresh();
      if (broadcast?.id === id) {
        onClose();
      }
    } catch (err: any) {
      setFormFeedback({ type: 'error', text: `Delete failed: ${err.message || 'Unknown error'}` });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePin = async (b: Broadcast) => {
    setIsSubmitting(true);
    setFormFeedback(null);
    try {
      await MockDb.updateBroadcast(b.id, { isPinned: !b.isPinned });
      onRefresh();
    } catch (err: any) {
      setFormFeedback({ type: 'error', text: `Pin toggle failed: ${err.message}` });
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildWhatsAppMessageText = () => {
    let text = `📢 *SUPER 100 ANNOUNCEMENT*\n━━━━━━━━━━━━━━━━━━━━\n📌 *${title || 'Important Notice'}*\n\n${message}\n`;
    if (type === 'WIFI' && wifiName) {
      text += `\n📶 *WiFi Network:* ${wifiName}\n🔑 *Password:* ${wifiPassword}\n`;
    }
    text += `\n━━━━━━━━━━━━━━━━━━━━\n🏛️ _Super 100 Library_\n📅 _${new Date().toLocaleDateString('hi-IN')}_`;
    return text;
  };

  const handleCopyWhatsAppFormat = () => {
    navigator.clipboard.writeText(buildWhatsAppMessageText());
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);
    if (!title.trim() || (type !== 'WIFI' && !message.trim()) || targetRoles.length === 0) {
      setFormFeedback({ type: 'error', text: 'Please enter a title, message content, and select at least one target role.' });
      return;
    }

    let finalMessage = message.trim();
    if (type === 'WIFI') {
      if (!finalMessage) {
        finalMessage = 'High speed WiFi Network Connection details below.';
      }
      finalMessage = `${finalMessage}\n\n[WIFI_HOTSPOT:SSID="${wifiName}" PASS="${wifiPassword}"]`;
    }

    if (priority === 'CRITICAL_EMERGENCY' && !finalMessage.startsWith('[URGENT]')) {
      finalMessage = `[URGENT / अति-आवश्यक]: ${finalMessage}`;
    }

    setIsSubmitting(true);
    try {
      if (broadcast) {
        await MockDb.updateBroadcast(broadcast.id, {
          title: title.trim(),
          message: finalMessage,
          type,
          targetRoles,
          isPinned,
          expiryDate: expiryDate || undefined,
          wifiName: type === 'WIFI' ? wifiName : undefined,
          wifiPassword: type === 'WIFI' ? wifiPassword : undefined
        });
      } else {
        await MockDb.createBroadcast({
          title: title.trim(),
          message: finalMessage,
          type,
          targetRoles,
          isPinned,
          expiryDate: expiryDate || undefined,
          senderId: currentUser.id,
          senderName: currentUser.name,
          wifiName: type === 'WIFI' ? wifiName : undefined,
          wifiPassword: type === 'WIFI' ? wifiPassword : undefined
        });

        // Optional sync to global messenger
        if (sendToMessenger) {
          try {
            const rooms = MockDb.getChatRooms();
            const globalRoom = rooms.find(r => r.type === 'GLOBAL');
            if (globalRoom) {
              const wifiDetailsText = type === 'WIFI' ? `\n\n📶 WiFi: ${wifiName}\n🔑 Password: ${wifiPassword}` : '';
              await MockDb.sendChatMessage({
                roomId: globalRoom.id,
                senderId: currentUser.id,
                senderName: currentUser.name,
                senderRole: currentUser.role,
                message: `📢 BROADCAST: ${title.trim()}\n\n${message.trim()}${wifiDetailsText}`,
                isBroadcast: true,
                expiryDate: expiryDate || undefined
              });
            }
          } catch (e) {
            console.warn('Messenger sync non-critical warning:', e);
          }
        }
      }

      onRefresh();
      onClose();
    } catch (err: any) {
      setFormFeedback({ type: 'error', text: `Failed to ${broadcast ? 'update' : 'dispatch'} broadcast: ${err.message || 'Error'}` });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className={`w-full max-w-3xl max-h-[94vh] sm:max-h-[90vh] flex flex-col rounded-2xl sm:rounded-3xl border shadow-2xl overflow-hidden transition-all ${
          isDark 
            ? 'bg-slate-900 border-slate-800 text-white' 
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        id="broadcast-dispatch-modal"
      >
        {/* 1. PROFESSIONAL EXECUTIVE HEADER */}
        <div className={`p-3.5 sm:p-4.5 border-b shrink-0 flex items-center justify-between ${
          isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center font-black shrink-0 border ${
              isDark 
                ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400' 
                : 'bg-cyan-50 border-cyan-200 text-cyan-700 shadow-xs'
            }`}>
              <Megaphone className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black tracking-tight uppercase leading-tight">
                  {broadcast ? 'Edit Broadcast Protocol' : 'Broadcast Dispatch Console'}
                </h3>
                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                  isDark ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-cyan-100 text-cyan-800 border-cyan-200'
                }`}>
                  Live Node
                </span>
              </div>
              <p className={`text-[10px] sm:text-xs font-semibold mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                केंद्रीय घोषणा एवं संदेश प्रसारण कंसोल • Real-time Multi-Channel
              </p>
            </div>
          </div>

          <button 
            type="button"
            onClick={onClose} 
            className={`p-2 rounded-xl border transition-all cursor-pointer ${
              isDark 
                ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700' 
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 shadow-xs'
            }`}
            title="Close Broadcast Console"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* 2. CONSOLE TABS NAVIGATION */}
        <div className={`px-3 py-2 border-b shrink-0 flex items-center justify-between gap-1 sm:gap-2 overflow-x-auto no-scrollbar ${
          isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-100/70 border-slate-200'
        }`}>
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-max">
            <button
              type="button"
              onClick={() => setActiveTab('COMPOSER')}
              className={`px-3 py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'COMPOSER'
                  ? (isDark ? 'bg-cyan-500 text-black shadow-sm font-black' : 'bg-slate-900 text-white shadow-sm')
                  : (isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800/60' : 'text-slate-600 hover:text-slate-900 hover:bg-white')
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Composer (रचना)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('TEMPLATES')}
              className={`px-3 py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'TEMPLATES'
                  ? (isDark ? 'bg-cyan-500 text-black shadow-sm font-black' : 'bg-slate-900 text-white shadow-sm')
                  : (isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800/60' : 'text-slate-600 hover:text-slate-900 hover:bg-white')
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Templates ({PRESET_TEMPLATES.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PREVIEW')}
              className={`px-3 py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'PREVIEW'
                  ? (isDark ? 'bg-cyan-500 text-black shadow-sm font-black' : 'bg-slate-900 text-white shadow-sm')
                  : (isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800/60' : 'text-slate-600 hover:text-slate-900 hover:bg-white')
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Live Preview</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('WHATSAPP_QUEUE')}
              className={`px-3 py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'WHATSAPP_QUEUE'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : (isDark ? 'text-emerald-400 hover:bg-slate-800/60' : 'text-emerald-700 hover:bg-white')
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>WhatsApp Queue ({targetAudienceUsers.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('HISTORY')}
              className={`px-3 py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'HISTORY'
                  ? (isDark ? 'bg-cyan-500 text-black shadow-sm font-black' : 'bg-slate-900 text-white shadow-sm')
                  : (isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800/60' : 'text-slate-600 hover:text-slate-900 hover:bg-white')
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>History ({existingBroadcasts.length})</span>
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2 shrink-0">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border tabular-nums ${
              isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
            }`}>
              Audience: <strong className="text-cyan-500">{estimatedAudienceCount} Users</strong>
            </span>
          </div>
        </div>

        {/* 3. SCROLLABLE CONSOLE BODY */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 custom-scrollbar">
          {formFeedback && (
            <div className={`mb-3 p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              formFeedback.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
            }`}>
              <span>{formFeedback.text}</span>
              <button type="button" onClick={() => setFormFeedback(null)} className="p-0.5 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          
          {/* TAB 1: COMPOSER */}
          {activeTab === 'COMPOSER' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Category & Urgency Selectors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Category Pills */}
                <div className={`p-3 rounded-xl border ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}>
                  <label className={`text-[10px] font-black uppercase tracking-wider block mb-2 ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}>
                    1. Message Category (श्रेणी)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'ANNOUNCEMENT', label: 'Announcement', hindi: 'सामान्य', icon: Megaphone },
                        { id: 'ALERT', label: 'Alert', hindi: 'चेतावनी', icon: AlertCircle },
                        { id: 'WIFI', label: 'WiFi Access', hindi: 'वाई-फाई', icon: Wifi },
                        { id: 'UPDATE', label: 'Update', hindi: 'अपडेट', icon: RefreshCw },
                        { id: 'OFFER', label: 'Offer / Deal', hindi: 'ऑफर', icon: Tag }
                      ] as const
                    ).map(item => {
                      const isSelected = type === item.id;
                      const IconComp = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setType(item.id)}
                          className={`p-2 rounded-lg text-left border transition-all flex flex-col items-start gap-1 cursor-pointer ${
                            isSelected
                              ? (isDark ? 'bg-cyan-500 text-black border-cyan-400 font-black shadow-xs' : 'bg-slate-900 text-white border-slate-950 shadow-xs')
                              : (isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white' : 'bg-white border-slate-200 text-slate-700 hover:text-slate-950')
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <IconComp className="w-3.5 h-3.5" />
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className="text-[9px] font-black uppercase tracking-tight leading-none mt-0.5">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Priority / Urgency Levels */}
                <div className={`p-3 rounded-xl border ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}>
                  <label className={`text-[10px] font-black uppercase tracking-wider block mb-2 ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}>
                    2. Priority Level (प्राथमिकता स्तर)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'NORMAL', label: 'Normal', hindi: 'सामान्य', color: 'cyan' },
                        { id: 'HIGH', label: 'High Priority', hindi: 'महत्वपूर्ण', color: 'amber' },
                        { id: 'CRITICAL_EMERGENCY', label: 'Critical Alert', hindi: 'अति-आवश्यक', color: 'rose' }
                      ] as const
                    ).map(item => {
                      const isSelected = priority === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPriority(item.id)}
                          className={`p-2 rounded-lg text-left border transition-all flex flex-col items-start gap-1 cursor-pointer ${
                            isSelected
                              ? (item.id === 'CRITICAL_EMERGENCY'
                                  ? 'bg-red-600 text-white border-red-500 font-black shadow-xs'
                                  : item.id === 'HIGH'
                                  ? 'bg-amber-500 text-black border-amber-400 font-black shadow-xs'
                                  : (isDark ? 'bg-cyan-500 text-black border-cyan-400 font-black' : 'bg-slate-900 text-white border-slate-950'))
                              : (isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white' : 'bg-white border-slate-200 text-slate-700 hover:text-slate-950')
                          }`}
                        >
                          <span className="text-[9px] font-black uppercase tracking-tight">{item.label}</span>
                          <span className="text-[8px] font-bold opacity-75">{item.hindi}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Target Audience Segment & Roles */}
                  <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className={`text-[9px] font-black uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        Target Audience Mode:
                      </span>
                      <span className="text-[9px] font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">
                        {estimatedAudienceCount} Recipients
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'ROLES', label: 'By Role' },
                          { id: 'ACTIVE_ONLY', label: 'Active Members' },
                          { id: 'EXPIRING', label: 'Expiring (7D)' },
                          { id: 'CABIN', label: 'By Cabin' }
                        ] as const
                      ).map(seg => (
                        <button
                          key={seg.id}
                          type="button"
                          onClick={() => setSelectedAudienceType(seg.id)}
                          className={`px-2 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider border whitespace-nowrap cursor-pointer transition-all ${
                            selectedAudienceType === seg.id
                              ? (isDark ? 'bg-cyan-500 text-black border-cyan-400' : 'bg-slate-900 text-white border-slate-900')
                              : (isDark ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900')
                          }`}
                        >
                          {seg.label}
                        </button>
                      ))}
                    </div>

                    {selectedAudienceType === 'CABIN' && (
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-black uppercase text-slate-400">Cabin:</span>
                        <select
                          value={targetCabin}
                          onChange={e => setTargetCabin(e.target.value)}
                          className={`flex-1 px-2.5 py-1 rounded-lg border text-xs font-bold outline-none ${
                            isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        >
                          <option value="ALL">All Seated Cabins</option>
                          {cabinsList.map(c => (
                            <option key={c} value={c}>Cabin {c}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {selectedAudienceType === 'ROLES' && (
                      <div className="flex flex-wrap gap-1">
                        {[
                          { role: Role.USER, label: 'All Members (छात्र)', icon: UserIcon },
                          { role: Role.ADMIN, label: 'Admins (स्टाफ)', icon: Shield },
                          { role: Role.OWNER, label: 'Owners (प्रबंधक)', icon: Users }
                        ].map(item => (
                          <button
                            key={item.role}
                            type="button"
                            onClick={() => toggleRole(item.role)}
                            className={`px-2.5 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider border transition-all flex items-center gap-1 cursor-pointer ${
                              targetRoles.includes(item.role)
                                ? (isDark ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 font-black' : 'bg-cyan-50 border-cyan-500 text-cyan-900 font-black')
                                : (isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-600')
                            }`}
                          >
                            <item.icon className="w-3 h-3" />
                            <span>{item.label}</span>
                            {targetRoles.includes(item.role) && <Check className="w-2.5 h-2.5 ml-0.5" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Title & Message Input Stack */}
              <div className={`p-3.5 sm:p-4 rounded-xl border space-y-3 ${
                isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className={`text-[10px] font-black uppercase tracking-wider ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Broadcast Title (घोषणा का शीर्षक) *
                    </label>
                    <span className={`text-[8.5px] font-mono font-bold ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      {title.length}/100
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    placeholder="उदा: बिजली मेंटेनेंस सूचना / High-Speed WiFi Details..."
                    className={`w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold border outline-none transition-all ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400'
                        : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-600 shadow-xs'
                    }`}
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                  />
                </div>

                {/* WiFi Credentials Module if Category is WIFI */}
                {type === 'WIFI' && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3 animate-in zoom-in-95 duration-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wide">
                        <Wifi className="w-4 h-4 animate-pulse" />
                        <span>WiFi Hotspot Configuration (वाई-फाई नेटवर्क विवरण)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={startWifiScanner}
                          className="px-2.5 py-1 rounded-lg text-[8.5px] font-black uppercase bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                          title="Open Camera to scan WiFi QR Code and auto-fill details"
                        >
                          <Camera className="w-3 h-3" />
                          <QrCode className="w-3 h-3" />
                          <span>Scan WiFi QR (स्कैन करें)</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleLoadLibraryWifiSettings}
                          className="px-2 py-1 rounded-lg text-[8.5px] font-black uppercase bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 transition-all cursor-pointer"
                          title="Load WiFi from App Settings"
                        >
                          <span>Load Saved WiFi</span>
                        </button>
                      </div>
                    </div>

                    {scanSuccessBanner && (
                      <div className="p-2 rounded-lg bg-emerald-600 text-white text-[10px] font-black flex items-center gap-1.5 animate-in fade-in">
                        <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{scanSuccessBanner}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[8.5px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block mb-1">
                          Network SSID Name (वाई-फाई नाम) *
                        </label>
                        <input
                          type="text"
                          required={type === 'WIFI'}
                          placeholder="SSID Name"
                          className={`w-full px-3 py-2 rounded-lg text-xs font-black border outline-none transition-all ${
                            isDark ? 'bg-slate-900 border-emerald-500/40 text-white' : 'bg-white border-emerald-300 text-slate-900'
                          }`}
                          value={wifiName}
                          onChange={e => setWifiName(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="text-[8.5px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 block mb-1">
                          Network Password (पासवर्ड) *
                        </label>
                        <input
                          type="text"
                          required={type === 'WIFI'}
                          placeholder="WiFi Password"
                          className={`w-full px-3 py-2 rounded-lg text-xs font-black font-mono border outline-none transition-all ${
                            isDark ? 'bg-slate-900 border-emerald-500/40 text-white' : 'bg-white border-emerald-300 text-slate-900'
                          }`}
                          value={wifiPassword}
                          onChange={e => setWifiPassword(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Message Body Input */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className={`text-[10px] font-black uppercase tracking-wider ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Broadcast Message Payload (संदेश विवरण) {type !== 'WIFI' && '*'}
                    </label>
                    <span className={`text-[8.5px] font-mono font-bold ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      {message.length} chars
                    </span>
                  </div>
                  <textarea
                    required={type !== 'WIFI'}
                    rows={4}
                    placeholder="संदेश का संपूर्ण विवरण यहाँ लिखें... All critical instructions, timing, or details."
                    className={`w-full p-3 rounded-xl text-xs sm:text-sm font-medium border outline-none transition-all resize-none leading-relaxed ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400'
                        : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-600 shadow-xs'
                    }`}
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                  />
                </div>

                {/* Pin & Expiry Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsPinned(!isPinned)}
                    className={`p-2.5 rounded-xl border text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      isPinned
                        ? 'bg-amber-500 text-black border-amber-400 shadow-xs'
                        : (isDark ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white' : 'bg-white border-slate-300 text-slate-700 hover:text-slate-900')
                    }`}
                  >
                    <Pin className={`w-4 h-4 ${isPinned ? 'fill-black' : ''}`} />
                    <span>{isPinned ? '📌 Pinned to Top (पिन किया गया)' : 'Pin to Top (शीर्ष पर पिन करें)'}</span>
                  </button>

                  <div className="space-y-1">
                    <div className="flex items-center gap-1">
                      <input
                        type="date"
                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold border outline-none transition-all ${
                          isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                        value={expiryDate}
                        onChange={e => setExpiryDate(e.target.value)}
                      />
                      {expiryDate && (
                        <button
                          type="button"
                          onClick={() => setExpiryDate('')}
                          className={`p-2 rounded-xl border text-[9px] font-black uppercase cursor-pointer ${
                            isDark ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white' : 'bg-slate-100 border-slate-300 text-slate-600'
                          }`}
                          title="Clear Expiry"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {/* Quick Expiry Presets */}
                    <div className="flex items-center gap-1">
                      <span className={`text-[8px] font-black uppercase ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Expiry:</span>
                      {[
                        { label: '1 Day', days: 1 },
                        { label: '3 Days', days: 3 },
                        { label: '1 Wk', days: 7 },
                        { label: '1 Mo', days: 30 },
                        { label: 'Never', days: 0 }
                      ].map(d => (
                        <button
                          key={d.label}
                          type="button"
                          onClick={() => setExpiryQuickDays(d.days)}
                          className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase border transition-all cursor-pointer ${
                            isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white' : 'bg-white border-slate-200 text-slate-700 hover:text-slate-950'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Multi-Channel Distribution Options */}
                {!broadcast && (
                  <div className={`p-3 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 ${
                    isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <p className={`text-[10px] font-black uppercase tracking-wider ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          Sync to Global Messenger Room
                        </p>
                        <p className={`text-[8.5px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Post automatically into community feed with broadcast badge
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSendToMessenger(!sendToMessenger)}
                      className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all border flex items-center gap-1.5 cursor-pointer ${
                        sendToMessenger 
                          ? 'bg-blue-600 text-white border-blue-500' 
                          : (isDark ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-300 text-slate-600')
                      }`}
                    >
                      {sendToMessenger ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                      <span>{sendToMessenger ? 'Active Sync' : 'Disabled'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 4. ACTION BUTTONS & WHATSAPP EXPORT */}
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyWhatsAppFormat}
                  className={`w-full sm:w-auto px-4 py-2.5 rounded-xl border text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    copiedNotification
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : (isDark ? 'bg-emerald-950/40 border-emerald-800 text-emerald-400 hover:bg-emerald-900/60' : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100')
                  }`}
                  title="Copy formatted text for WhatsApp broadcast groups"
                >
                  {copiedNotification ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                  <span>{copiedNotification ? 'Copied to Clipboard!' : 'Copy for WhatsApp'}</span>
                </button>

                {broadcast && (
                  pendingDeleteId === broadcast.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => confirmDeleteBroadcast(broadcast.id)}
                        disabled={isSubmitting}
                        className="px-3 py-2.5 rounded-xl bg-red-600 text-white text-xs font-black uppercase cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-black uppercase cursor-pointer ${
                          isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                        }`}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(broadcast.id)}
                      disabled={isSubmitting}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-red-600/10 border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete</span>
                    </button>
                  )
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || !title.trim() || (!message.trim() && type !== 'WIFI')}
                  className="flex-1 w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : broadcast ? (
                    <RefreshCw className="w-4 h-4" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {broadcast ? 'Update Broadcast Protocol' : `Execute Dispatch (${estimatedAudienceCount} Targets)`}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: PRESET TEMPLATES */}
          {activeTab === 'TEMPLATES' && (
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className={`text-xs sm:text-sm font-black uppercase ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    1-Click Ready-to-Send Broadcast Templates
                  </h4>
                  <p className={`text-[10px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Click any template below to load instant content, category and settings.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PRESET_TEMPLATES.map(tpl => {
                  const IconComp = tpl.icon;
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => applyTemplate(tpl)}
                      className={`p-3 rounded-xl border transition-all flex flex-col justify-between gap-2.5 cursor-pointer group hover:scale-[1.01] ${
                        isDark 
                          ? 'bg-slate-950/80 border-slate-800 hover:border-cyan-500/60 hover:bg-slate-900 text-white' 
                          : 'bg-white border-slate-200 hover:border-cyan-600/60 hover:bg-cyan-50/20 text-slate-900 shadow-xs'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className={`text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full border ${
                            tpl.category === 'WIFI'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : tpl.category === 'ALERT'
                              ? 'bg-red-500/20 text-red-700 dark:text-red-300 border-red-500/30'
                              : 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                          }`}>
                            {tpl.tagHindi}
                          </span>
                          {tpl.isPinned && (
                            <span className="text-[8px] font-black text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                              <Pin className="w-2.5 h-2.5 fill-current" /> Pinned
                            </span>
                          )}
                        </div>
                        <h5 className={`text-xs font-black uppercase leading-tight line-clamp-1 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors`}>
                          {tpl.title}
                        </h5>
                        <p className={`text-[10.5px] font-medium leading-relaxed mt-1 line-clamp-2 ${
                          isDark ? 'text-slate-400' : 'text-slate-600'
                        }`}>
                          {tpl.message}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-1.5 text-[8.5px] font-mono opacity-70">
                          <IconComp className="w-3 h-3" />
                          <span>{tpl.category}</span>
                        </div>
                        <span className="text-[9px] font-black uppercase text-cyan-600 dark:text-cyan-400 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Apply Template <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: LIVE PREVIEW */}
          {activeTab === 'PREVIEW' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="text-center max-w-md mx-auto">
                <h4 className={`text-xs sm:text-sm font-black uppercase ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Real-Time Mobile Device Feed Preview
                </h4>
                <p className={`text-[10px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Exact visual representation of this broadcast as seen on members' smartphone screens.
                </p>
              </div>

              {/* Mobile Mockup Frame */}
              <div className="max-w-md mx-auto p-4 rounded-3xl border-4 border-slate-800 bg-slate-950 shadow-2xl space-y-3">
                {/* Mobile Top Bar */}
                <div className="flex items-center justify-between text-white/50 text-[9px] font-mono px-2 pb-1 border-b border-white/10">
                  <span>09:41</span>
                  <span>SUPER 100 APP</span>
                  <span>100% 🔋</span>
                </div>

                {/* Broadcast Feed Card Preview */}
                <div className={`p-3.5 rounded-2xl border transition-all ${
                  isPinned 
                    ? 'bg-amber-950/20 border-amber-500/50 text-amber-200' 
                    : (isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-md')
                }`}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        type === 'ALERT'
                          ? 'bg-red-500/20 text-red-400 border-red-500/40'
                          : type === 'WIFI'
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                          : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40'
                      }`}>
                        {type}
                      </span>
                      <span className="text-[8px] font-mono text-slate-400">Just Now</span>
                    </div>
                    {isPinned && (
                      <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500 text-black flex items-center gap-1">
                        <Pin className="w-2.5 h-2.5 fill-black" /> PINNED
                      </span>
                    )}
                  </div>

                  <h5 className="text-xs sm:text-sm font-black uppercase tracking-tight">
                    {title || 'Broadcast Title Preview'}
                  </h5>

                  <p className={`text-xs font-medium mt-1 leading-relaxed whitespace-pre-wrap ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}>
                    {message || 'Your message content will appear here in clean high-contrast text.'}
                  </p>

                  {type === 'WIFI' && wifiName && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between font-mono">
                      <div>
                        <p className="text-[8px] font-black text-emerald-400 uppercase">WiFi: {wifiName}</p>
                        <p className="text-[10px] font-bold text-white">Pass: {wifiPassword}</p>
                      </div>
                      <span className="px-2 py-1 rounded bg-emerald-600 text-white text-[8px] font-black uppercase">
                        One-Tap Copy
                      </span>
                    </div>
                  )}

                  <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between text-[8px] text-slate-400">
                    <span>Dispatched by: {currentUser.name}</span>
                    <span className="text-cyan-400 uppercase font-black">Super 100 Intelligence</span>
                  </div>
                </div>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('COMPOSER')}
                    className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[10px] font-black uppercase tracking-wider transition-all"
                  >
                    Edit in Composer
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3B: WHATSAPP TARGETED DISPATCH QUEUE */}
          {activeTab === 'WHATSAPP_QUEUE' && (() => {
            const seats = MockDb.getSeats();
            const q = queueSearch.toLowerCase().trim();
            const matchedRecipients = targetAudienceUsers.filter(u => {
              if (!q) return true;
              return String(u.name || '').toLowerCase().includes(q) || String(u.phone || '').includes(q);
            });
            const msgText = buildWhatsAppMessageText();

            return (
              <div className="space-y-3 animate-in fade-in duration-200">
                <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div>
                    <h4 className="text-xs sm:text-sm font-black uppercase">
                      Targeted WhatsApp Dispatch Queue ({targetAudienceUsers.length})
                    </h4>
                    <p className={`text-[10px] font-semibold tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      Audience Mode: {selectedAudienceType} • Sent in this session: {sentUserIds.length}/{targetAudienceUsers.length}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyWhatsAppFormat}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[9.5px] font-black uppercase flex items-center gap-1 cursor-pointer"
                    >
                      {copiedNotification ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedNotification ? 'Copied' : 'Copy Text'}</span>
                    </button>
                    {sentUserIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSentUserIds([])}
                        className={`px-2.5 py-1.5 rounded-lg border text-[9.5px] font-black uppercase cursor-pointer ${
                          isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                        }`}
                      >
                        Reset Marks
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={queueSearch}
                    onChange={e => setQueueSearch(e.target.value)}
                    placeholder="Filter recipients by name or phone..."
                    className={`w-full pl-8 pr-3 py-2 rounded-xl border text-xs font-bold outline-none ${
                      isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  />
                </div>

                <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                  {matchedRecipients.map(u => {
                    const seat = seats.find(s => s.currentUserId === u.id || s.seattemporaryuserid === u.id);
                    const isSent = sentUserIds.includes(u.id);
                    return (
                      <div
                        key={u.id}
                        className={`p-2.5 sm:p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          isSent
                            ? (isDark ? 'bg-emerald-950/20 border-emerald-800/50' : 'bg-emerald-50/70 border-emerald-200')
                            : (isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200')
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black uppercase truncate">{u.name}</p>
                            {seat && (
                              <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 text-[9px] font-black">
                                Seat #{seat.seatNumber} {seat.cabinId ? `(C-${seat.cabinId})` : ''}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-mono tabular-nums opacity-70">Mob: {u.phone || 'N/A'} • {u.role}</p>
                        </div>

                        <button
                          type="button"
                          disabled={!u.phone}
                          onClick={() => {
                            if (!u.phone) return;
                            openWhatsAppMessage(u.phone, `Namaste ${u.name} ji,\n\n${msgText}`);
                            if (!isSent) setSentUserIds(prev => [...prev, u.id]);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                            isSent
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-500/15 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/30'
                          }`}
                        >
                          {isSent ? <Check className="w-3 h-3" /> : <Send className="w-3 h-3" />}
                          <span>{isSent ? 'Sent ✓' : 'Send WhatsApp'}</span>
                        </button>
                      </div>
                    );
                  })}

                  {matchedRecipients.length === 0 && (
                    <div className="py-10 text-center text-xs font-bold uppercase text-slate-400">
                      No recipients match your filter
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB 4: HISTORY & ARCHIVE */}
          {activeTab === 'HISTORY' && (
            <div className="space-y-3 animate-in fade-in duration-200">
              {/* History Search & Filter Bar */}
              <div className="flex flex-col sm:flex-row gap-2 items-center justify-between">
                <div className="relative w-full sm:flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search past broadcasts by title or content..."
                    className={`w-full pl-8 pr-3 py-2 rounded-xl text-xs font-bold border outline-none ${
                      isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                    value={historySearchTerm}
                    onChange={e => setHistorySearchTerm(e.target.value)}
                  />
                </div>

                <div className="flex items-center gap-1 w-full sm:w-auto overflow-x-auto">
                  {['ALL', 'ANNOUNCEMENT', 'ALERT', 'WIFI', 'UPDATE', 'OFFER'].map(ft => (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setHistoryFilterType(ft)}
                      className={`px-2.5 py-1.5 rounded-lg text-[8.5px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                        historyFilterType === ft
                          ? (isDark ? 'bg-cyan-500 text-black border-cyan-400 font-black' : 'bg-slate-900 text-white border-slate-950 font-black')
                          : (isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-600')
                      }`}
                    >
                      {ft}
                    </button>
                  ))}
                </div>
              </div>

              {/* History Cards List */}
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {filteredHistory.map(b => (
                  <div
                    key={b.id}
                    className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 ${
                      isDark 
                        ? 'bg-slate-950/80 border-slate-800 hover:border-slate-700 text-white' 
                        : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center font-black text-xs ${
                        b.type === 'WIFI' ? 'bg-emerald-500/20 text-emerald-500' : b.type === 'ALERT' ? 'bg-red-500/20 text-red-500' : 'bg-cyan-500/20 text-cyan-500'
                      }`}>
                        {b.type === 'WIFI' ? <Wifi className="w-4 h-4" /> : <Megaphone className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[8px] font-black uppercase px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                            {b.type}
                          </span>
                          {b.isPinned && (
                            <span className="text-[8px] font-black text-amber-500 flex items-center gap-0.5">
                              <Pin className="w-2.5 h-2.5 fill-current" /> Pinned
                            </span>
                          )}
                          <span className={`text-[8.5px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {formatIST(b.timestamp)}
                          </span>
                        </div>
                        <h5 className="text-xs font-black uppercase truncate mt-0.5">
                          {b.title}
                        </h5>
                        <p className={`text-[10px] font-medium line-clamp-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          {b.message}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(b)}
                        className={`p-1.5 rounded-lg border text-[9px] font-black uppercase cursor-pointer ${
                          b.isPinned
                            ? 'bg-amber-500/20 text-amber-500 border-amber-500/40'
                            : (isDark ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white' : 'bg-slate-100 border-slate-200 text-slate-600')
                        }`}
                        title={b.isPinned ? 'Unpin' : 'Pin to Top'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTitle(b.title);
                          setMessage(b.message);
                          setType(b.type);
                          setTargetRoles(b.targetRoles || [Role.USER]);
                          setIsPinned(b.isPinned || false);
                          setExpiryDate(b.expiryDate ? new Date(b.expiryDate).toISOString().split('T')[0] : '');
                          setActiveTab('COMPOSER');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[9px] uppercase tracking-wider cursor-pointer"
                      >
                        Duplicate
                      </button>

                      {pendingDeleteId === b.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => confirmDeleteBroadcast(b.id)}
                            disabled={isSubmitting}
                            className="px-2 py-1 rounded-lg bg-red-600 text-white text-[9px] font-black uppercase cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                            className={`px-2 py-1 rounded-lg border text-[9px] font-black uppercase cursor-pointer ${
                              isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                            }`}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(b.id)}
                          className="p-1.5 rounded-lg bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white transition-colors cursor-pointer"
                          title="Delete Broadcast"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {filteredHistory.length === 0 && (
                  <div className="py-12 text-center text-slate-400 font-bold uppercase text-xs">
                    No broadcast history records found matching filter.
                  </div>
                )}
              </div>
            </div>
          )}

        </div>

      </div>

      {/* Hidden container for file upload decoding */}
      <div id="broadcast-wifi-reader-file" className="hidden" />

      {/* Live WiFi QR Scanner Modal */}
      {showWifiScannerModal && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden flex flex-col ${
            isDark ? 'bg-slate-900 border-emerald-500/30 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="p-4 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black uppercase tracking-tight">Scan WiFi QR Code</h4>
                  <p className="text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400">Router sticker or hotspot screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeWifiScanner}
                className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col items-center">
              {/* Scanner Viewport */}
              <div className="w-full aspect-square max-w-[280px] rounded-2xl overflow-hidden border-2 border-dashed border-emerald-500/40 relative bg-black flex items-center justify-center shadow-inner">
                <div id="broadcast-wifi-reader" className="w-full h-full" />
                {scannerLoading && (
                  <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-white">
                    <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">Starting Camera...</span>
                  </div>
                )}
              </div>

              {scanError && (
                <div className="mt-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-[10px] font-bold text-center flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{scanError}</span>
                </div>
              )}

              <p className="text-[9px] text-slate-400 font-medium text-center mt-3 leading-relaxed">
                कैमरे को वाई-फाई के QR कोड पर फोकस करें। SSID और पासवर्ड स्वतः लोड होकर भर जाएंगे।
              </p>

              {/* Upload QR Image Alternative */}
              <div className="w-full mt-4 pt-3 border-t border-black/5 dark:border-white/10 flex items-center justify-between gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 py-2 px-3 rounded-xl border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Image (फोटो चुनें)</span>
                </button>
                <button
                  type="button"
                  onClick={closeWifiScanner}
                  className="py-2 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BroadcastManager;
