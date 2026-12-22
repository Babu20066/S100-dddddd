import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
    Sparkles, Send, X, Bot, User as UserIcon, Loader2, Zap, ShieldCheck, 
    MessageSquare, Terminal, Clipboard, BrainCircuit, Activity, Mic, MicOff, 
    Volume2, VolumeX, Printer, FileText, Check, Share2, Search, ArrowRight,
    TrendingUp, Armchair, Users, IndianRupee, AlertTriangle, Download,
    RotateCcw, Copy, ExternalLink, Filter, HelpCircle, Calendar, Radio, Bell,
    Clock, Phone, Image as ImageIcon, Layers, FileSpreadsheet, CheckCircle2, UserCheck
} from 'lucide-react';
import { Card, Button, AppTheme, Badge } from './UI';
import { Role, AppSettings } from './types';
import { 
    startAIChat, 
    calculateWorkspaceMetrics, 
    WorkspaceMetricsSnapshot,
    VacatedSeatIn10Days,
    ProperVacantSeat,
    TemporaryMemberDetail,
    GoogleSheetsOverviewItem,
    MemberWithPhoto
} from './services/geminiService';
import { useBackHandler } from './src/utils/navigationManager';
import { openStudentPhotoLightbox } from './src/components/StudentPhotoLightboxModal';
import { convertGoogleDriveUrlToDirect } from './src/utils/studentPhotoHelper';

interface AIChatWindowProps {
    isOpen: boolean;
    onClose: () => void;
    theme: AppTheme;
    currentUser: any;
    contextData: any;
    appSettings?: AppSettings | null;
    onNavigateTab?: (tabId: string) => void;
}

type AISectionCategory = 
    | 'ALL' 
    | 'LOOKUP'
    | 'INSTALLMENTS'
    | 'CANCELLED'
    | 'VACATED_10D' 
    | 'PROPER_VACANT' 
    | 'TEMPORARY' 
    | 'ALL_SHEETS' 
    | 'PHOTOS' 
    | 'DISPATCH' 
    | 'OPS' 
    | 'FINANCE' 
    | 'EXPIRY';

export const AIChatWindow: React.FC<AIChatWindowProps> = ({ 
    isOpen, 
    onClose, 
    theme, 
    currentUser, 
    contextData, 
    appSettings,
    onNavigateTab
}) => {
    useBackHandler(isOpen, onClose, 35, 'aiChatWindow');

    // Load messages from local storage or default to greeting
    const [messages, setMessages] = useState<{ role: 'user' | 'model', text: string; timestamp?: string }[]>(() => {
        try {
            const saved = localStorage.getItem('circuit_babu_chat_history_v2');
            return saved ? JSON.parse(saved) : [];
        } catch (e) { return []; }
    });

    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [analysisMode, setAnalysisMode] = useState<'FAST' | 'DEEP'>('FAST');
    const [isVoiceMode, setIsVoiceMode] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [speechLang, setSpeechLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
    const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
    const [activeCategory, setActiveCategory] = useState<AISectionCategory>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [showSearch, setShowSearch] = useState(false);
    const [speakingMsgIndex, setSpeakingMsgIndex] = useState<number | null>(null);

    const scrollRef = useRef<HTMLDivElement>(null);
    const recognitionRef = useRef<any>(null);
    
    const isLuxury = theme === 'LUXURY';
    const isRoyal = theme === 'ROYAL';
    const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

    // Live Metrics Snapshot for instant status bar & contextual knowledge
    const liveMetrics = useMemo<WorkspaceMetricsSnapshot>(() => {
        return calculateWorkspaceMetrics({
            ...contextData,
            settings: appSettings
        });
    }, [contextData, appSettings]);

    // Categorized Prompts & Quick Actions
    const categorizedPrompts = useMemo(() => {
        return [
            // Instant Entity Lookup & Audits
            {
                cat: 'LOOKUP',
                icon: Search,
                label: "🔍 किसी भी सीट या सदस्य की पूरी डिटेल",
                desc: "सीट नंबर, छात्र का नाम, मोबाइल या रसीद नंबर डालकर पूरी जानकारी पाएं।",
                prompt: "सीट नंबर या सदस्य के नाम/रसीद की जानकारी के लिए तैयार रहें — अभी लाइब्रेरी की कुल सीटें, सक्रिय सदस्य और बकाया किश्त का त्वरित ओवरव्यू दें।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            {
                cat: 'INSTALLMENTS',
                icon: IndianRupee,
                label: "💳 किश्त व बकाया फीस (Installment Dues)",
                desc: "जिन सदस्यों की फीस किश्तों में है या बकाया बाकी है, उनकी पूरी सूची।",
                prompt: "सभी किश्त (Installment) वाले सदस्यों की सूची कुल फीस, जमा राशि, kist breakdown, बकाया राशि और अगली देय तिथि सहित दिखाएं।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            {
                cat: 'CANCELLED',
                icon: AlertTriangle,
                label: "🚫 कैंसिल रसीदें व रिफंड (Cancelled & Refunds)",
                desc: "रद्द की गई रसीदें, रिफंड राशि और कारणों की ऑडिट रिपोर्ट।",
                prompt: "सभी कैंसिल रसीदों, जारी किए गए रिफंड और रद्द करने के कारणों की विस्तृत सूची दिखाएं।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            // 1. 10-Day Vacated Seats
            { 
                cat: 'VACATED_10D', 
                icon: Clock, 
                label: "🕒 10 दिनों में खाली हुई सीटें", 
                desc: "विगत 10 दिनों में कौन-कौन सी सीटें खाली हुईं, किस सदस्य द्वारा, फोटो व कारण सहित।",
                prompt: "विगत 10 दिनों के अंदर खाली हुई सभी सीटों की सूची पूर्व सदस्य के नाम, मोबाइल, फोटो, और खाली होने के कारण सहित दिखाएं।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            { 
                cat: 'VACATED_10D', 
                icon: ShieldCheck, 
                label: "⚡ खाली सीटों पर पुनः आवंटन जांच", 
                desc: "हाल ही में खाली हुई सीटों में से कौन-सी अभी भी खाली हैं और नए एडमिशन हेतु तैयार हैं।",
                prompt: "हाल ही में खाली हुई सीटों में से कौन-कौन सी सीटें अभी बिल्कुल खाली (Available) हैं और तुरंत नए छात्र को दी जा सकती हैं?",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },

            // 2. Proper Vacant Seats
            { 
                cat: 'PROPER_VACANT', 
                icon: Armchair, 
                label: "🪑 पूर्ण सत्यापित खाली सीटें (Cabin-wise)", 
                desc: "कैबिन A, B, C, D की पूरी तरह खाली सीटों की संख्या, सीट नंबर व सुविधाएं।",
                prompt: "कैबिन-वार सभी सत्यापित खाली सीटों के नंबर, सुविधाएं (WiFi, AC, सॉकेट) और किराया दिखाएं।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            { 
                cat: 'PROPER_VACANT', 
                icon: Sparkles, 
                label: "✨ प्रीमियम व केबिन सीट्स रिक्ति", 
                desc: "प्राइवेट केबिन व प्रीमियम स्टडी डेस्क में रिक्त सीटों की जानकारी।",
                prompt: "प्राइवेट केबिन और प्रीमियम श्रेणी में कौन-कौन सी सीटें अभी उपलब्ध हैं?",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },

            // 3. All 10 Sheets Access
            { 
                cat: 'ALL_SHEETS', 
                icon: FileSpreadsheet, 
                label: "📋 सम्पूर्ण 10 Google Sheets मास्टर ऑडिट", 
                desc: "Members, Seats, Bookings, SeatHistory, FeeInstallments आदि सभी 10 शीट्स का लाइव डेटा।",
                prompt: "लाइब्रेरी के सभी 10 Google Sheets का सम्पूर्ण एक्सेस व रिकॉर्ड विवरण मास्टर ऑडिट दिखाएं।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            { 
                cat: 'ALL_SHEETS', 
                icon: Layers, 
                label: "📖 रसीद बुक्स व ऑडिट लॉग्स", 
                desc: "खुली रसीद बुक्स, सीरियल नंबर और सिस्टम के हालिया बदलाव।",
                prompt: "सभी रसीद बुक्स (Receipt Books) की चालू सीरियल संख्या और हालिया ऑडिट लॉग्स दिखाएं।",
                roles: [Role.OWNER, Role.MASTER, Role.ADMIN]
            },

            // 4. Temporary Members
            { 
                cat: 'TEMPORARY', 
                icon: Users, 
                label: "⚡ अस्थाई सदस्य व डेली पास रोस्टर", 
                desc: "अस्थाई पास व फ्लेक्सिबल बुकिंग वाले सदस्यों की सूची, सीटें व वैधता।",
                prompt: "सभी अस्थाई सदस्यों (Temporary Members) और डेली पास वालों का पूरा विवरण दिखाएं।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },

            // 5. Member Photos
            { 
                cat: 'PHOTOS', 
                icon: ImageIcon, 
                label: "📸 सदस्य पासपोर्ट फोटो व Google Drive ऑडिट", 
                desc: "फोटो युक्त सदस्यों की सूची, गूगल ड्राइव लिंक स्थिति व डायरेक्टरी।",
                prompt: "फोटो युक्त सभी सदस्यों की सूची, सीट नंबर और फोटो डायरेक्ट लिंक की रिपोर्ट दें।",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },

            // Operations Desk
            { 
                cat: 'OPS', 
                icon: Activity, 
                label: "📊 Daily Executive Report", 
                desc: "Complete operational summary of seats, members, and revenue for today.",
                prompt: "Generate a comprehensive daily executive summary report for today.",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            { 
                cat: 'OPS', 
                icon: Bell, 
                label: "📥 Pending Approvals & Requests", 
                desc: "Pending bookings, extension requests, and seat shift applications.",
                prompt: "List all pending approvals, extension requests, and seat shift requests with member details.",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },

            // Revenue & Finance
            { 
                cat: 'FINANCE', 
                icon: IndianRupee, 
                label: "💰 Today's Revenue Audit", 
                desc: "Review total collections for today with cash and online breakdowns.",
                prompt: "What is the total revenue collected today and for this month with cash vs online breakdown?",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            { 
                cat: 'FINANCE', 
                icon: TrendingUp, 
                label: "📶 WiFi, Pricing & Settings", 
                desc: "View library WiFi SSID/password, UPI ID, monthly fees, and shift timings.",
                prompt: "Show configured library WiFi details, UPI ID, fee pricing tiers, and operating hours.",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },

            // WhatsApp Dispatcher
            { 
                cat: 'DISPATCH', 
                icon: Zap, 
                label: "📢 Draft Renewal Reminder", 
                desc: "Polite WhatsApp reminder with student details, UPI ID, and App Link.",
                prompt: "Draft a polite, professional WhatsApp membership renewal reminder for students whose validity is ending soon.",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },
            { 
                cat: 'DISPATCH', 
                icon: MessageSquare, 
                label: "🔑 Welcome Pass & Credentials", 
                desc: "Template to send new admitted student their Login ID, PIN, and App Link.",
                prompt: "Draft a formal WhatsApp welcome message with Login credentials format and app link for newly enrolled students.",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            },

            // Expiry Sentinel
            { 
                cat: 'EXPIRY', 
                icon: Calendar, 
                label: "⚠️ Expiring in 3 Days", 
                desc: "Sentinel list of students expiring in the next 72 hours.",
                prompt: "List all members whose membership is scheduled to expire in the next 3 days.",
                roles: [Role.ADMIN, Role.OWNER, Role.MASTER]
            }
        ];
    }, []);

    const filteredPrompts = useMemo(() => {
        if (!currentUser?.role || currentUser.role === Role.USER) return [];
        return categorizedPrompts.filter(p => {
            const roleMatch = p.roles.includes(currentUser.role);
            const catMatch = activeCategory === 'ALL' || p.cat === activeCategory;
            return roleMatch && catMatch;
        });
    }, [categorizedPrompts, currentUser?.role, activeCategory]);

    // Speech Recognition Setup
    useEffect(() => {
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = false;
            recognitionRef.current.interimResults = false;
            recognitionRef.current.lang = speechLang;

            recognitionRef.current.onresult = (event: any) => {
                const transcript = event.results[0][0].transcript;
                setInput(transcript);
                handleSend(transcript);
                setIsListening(false);
            };

            recognitionRef.current.onerror = (event: any) => {
                console.error("Speech recognition error", event.error);
                setIsListening(false);
            };

            recognitionRef.current.onend = () => {
                setIsListening(false);
            };
        }
    }, [speechLang]);

    const speakText = (text: string, index?: number) => {
        if (!window.speechSynthesis) return;
        
        window.speechSynthesis.cancel();

        if (speakingMsgIndex === index && index !== undefined) {
            setSpeakingMsgIndex(null);
            return;
        }

        let speechCleaned = text
            .replace(/\*\*(.*?)\*\*/g, '$1')
            .replace(/###/g, '')
            .replace(/---/g, '')
            .replace(/`/g, '')
            .replace(/\[.*?\]/g, '')
            .replace(/http\S+/g, 'link')
            .replace(/\n\s*\n/g, '. ');

        speechCleaned = speechCleaned.replace(/^[•*\-]\s*/gm, 'Point: ');

        const utterance = new SpeechSynthesisUtterance(speechCleaned);
        utterance.rate = 1.05;
        utterance.pitch = 1.0;
        utterance.lang = speechLang;
        
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice = voices.find(v => 
            v.lang.startsWith(speechLang.slice(0, 2)) || 
            (v.name.includes('Google') && v.lang.startsWith('en'))
        );

        if (preferredVoice) utterance.voice = preferredVoice;

        utterance.onend = () => setSpeakingMsgIndex(null);
        utterance.onerror = () => setSpeakingMsgIndex(null);

        if (index !== undefined) setSpeakingMsgIndex(index);
        window.speechSynthesis.speak(utterance);
    };

    const toggleListening = () => {
        if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
        } else {
            try {
                if (recognitionRef.current) {
                    recognitionRef.current.lang = speechLang;
                    recognitionRef.current.start();
                    setIsListening(true);
                }
            } catch (err) {
                console.warn("Speech start failed", err);
                setIsListening(false);
            }
        }
    };

    const handleSend = async (textToSend?: string) => {
        const userMsg = (textToSend || input).trim();
        if (!userMsg || isLoading) return;
        
        setInput('');
        const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setMessages(prev => [...prev, { role: 'user', text: userMsg, timestamp: timeNow }]);
        setIsLoading(true);

        const enhancedContext = {
            ...contextData,
            settings: appSettings,
            continuity_rule: "Renewal Start = Expiry + 1 Day (Zero Gap)",
            active_seat_rule: "Seat Request strictly requires Active Membership",
            metrics: liveMetrics
        };

        const response = await startAIChat(
            currentUser?.role || Role.USER,
            enhancedContext,
            userMsg,
            messages.slice(-10),
            analysisMode
        );

        setMessages(prev => [...prev, { role: 'model', text: response, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
        setIsLoading(false);

        if (isVoiceMode) {
            speakText(response);
        }
    };

    // Persist messages to local storage
    useEffect(() => {
        try {
            localStorage.setItem('circuit_babu_chat_history_v2', JSON.stringify(messages));
        } catch (e) {}
    }, [messages]);

    // Compact initial live summary when empty
    useEffect(() => {
        if (isOpen && currentUser?.role && currentUser.role !== Role.USER && messages.length === 0) {
            const greeting = `### Live Workspace Snapshot\n- **Seats**: ${liveMetrics.occupiedSeats}/${liveMetrics.totalSeats} Occupied · **${liveMetrics.properVacantCount} Vacant**\n- **Today's Collection**: ₹${liveMetrics.todayRevenue.toLocaleString('en-IN')} · **Pending Dues**: ₹${liveMetrics.totalPendingDueAmount.toLocaleString('en-IN')}\n- **Expiring (3d)**: ${liveMetrics.expiringIn3Days.length} · **Pending Requests**: ${liveMetrics.pendingRequestsCount}`;
            setMessages([{ role: 'model', text: greeting, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
        }
    }, [isOpen, currentUser?.role, messages.length, liveMetrics.totalSeats, liveMetrics.occupiedSeats, liveMetrics.properVacantCount, liveMetrics.todayRevenue, liveMetrics.totalPendingDueAmount, liveMetrics.expiringIn3Days.length, liveMetrics.pendingRequestsCount]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isLoading]);

    const handleCopy = (text: string, idx: number) => {
        navigator.clipboard.writeText(text);
        setCopiedIndex(idx);
        setTimeout(() => setCopiedIndex(null), 2000);
    };

    const handleShareWhatsApp = (text: string) => {
        const cleanText = text
            .replace(/###/g, '')
            .replace(/---/g, '--------------------------------')
            .trim();
        const a = document.createElement('a');
        a.href = `https://wa.me/?text=${encodeURIComponent(cleanText)}`;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const handlePrintReport = () => {
        if (messages.length === 0) return;

        const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        const timeStr = new Date().toLocaleTimeString('en-IN');

        let messagesHtml = '';
        messages.forEach((msg) => {
            const roleLabel = msg.role === 'user' ? 'MANAGEMENT QUERY' : 'WORKSPACE INTELLIGENCE ANALYSIS';
            const bgColor = msg.role === 'user' ? '#f8fafc' : '#ffffff';
            const borderColor = msg.role === 'user' ? '#e2e8f0' : '#cbd5e1';
            const borderLeft = msg.role === 'model' ? '4px solid #0f172a' : '1px solid #e2e8f0';
            
            let formattedText = msg.text
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/\*\*(.*?)\*\*/g, '<strong style="color: #0f172a;">$1</strong>')
                .replace(/### (.*)/g, '<h3 style="font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 14px; margin-bottom: 6px; text-transform: uppercase;">$1</h3>')
                .replace(/---/g, '<hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 12px 0;">')
                .replace(/\n/g, '<br>');

            messagesHtml += `
                <div style="margin-bottom: 16px; padding: 16px; border-radius: 10px; background-color: ${bgColor}; border: 1px solid ${borderColor}; border-left: ${borderLeft}; page-break-inside: avoid;">
                    <div style="display: flex; justify-content: space-between; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; color: ${msg.role === 'user' ? '#64748b' : '#0f172a'};">
                        <span>${roleLabel}</span>
                        <span>${msg.timestamp || ''}</span>
                    </div>
                    <div style="font-size: 11px; line-height: 1.5; color: #334155;">
                        ${formattedText}
                    </div>
                </div>
            `;
        });

        const html = `<!DOCTYPE html>
            <html>
                <head>
                    <title>Super 100 Workspace AI - Management Dossier</title>
                    <style>
                        body { font-family: system-ui, -apple-system, sans-serif; padding: 28px; color: #0f172a; line-height: 1.5; background: #fff; }
                        @media print { body { padding: 0; } }
                    </style>
                </head>
                <body>
                    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px;">
                        <div>
                            <h1 style="font-size: 20px; font-weight: 900; margin: 0; text-transform: uppercase;">${appSettings?.app_name || 'SUPER 100'} • WORKSPACE INTELLIGENCE</h1>
                            <p style="font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px;">Management Audit &amp; Intelligence Dossier</p>
                        </div>
                        <div style="text-align: right;">
                            <div style="background-color: #0f172a; color: #fff; padding: 4px 10px; border-radius: 4px; display: inline-block; margin-bottom: 4px;">
                                <span style="font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px;">Management Confidential</span>
                            </div>
                            <p style="font-size: 10px; font-weight: 600; color: #64748b; margin: 0;">${dateStr} | ${timeStr}</p>
                        </div>
                    </div>
                    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 24px; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
                        <div style="text-align: center;">
                            <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Total Seats</div>
                            <div style="font-size: 16px; font-weight: 900; color: #0f172a;">${liveMetrics.totalSeats}</div>
                        </div>
                        <div style="text-align: center;">
                            <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Vacant Seats</div>
                            <div style="font-size: 16px; font-weight: 900; color: #059669;">${liveMetrics.properVacantCount}</div>
                        </div>
                        <div style="text-align: center;">
                            <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Pending Dues</div>
                            <div style="font-size: 16px; font-weight: 900; color: #7c3aed;">₹${liveMetrics.totalPendingDueAmount.toLocaleString('en-IN')}</div>
                        </div>
                        <div style="text-align: center;">
                            <div style="font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase;">Today's Revenue</div>
                            <div style="font-size: 16px; font-weight: 900; color: #d97706;">₹${liveMetrics.todayRevenue.toLocaleString('en-IN')}</div>
                        </div>
                    </div>
                    <div>${messagesHtml}</div>
                    <div style="margin-top: 30px; padding-top: 14px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between;">
                        <p style="font-size: 8px; color: #94a3b8; font-weight: 600; text-transform: uppercase;">Super 100 Management Intelligence • Confidential</p>
                        <p style="font-size: 8px; color: #94a3b8; font-weight: 600;">Authorized Signatory: _________________________</p>
                    </div>
                </body>
            </html>`;

        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow?.document;
        if (doc) {
            doc.open();
            doc.write(html);
            doc.close();
            setTimeout(() => {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
                setTimeout(() => document.body.removeChild(iframe), 1500);
            }, 300);
        }
    };

    const handleExportMarkdown = () => {
        if (messages.length === 0) return;
        let mdContent = `# Super 100 Workspace AI Transcript\nGenerated on ${new Date().toLocaleString()}\n\n---\n\n`;
        messages.forEach(m => {
            mdContent += `### ${m.role === 'user' ? 'User' : 'Circuit Babu AI'} (${m.timestamp || ''})\n\n${m.text}\n\n---\n\n`;
        });
        const blob = new Blob([mdContent], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Super100_AI_Transcript_${Date.now()}.md`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleClear = () => {
        setMessages([]);
        try {
            localStorage.removeItem('circuit_babu_chat_history_v2');
        } catch (e) {}
        window.speechSynthesis.cancel();
    };

    // Helper to trigger Student Photo Lightbox
    const handleOpenPhoto = (photoUrl: string, name?: string, phone?: string, seatNumber?: string, cabinId?: string) => {
        if (!photoUrl) return;
        openStudentPhotoLightbox({
            photoUrl: convertGoogleDriveUrlToDirect(photoUrl),
            studentName: name || 'Student Member',
            studentPhone: phone || '',
            seatNumber: seatNumber || '',
            cabinId: cabinId || ''
        });
    };

    const formatText = (text: string) => {
        const sections = text.split('\n');
        
        return sections.map((line, i) => {
            if (!line.trim()) return <div key={i} className="h-2" />;

            // Handle Section Headers (### Header)
            if (line.trim().startsWith('###')) {
                return (
                    <div key={i} className="mt-4 mb-2 first:mt-0">
                        <h3 className={`text-xs font-black uppercase tracking-wider pl-2.5 border-l-3 ${
                            isRoyal ? 'text-[#D4AF37] border-[#D4AF37]' : isLuxury ? 'text-amber-400 border-amber-500' : 'text-cyan-500 border-cyan-500'
                        }`}>
                            {line.replace(/###/g, '').trim()}
                        </h3>
                    </div>
                );
            }

            // Handle Subheaders (#### Subheader)
            if (line.trim().startsWith('####')) {
                return (
                    <div key={i} className="mt-3 mb-1.5">
                        <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-cyan-300">
                            {line.replace(/####/g, '').trim()}
                        </h4>
                    </div>
                );
            }

            // Handle Separators (---)
            if (line.trim().startsWith('---')) {
                return (
                    <div key={i} className="flex items-center gap-2 my-3 opacity-30">
                        <div className="h-[1px] flex-1 bg-current"></div>
                        <span className="text-[7px] font-black uppercase tracking-widest">
                            {line.replace(/-/g, '').trim() || 'DIVIDER'}
                        </span>
                        <div className="h-[1px] flex-1 bg-current"></div>
                    </div>
                );
            }

            // Handle Inline Student Photo Tag: [PHOTO: url] or [VIEW PHOTO: url]
            const photoMatch = line.match(/\[(?:PHOTO|VIEW PHOTO):\s*(https?:\/\/[^\s\]]+)\]/i);
            if (photoMatch) {
                const pUrl = photoMatch[1];
                const lineWithoutPhoto = line.replace(/\[(?:PHOTO|VIEW PHOTO):\s*https?:\/\/[^\s\]]+\]/i, '').trim();
                return (
                    <div key={i} className="my-2 p-2 rounded-xl bg-cyan-950/40 border border-cyan-500/30 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <img 
                                src={convertGoogleDriveUrlToDirect(pUrl)} 
                                alt="Student"
                                onClick={() => handleOpenPhoto(pUrl)}
                                className="w-10 h-10 rounded-lg object-cover border border-cyan-400 cursor-pointer shadow-sm hover:scale-105 transition-transform shrink-0 bg-slate-800"
                                onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                }}
                            />
                            <div className="text-[11px] font-bold text-slate-200 truncate">
                                {lineWithoutPhoto || "सत्यापित सदस्य फोटो (Click to View HD)"}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleOpenPhoto(pUrl)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/40 border border-cyan-400/40 text-cyan-300 text-[9px] font-mono font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                            <ImageIcon className="w-3 h-3" />
                            <span>फोटो देखें</span>
                        </button>
                    </div>
                );
            }

            // Handle Key-Value pairs (Key: Value)
            const keyValMatch = line.match(/^\*\*(.*?)\*\*:\s*(.*)/);
            if (keyValMatch) {
                return (
                    <div key={i} className="flex justify-between items-start py-1 border-b border-white/5 last:border-0 hover:bg-white/5 px-2 -mx-2 rounded transition-colors text-xs font-medium">
                        <span className="opacity-70 font-semibold">{keyValMatch[1]}</span>
                        <span className="font-bold text-right" dangerouslySetInnerHTML={{ 
                            __html: keyValMatch[2]
                                .replace(/\bACTIVE\b/g, '<span class="text-emerald-400 font-black">ACTIVE</span>')
                                .replace(/\bEXPIRED\b/g, '<span class="text-rose-400 font-black">EXPIRED</span>')
                                .replace(/\bPENDING\b/g, '<span class="text-amber-400 font-black">PENDING</span>')
                                .replace(/\bVACANT\b/g, '<span class="text-emerald-400 font-black">VACANT</span>')
                                .replace(/\bBOOKED\b/g, '<span class="text-sky-400 font-black">BOOKED</span>')
                        }} />
                    </div>
                );
            }

            let formatted = line;
            formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong class="font-extrabold text-white dark:text-white">$1</strong>');
            formatted = formatted.replace(/`([^`]+)`/g, '<code class="bg-black/20 dark:bg-white/10 px-1.5 py-0.5 rounded text-[11px] font-mono text-cyan-300 font-bold">$1</code>');

            // Handle Bullet Points
            if (line.trim().startsWith('•') || line.trim().startsWith('* ') || line.trim().startsWith('- ')) {
                const content = formatted.replace(/^[•*\-]\s*/, '');
                return (
                    <div key={i} className="flex gap-2 ml-1 mb-1.5 items-start">
                        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-1.5 shrink-0 shadow-[0_0_8px_rgba(34,211,238,0.5)]" />
                        <span className="text-xs leading-relaxed opacity-95" dangerouslySetInnerHTML={{ __html: content }} />
                    </div>
                );
            }

            return <p key={i} className="mb-1.5 text-xs leading-relaxed opacity-95" dangerouslySetInnerHTML={{ __html: formatted }} />;
        });
    };

    const displayedMessages = useMemo(() => {
        if (!searchQuery.trim()) return messages;
        const q = searchQuery.toLowerCase();
        return messages.filter(m => m.text.toLowerCase().includes(q));
    }, [messages, searchQuery]);

    if (!isOpen || !currentUser || currentUser.role === Role.USER) return null;

    return (
        <div data-no-print="true" className="fixed inset-0 sm:inset-auto sm:bottom-16 sm:right-4 z-[400] w-full sm:w-[520px] h-[100dvh] sm:h-[min(86dvh,780px)] animate-in slide-in-from-bottom-6 duration-200 flex flex-col font-sans">
            <Card theme={theme} className="flex flex-col h-full border border-cyan-500/35 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.8)] rounded-none sm:rounded-3xl overflow-hidden !p-0 backdrop-blur-2xl bg-slate-950/95 text-slate-100">
                
                {/* 1. COMPACT AUTO-ADJUSTING TOP HEADER */}
                <div className={`px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex flex-col gap-2 border-b border-white/10 shrink-0 ${
                    isRoyal ? 'bg-gradient-to-r from-[#001033] via-[#001c59] to-[#001033]' : isLuxury ? 'bg-gradient-to-r from-neutral-950 via-neutral-900 to-neutral-950' : 'bg-slate-900/90'
                }`}>
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                                isRoyal ? 'bg-gradient-to-br from-[#D4AF37] to-[#997A1E] text-[#001033]' : 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white'
                            }`}>
                                <BrainCircuit className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <h3 className={`text-xs sm:text-sm font-black uppercase tracking-wider truncate ${
                                        isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : 'text-white'
                                    }`}>
                                        Workspace AI
                                    </h3>
                                    {/* Fast / Deep Reasoning Switcher */}
                                    <div className="flex items-center p-0.5 rounded-lg bg-black/45 border border-white/10">
                                        <button
                                            type="button"
                                            onClick={() => setAnalysisMode('FAST')}
                                            className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase cursor-pointer transition-colors ${
                                                analysisMode === 'FAST' ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white'
                                            }`}
                                        >
                                            Fast
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setAnalysisMode('DEEP')}
                                            className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase cursor-pointer transition-colors ${
                                                analysisMode === 'DEEP' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                                            }`}
                                        >
                                            Deep
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Top Utility Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                            <button 
                                type="button"
                                onClick={() => setSpeechLang(prev => prev === 'en-IN' ? 'hi-IN' : 'en-IN')}
                                className="px-1.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[9.5px] font-mono font-bold text-cyan-300 cursor-pointer"
                                title="Switch speech language"
                            >
                                {speechLang === 'en-IN' ? 'EN' : 'HI'}
                            </button>
                            <button 
                                type="button"
                                onClick={() => setShowSearch(!showSearch)} 
                                className={`p-1.5 rounded-lg transition-all cursor-pointer ${showSearch ? 'bg-cyan-500/20 text-cyan-400' : 'hover:bg-white/10 text-slate-400 hover:text-white'}`}
                                title="Search chat"
                            >
                                <Search className="w-3.5 h-3.5" />
                            </button>
                            <button 
                                type="button"
                                onClick={handlePrintReport} 
                                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-cyan-400 transition-all cursor-pointer" 
                                title="Print"
                            >
                                <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button 
                                type="button"
                                onClick={handleClear} 
                                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-rose-400 transition-all cursor-pointer" 
                                title="Clear"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button 
                                type="button"
                                onClick={onClose} 
                                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-all cursor-pointer"
                                title="Close"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* LIVE 4-CELL ACTIONABLE METRIC BAR */}
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/40 border border-white/10 text-center">
                        <button 
                            type="button"
                            onClick={() => handleSend('सभी खाली सीटों की सूची कैबिन अनुसार दिखाएं')}
                            className="px-1 py-1 cursor-pointer hover:bg-white/5 rounded-lg transition-colors"
                        >
                            <div className="text-[8.5px] font-bold text-slate-400 uppercase">Vacant</div>
                            <div className="text-[11px] font-black text-emerald-400 tabular-nums">{liveMetrics.properVacantCount}</div>
                        </button>
                        <button 
                            type="button"
                            onClick={() => handleSend('सभी किश्त बकाया वाले सदस्यों की सूची दिखाएं')}
                            className="px-1 py-1 border-l border-white/10 cursor-pointer hover:bg-white/5 rounded-lg transition-colors"
                        >
                            <div className="text-[8.5px] font-bold text-slate-400 uppercase">Dues</div>
                            <div className="text-[11px] font-black text-amber-400 tabular-nums">₹{liveMetrics.totalPendingDueAmount.toLocaleString('en-IN')}</div>
                        </button>
                        <button 
                            type="button"
                            onClick={() => handleSend('अगले 3 दिनों में एक्सपायर होने वाले सदस्यों की सूची दिखाएं')}
                            className="px-1 py-1 border-l border-white/10 cursor-pointer hover:bg-white/5 rounded-lg transition-colors"
                        >
                            <div className="text-[8.5px] font-bold text-slate-400 uppercase">Expiring</div>
                            <div className="text-[11px] font-black text-rose-400 tabular-nums">{liveMetrics.expiringIn3Days.length}</div>
                        </button>
                        <button 
                            type="button"
                            onClick={() => handleSend('आज किस एडमिन ने कितनी कलेक्शन और रसीद की है?')}
                            className="px-1 py-1 border-l border-white/10 cursor-pointer hover:bg-white/5 rounded-lg transition-colors"
                        >
                            <div className="text-[8.5px] font-bold text-slate-400 uppercase">Today</div>
                            <div className="text-[11px] font-black text-cyan-400 tabular-nums">₹{liveMetrics.todayRevenue.toLocaleString('en-IN')}</div>
                        </button>
                    </div>

                    {/* OPTIONAL SEARCH BAR */}
                    {showSearch && (
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input 
                                type="text"
                                placeholder="Search chat..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-500"
                            />
                            {searchQuery && (
                                <button type="button" onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer">
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* 2. COMPACT CATEGORY + DIRECT JUMP STRIP */}
                <div className="flex items-center gap-1 px-2.5 py-1.5 overflow-x-auto no-scrollbar bg-slate-900/60 border-b border-white/5 text-[9.5px] font-bold uppercase tracking-wide shrink-0">
                    {[
                        { id: 'ALL', label: 'All' },
                        { id: 'INSTALLMENTS', label: `Kist (${liveMetrics.installmentBookingsCount})` },
                        { id: 'VACATED_10D', label: `10D Vacated (${liveMetrics.vacatedCount10Days})` },
                        { id: 'PROPER_VACANT', label: `Vacant (${liveMetrics.properVacantCount})` },
                        { id: 'CANCELLED', label: `Cancel (${liveMetrics.cancelledBookingsCount})` },
                        { id: 'TEMPORARY', label: `Temp (${liveMetrics.temporaryMembersCount})` },
                        { id: 'PHOTOS', label: `Photos (${liveMetrics.membersWithPhotosCount})` },
                        { id: 'FINANCE', label: 'Finance' },
                        { id: 'EXPIRY', label: 'Expiry' },
                        { id: 'DISPATCH', label: 'WA Draft' },
                    ].map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveCategory(tab.id as AISectionCategory)}
                            className={`whitespace-nowrap shrink-0 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                                activeCategory === tab.id
                                    ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-black'
                                    : 'bg-white/5 border-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* 3. AUTO-ADJUSTING COMPACT VIEWPORT */}
                <div 
                    ref={scrollRef} 
                    className="flex-1 overflow-y-auto p-2 sm:p-3 space-y-2 sm:space-y-2.5 custom-scrollbar scroll-smooth bg-[#030712]/70"
                >
                    {/* DEDICATED INTERACTIVE DRAWER: 10-DAY VACATED SEATS */}
                    {activeCategory === 'VACATED_10D' && (
                        <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-cyan-500/40 shadow-lg space-y-3 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-cyan-400" />
                                    <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                                        विगत 10 दिनों में खाली हुई सीटें ({liveMetrics.vacatedCount10Days})
                                    </span>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400">Sheet 4 &amp; 6 Live</span>
                            </div>

                            {liveMetrics.vacatedSeatsIn10Days.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-400">
                                    पिछले 10 दिनों में कोई सीट खाली नहीं हुई है।
                                </div>
                            ) : (
                                <div className="space-y-2.5 max-h-[280px] overflow-y-auto custom-scrollbar pr-1">
                                    {liveMetrics.vacatedSeatsIn10Days.map((item, idx) => {
                                        const directPhoto = item.occupantPhotoUrl ? convertGoogleDriveUrlToDirect(item.occupantPhotoUrl) : '';
                                        return (
                                            <div 
                                                key={idx}
                                                className="p-3 rounded-xl bg-black/40 border border-white/10 hover:border-cyan-500/40 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    {/* Member Photo thumbnail */}
                                                    <div className="relative shrink-0">
                                                        {directPhoto ? (
                                                            <img 
                                                                src={directPhoto} 
                                                                alt={item.occupantName}
                                                                onClick={() => handleOpenPhoto(directPhoto, item.occupantName, item.occupantPhone, item.seatNumber, item.cabinId)}
                                                                className="w-11 h-11 rounded-xl object-cover border border-cyan-400 shadow-sm cursor-pointer hover:scale-105 transition-transform bg-slate-800"
                                                                onError={(e) => {
                                                                    (e.target as HTMLElement).style.display = 'none';
                                                                }}
                                                            />
                                                        ) : (
                                                            <div className="w-11 h-11 rounded-xl bg-slate-800 border border-white/10 flex items-center justify-center text-slate-400">
                                                                <UserIcon className="w-5 h-5" />
                                                            </div>
                                                        )}
                                                        <span className="absolute -bottom-1 -right-1 px-1 py-0.2 rounded bg-cyan-950 border border-cyan-400 text-[8px] font-mono font-black text-cyan-300">
                                                            #{item.seatNumber}
                                                        </span>
                                                    </div>

                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="font-black text-white truncate">{item.occupantName}</span>
                                                            <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${
                                                                item.memberType === 'TEMPORARY' 
                                                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' 
                                                                    : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                                                            }`}>
                                                                {item.memberType}
                                                            </span>
                                                            <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${
                                                                item.isCurrentlyVacant ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'
                                                            }`}>
                                                                {item.isCurrentlyVacant ? '🟢 अभी खाली है' : '🔒 पुनः बुक'}
                                                            </span>
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-2">
                                                            <span>📱 {item.occupantPhone}</span>
                                                            <span>•</span>
                                                            <span>{item.daysAgo === 0 ? 'आज खाली हुई' : `${item.daysAgo} दिन पहले`}</span>
                                                            <span>•</span>
                                                            <span>{item.reason}</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                                                    {item.occupantPhone && item.occupantPhone !== 'N/A' && (
                                                        <>
                                                            <a
                                                                href={`https://wa.me/${item.occupantPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`नमस्ते ${item.occupantName}, सुपर 100 लाइब्रेरी से आपकी सीट #${item.seatNumber} के सम्बंध में...`)}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30"
                                                                title="WhatsApp Chat"
                                                            >
                                                                <MessageSquare className="w-3.5 h-3.5" />
                                                            </a>
                                                            <a
                                                                href={`tel:${item.occupantPhone}`}
                                                                className="p-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 border border-cyan-500/30"
                                                                title="Direct Call"
                                                            >
                                                                <Phone className="w-3.5 h-3.5" />
                                                            </a>
                                                        </>
                                                    )}
                                                    {directPhoto && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenPhoto(directPhoto, item.occupantName, item.occupantPhone, item.seatNumber, item.cabinId)}
                                                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                                                            title="View Photo Lightbox"
                                                        >
                                                            <ImageIcon className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* DEDICATED INTERACTIVE DRAWER: ALL 10 GOOGLE SHEETS */}
                    {activeCategory === 'ALL_SHEETS' && (
                        <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-indigo-500/40 shadow-lg space-y-3 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                <div className="flex items-center gap-2">
                                    <FileSpreadsheet className="w-4 h-4 text-indigo-400" />
                                    <span className="text-xs font-black uppercase tracking-wider text-indigo-300">
                                        सम्पूर्ण 10 Google Sheets मास्टर एक्सेस
                                    </span>
                                </div>
                                <span className="text-[10px] font-mono text-emerald-400">100% Synced</span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[280px] overflow-y-auto custom-scrollbar pr-1">
                                {liveMetrics.sheetsOverview.map((sheet) => (
                                    <button
                                        key={sheet.sheetNumber}
                                        type="button"
                                        onClick={() => handleSend(`Sheet ${sheet.sheetNumber} (${sheet.sheetName}) का सम्पूर्ण विवरण और रिकॉर्ड्स ऑडिट दिखाएं।`)}
                                        className="p-2.5 rounded-xl bg-black/40 border border-white/10 hover:border-indigo-400 hover:bg-slate-900 transition-all text-left group cursor-pointer"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-mono font-bold text-indigo-400">
                                                Sheet #{sheet.sheetNumber}
                                            </span>
                                            <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300">
                                                {sheet.totalRecords} Rows
                                            </span>
                                        </div>
                                        <div className="text-xs font-black text-white mt-0.5 truncate group-hover:text-indigo-300 transition-colors">
                                            {sheet.sheetName}
                                        </div>
                                        <div className="text-[10px] text-slate-400 truncate">
                                            {sheet.hindiName}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* DEDICATED INTERACTIVE DRAWER: PROPER खाली SEATS */}
                    {activeCategory === 'PROPER_VACANT' && (
                        <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-emerald-500/40 shadow-lg space-y-3 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                <div className="flex items-center gap-2">
                                    <Armchair className="w-4 h-4 text-emerald-400" />
                                    <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
                                        सत्यापित खाली सीटें ({liveMetrics.properVacantCount} Available)
                                    </span>
                                </div>
                                <span className="text-[10px] font-mono text-cyan-400">{liveMetrics.occupancyRate}% Occupied</span>
                            </div>

                            <div className="space-y-2.5 max-h-[280px] overflow-y-auto custom-scrollbar pr-1">
                                {liveMetrics.cabinStats.map((c, i) => (
                                    <div key={i} className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
                                        <div className="flex items-center justify-between text-xs font-black text-white">
                                            <span>{c.cabinId.toUpperCase()}</span>
                                            <span className="text-emerald-400 font-mono">{c.vacant} Vacant / {c.total} Total</span>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {c.vacantSeatNumbers.length > 0 ? (
                                                c.vacantSeatNumbers.map((sNum) => {
                                                    const wasRecent = liveMetrics.vacatedSeatsIn10Days.some(v => v.seatNumber === sNum);
                                                    return (
                                                        <button
                                                            key={sNum}
                                                            type="button"
                                                            onClick={() => handleSend(`सीट #${sNum} (${c.cabinId}) का किराया, सुविधाएं और हालिया इतिहास दिखाएं।`)}
                                                            className={`px-2 py-1 rounded-lg border text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer transition-all ${
                                                                wasRecent 
                                                                    ? 'bg-cyan-950 border-cyan-400 text-cyan-300' 
                                                                    : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                                                            }`}
                                                        >
                                                            <span>#{sNum}</span>
                                                            {wasRecent && <span className="text-[8px] text-amber-400 font-black">10D</span>}
                                                        </button>
                                                    );
                                                })
                                            ) : (
                                                <span className="text-[10px] text-slate-500">सभी सीटें बुक हैं</span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* DEDICATED INTERACTIVE DRAWER: STUDENT PHOTOS DIRECTORY */}
                    {activeCategory === 'PHOTOS' && (
                        <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-cyan-500/40 shadow-lg space-y-3 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                <div className="flex items-center gap-2">
                                    <ImageIcon className="w-4 h-4 text-cyan-400" />
                                    <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                                        सदस्य फोटो डायरेक्टरी ({liveMetrics.membersWithPhotosCount} Photos)
                                    </span>
                                </div>
                                <span className="text-[10px] font-mono text-cyan-400">Google Drive CDN</span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[280px] overflow-y-auto custom-scrollbar pr-1">
                                {liveMetrics.membersWithPhotos.map((member) => (
                                    <div
                                        key={member.id}
                                        onClick={() => handleOpenPhoto(member.photoUrl, member.name, member.phone, member.seatNumber, member.cabinId)}
                                        className="p-2 rounded-xl bg-black/40 border border-white/10 hover:border-cyan-400 transition-all flex flex-col items-center text-center cursor-pointer group"
                                    >
                                        <img 
                                            src={convertGoogleDriveUrlToDirect(member.photoUrl)} 
                                            alt={member.name}
                                            className="w-12 h-12 rounded-xl object-cover border border-cyan-400/50 group-hover:scale-105 transition-transform bg-slate-800"
                                            onError={(e) => {
                                                (e.target as HTMLElement).style.display = 'none';
                                            }}
                                        />
                                        <span className="text-xs font-black text-white truncate w-full mt-1.5 group-hover:text-cyan-300">
                                            {member.name}
                                        </span>
                                        <span className="text-[9px] font-mono text-slate-400">
                                            {member.seatNumber ? `Seat #${member.seatNumber}` : member.role}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Compact Suggestion Grid (zero filler descriptions) */}
                    {messages.length <= 1 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 my-1">
                            {filteredPrompts.slice(0, 8).map((p, i) => {
                                const IconComponent = p.icon;
                                return (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => handleSend(p.prompt)}
                                        className="px-2.5 py-2 rounded-xl bg-slate-900/80 border border-white/10 hover:border-cyan-500/40 hover:bg-slate-900 transition-colors text-left flex items-center gap-2 cursor-pointer"
                                    >
                                        <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 shrink-0">
                                            <IconComponent className="w-3.5 h-3.5" />
                                        </div>
                                        <span className="text-[11px] font-bold text-white truncate">
                                            {p.label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* Messages Render */}
                    {displayedMessages.map((m, idx) => {
                        const isUser = m.role === 'user';
                        const detectedPhone = !isUser ? m.text.match(/\b([6-9]\d{9})\b/)?.[1] : undefined;
                        return (
                            <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-[96%] sm:max-w-[92%] px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-md relative ${
                                    isUser
                                        ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-2xl rounded-br-sm'
                                        : 'bg-slate-900/90 border border-white/10 text-slate-100 rounded-2xl rounded-bl-sm'
                                }`}>
                                    <div className="text-xs sm:text-[12.5px] leading-relaxed">
                                        {isUser ? m.text : formatText(m.text)}
                                    </div>

                                    {/* Compact Action Bar on Model Responses */}
                                    {!isUser && (
                                        <div className="flex items-center justify-between gap-1.5 mt-2 pt-2 border-t border-white/10 text-[9.5px] font-bold text-slate-400">
                                            <div className="flex items-center gap-1 flex-wrap">
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopy(m.text, idx)}
                                                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                                                >
                                                    {copiedIndex === idx ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                                    <span>{copiedIndex === idx ? 'Copied' : 'Copy'}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleShareWhatsApp(m.text)}
                                                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/20 transition-colors cursor-pointer"
                                                >
                                                    <Share2 className="w-3 h-3" />
                                                    <span>WA</span>
                                                </button>
                                                {detectedPhone && (
                                                    <a
                                                        href={`tel:${detectedPhone}`}
                                                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/25 transition-colors"
                                                    >
                                                        <Phone className="w-3 h-3" />
                                                        <span>{detectedPhone}</span>
                                                    </a>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => speakText(m.text, idx)}
                                                    className={`flex items-center gap-1 px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                                                        speakingMsgIndex === idx 
                                                            ? 'bg-cyan-500 text-slate-950 font-black' 
                                                            : 'bg-white/5 hover:bg-white/10 hover:text-white'
                                                    }`}
                                                >
                                                    <Volume2 className="w-3 h-3" />
                                                    <span>{speakingMsgIndex === idx ? 'Stop' : 'Speak'}</span>
                                                </button>
                                            </div>
                                            <span className="text-[8.5px] opacity-45 font-mono shrink-0">{m.timestamp || ''}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    {/* Compact Loading State */}
                    {isLoading && (
                        <div className="flex justify-start">
                            <div className="bg-slate-900/90 border border-white/10 px-3.5 py-2 rounded-2xl rounded-bl-sm flex items-center gap-2">
                                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
                                <span className="text-[10.5px] font-bold text-cyan-300">
                                    {analysisMode === 'DEEP' ? 'Deep Analysis...' : 'Thinking...'}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {/* 4. QUICK JUMP & SMART PROMPT CHIPS */}
                <div className="px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-slate-950 border-t border-white/5 shrink-0">
                    {onNavigateTab && (
                        <>
                            {[
                                { tab: 'DAILY_TASKS', label: 'Daily Tasks' },
                                { tab: 'FEE_INSTALLMENTS', label: 'Kist' },
                                { tab: 'MEMBERSHIP_HUB', label: 'Renew' },
                                { tab: 'ALLOCATION', label: 'Seats' },
                            ].map((j) => (
                                <button
                                    key={j.tab}
                                    type="button"
                                    onClick={() => {
                                        onNavigateTab(j.tab);
                                        onClose();
                                    }}
                                    className="whitespace-nowrap px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500 hover:text-slate-950 border border-cyan-500/30 text-[9.5px] font-bold text-cyan-300 transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                                >
                                    <ArrowRight className="w-2.5 h-2.5" />
                                    <span>{j.label}</span>
                                </button>
                            ))}
                            <span className="h-3.5 w-[1px] bg-white/15 shrink-0" />
                        </>
                    )}
                    {[
                        { label: 'Admin Collection', prompt: 'आज किस एडमिन ने कितनी कलेक्शन और रसीद की है?' },
                        { label: 'WA Draft', prompt: 'एक्सपायर होने वाले और बकाया किश्त वालों के लिए WhatsApp reminder draft बनाएं' },
                        { label: 'Daily Report', prompt: 'Generate a concise daily executive summary report for today.' },
                        ...filteredPrompts.slice(0, 4).map((p) => ({ label: p.label, prompt: p.prompt }))
                    ].map((item, i) => (
                        <button
                            key={i}
                            type="button"
                            onClick={() => handleSend(item.prompt)}
                            disabled={isLoading}
                            className="whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-cyan-500 hover:text-slate-950 border border-white/10 text-[9.5px] font-bold text-slate-300 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                {/* 5. AUTO-ADJUSTING COMPACT INPUT BAR */}
                <div className="px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-2.5 border-t border-white/10 bg-slate-950/95 shrink-0">
                    <div className="relative flex items-center gap-1.5">
                        <div className="flex-1 relative group">
                            <div className="absolute inset-0 bg-slate-900 rounded-xl transition-all group-focus-within:ring-2 group-focus-within:ring-cyan-500/40 border border-white/10"></div>
                            <button 
                                type="button"
                                onClick={toggleListening}
                                className={`absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg transition-all z-20 cursor-pointer ${
                                    isListening 
                                        ? 'bg-red-500 text-white animate-pulse' 
                                        : 'text-slate-400 hover:text-cyan-400 hover:bg-white/5'
                                }`}
                                title={isListening ? 'Stop Voice' : 'Voice Input'}
                            >
                                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                            </button>

                            <input 
                                type="text" 
                                placeholder={isListening ? 'Listening...' : 'Seat, Member, Receipt, Dues, Admin...'}
                                className="relative w-full pl-10 pr-3 py-2.5 rounded-xl bg-transparent border-none text-xs font-semibold outline-none z-10 placeholder:text-slate-500 text-white"
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSend()}
                            />
                        </div>

                        <button 
                            type="button"
                            onClick={() => handleSend()} 
                            disabled={isLoading || !input.trim()} 
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-950 font-black shadow-md transition-all active:scale-95 disabled:opacity-40 bg-gradient-to-r from-cyan-400 to-blue-500 cursor-pointer shrink-0"
                            title="Send"
                        >
                            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        </button>
                    </div>
                </div>

            </Card>
        </div>
    );
};

export default AIChatWindow;
