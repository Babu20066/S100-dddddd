import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Sliders, MessageSquare, Calendar, Compass, Zap, Shield, Check, RotateCcw, 
  Send, Eye, Sparkles, Plus, Trash2, ArrowUp, ArrowDown, ExternalLink,
  Users, UserCheck, AlertTriangle, HelpCircle, Phone, Smartphone, Copy,
  CheckCircle2, ArrowRight, ShieldCheck, Crown, Landmark, UserCog, User,
  FileText, Search, RefreshCw, Layers, Edit3, Lock, Unlock, EyeOff,
  Receipt, ArrowLeftRight, LogOut, CheckCheck, Tag, Info, Bold, Italic,
  List, Hash, Save, SlidersHorizontal, ClipboardCheck, Wallet
} from 'lucide-react';
import { AppTheme, Button, Badge } from '../../UI';
import { Role, User as UserType, AppSettings, Seat, Booking } from '../../types';
import { 
  WhatsAppCustomTemplates,
  DEFAULT_WHATSAPP_TEMPLATES, 
  getStoredWhatsAppTemplates, 
  saveStoredWhatsAppTemplates, 
  resetStoredWhatsAppTemplates,
  compileWhatsAppTemplate,
  openWhatsAppDirect,
  EVENT_WHATSAPP_TEMPLATES_UPDATED
} from '../utils/whatsappHelper';
import { ALL_SHORTCUT_DEFINITIONS, ShortcutDefinition, DEFAULT_SHORTCUT_SEQUENCE } from './FloatingShortcutsCustomizer';

import { 
  CustomPlanItem, 
  loadSavedCustomPlans, 
  saveCustomPlansToCache, 
  DEFAULT_MEMBERSHIP_PLANS,
  EVENT_CUSTOM_PLANS_UPDATED 
} from '../utils/customPlansHelper';

export type { CustomPlanItem };


interface CustomizationMasterHubProps {
  currentUser: UserType;
  appSettings: AppSettings | null;
  theme: AppTheme;
  setActiveTab: (tab: string) => void;
  onRefresh?: () => Promise<void>;
  menuItems?: Array<{ id: string; label: string; group?: string; icon?: any }>;
}

type ActiveHubSection = 'WHATSAPP' | 'PLANS' | 'MENU' | 'SHORTCUTS' | 'PERMISSIONS';

export type WhatsAppDispatchType = keyof WhatsAppCustomTemplates;

interface DispatchTypeDef {
  key: WhatsAppDispatchType;
  category: 'ONBOARDING' | 'BILLING' | 'OPERATIONS';
  label: string;
  hindiTitle: string;
  desc: string;
  icon: any;
  color: string;
  badge: string;
  relevantTokens: string[];
}

const ALL_DISPATCH_TEMPLATES: DispatchTypeDef[] = [
  // 1. Admission & Onboarding (3)
  {
    key: 'activation',
    category: 'ONBOARDING',
    label: '1. सदस्यता एक्टिवेशन',
    hindiTitle: 'सदस्यता एक्टिवेशन व आवंटन',
    desc: 'New Member Admission & Allotment Notice',
    icon: UserCheck,
    color: 'text-emerald-400',
    badge: 'प्रवेश',
    relevantTokens: ['name', 'seatNumber', 'cabin', 'plan', 'receiptNo', 'amount', 'paymentMode', 'startDate', 'endDate', 'phone', 'pin', 'portalLink', 'helpline', 'approverName']
  },
  {
    key: 'registrationApproved',
    category: 'ONBOARDING',
    label: '2. रजिस्ट्रेशन स्वीकृति',
    hindiTitle: 'ऑनलाइन रजिस्ट्रेशन अप्रूवल व स्वागत',
    desc: 'Online Admission Approval Notice',
    icon: Sparkles,
    color: 'text-cyan-400',
    badge: 'स्वीकृति',
    relevantTokens: ['name', 'phone', 'username', 'pin', 'seatNumber', 'cabin', 'shift', 'portalLink', 'helpline', 'approverName']
  },
  {
    key: 'idCard',
    category: 'ONBOARDING',
    label: '3. डिजिटल ID पास',
    hindiTitle: 'डिजिटल पहचान पत्र व क्रेडेंशियल',
    desc: 'Digital ID Pass & Member Credentials',
    icon: Smartphone,
    color: 'text-violet-400',
    badge: 'आईडी',
    relevantTokens: ['name', 'phone', 'username', 'pin', 'seatNumber', 'endDate', 'portalLink', 'helpline']
  },

  // 2. Billing, Receipts & Installments (6)
  {
    key: 'officialReceipt',
    category: 'BILLING',
    label: '4. डिजिटल शुल्क रसीद',
    hindiTitle: 'आधिकारिक डिजिटल शुल्क रसीद',
    desc: 'Official Digital Fee Receipt (Full Breakdown)',
    icon: Receipt,
    color: 'text-emerald-400',
    badge: 'रसीद',
    relevantTokens: ['name', 'receiptNo', 'phone', 'username', 'seatNumber', 'cabin', 'shift', 'plan', 'amount', 'grossAmount', 'discountAmount', 'paymentMode', 'startDate', 'endDate', 'totalFee', 'paidTillDate', 'dueAmount', 'nextDueDate', 'portalLink', 'helpline', 'approverName']
  },
  {
    key: 'feeInstallmentReceipt',
    category: 'BILLING',
    label: '5. किश्त भुगतान रसीद',
    hindiTitle: 'फीस किश्त भुगतान एवं खाता विवरण रसीद',
    desc: 'Installment Payment Receipt (600 + 400 Breakdown)',
    icon: Wallet,
    color: 'text-teal-400',
    badge: 'किश्त',
    relevantTokens: ['name', 'receiptNo', 'seatNumber', 'cabin', 'amount', 'paymentMode', 'totalFee', 'paidTillDate', 'installmentBreakdown', 'dueAmount', 'nextDueDate', 'helpline']
  },
  {
    key: 'installmentReminder',
    category: 'BILLING',
    label: '6. बकाया किश्त रिमाइंडर',
    hindiTitle: 'बकाया किश्त भुगतान चेतावनी नोटिस',
    desc: 'Pending Fee Installment Due Reminder',
    icon: AlertTriangle,
    color: 'text-amber-400',
    badge: 'बकाया',
    relevantTokens: ['name', 'seatNumber', 'totalFee', 'paidTillDate', 'installmentBreakdown', 'dueAmount', 'nextDueDate', 'portalLink', 'helpline']
  },
  {
    key: 'renewal',
    category: 'BILLING',
    label: '7. सदस्यता नवीनीकरण',
    hindiTitle: 'सदस्यता रिन्यूअल व विस्तार पुष्टि',
    desc: 'Membership Renewal Confirmation Receipt',
    icon: RotateCcw,
    color: 'text-cyan-400',
    badge: 'रिन्यू',
    relevantTokens: ['name', 'receiptNo', 'seatNumber', 'plan', 'amount', 'paymentMode', 'endDate', 'phone', 'pin', 'portalLink', 'helpline', 'approverName']
  },
  {
    key: 'extensionApproved',
    category: 'BILLING',
    label: '8. एक्सटेंशन स्वीकृति',
    hindiTitle: 'एक्सटेंशन अनुरोध स्वीकृति संदेश',
    desc: 'Extension Request Approved Confirmation',
    icon: Zap,
    color: 'text-amber-400',
    badge: 'विस्तार',
    relevantTokens: ['name', 'seatNumber', 'plan', 'amount', 'endDate', 'receiptNo', 'phone', 'portalLink', 'helpline', 'approverName']
  },
  {
    key: 'cancellationReceipt',
    category: 'BILLING',
    label: '9. निरस्तीकरण व रिफंड',
    hindiTitle: 'सदस्यता निरस्तीकरण एवं रिफंड रसीद',
    desc: 'Membership Cancellation Dossier & Refund',
    icon: FileText,
    color: 'text-rose-400',
    badge: 'निरस्तीकरण',
    relevantTokens: ['name', 'receiptNo', 'phone', 'seatNumber', 'cabin', 'cancellationDate', 'reason', 'refundAmount', 'approverName', 'helpline', 'portalLink']
  },

  // 3. Operational, Vacancy & Notices (6)
  {
    key: 'expiryAlert',
    category: 'OPERATIONS',
    label: '10. एक्सपायरी अलर्ट',
    hindiTitle: 'वैधता समाप्ति व नवीनीकरण चेतावनी',
    desc: 'Membership Expiry & Renewal Due Reminder',
    icon: AlertTriangle,
    color: 'text-amber-400',
    badge: 'अलर्ट',
    relevantTokens: ['name', 'phone', 'seatNumber', 'expiryDate', 'daysLeft', 'status', 'portalLink', 'helpline']
  },
  {
    key: 'vacancyAuditReport',
    category: 'OPERATIONS',
    label: '11. वेकेंसी ऑडिट नोटिस',
    hindiTitle: 'सीट वेकेंसी व रिन्यूअल फॉलो-अप',
    desc: 'Vacancy Audit Renewal & Confirmation Notice',
    icon: ClipboardCheck,
    color: 'text-lime-400',
    badge: 'वेकेंसी',
    relevantTokens: ['name', 'plan', 'seatNumber', 'cabin', 'expiryDate', 'daysLeft', 'helpline', 'libraryName']
  },
  {
    key: 'dailyTaskFollowup',
    category: 'OPERATIONS',
    label: '12. दैनिक कार्य फॉलो-अप',
    hindiTitle: 'दैनिक सदस्यता नवीनीकरण फॉलो-अप',
    desc: 'Daily Task Queue Student Follow-up Dispatch',
    icon: CheckCheck,
    color: 'text-sky-400',
    badge: 'डेली टास्क',
    relevantTokens: ['name', 'seatNumber', 'expiryDate', 'portalLink', 'helpline', 'libraryName']
  },
  {
    key: 'seatShiftNotice',
    category: 'OPERATIONS',
    label: '13. सीट / शिफ्ट परिवर्तन',
    hindiTitle: 'सीट व शिफ्ट आवंटन परिवर्तन सूचना',
    desc: 'Seat & Shift Allocation Update Notice',
    icon: ArrowLeftRight,
    color: 'text-indigo-400',
    badge: 'स्थानांतरण',
    relevantTokens: ['name', 'phone', 'oldSeat', 'seatNumber', 'cabin', 'shift', 'effectiveDate', 'portalLink', 'helpline', 'approverName']
  },
  {
    key: 'seatVacateNotice',
    category: 'OPERATIONS',
    label: '14. सीट वेकेशन नोटिस',
    hindiTitle: 'सीट वेकेशन व निकासी क्लीयरेंस',
    desc: 'Seat Vacate & Exit Clearance Record',
    icon: LogOut,
    color: 'text-orange-400',
    badge: 'निकासी',
    relevantTokens: ['name', 'phone', 'seatNumber', 'cabin', 'vacateDate', 'reason', 'depositRefund', 'helpline', 'portalLink', 'approverName']
  },
  {
    key: 'memberRegistry',
    category: 'OPERATIONS',
    label: '15. मेंबर्स डायरेक्टरी',
    hindiTitle: 'डायरेक्टरी ब्रॉडकास्ट व आम सूचना',
    desc: 'Registry Broadcast & General Student Notice',
    icon: Users,
    color: 'text-sky-400',
    badge: 'सूचना',
    relevantTokens: ['name', 'phone', 'username', 'seatNumber', 'status', 'expiryDate', 'customMessage', 'portalLink', 'helpline']
  }
];

export const CustomizationMasterHub: React.FC<CustomizationMasterHubProps> = ({
  currentUser,
  appSettings,
  theme,
  setActiveTab,
  onRefresh,
  menuItems = []
}) => {
  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';
  const isMaster = currentUser.role === Role.MASTER;
  const isOwner = currentUser.role === Role.OWNER;
  const isManager = currentUser.role === Role.ADMIN;

  const [activeSection, setActiveSection] = useState<ActiveHubSection>('WHATSAPP');
  const [feedbackToast, setFeedbackToast] = useState<{ msg: string; type: 'success' | 'info' | 'warn' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'info' | 'warn' = 'success') => {
    setFeedbackToast({ msg, type });
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  // ==========================================
  // 1. WHATSAPP TEMPLATES STATE & LOGIC (PER-USER + GLOBAL)
  // ==========================================
  const [waTemplates, setWaTemplates] = useState<WhatsAppCustomTemplates>(() => getStoredWhatsAppTemplates(currentUser.id));
  const [saveGlobalWa, setSaveGlobalWa] = useState<boolean>(isMaster || isOwner);
  const [selectedWaType, setSelectedWaType] = useState<WhatsAppDispatchType>('activation');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'ONBOARDING' | 'BILLING' | 'OPERATIONS'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [testPhoneNumber, setTestPhoneNumber] = useState<string>(currentUser.phone || '9876543210');
  const [copiedVar, setCopiedVar] = useState<string | null>(null);
  const [copiedPreview, setCopiedPreview] = useState<boolean>(false);
  const [confirmAction, setConfirmAction] = useState<null | { kind: 'WA_ONE' | 'WA_ALL' | 'MENU' | 'SHORTCUTS'; title: string }>(null);

  useEffect(() => {
    setWaTemplates(getStoredWhatsAppTemplates(currentUser.id));
  }, [currentUser.id]);

  useEffect(() => {
    const syncWa = () => setWaTemplates(getStoredWhatsAppTemplates(currentUser.id));
    window.addEventListener(EVENT_WHATSAPP_TEMPLATES_UPDATED, syncWa);
    return () => window.removeEventListener(EVENT_WHATSAPP_TEMPLATES_UPDATED, syncWa);
  }, [currentUser.id]);

  // Ref & Cursor coordinates tracking for exact "blink wali dandi" caret insertion
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cursorCoordsRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const [caretInfo, setCaretInfo] = useState<{ pos: number; line: number; col: number }>({ pos: 0, line: 1, col: 1 });

  // Update Caret Position & Cursor Coordinates
  const recordCursorPosition = () => {
    if (textareaRef.current) {
      const start = textareaRef.current.selectionStart ?? 0;
      const end = textareaRef.current.selectionEnd ?? 0;
      cursorCoordsRef.current = { start, end };

      const val = textareaRef.current.value || '';
      const textBefore = val.substring(0, start);
      const lines = textBefore.split('\n');
      const line = lines.length;
      const col = lines[lines.length - 1].length + 1;
      setCaretInfo({ pos: start, line, col });
    }
  };

  const handleSaveTemplates = () => {
    const saved = saveStoredWhatsAppTemplates(waTemplates, currentUser.id, saveGlobalWa);
    setWaTemplates(saved);
    showToast(
      saveGlobalWa
        ? `सभी ${ALL_DISPATCH_TEMPLATES.length} डिस्पैच टेम्प्लेट्स (${currentUser.name} + ग्लोबल) सुरक्षित हो गए!`
        : `सभी ${ALL_DISPATCH_TEMPLATES.length} डिस्पैच टेम्प्लेट्स केवल ${currentUser.name} प्रोफ़ाइल हेतु सुरक्षित हो गए!`
    );
  };

  const handleResetCurrentTemplate = () => {
    setConfirmAction({
      kind: 'WA_ONE',
      title: `क्या आप '${selectedWaType}' टेम्प्लेट को उसके मूल डिफ़ॉल्ट पर रीसेट करना चाहते हैं?`
    });
  };

  const handleResetAllTemplates = () => {
    setConfirmAction({
      kind: 'WA_ALL',
      title: `क्या आप सभी ${ALL_DISPATCH_TEMPLATES.length} व्हाट्सएप डिस्पैच टेम्प्लेट्स को फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करना चाहते हैं?`
    });
  };

  const handleTemplateChange = (text: string) => {
    setWaTemplates(prev => ({
      ...prev,
      [selectedWaType]: text
    }));
  };

  // EXACT CARET INSERTION ("blink wali dandi jaha rakhi hai, tag wahi likhega")
  const handleInsertVariable = (varName: string) => {
    const placeholder = `{${varName}}`;
    const textarea = textareaRef.current;
    const currentText = waTemplates[selectedWaType] || '';

    let start = currentText.length;
    let end = currentText.length;

    if (textarea) {
      const curStart = typeof textarea.selectionStart === 'number' ? textarea.selectionStart : cursorCoordsRef.current.start;
      const curEnd = typeof textarea.selectionEnd === 'number' ? textarea.selectionEnd : cursorCoordsRef.current.end;
      start = Math.min(Math.max(0, curStart), currentText.length);
      end = Math.min(Math.max(0, curEnd), currentText.length);
    } else {
      start = cursorCoordsRef.current.start;
      end = cursorCoordsRef.current.end;
    }

    // Insert tag exactly at caret position (or replace selected range)
    const updatedText = currentText.substring(0, start) + placeholder + currentText.substring(end);
    handleTemplateChange(updatedText);

    const newCaretPos = start + placeholder.length;
    cursorCoordsRef.current = { start: newCaretPos, end: newCaretPos };

    // Re-focus and position the blinking caret immediately after the inserted tag
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCaretPos, newCaretPos);
        recordCursorPosition();
      }
    }, 25);

    setCopiedVar(varName);
    setTimeout(() => setCopiedVar(null), 2500);
  };

  // Quick Format Helpers (Bold, Italic, Strikethrough, Bullet, Divider)
  const handleInsertFormatting = (type: 'BOLD' | 'ITALIC' | 'STRIKE' | 'BULLET' | 'DIVIDER' | 'BOX') => {
    const textarea = textareaRef.current;
    const currentText = waTemplates[selectedWaType] || '';
    let start = textarea ? textarea.selectionStart : cursorCoordsRef.current.start;
    let end = textarea ? textarea.selectionEnd : cursorCoordsRef.current.end;

    start = Math.min(Math.max(0, start), currentText.length);
    end = Math.min(Math.max(0, end), currentText.length);

    const selectedSnippet = currentText.substring(start, end);
    let replacement = '';
    let cursorOffset = 0;

    switch (type) {
      case 'BOLD':
        replacement = selectedSnippet ? `*${selectedSnippet}*` : `*टेक्स्ट*`;
        cursorOffset = selectedSnippet ? replacement.length : 1;
        break;
      case 'ITALIC':
        replacement = selectedSnippet ? `_${selectedSnippet}_` : `_टेक्स्ट_`;
        cursorOffset = selectedSnippet ? replacement.length : 1;
        break;
      case 'STRIKE':
        replacement = selectedSnippet ? `~${selectedSnippet}~` : `~टेक्स्ट~`;
        cursorOffset = selectedSnippet ? replacement.length : 1;
        break;
      case 'BULLET':
        replacement = `\n• `;
        cursorOffset = replacement.length;
        break;
      case 'DIVIDER':
        replacement = `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
        cursorOffset = replacement.length;
        break;
      case 'BOX':
        replacement = `\n📋 *विवरण शीर्षक:*\n• मद 1: मान\n• मद 2: मान\n`;
        cursorOffset = replacement.length;
        break;
    }

    const updated = currentText.substring(0, start) + replacement + currentText.substring(end);
    handleTemplateChange(updated);

    const nextPos = start + cursorOffset;
    cursorCoordsRef.current = { start: nextPos, end: nextPos };

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextPos, nextPos);
        recordCursorPosition();
      }
    }, 25);
  };

  // Rich sample data for live simulation
  const sampleData = useMemo(() => {
    const today = new Date();
    const todayStr = today.toLocaleDateString('en-GB');
    const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB');
    const in2Days = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB');

    return {
      libraryName: (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase(),
      name: 'राहुल शर्मा (Rahul Sharma)',
      studentName: 'राहुल शर्मा (Rahul Sharma)',
      phone: '9876543210',
      username: 'rahul.sharma',
      pin: '1234',
      receiptNo: 'RCP-2026-904',
      amount: '400',
      grossAmount: '450',
      discountAmount: '50',
      standardMonthlyRate: '450',
      paymentMode: 'ONLINE UPI',
      paymentDetails: '• Payment Mode: ONLINE UPI\n• UPI Ref: UPI/202609/889021\n• Payer: Rahul Sharma',
      totalFee: '1000',
      paidTillDate: '1000',
      installmentBreakdown: '600 + 400',
      dueAmount: '0',
      nextDueDate: in30Days,
      plan: '1 Month Full Shift',
      seatNumber: '42',
      oldSeat: '17',
      cabin: 'Cabin A (Silent Study)',
      shift: 'Full Day (24x7)',
      shiftInfo: 'Full Day (24x7)',
      startDate: todayStr,
      endDate: in30Days,
      expiryDate: in2Days,
      newEndDate: in30Days,
      cancellationDate: todayStr,
      vacateDate: todayStr,
      effectiveDate: todayStr,
      daysLeft: '2',
      status: 'ACTIVE / RENEWAL DUE',
      membershipStatus: 'ACTIVE VERIFIED',
      portalLink: appSettings?.Sharelink || window.location.origin,
      helpline: appSettings?.owner_contact_phone || '9876543210',
      approverName: currentUser.name || 'Management Desk',
      reason: 'Course Completed / Relocation',
      refundAmount: '₹200 (UPI Return)',
      depositRefund: '₹500 (Refunded via UPI)',
      customMessage: 'सूचना: कल पुस्तकालय में साप्ताहिक मॉक टेस्ट और ओरिएंटेशन सत्र का आयोजन किया जा रहा है।'
    };
  }, [appSettings, currentUser]);

  const liveCompiledMessage = useMemo(() => {
    return compileWhatsAppTemplate(waTemplates[selectedWaType] || '', sampleData);
  }, [waTemplates, selectedWaType, sampleData]);

  const handleSendTestWhatsApp = () => {
    if (!testPhoneNumber) {
      showToast('कृपया मान्य मोबाइल नंबर दर्ज करें।', 'warn');
      return;
    }
    openWhatsAppDirect(testPhoneNumber, liveCompiledMessage);
  };

  const handleCopyPreviewMessage = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(liveCompiledMessage);
    setCopiedPreview(true);
    setTimeout(() => setCopiedPreview(false), 2000);
  };

  // Filtered Templates based on Category & Search
  const filteredTemplates = useMemo(() => {
    return ALL_DISPATCH_TEMPLATES.filter(item => {
      const matchCategory = categoryFilter === 'ALL' || item.category === categoryFilter;
      const matchSearch = !searchQuery || 
        item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.hindiTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.desc.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.key.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [categoryFilter, searchQuery]);

  // Selected Template Definition
  const currentTemplateDef = useMemo(() => {
    return ALL_DISPATCH_TEMPLATES.find(t => t.key === selectedWaType) || ALL_DISPATCH_TEMPLATES[0];
  }, [selectedWaType]);

  // All Categorized Variables
  const variableCategories = useMemo(() => [
    {
      group: '👤 सदस्य प्रोफाइल (Member)',
      vars: [
        { id: 'name', label: '{name}', desc: 'छात्र का पूरा नाम' },
        { id: 'phone', label: '{phone}', desc: 'पंजीकृत मोबाइल नंबर' },
        { id: 'username', label: '{username}', desc: 'छात्र आईडी / रोल सं.' },
        { id: 'pin', label: '{pin}', desc: 'सुरक्षा पासवर्ड / पिन' },
        { id: 'status', label: '{status}', desc: 'सदस्यता स्थिति' }
      ]
    },
    {
      group: '🪑 सीट व केबिन (Seat & Cabin)',
      vars: [
        { id: 'seatNumber', label: '{seatNumber}', desc: 'आवंटित सीट संख्या' },
        { id: 'oldSeat', label: '{oldSeat}', desc: 'पूर्व सीट संख्या' },
        { id: 'cabin', label: '{cabin}', desc: 'केबिन / ज़ोन' },
        { id: 'shift', label: '{shift}', desc: 'शिफ्ट व समय स्लॉट' }
      ]
    },
    {
      group: '💰 शुल्क, किश्त व रसीद (Billing & Installments)',
      vars: [
        { id: 'receiptNo', label: '{receiptNo}', desc: 'रसीद सीरियल क्रमांक' },
        { id: 'amount', label: '{amount}', desc: 'इस रसीद की राशि' },
        { id: 'totalFee', label: '{totalFee}', desc: 'कुल तय शुल्क (Total Agreed)' },
        { id: 'paidTillDate', label: '{paidTillDate}', desc: 'अब तक कुल जमा राशि' },
        { id: 'installmentBreakdown', label: '{installmentBreakdown}', desc: 'किश्त विभाजन (600 + 400)' },
        { id: 'dueAmount', label: '{dueAmount}', desc: 'शेष बकाया राशि' },
        { id: 'nextDueDate', label: '{nextDueDate}', desc: 'अगली किश्त देय तिथि' },
        { id: 'grossAmount', label: '{grossAmount}', desc: 'सकल शुल्क (Gross)' },
        { id: 'discountAmount', label: '{discountAmount}', desc: 'छूट राशि (Discount)' },
        { id: 'paymentMode', label: '{paymentMode}', desc: 'भुगतान का माध्यम (CASH/UPI)' },
        { id: 'plan', label: '{plan}', desc: 'प्लान का नाम' }
      ]
    },
    {
      group: '📅 तिथियां (Validity Dates)',
      vars: [
        { id: 'startDate', label: '{startDate}', desc: 'प्रारंभ तिथि' },
        { id: 'endDate', label: '{endDate}', desc: 'समाप्ति / रिन्यूअल तिथि' },
        { id: 'expiryDate', label: '{expiryDate}', desc: 'वैधता समाप्ति तिथि' },
        { id: 'daysLeft', label: '{daysLeft}', desc: 'बचे हुए दिन' },
        { id: 'effectiveDate', label: '{effectiveDate}', desc: 'लागू होने की तिथि' },
        { id: 'cancellationDate', label: '{cancellationDate}', desc: 'निरस्तीकरण तिथि' },
        { id: 'vacateDate', label: '{vacateDate}', desc: 'सीट वेकेशन तिथि' }
      ]
    },
    {
      group: '🏛️ संस्था व संपर्क (Org & Links)',
      vars: [
        { id: 'libraryName', label: '{libraryName}', desc: 'पुस्तकालय का नाम' },
        { id: 'portalLink', label: '{portalLink}', desc: 'ऑनलाइन छात्र पोर्टल लिंक' },
        { id: 'helpline', label: '{helpline}', desc: 'हेल्पलाइन फोन नंबर' },
        { id: 'approverName', label: '{approverName}', desc: 'व्यवस्थापक / अप्रूवर' }
      ]
    },
    {
      group: '📝 नोटिस व रिफंड (Notices & Refunds)',
      vars: [
        { id: 'reason', label: '{reason}', desc: 'कारण या निर्देश' },
        { id: 'refundAmount', label: '{refundAmount}', desc: 'रिफंड की गई राशि' },
        { id: 'depositRefund', label: '{depositRefund}', desc: 'सिक्योरिटी डिपॉजिट स्टेटस' },
        { id: 'customMessage', label: '{customMessage}', desc: 'कस्टम नोटिस संदेश' }
      ]
    }
  ], []);

  // Filter Tokens for current view
  const [tokenSearch, setTokenSearch] = useState<string>('');
  const [activeTokenGroup, setActiveTokenGroup] = useState<string>('ALL');

  const filteredVariableCategories = useMemo(() => {
    return variableCategories.map(cat => {
      if (activeTokenGroup !== 'ALL' && !cat.group.includes(activeTokenGroup)) {
        return { ...cat, vars: [] };
      }
      const filtered = cat.vars.filter(v => 
        !tokenSearch || 
        v.id.toLowerCase().includes(tokenSearch.toLowerCase()) || 
        v.desc.toLowerCase().includes(tokenSearch.toLowerCase())
      );
      return { ...cat, vars: filtered };
    }).filter(cat => cat.vars.length > 0);
  }, [variableCategories, tokenSearch, activeTokenGroup]);

  // ==========================================
  // 2. MEMBERSHIP MONTH PLANS STATE & LOGIC
  // ==========================================
  const [plans, setPlans] = useState<CustomPlanItem[]>(() => {
    return loadSavedCustomPlans();
  });

  const [newPlanMonths, setNewPlanMonths] = useState<number>(7);
  const [newPlanPerm, setNewPlanPerm] = useState<number>(2600);
  const [newPlanTemp, setNewPlanTemp] = useState<number>(1600);
  const [newPlanTag, setNewPlanTag] = useState<string>('Special Plan');
  const [planDeleteConfirmId, setPlanDeleteConfirmId] = useState<string | null>(null);

  // Sync with localStorage across components and windows
  useEffect(() => {
    const handleSync = () => {
      setPlans(loadSavedCustomPlans());
    };
    window.addEventListener(EVENT_CUSTOM_PLANS_UPDATED, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(EVENT_CUSTOM_PLANS_UPDATED, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const handleSavePlans = (updatedPlans: CustomPlanItem[], showFeedback: boolean = true) => {
    const saved = saveCustomPlansToCache(updatedPlans);
    setPlans(saved);
    if (showFeedback) {
      showToast('सदस्यता मंथ प्लान्स स्थानीय कैश (Local Storage) में सुरक्षित हो गए! एक्टिवेशन फॉर्म में यही दरें लोड होंगी।');
    }
  };

  const handleTogglePlanVisibility = (id: string) => {
    const updated = plans.map(p => p.id === id ? { ...p, isShown: !p.isShown } : p);
    handleSavePlans(updated, true);
  };

  const handleUpdatePlanRate = (id: string, perm: number, temp: number, tag?: string) => {
    const updated = plans.map(p => p.id === id ? { ...p, permAmount: perm, tempAmount: temp, tag } : p);
    handleSavePlans(updated, true);
  };

  const handleAddCustomPlan = () => {
    if (!newPlanMonths || newPlanMonths < 1) {
      showToast('कृपया कम से कम 1 महीना दर्ज करें।', 'warn');
      return;
    }
    const exists = plans.some(p => p.months === Number(newPlanMonths));
    if (exists) {
      showToast(`${newPlanMonths} महीने का प्लान पहले से मौजूद है। कृपया उसकी दरें सीधे कार्ड में एडिट करें।`, 'info');
      return;
    }
    const newPlan: CustomPlanItem = {
      id: `cp-${newPlanMonths}-${Date.now().toString().slice(-4)}`,
      months: Number(newPlanMonths),
      permAmount: Number(newPlanPerm) || 0,
      tempAmount: Number(newPlanTemp) || 0,
      isShown: true,
      tag: newPlanTag.trim() || undefined
    };
    const updated = [...plans, newPlan].sort((a, b) => a.months - b.months);
    handleSavePlans(updated, true);
    setNewPlanTag('');
    showToast(`${newPlanMonths} महीने का नया प्लान जोड़ दिया गया और स्थानीय कैश में सेव हो गया!`);
  };

  const handleDeletePlan = (id: string) => {
    const updated = plans.filter(p => p.id !== id);
    handleSavePlans(updated, true);
    setPlanDeleteConfirmId(null);
    showToast('प्लान हटा दिया गया और कैश अपडेट हो गया।', 'info');
  };

  const handleResetPlans = () => {
    handleSavePlans(DEFAULT_MEMBERSHIP_PLANS, true);
    showToast('सभी प्लान्स डिफ़ॉल्ट पर रीसेट कर स्थानीय कैश में सहेज दिए गए हैं।', 'info');
  };


  // ==========================================
  // 3. DASHBOARD MENU CUSTOMIZATION
  // ==========================================
  const [customMenuOrder, setCustomMenuOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('s100_custom_menu_order');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const [hiddenMenuItems, setHiddenMenuItems] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('s100_hidden_menu_items');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const [menuSearch, setMenuSearch] = useState('');

  // Standard fallback menu items if none provided
  const baseMenuItems = useMemo(() => {
    if (menuItems.length > 0) return menuItems;
    return [
      { id: 'COMMAND_CENTRE', label: 'ऑपरेशंस कमांड सेंटर (Operations Command Centre)', group: 'Operations' },
      { id: 'MEMBERSHIP_ACTIVATION', label: 'सदस्यता एक्टिवेशन फॉर्म (Membership Activation)', group: 'Operational' },
      { id: 'MEMBERSHIP_RENEW', label: 'सदस्यता रिन्यू (Renew & Extension)', group: 'Operational' },
      { id: 'INSTALLMENT_HUB', label: 'किश्त व बकाया लेजर (Installment Ledger Hub)', group: 'Finance' },
      { id: 'VACANCY_AUDIT', label: 'वेकेंसी ऑडिट व फॉलो-अप (Vacancy Audit Report)', group: 'Operations' },
      { id: 'DAILY_TASKS', label: 'दैनिक कार्य व फॉलो-अप (Daily Task Queue)', group: 'Operations' },
      { id: 'MEMBERS_REGISTRY', label: 'मेंबर्स डायरेक्टरी (Members Registry)', group: 'Members' },
      { id: 'EXPIRY_SENTINEL', label: 'एक्सपायरी अलर्ट्स (Expiry Sentinel Matrix)', group: 'Operational' },
      { id: 'SEAT_LAYOUT', label: 'सीट मैट्रिक्स (Seat Grid Layout)', group: 'Seats' },
      { id: 'CUSTOMIZATION_HUB', label: 'कस्टमाइज़ेशन हब (Customization & Governance)', group: 'System' },
      { id: 'REVENUE_AUDIT', label: 'रेवेन्यू व ऑडिट लेजर (Revenue Audit)', group: 'Finance' },
      { id: 'OWNER_DASHBOARD', label: 'ओनर कंट्रोल डेस्क (Owner Central)', group: 'Management' },
      { id: 'MASTER_DASHBOARD', label: 'मास्टर सिस्टम कंसोल (Master Console)', group: 'Management' },
      { id: 'QR_SCANNER', label: 'क्यूआर स्कैनर (Quick QR Scan)', group: 'Tools' }
    ];
  }, [menuItems]);

  const orderedMenuItems = useMemo(() => {
    const list = [...baseMenuItems];
    if (customMenuOrder.length === 0) return list;
    return list.sort((a, b) => {
      const idxA = customMenuOrder.indexOf(a.id);
      const idxB = customMenuOrder.indexOf(b.id);
      if (idxA === -1 && idxB === -1) return 0;
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    });
  }, [baseMenuItems, customMenuOrder]);

  const filteredMenuItems = useMemo(() => {
    if (!menuSearch) return orderedMenuItems;
    return orderedMenuItems.filter(item => 
      item.label.toLowerCase().includes(menuSearch.toLowerCase()) || 
      item.id.toLowerCase().includes(menuSearch.toLowerCase())
    );
  }, [orderedMenuItems, menuSearch]);

  const handleToggleMenuVisibility = (id: string) => {
    const isHidden = hiddenMenuItems.includes(id);
    const updated = isHidden ? hiddenMenuItems.filter(i => i !== id) : [...hiddenMenuItems, id];
    setHiddenMenuItems(updated);
    try {
      localStorage.setItem('s100_hidden_menu_items', JSON.stringify(updated));
      showToast(`मेनू आइटम ${isHidden ? 'प्रदर्शित' : 'छिपाया'} गया।`);
    } catch (e) {}
  };

  const handleMoveMenuItem = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= orderedMenuItems.length) return;
    const currentOrder = orderedMenuItems.map(i => i.id);
    const temp = currentOrder[index];
    currentOrder[index] = currentOrder[targetIndex];
    currentOrder[targetIndex] = temp;
    setCustomMenuOrder(currentOrder);
    try {
      localStorage.setItem('s100_custom_menu_order', JSON.stringify(currentOrder));
      showToast('मेनू क्रम अपडेट किया गया!');
    } catch (e) {}
  };

  const handleResetMenu = () => {
    setConfirmAction({
      kind: 'MENU',
      title: 'क्या आप डैशबोर्ड मेनू को डिफ़ॉल्ट स्थिति पर रीसेट करना चाहते हैं?'
    });
  };

  // ==========================================
  // 4. FLOATING SHORTCUTS CUSTOMIZATION
  // ==========================================
  const [enabledShortcuts, setEnabledShortcuts] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('s100_fab_shortcuts_enabled');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_SHORTCUT_SEQUENCE;
  });

  const [shortcutsOrder, setShortcutsOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('s100_fab_shortcuts_order');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_SHORTCUT_SEQUENCE;
  });

  const handleToggleShortcut = (id: string) => {
    const isCurrentlyEnabled = enabledShortcuts.includes(id);
    let updatedEnabled: string[];
    let updatedOrder: string[];

    if (isCurrentlyEnabled) {
      updatedEnabled = enabledShortcuts.filter(sId => sId !== id);
      updatedOrder = shortcutsOrder.filter(sId => sId !== id);
    } else {
      updatedEnabled = [...enabledShortcuts, id];
      updatedOrder = [...shortcutsOrder, id];
    }

    setEnabledShortcuts(updatedEnabled);
    setShortcutsOrder(updatedOrder);
    try {
      localStorage.setItem('s100_fab_shortcuts_enabled', JSON.stringify(updatedEnabled));
      localStorage.setItem('s100_fab_shortcuts_order', JSON.stringify(updatedOrder));
      showToast(`शॉर्टकट ${isCurrentlyEnabled ? 'हटाया गया' : 'सक्रिय किया गया'}!`);
    } catch (e) {}
  };

  const handleMoveShortcut = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= shortcutsOrder.length) return;
    const newOrder = [...shortcutsOrder];
    const temp = newOrder[index];
    newOrder[index] = newOrder[targetIndex];
    newOrder[targetIndex] = temp;
    setShortcutsOrder(newOrder);
    try {
      localStorage.setItem('s100_fab_shortcuts_order', JSON.stringify(newOrder));
      showToast('शॉर्टकट क्रम अपडेट किया गया!');
    } catch (e) {}
  };

  const handleResetShortcuts = () => {
    setConfirmAction({
      kind: 'SHORTCUTS',
      title: 'क्या आप फ्लोटिंग शॉर्टकट मेनू को डिफ़ॉल्ट पर रीसेट करना चाहते हैं?'
    });
  };

  const executeConfirmAction = () => {
    if (!confirmAction) return;
    switch (confirmAction.kind) {
      case 'WA_ONE': {
        const defaultText = DEFAULT_WHATSAPP_TEMPLATES[selectedWaType] || '';
        const nextTemplates = { ...waTemplates, [selectedWaType]: defaultText };
        setWaTemplates(nextTemplates);
        saveStoredWhatsAppTemplates({ [selectedWaType]: defaultText }, currentUser.id, saveGlobalWa);
        showToast(`'${selectedWaType}' टेम्प्लेट डिफ़ॉल्ट पर रीसेट हो गया।`, 'info');
        break;
      }
      case 'WA_ALL': {
        const reset = resetStoredWhatsAppTemplates(currentUser.id, saveGlobalWa);
        setWaTemplates(reset);
        showToast(`सभी ${ALL_DISPATCH_TEMPLATES.length} डिस्पैच टेम्प्लेट्स डिफ़ॉल्ट पर रीसेट कर दिए गए हैं।`, 'info');
        break;
      }
      case 'MENU': {
        setCustomMenuOrder([]);
        setHiddenMenuItems([]);
        try {
          localStorage.removeItem('s100_custom_menu_order');
          localStorage.removeItem('s100_hidden_menu_items');
        } catch (e) {}
        showToast('मेनू डिफ़ॉल्ट पर रीसेट हो गया।', 'info');
        break;
      }
      case 'SHORTCUTS': {
        setEnabledShortcuts(DEFAULT_SHORTCUT_SEQUENCE);
        setShortcutsOrder(DEFAULT_SHORTCUT_SEQUENCE);
        try {
          localStorage.removeItem('s100_fab_shortcuts_enabled');
          localStorage.removeItem('s100_fab_shortcuts_order');
        } catch (e) {}
        showToast('फ्लोटिंग शॉर्टकट डिफ़ॉल्ट पर रीसेट हो गए।', 'info');
        break;
      }
    }
    setConfirmAction(null);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-6 py-4 sm:py-6 pb-28 text-slate-900 dark:text-slate-100 animate-in fade-in duration-300">
      
      {/* TOAST NOTIFICATION */}
      {feedbackToast && (
        <div className={`fixed bottom-6 right-6 z-[200] max-w-md px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-3 backdrop-blur-xl animate-in slide-in-from-bottom-4 duration-300 ${
          feedbackToast.type === 'success' 
            ? 'bg-emerald-950/90 text-emerald-200 border-emerald-500/40' 
            : feedbackToast.type === 'warn'
            ? 'bg-amber-950/90 text-amber-200 border-amber-500/40'
            : 'bg-cyan-950/90 text-cyan-200 border-cyan-500/40'
        }`}>
          <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-400" />
          <span className="text-xs font-bold leading-relaxed">{feedbackToast.msg}</span>
        </div>
      )}

      {/* INSTITUTIONAL BANNER & AUTHORITY INDICATOR */}
      <div className="mb-6 p-4 sm:p-6 rounded-3xl border bg-gradient-to-r from-slate-900/90 via-indigo-950/80 to-slate-900/90 border-indigo-500/30 text-white shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" /> CUSTOMIZATION & GOVERNANCE HUB
              </span>
              <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                <Crown className="w-3 h-3" /> OWNER • MASTER • MANAGER ACCESS
              </span>
            </div>
            
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight flex items-center gap-2.5">
              <Sliders className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-400" />
              कस्टमाइज़ेशन व गवर्नेंस कंट्रोल हब
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl leading-relaxed">
              डैशबोर्ड मेनू, फ्लोटिंग शॉर्टकट, सदस्यता मंथ प्लान्स और सभी व्हाट्सएप डिस्पैच टेम्प्लेट्स को अपनी पसंद अनुसार कस्टमाइज़ करें।
            </p>
          </div>

          {/* Current User Clearance Card */}
          <div className="flex-shrink-0 p-3.5 rounded-2xl bg-black/40 border border-white/10 backdrop-blur-md flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center font-black text-white shadow-md">
              {isMaster ? <Crown className="w-5 h-5 text-amber-300" /> : isOwner ? <Landmark className="w-5 h-5 text-cyan-300" /> : <UserCog className="w-5 h-5 text-white" />}
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">आपकी सक्रिय भूमिका</div>
              <div className="text-sm font-black text-white flex items-center gap-1.5">
                <span>{currentUser.name}</span>
                <span className="text-[9px] px-2 py-0.5 rounded-md font-black uppercase bg-indigo-500/30 text-indigo-300 border border-indigo-500/40">
                  {currentUser.role}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* FEATURE OWNERSHIP BREAKDOWN STRIP */}
        <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
          <div className="p-2 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <div>
              <div className="font-bold text-slate-200">👑 MASTER (L-1)</div>
              <div className="text-[8.5px] text-slate-400">ग्लोबल ओवरराइड व सिस्टम सेटिंग्स</div>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2">
            <Landmark className="w-4 h-4 text-cyan-400 flex-shrink-0" />
            <div>
              <div className="font-bold text-slate-200">🏛️ OWNER (L-2)</div>
              <div className="text-[8.5px] text-slate-400">प्लान्स, शुल्क व व्हाट्सएप टेम्प्लेट्स</div>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2">
            <UserCog className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <div>
              <div className="font-bold text-slate-200">⚡ MANAGER (L-3)</div>
              <div className="text-[8.5px] text-slate-400">ऑपरेशनल टेम्प्लेट्स व शॉर्टकट्स</div>
            </div>
          </div>
          <div className="p-2 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-violet-400 flex-shrink-0" />
            <div>
              <div className="font-bold text-slate-200">🛡️ सुरक्षित स्टोरेज</div>
              <div className="text-[8.5px] text-slate-400">लोकल व ऑटो-सिंक परमानेंट</div>
            </div>
          </div>
        </div>
      </div>

      {/* TOP NAVIGATION TABS */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 scrollbar-none">
        <button
          onClick={() => setActiveSection('WHATSAPP')}
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap shadow-xs ${
            activeSection === 'WHATSAPP'
              ? 'bg-emerald-600 text-white border-emerald-400 shadow-emerald-500/20 shadow-md ring-2 ring-emerald-400/40'
              : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <MessageSquare className="w-4 h-4 text-emerald-400" />
          <span>1. व्हाट्सएप डिस्पैच संदेश</span>
          <span className="text-[8px] px-1.5 py-0.5 rounded bg-black/20 text-white font-bold">L1-L3</span>
        </button>

        <button
          onClick={() => setActiveSection('PLANS')}
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap shadow-xs ${
            activeSection === 'PLANS'
              ? 'bg-cyan-600 text-white border-cyan-400 shadow-cyan-500/20 shadow-md ring-2 ring-cyan-400/40'
              : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Calendar className="w-4 h-4 text-cyan-400" />
          <span>2. सदस्यता मंथ प्लान्स</span>
          <span className="text-[8px] px-1.5 py-0.5 rounded bg-black/20 text-white font-bold">L1-L2</span>
        </button>

        <button
          onClick={() => setActiveSection('MENU')}
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap shadow-xs ${
            activeSection === 'MENU'
              ? 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/20 shadow-md ring-2 ring-indigo-400/40'
              : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Compass className="w-4 h-4 text-indigo-400" />
          <span>3. डैशबोर्ड मेनू कस्टमाइज़र</span>
          <span className="text-[8px] px-1.5 py-0.5 rounded bg-black/20 text-white font-bold">L1-L3</span>
        </button>

        <button
          onClick={() => setActiveSection('SHORTCUTS')}
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap shadow-xs ${
            activeSection === 'SHORTCUTS'
              ? 'bg-amber-600 text-white border-amber-400 shadow-amber-500/20 shadow-md ring-2 ring-amber-400/40'
              : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Zap className="w-4 h-4 text-amber-400" />
          <span>4. फ्लोटिंग शॉर्टकट (FAB)</span>
          <span className="text-[8px] px-1.5 py-0.5 rounded bg-black/20 text-white font-bold">L1-L3</span>
        </button>

        <button
          onClick={() => setActiveSection('PERMISSIONS')}
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap shadow-xs ${
            activeSection === 'PERMISSIONS'
              ? 'bg-violet-600 text-white border-violet-400 shadow-violet-500/20 shadow-md ring-2 ring-violet-400/40'
              : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Shield className="w-4 h-4 text-violet-400" />
          <span>5. किसका क्या फीचर है (Role Matrix)</span>
        </button>
      </div>

      {/* INLINE CONFIRMATION BANNER (NO BROWSER CONFIRM POPUPS) */}
      {confirmAction && (
        <div className="mb-5 p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-900 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-black">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{confirmAction.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={executeConfirmAction}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-[10px] uppercase cursor-pointer"
            >
              हाँ, रीसेट करें
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="px-3.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-[10px] uppercase cursor-pointer"
            >
              रद्द करें
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 1: WHATSAPP DISPATCH CUSTOMIZER (ALL 17 TEMPLATES & CARET INSERT) */}
      {/* ========================================================================= */}
      {activeSection === 'WHATSAPP' && (
        <div className="space-y-6">
          {/* TOP BANNER */}
          <div className="p-4 sm:p-5 rounded-3xl border bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent border-emerald-500/30 text-emerald-950 dark:text-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-2">
                    व्हाट्सएप डिस्पैच संदेश कस्टमाइज़र ({ALL_DISPATCH_TEMPLATES.length} Unified Dispatches)
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    एक्टिवेशन, डिजिटल रसीद, किश्त लेजर, वेकेंसी ऑडिट व अलर्ट — सभी {ALL_DISPATCH_TEMPLATES.length} संदेशों को अपनी यूजर प्रोफ़ाइल या ग्लोबल डिफ़ॉल्ट में सेव करें।
                  </p>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
              <label className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase bg-white/70 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveGlobalWa}
                  onChange={e => setSaveGlobalWa(e.target.checked)}
                  disabled={!isMaster && !isOwner}
                  className="w-3.5 h-3.5 accent-emerald-600"
                />
                <span>{saveGlobalWa ? 'User + Global Sync' : `Only ${currentUser.name}`}</span>
              </label>
              <span className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-sm flex items-center gap-1.5 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" /> {ALL_DISPATCH_TEMPLATES.length} DISPATCH ENGINES
              </span>
              <button
                onClick={handleResetAllTemplates}
                className="px-3 py-1.5 rounded-xl text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-rose-500 border border-slate-300 dark:border-slate-700 hover:border-rose-500/40 transition-all flex items-center gap-1 cursor-pointer bg-white/50 dark:bg-slate-800/50"
                title={`सभी ${ALL_DISPATCH_TEMPLATES.length} टेम्प्लेट्स को फ़ैक्ट्री डिफ़ॉल्ट पर रीसेट करें`}
              >
                <RotateCcw className="w-3 h-3" /> फ़ैक्ट्री रीसेट
              </button>
            </div>
          </div>

          {/* TEMPLATE FILTER & SEARCH BAR */}
          <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
              {[
                { id: 'ALL', label: 'सभी टेम्प्लेट्स', count: ALL_DISPATCH_TEMPLATES.length },
                { id: 'ONBOARDING', label: 'प्रवेश व ऑनबोर्डिंग', count: ALL_DISPATCH_TEMPLATES.filter(t => t.category === 'ONBOARDING').length },
                { id: 'BILLING', label: 'शुल्क, किश्त व रसीद', count: ALL_DISPATCH_TEMPLATES.filter(t => t.category === 'BILLING').length },
                { id: 'OPERATIONS', label: 'अलर्ट, वेकेंसी व नोटिस', count: ALL_DISPATCH_TEMPLATES.filter(t => t.category === 'OPERATIONS').length }
              ].map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setCategoryFilter(cat.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    categoryFilter === cat.id
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold tabular-nums ${
                    categoryFilter === cat.id 
                      ? 'bg-emerald-500 text-slate-950' 
                      : 'bg-black/10 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                  }`}>
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Template Search */}
            <div className="relative w-full md:w-64 flex-shrink-0">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="टेम्प्लेट खोजें..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* ALL 11 DISPATCH TEMPLATES GRID SELECTOR */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
            {filteredTemplates.map(tab => {
              const Icon = tab.icon;
              const isSelected = selectedWaType === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setSelectedWaType(tab.key)}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer relative group flex flex-col justify-between ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-slate-950 text-white border-emerald-400 ring-2 ring-emerald-500/30 shadow-lg scale-[1.02]'
                      : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 hover:bg-slate-50 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${isSelected ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                        <Icon className={`w-4 h-4 ${tab.color}`} />
                      </div>
                      <span className={`text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded ${
                        isSelected 
                          ? 'bg-emerald-500 text-slate-950' 
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                      }`}>
                        {tab.badge}
                      </span>
                    </div>
                    <div className="font-black text-xs leading-tight line-clamp-1">{tab.label}</div>
                    <div className="text-[9px] opacity-60 mt-0.5 line-clamp-1">{tab.desc}</div>
                  </div>

                  {isSelected && (
                    <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center gap-1 text-[8.5px] text-emerald-400 font-bold">
                      <Check className="w-3 h-3" /> सक्रिय संपादन (Editing)
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* MAIN WORKSPACE: EDITOR & LIVE MOCK PREVIEW */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* LEFT COLUMN: TEMPLATE EDITOR */}
            <div className="lg:col-span-7 p-4 sm:p-5 rounded-3xl border bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
              
              {/* CURRENT TEMPLATE TITLE & METRICS */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700/60 pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <h3 className="font-black text-sm uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Edit3 className="w-4 h-4 text-emerald-500" />
                      {currentTemplateDef.hindiTitle}
                    </h3>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    कोड आईडी: <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">waTemplates.{selectedWaType}</span> • {currentTemplateDef.desc}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                    {waTemplates[selectedWaType]?.length || 0} अक्षर
                  </span>
                  <button
                    onClick={handleResetCurrentTemplate}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-500/40 text-[10px] font-bold text-slate-500 hover:text-rose-500 transition-all flex items-center gap-1 cursor-pointer"
                    title="केवल इस टेम्प्लेट को रीसेट करें"
                  >
                    <RotateCcw className="w-3 h-3" /> रीसेट
                  </button>
                </div>
              </div>

              {/* CURSOR / CARET POSITION BANNER ("Blink Wali Dandi" Status) */}
              <div className="p-2.5 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-transparent border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-5 rounded-sm bg-emerald-500" title="Blinking Cursor (लाइन वाली डंडी)" />
                  <div>
                    <div className="text-[11px] font-black text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                      <span>कर्सर स्थिति (Blinking Cursor):</span>
                      <span className="font-mono px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                        लाइन {caretInfo.line}, स्तंभ {caretInfo.col}
                      </span>
                    </div>
                    <div className="text-[9.5px] text-slate-600 dark:text-slate-300">
                      नीचे किसी भी टोकन पर क्लिक करें — वह ठीक इसी जगह (कर्सर वाली डंडी पर) लिखा जाएगा।
                    </div>
                  </div>
                </div>

                {copiedVar && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider animate-in fade-in zoom-in-90 duration-200 self-start sm:self-auto shadow-xs">
                    ✓ {'{' + copiedVar + '}'} जोड़ा गया!
                  </span>
                )}
              </div>

              {/* QUICK FORMAT TOOLBAR (Bold, Italic, Strikethrough, Bullets, Dividers) */}
              <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-[9px] font-black uppercase text-slate-400 mr-1.5">फॉर्मेट:</span>
                  <button
                    type="button"
                    onClick={() => handleInsertFormatting('BOLD')}
                    className="px-2 py-1 rounded-lg text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center gap-1"
                    title="बोल्ड (*टेक्स्ट*)"
                  >
                    <Bold className="w-3 h-3" /> <span className="font-serif font-black">B</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertFormatting('ITALIC')}
                    className="px-2 py-1 rounded-lg text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center gap-1 italic"
                    title="इटैलिक (_टेक्स्ट_)"
                  >
                    <Italic className="w-3 h-3" /> <span>I</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertFormatting('BULLET')}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center gap-1"
                    title="बुलेट बिंदु जोड़ें"
                  >
                    <List className="w-3 h-3" /> • बुलेट
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertFormatting('DIVIDER')}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center gap-1"
                    title="विभाजक रेखा (Divider Line)"
                  >
                    ━ रेखा
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertFormatting('BOX')}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center gap-1"
                    title="विवरण ब्लॉक"
                  >
                    📋 हेडर बॉक्स
                  </button>
                </div>

                <div className="text-[9px] text-slate-400 italic">
                  व्हाट्सएप सिंटैक्स सपोर्टेड
                </div>
              </div>

              {/* DYNAMIC TOKEN INSERTION HUB (CATEGORIZED WITH QUICK SEARCH) */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      डायनेमिक टोकन्स (क्लिक करके कर्सर पर जोड़ें):
                    </span>
                  </div>

                  {/* Token Search */}
                  <div className="relative w-full sm:w-48">
                    <input
                      type="text"
                      value={tokenSearch}
                      onChange={(e) => setTokenSearch(e.target.value)}
                      placeholder="टोकन खोजें (उदा. seat)..."
                      className="w-full px-2.5 py-1 rounded-lg text-[10px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {/* Token Category Filter Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none text-[9px]">
                  {['ALL', 'सदस्य', 'सीट', 'शुल्क', 'तिथियां', 'संस्था', 'नोटिस'].map(grp => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setActiveTokenGroup(grp)}
                      className={`px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer whitespace-nowrap ${
                        activeTokenGroup === grp
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {grp === 'ALL' ? 'सभी समूह' : grp}
                    </button>
                  ))}
                </div>

                {/* Tokens List Box */}
                <div className="max-h-36 overflow-y-auto p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  {filteredVariableCategories.map((category, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                        {category.group}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {category.vars.map(v => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => handleInsertVariable(v.id)}
                            className="px-2 py-1 rounded-lg text-[9.5px] font-mono font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                            title={`${v.label} - ${v.desc}\nक्लिक करने पर कर्सर के स्थान पर जुड़ेगा`}
                          >
                            <span className="text-emerald-500 font-bold">+</span>
                            <span>{v.id}</span>
                            <span className="text-[8px] font-sans font-normal opacity-60">({v.desc.split(' ')[0]})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* TEXTAREA EDITOR (WITH EXACT CARET HOOKS) */}
              <div className="relative">
                <textarea
                  ref={textareaRef}
                  rows={15}
                  value={waTemplates[selectedWaType]}
                  onChange={(e) => {
                    handleTemplateChange(e.target.value);
                    recordCursorPosition();
                  }}
                  onSelect={recordCursorPosition}
                  onKeyUp={recordCursorPosition}
                  onClick={recordCursorPosition}
                  onInput={recordCursorPosition}
                  onFocus={recordCursorPosition}
                  className="w-full p-4 rounded-2xl border bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-inner resize-y"
                  placeholder="यहाँ व्हाट्सएप संदेश टेम्प्लेट लिखें..."
                />
              </div>

              {/* FOOTER ACTIONS */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-700/60">
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                  <span>सुझाव: सुरक्षित करने के बाद सभी {ALL_DISPATCH_TEMPLATES.length} डिस्पैच संदेश {saveGlobalWa ? 'ग्लोबल व आपकी प्रोफ़ाइल में' : 'आपकी प्रोफ़ाइल में'} सक्रिय हो जाएंगे।</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSaveTemplates}
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4" /> सभी {ALL_DISPATCH_TEMPLATES.length} टेम्प्लेट्स सुरक्षित करें
                  </button>
                </div>
              </div>

            </div>

            {/* RIGHT COLUMN: LIVE REAL-TIME WHATSAPP MOCK PREVIEW */}
            <div className="lg:col-span-5 space-y-4">
              <div className="p-4 sm:p-5 rounded-3xl border bg-[#0b141a] border-slate-800 text-white shadow-xl space-y-3">
                
                {/* WHATSAPP MOCK HEADER */}
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-emerald-500 flex items-center justify-center text-white font-black text-xs shadow-md">
                      WA
                    </div>
                    <div>
                      <div className="text-xs font-black flex items-center gap-1.5">
                        <span>{appSettings?.app_name || 'Super 100 Library'}</span>
                        <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                      </div>
                      <div className="text-[9px] text-emerald-400 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>लाइव प्रिव्यू सिम्युलेटर ({selectedWaType})</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleCopyPreviewMessage}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer text-slate-200"
                    title="यह संदेश कॉपी करें"
                  >
                    {copiedPreview ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400">कॉपी हुआ!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>कॉपी</span>
                      </>
                    )}
                  </button>
                </div>

                {/* WHATSAPP CHAT CONVERSATION CONTAINER */}
                <div className="p-3 sm:p-4 rounded-2xl bg-[#0b141a] border border-white/5 space-y-3 min-h-[420px] max-h-[520px] overflow-y-auto relative">
                  
                  {/* Encryption Notice */}
                  <div className="mx-auto max-w-xs text-center p-1.5 rounded-lg bg-[#182229] border border-white/5 text-[9px] text-amber-200/80 leading-tight">
                    🔒 संदेश पूर्णतः सुरक्षित एवं एन्क्रिप्टेड है।
                  </div>

                  {/* Speech Bubble */}
                  <div className="p-3.5 rounded-2xl rounded-tl-none bg-[#005c4b] text-white text-xs leading-relaxed space-y-1 shadow-md font-sans select-text">
                    <pre className="whitespace-pre-wrap font-sans text-xs break-words leading-relaxed text-slate-100">
                      {liveCompiledMessage}
                    </pre>
                    <div className="text-[9px] text-emerald-200/60 text-right flex items-center justify-end gap-1 pt-1 font-mono">
                      <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span className="text-cyan-300">✓✓</span>
                    </div>
                  </div>
                </div>

                {/* TEST DISPATCH SENDER */}
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="text-[10px] font-bold text-slate-300 flex items-center justify-between">
                    <span>सीधे अपने व्हाट्सएप पर टेस्ट भेजकर देखें:</span>
                    <span className="text-[8.5px] text-cyan-400 font-mono">Direct WhatsApp API</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="tel"
                      value={testPhoneNumber}
                      onChange={(e) => setTestPhoneNumber(e.target.value)}
                      placeholder="उदा. 9876543210"
                      className="flex-1 px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400 font-mono"
                    />
                    <button
                      onClick={handleSendTestWhatsApp}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
                    >
                      <Send className="w-3.5 h-3.5" /> टेस्ट भेजें
                    </button>
                  </div>
                </div>

              </div>

              {/* QUICK USAGE GUIDE CARD */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700/80 text-xs space-y-2 text-slate-600 dark:text-slate-300">
                <div className="font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-xs uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  व्हाट्सएप टेम्प्लेट के मुख्य नियम:
                </div>
                <ul className="text-[10px] space-y-1 text-slate-500 dark:text-slate-400 list-disc pl-4 leading-normal">
                  <li>जहाँ भी आप कर्सर (ब्लिंक करने वाली डंडी) रखेंगे, टोकन सीधे उसी स्थान पर जुड़ जाएगा।</li>
                  <li>टेक्स्ट को बोल्ड करने के लिए शब्दों के आगे-पीछे <code className="text-emerald-500">*</code> लगाएं (उदा. <code className="text-emerald-500">*सुपर 100*</code>)।</li>
                  <li>टोकन <code className="text-emerald-500">{'{receiptNo}'}</code>, <code className="text-emerald-500">{'{seatNumber}'}</code>, <code className="text-emerald-500">{'{expiryDate}'}</code> वास्तविक डेटा से अपने आप बदल जाएंगे।</li>
                </ul>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: MEMBERSHIP MONTH PLANS CUSTOMIZER                               */}
      {/* ========================================================================= */}
      {activeSection === 'PLANS' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl border bg-cyan-500/10 border-cyan-500/30 text-cyan-800 dark:text-cyan-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black flex items-center gap-2">
                <Calendar className="w-5 h-5 text-cyan-500" />
                सदस्यता फॉर्म के मंथ प्लान कस्टमाइज़र (Membership Form Month Plans Hub)
              </h2>
              <p className="text-xs mt-0.5 text-slate-600 dark:text-slate-300">
                यहाँ सेट किए गए प्लान्स सीधे 'सदस्यता एक्टिवेशन फॉर्म' (Membership Activation Hub) में 1-क्लिक बटन के रूप में प्रदर्शित होते हैं।
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase bg-cyan-600 text-white">
                अधिकार: OWNER (L-2) • MASTER (L-1)
              </span>
            </div>
          </div>

          {/* ACTIVE PLANS MATRIX */}
          <div className="p-4 sm:p-6 rounded-3xl border bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                  स्थानीय कैश (Local Cache) सक्रिय • ऑटो-सेव चालू
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-300 hidden md:inline">
                  (यहाँ जो भी दरें बदलेंगे वे सीधे सदस्यता एक्टिवेशन फॉर्म में स्वतः भर जाएंगी)
                </span>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleSavePlans(plans, true)}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
                >
                  <Check className="w-3.5 h-3.5" /> 💾 सभी प्लान्स सेव करें
                </button>
                <button
                  type="button"
                  onClick={handleResetPlans}
                  className="px-3 py-1.5 rounded-xl border text-xs font-bold text-slate-500 hover:text-rose-500 border-slate-200 dark:border-slate-700 hover:border-rose-500/40 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> डिफ़ॉल्ट रीसेट
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <div>
                <h3 className="font-black text-sm uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  वर्तमान सक्रिय प्लान्स सूची ({plans.filter(p => p.isShown).length} सक्रिय / कुल {plans.length})
                </h3>
                <p className="text-[10px] text-slate-500">
                  दरें या टैग सीधे नीचे दिए गए बॉक्स में बदलें। एक्टिवेशन फॉर्म में दिखाने या छिपाने के लिए बटन दबाएं।
                </p>
              </div>
            </div>

            {/* PLANS GRID */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {plans.map(p => (
                <div
                  key={p.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                    p.isShown
                      ? 'bg-slate-50 dark:bg-slate-900/70 border-cyan-500/40 shadow-xs ring-1 ring-cyan-500/20'
                      : 'bg-black/5 dark:bg-white/5 border-dashed border-slate-300 dark:border-slate-700 opacity-65'
                  }`}
                >
                  <div>
                    {/* Card Top */}
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 font-black text-sm flex items-center justify-center border border-cyan-500/30">
                          {p.months}M
                        </span>
                        <div>
                          <div className="font-black text-sm text-slate-900 dark:text-white">
                            {p.months} Month{p.months > 1 ? 's' : ''} Plan
                          </div>
                          {p.tag ? (
                            <span className="text-[8.5px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-400 font-bold border border-amber-500/30">
                              {p.tag}
                            </span>
                          ) : (
                            <span className="text-[8.5px] text-slate-400">Standard Duration</span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTogglePlanVisibility(p.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                          p.isShown
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        }`}
                        title={p.isShown ? 'फॉर्म से छिपाएं' : 'फॉर्म में दिखाएं'}
                      >
                        {p.isShown ? '✓ फॉर्म में सक्रिय' : 'छिपा हुआ'}
                      </button>
                    </div>

                    {/* Direct Inline Editable Rate Inputs */}
                    <div className="grid grid-cols-2 gap-2 text-xs mb-3 font-mono">
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
                        <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-1">
                          परमानेंट सीट ₹
                        </label>
                        <div className="relative flex items-center">
                          <span className="text-cyan-600 dark:text-cyan-400 font-bold text-xs mr-1">₹</span>
                          <input
                            type="number"
                            min={0}
                            value={p.permAmount}
                            onChange={(e) => handleUpdatePlanRate(p.id, Number(e.target.value) || 0, p.tempAmount, p.tag)}
                            className="w-full bg-transparent font-black text-sm text-slate-900 dark:text-white outline-none focus:border-b-2 focus:border-cyan-500"
                            placeholder="400"
                          />
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
                        <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-1">
                          टेम्प / फ्लेक्सी ₹
                        </label>
                        <div className="relative flex items-center">
                          <span className="text-indigo-600 dark:text-indigo-400 font-bold text-xs mr-1">₹</span>
                          <input
                            type="number"
                            min={0}
                            value={p.tempAmount}
                            onChange={(e) => handleUpdatePlanRate(p.id, p.permAmount, Number(e.target.value) || 0, p.tag)}
                            className="w-full bg-transparent font-black text-sm text-slate-900 dark:text-white outline-none focus:border-b-2 focus:border-indigo-500"
                            placeholder="250"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Optional Tag Editor */}
                    <div className="mb-3">
                      <label className="text-[8.5px] font-bold uppercase text-slate-500 block mb-1">
                        ऑफर टैग (Offer / Badge):
                      </label>
                      <input
                        type="text"
                        value={p.tag || ''}
                        onChange={(e) => handleUpdatePlanRate(p.id, p.permAmount, p.tempAmount, e.target.value ? e.target.value : undefined)}
                        placeholder="उदा. Quarterly Offer, Discount"
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-amber-700 dark:text-amber-300 font-bold placeholder:text-slate-400 outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  {/* Card Bottom Actions */}
                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-200/80 dark:border-slate-700/60 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        handleSavePlans(plans, true);
                      }}
                      className="text-[10.5px] font-black text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 flex items-center gap-1 cursor-pointer bg-cyan-500/10 px-2 py-1 rounded-lg hover:bg-cyan-500/20 transition-all"
                    >
                      <Check className="w-3.5 h-3.5" /> सुरक्षित (Saved)
                    </button>

                    {planDeleteConfirmId === p.id ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-rose-500 font-bold">हटाएं?</span>
                        <button
                          type="button"
                          onClick={() => handleDeletePlan(p.id)}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black cursor-pointer"
                        >
                          हाँ
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlanDeleteConfirmId(null)}
                          className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold cursor-pointer"
                        >
                          नहीं
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlanDeleteConfirmId(p.id)}
                        className="text-[10.5px] font-bold text-slate-400 hover:text-rose-500 flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> हटाएं
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* ADD NEW PLAN SECTION */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-700">
              <h4 className="font-black text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-500" />
                नया कस्टम मंथ प्लान जोड़ें (Add New Custom Duration)
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">अवधि (Months):</label>
                  <input
                    type="number"
                    min={1}
                    max={36}
                    value={newPlanMonths}
                    onChange={(e) => setNewPlanMonths(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-xs font-bold"
                    placeholder="उदा. 7"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">परमानेंट शुल्क (₹):</label>
                  <input
                    type="number"
                    value={newPlanPerm}
                    onChange={(e) => setNewPlanPerm(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-xs font-bold"
                    placeholder="उदा. 2600"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">टेम्प/फ्लेक्सी शुल्क (₹):</label>
                  <input
                    type="number"
                    value={newPlanTemp}
                    onChange={(e) => setNewPlanTemp(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-xs font-bold"
                    placeholder="उदा. 1600"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">प्रचार टैग (वैकल्पिक):</label>
                  <input
                    type="text"
                    value={newPlanTag}
                    onChange={(e) => setNewPlanTag(e.target.value)}
                    className="w-full p-2.5 rounded-xl border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-xs font-bold"
                    placeholder="उदा. Student Special"
                  />
                </div>
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={handleAddCustomPlan}
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-cyan-600/30 transition-all cursor-pointer active:scale-95"
                >
                  <Plus className="w-4 h-4" /> नया मंथ प्लान सुरक्षित करें
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 3: DASHBOARD MENU CUSTOMIZER                                      */}
      {/* ========================================================================= */}
      {activeSection === 'MENU' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl border bg-indigo-500/10 border-indigo-500/30 text-indigo-800 dark:text-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black flex items-center gap-2">
                <Compass className="w-5 h-5 text-indigo-500" />
                डैशबोर्ड नेविगेशन मेनू कस्टमाइज़र (Dashboard Menu Matrix)
              </h2>
              <p className="text-xs mt-0.5 text-slate-600 dark:text-slate-300">
                ऐप के मुख्य मेनू में दिखने वाले मॉड्यूल का क्रम बदलें, गैर-जरूरी मेनू छिपाएं या प्राथमिक मेनू को ऊपर लाएं।
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase bg-indigo-600 text-white">
                अधिकार: OWNER • MASTER • MANAGER
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-6 rounded-3xl border bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="मेनू आइटम खोजें..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetMenu}
                  className="px-3 py-1.5 rounded-xl border text-xs font-bold text-slate-500 hover:text-rose-500 border-slate-200 dark:border-slate-700 hover:border-rose-500/40 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> डिफ़ॉल्ट क्रम रीसेट
                </button>
              </div>
            </div>

            {/* MENU ITEMS LIST */}
            <div className="space-y-2">
              {filteredMenuItems.map((item, idx) => {
                const isHidden = hiddenMenuItems.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`p-3 sm:p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                      isHidden
                        ? 'bg-black/5 dark:bg-white/5 border-slate-200 dark:border-slate-800 opacity-50'
                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-mono text-xs font-black flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <span>{item.label}</span>
                          {item.group && (
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 font-bold uppercase">
                              {item.group}
                            </span>
                          )}
                        </div>
                        <div className="text-[9px] font-mono text-slate-400">ID: {item.id}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* MOVE UP */}
                      <button
                        disabled={idx === 0}
                        onClick={() => handleMoveMenuItem(idx, 'UP')}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 transition-all cursor-pointer"
                        title="ऊपर ले जाएं"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>

                      {/* MOVE DOWN */}
                      <button
                        disabled={idx === filteredMenuItems.length - 1}
                        onClick={() => handleMoveMenuItem(idx, 'DOWN')}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 transition-all cursor-pointer"
                        title="नीचे ले जाएं"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      {/* TOGGLE VISIBILITY */}
                      <button
                        onClick={() => handleToggleMenuVisibility(item.id)}
                        className={`p-2 rounded-xl border transition-all cursor-pointer ${
                          isHidden
                            ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                            : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                        }`}
                        title={isHidden ? 'मेनू में दिखाएं' : 'मेनू से छिपाएं'}
                      >
                        {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 4: FLOATING SHORTCUTS CUSTOMIZER                                   */}
      {/* ========================================================================= */}
      {activeSection === 'SHORTCUTS' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl border bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                फ्लोटिंग शॉर्टकट कस्टमाइज़र (Floating Action Menu FAB Matrix)
              </h2>
              <p className="text-xs mt-0.5 text-slate-600 dark:text-slate-300">
                स्क्रीन के कोने में दिखने वाले फ्लोटिंग शॉर्टकट मेनू में कौन से टूल्स और एक्शन्स दिखाई देंगे, यहाँ चुनें।
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase bg-amber-600 text-white">
                अधिकार: OWNER • MASTER • MANAGER
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-6 rounded-3xl border bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <div>
                <h3 className="font-black text-sm uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  सक्रिय शॉर्टकट्स ({enabledShortcuts.length} सक्रिय / कुल {ALL_SHORTCUT_DEFINITIONS.length})
                </h3>
                <p className="text-[10px] text-slate-500">
                  टॉगल करें और आवश्यकतानुसार क्रम बदलें।
                </p>
              </div>
              <button
                onClick={handleResetShortcuts}
                className="px-3 py-1.5 rounded-xl border text-xs font-bold text-slate-500 hover:text-rose-500 border-slate-200 dark:border-slate-700 hover:border-rose-500/40 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> डिफ़ॉल्ट रीसेट
              </button>
            </div>

            {/* SHORTCUTS GRID */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {ALL_SHORTCUT_DEFINITIONS.map(def => {
                const isEnabled = enabledShortcuts.includes(def.id);
                const orderIndex = shortcutsOrder.indexOf(def.id);
                const Icon = def.icon;
                return (
                  <div
                    key={def.id}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      isEnabled
                        ? 'bg-slate-50 dark:bg-slate-900/60 border-amber-500/40 ring-1 ring-amber-500/20'
                        : 'bg-black/5 dark:bg-white/5 border-slate-200 dark:border-slate-800 opacity-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-white ${def.colorClass}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-black text-xs">{def.label}</div>
                          <div className="text-[9px] text-slate-400">{def.subLabel}</div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleToggleShortcut(def.id)}
                        className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all cursor-pointer ${
                          isEnabled
                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        }`}
                      >
                        {isEnabled ? 'सक्रिय' : 'बंद'}
                      </button>
                    </div>

                    <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mb-2">
                      {def.description}
                    </p>

                    {isEnabled && orderIndex !== -1 && (
                      <div className="flex items-center justify-between pt-2 border-t border-black/5 dark:border-white/5 text-[9px] font-mono text-slate-400">
                        <span>क्रम: #{orderIndex + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            disabled={orderIndex === 0}
                            onClick={() => handleMoveShortcut(orderIndex, 'UP')}
                            className="p-1 rounded bg-black/5 dark:bg-white/5 disabled:opacity-30"
                            title="ऊपर"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            disabled={orderIndex === shortcutsOrder.length - 1}
                            onClick={() => handleMoveShortcut(orderIndex, 'DOWN')}
                            className="p-1 rounded bg-black/5 dark:bg-white/5 disabled:opacity-30"
                            title="नीचे"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 5: ROLE GOVERNANCE & AUTHORITY MATRIX ("किसका क्या फीचर है")       */}
      {/* ========================================================================= */}
      {activeSection === 'PERMISSIONS' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl border bg-violet-500/10 border-violet-500/30 text-violet-800 dark:text-violet-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black flex items-center gap-2">
                <Shield className="w-5 h-5 text-violet-500" />
                भूमिका व अधिकार मैट्रिक्स (Institutional Role Governance Matrix)
              </h2>
              <p className="text-xs mt-0.5 text-slate-600 dark:text-slate-300">
                प्रत्येक पद के लिए स्पष्ट अधिकार विवरण: जानें मास्टर, ओनर, मैनेजर और छात्र के क्या-क्या अधिकार हैं।
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase bg-violet-600 text-white">
              LEVEL 1 TO LEVEL 4 MATRIX
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* LEVEL 1: MASTER */}
            <div className="p-5 rounded-3xl border bg-slate-900 text-white border-amber-500/40 shadow-xl space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
                  <Crown className="w-5 h-5 text-amber-400" />
                </div>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  LEVEL 1 (सर्वोच्च)
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-amber-300">👑 MASTER AUTHORITY</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">सिस्टम आर्किटेक्ट व ग्लोबल सुपर एडमिन</p>
              </div>
              <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs text-slate-300">
                <div className="flex items-center gap-2 font-bold text-amber-200">
                  <Check className="w-3.5 h-3.5 text-amber-400" /> संपूर्ण सिस्टम ओवरराइड
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-amber-400" /> ग्लोबल डेटाबेस वाइप व रीसेट
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-amber-400" /> AI API की और मॉडल सेटिंग्स
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-amber-400" /> सभी रोल्स का सृजन व समाप्ति
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-amber-400" /> मास्टर टेम्प्लेट्स पर अंतिम नियंत्रण
                </div>
              </div>
            </div>

            {/* LEVEL 2: OWNER */}
            <div className="p-5 rounded-3xl border bg-slate-900 text-white border-cyan-500/40 shadow-xl space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center">
                  <Landmark className="w-5 h-5 text-cyan-400" />
                </div>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  LEVEL 2 (मालिक)
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-cyan-300">🏛️ OWNER CONTROL</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">पुस्तकालय संचालक व व्यवसाय प्रबंधक</p>
              </div>
              <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs text-slate-300">
                <div className="flex items-center gap-2 font-bold text-cyan-200">
                  <Check className="w-3.5 h-3.5 text-cyan-400" /> सदस्यता शुल्क, किश्त लेजर व मंथ प्लान्स
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-cyan-400" /> सभी 17 व्हाट्सएप डिस्पैच व ग्लोबल टेम्प्लेट्स
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-cyan-400" /> ऑपरेशंस कमांड सेंटर व लाइव केबिन मैप
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-cyan-400" /> रिपेयर रिपोर्ट व तकनीशियन वर्क आर्डर कस्टमाइज़ेशन
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-cyan-400" /> वित्तीय ऑडिट, वेकेंसी रिपोर्ट व रेवेन्यू डाउनलोड
                </div>
              </div>
            </div>

            {/* LEVEL 3: MANAGER */}
            <div className="p-5 rounded-3xl border bg-slate-900 text-white border-emerald-500/40 shadow-xl space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
                  <UserCog className="w-5 h-5 text-emerald-400" />
                </div>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  LEVEL 3 (प्रबंधक)
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-emerald-300">⚡ MANAGER DESK</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">दैनिक संचालन, प्रवेश व शुल्क संग्रह</p>
              </div>
              <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs text-slate-300">
                <div className="flex items-center gap-2 font-bold text-emerald-200">
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> नए छात्रों का प्रवेश, सीट शिफ्ट व वेकेशन
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> किश्त रसीद (600+400) व व्हाट्सएप डिस्पैच
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> दैनिक कार्य व वेकेंसी ऑडिट रिपोर्ट
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> कमांड सेंटर लेआउट प्रबंधन
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> फ्लोटिंग शॉर्टकट व डैशबोर्ड मेनू प्राथमिकता
                </div>
              </div>
            </div>

            {/* LEVEL 4: MEMBER/STUDENT */}
            <div className="p-5 rounded-3xl border bg-slate-900 text-white border-slate-700 shadow-xl space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
                  <User className="w-5 h-5 text-slate-300" />
                </div>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-white/10 text-slate-300">
                  LEVEL 4 (छात्र)
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-slate-200">👤 STUDENT MEMBER</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">अध्ययनार्थी छात्र पोर्टल</p>
              </div>
              <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-400" /> स्वयं की सीट, Wi-Fi हॉटस्पॉट व शिफ्ट देखना
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-400" /> डिजिटल आईडी कार्ड व QR पास डाउनलोड
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-400" /> शुल्क व किश्त रसीदें Direct Print व JPG में प्राप्त करें
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-400" /> रिन्यूअल व सीट आवंटन स्थिति देखना
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-400" /> लाइब्रेरी हेल्पडेस्क संपर्क
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default CustomizationMasterHub;
