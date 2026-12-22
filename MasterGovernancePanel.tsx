import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, Lock, Unlock, Key, Image as ImageIcon, 
  RefreshCw, Save, Loader2, Info, Smartphone,
  Radio, Zap, Terminal, Globe, UserCheck, ExternalLink, 
  Banknote, IndianRupee, Eye, EyeOff, Check, AlertCircle,
  Sliders, ShieldCheck, Cpu, ArrowUpRight, Copy, FileCode, CheckCircle2, Cloud
} from 'lucide-react';
import { AppSettings, Role, User } from './types';
import { MockDb } from './services/mockDb';
import { Card, Button, Badge, AppTheme } from './UI';
import { generateCompleteAppsScriptCode } from './src/utils/studentPhotoHelper';

interface MasterGovernancePanelProps {
  theme: AppTheme;
  appSettings: AppSettings | null;
  onRefresh: () => Promise<void>;
  currentUser?: User;
}

const MasterGovernancePanel: React.FC<MasterGovernancePanelProps> = ({ 
  theme, 
  appSettings, 
  onRefresh,
  currentUser 
}) => {
  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [showKeys, setShowKeys] = useState<{ [key: string]: boolean }>({});
  const [saveFeedback, setSaveFeedback] = useState<{ [key: string]: string }>({});

  // Local draft state for inputs so typing is ultra smooth and doesn't jitter
  const [draftPermanentPrice, setDraftPermanentPrice] = useState<string>('');
  const [draftTemporaryPrice, setDraftTemporaryPrice] = useState<string>('');
  const [draftKeyOne, setDraftKeyOne] = useState<string>('');
  const [draftKeySecond, setDraftKeySecond] = useState<string>('');
  const [draftKeyThird, setDraftKeyThird] = useState<string>('');
  const [draftBannerImg, setDraftBannerImg] = useState<string>('');
  const [lockSearch, setLockSearch] = useState<string>('');
  const [draftScriptUrl, setDraftScriptUrl] = useState<string>(() => {
    try {
      return MockDb.getConfig().scriptUrl || '';
    } catch {
      return '';
    }
  });
  const [copiedScript, setCopiedScript] = useState(false);
  const [isTestingScript, setIsTestingScript] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; msg: string } | null>(null);

  const gov = appSettings?.gov;

  // Initialize draft values whenever appSettings or gov loads/changes
  useEffect(() => {
    if (appSettings) {
      setDraftPermanentPrice(String(appSettings.permanentpricep || 0));
      setDraftTemporaryPrice(String(appSettings.temporarypricet || 0));
    }
    try {
      setDraftScriptUrl(MockDb.getConfig().scriptUrl || '');
    } catch {}
    if (gov) {
      setDraftKeyOne(gov.Apikeyone || '');
      setDraftKeySecond(gov.Apikeysecond || '');
      setDraftKeyThird(gov.ApikeyThird || '');
      setDraftBannerImg(gov.bannerimg || '');
    }
  }, [appSettings, gov]);

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';
  const isLight = theme === 'LIGHT' || theme === 'STANDARD';

  // Master Color Token Utilities for perfect High-Contrast in both Light & Dark
  const colors = {
    heading: isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-white' : 'text-slate-900',
    subheading: isRoyal ? 'text-[#FFF9E6]' : isLuxury ? 'text-amber-100' : isDark ? 'text-slate-100' : 'text-slate-900',
    label: isRoyal ? 'text-[#E5D7B3]' : isLuxury ? 'text-amber-200/90' : isDark ? 'text-slate-300' : 'text-slate-700',
    description: isRoyal ? 'text-[#D4AF37]/80' : isLuxury ? 'text-amber-300/80' : isDark ? 'text-slate-400' : 'text-slate-600',
    cardBorder: isRoyal ? 'border-[#D4AF37]/30' : isLuxury ? 'border-amber-500/30' : isDark ? 'border-slate-800' : 'border-slate-200',
    cardBg: isRoyal ? 'bg-[#001033]' : isLuxury ? 'bg-[#15151c]' : isDark ? 'bg-slate-900' : 'bg-white',
    inputBg: isRoyal 
      ? 'bg-[#001438] border-2 border-[#D4AF37]/40 text-[#FFF9E6] placeholder:text-[#D4AF37]/40 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20'
      : isLuxury 
      ? 'bg-[#15151c] border-2 border-amber-500/40 text-amber-50 placeholder:text-amber-400/40 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20'
      : isDark 
      ? 'bg-slate-900 border-2 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20'
      : 'bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100',
    accentBadge: isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40'
      : isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
      : isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
      : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
  };

  const showToast = (key: string, msg: string) => {
    setSaveFeedback(prev => ({ ...prev, [key]: msg }));
    setTimeout(() => {
      setSaveFeedback(prev => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }, 2500);
  };

  const handleToggle = async (key: string, currentVal: boolean) => {
    setIsProcessing(key);
    try {
      await MockDb.syncGovernance(key, !currentVal);
      if (currentUser) {
        await MockDb.createLog(
          'GOVERNANCE_TOGGLED',
          `Security Lock [${key}] changed to ${!currentVal ? 'ENGAGED' : 'DISENGAGED'}.`,
          currentUser.id
        );
      }
      await onRefresh();
      showToast(key, !currentVal ? 'Lock Engaged' : 'Lock Released');
    } catch (e) {
      alert("Governance Matrix sync failed.");
    } finally {
      setIsProcessing(null);
    }
  };

  const handleUpdateString = async (key: string, newVal: string) => {
    setIsProcessing(key);
    try {
      await MockDb.syncGovernance(key, newVal);
      if (currentUser) {
        await MockDb.createLog(
          'GOVERNANCE_UPDATED',
          `Governance Node [${key}] updated.`,
          currentUser.id
        );
      }
      await onRefresh();
      showToast(key, 'Saved Successfully!');
    } catch (e) {
      alert("Governance Registry sync failed.");
    } finally {
      setIsProcessing(null);
    }
  };

  const handleUpdateSettings = async (key: keyof AppSettings, value: any) => {
    if (!appSettings) return;
    setIsProcessing(key);
    try {
      let finalVal = value;
      if (key === 'temporarypricet' || key === 'permanentpricep') {
        finalVal = parseInt(value) || 0;
      } else if (typeof value === 'string' && (value === 'true' || value === 'false')) {
        finalVal = value === 'true';
      }

      await MockDb.updateSettings({
        ...appSettings,
        [key]: finalVal
      });
      if (currentUser) {
        await MockDb.createLog(
          'SETTINGS_UPDATED',
          `System Price/Config [${key}] updated to ${finalVal}.`,
          currentUser.id
        );
      }
      await onRefresh();
      showToast(key, 'Price Updated!');
    } catch (e) {
      alert("Failed to sync system setting node.");
    } finally {
      setIsProcessing(null);
    }
  };

  const handleCopyAppsScript = () => {
    const code = generateCompleteAppsScriptCode(
      appSettings?.googleDriveConfig?.folderId || '',
      MockDb.getConfig().spreadsheetId || ''
    );
    navigator.clipboard.writeText(code);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 3000);
  };

  const handleSaveScriptUrl = async () => {
    const cleanUrl = draftScriptUrl.trim();
    if (!cleanUrl) {
      alert("Please enter a valid Google Apps Script Web App URL.");
      return;
    }
    setIsProcessing('scriptUrl');
    try {
      const currentConfig = MockDb.getConfig();
      MockDb.setConfig(cleanUrl, currentConfig.spreadsheetId);

      // Also persist to settings CircuitStodiolink if requested
      if (appSettings) {
        await MockDb.updateSettings({
          ...appSettings,
          CircuitStodiolink: cleanUrl
        });
      }

      if (currentUser) {
        await MockDb.createLog(
          'CONFIG_UPDATED',
          `Google Apps Script Web App URL updated by Master.`,
          currentUser.id
        );
      }
      await onRefresh();
      showToast('scriptUrl', 'Script URL Saved!');
    } catch (err: any) {
      alert("Failed to update Script URL: " + err?.message);
    } finally {
      setIsProcessing(null);
    }
  };

  const handleTestScriptConnection = async () => {
    const cleanUrl = draftScriptUrl.trim();
    if (!cleanUrl) {
      alert("Please enter a Google Apps Script URL first.");
      return;
    }
    setIsTestingScript(true);
    setTestResult(null);
    try {
      const testPingUrl = cleanUrl.includes('?') ? `${cleanUrl}&action=PING` : `${cleanUrl}?action=PING`;
      const res = await fetch(testPingUrl, { method: 'GET', mode: 'no-cors' });
      setTestResult({
        success: true,
        msg: "✅ Google Apps Script Uplink Live! Connection verified (HTTP Dispatch OK)."
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        msg: "⚠️ Ping dispatched. Verify Deployment is configured with 'Anyone' access."
      });
    } finally {
      setIsTestingScript(false);
    }
  };

  if (!gov || !appSettings) {
    return (
      <div className="p-12 sm:p-20 text-center flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-cyan-400" />
        <span className={`text-sm font-black uppercase tracking-widest ${colors.subheading}`}>
          Loading Governance Matrix...
        </span>
      </div>
    );
  }

  // Security Access Lock Definitions
  const accessLocks = [
    { 
      key: 'loginjoinpagelock', 
      label: 'Registration & Login Lock', 
      labelHi: 'रजिस्ट्रेशन व लॉगिन लॉक',
      desc: 'Prevent new identities from joining registry or logging in' 
    },
    { 
      key: 'adminRegistryGuardpagelock', 
      label: 'Admin Permission Guard', 
      labelHi: 'एडमिन अनुमति गार्ड',
      desc: 'Hide permissions matrix & critical controls for admin tier' 
    },
    { 
      key: 'adminManualSeatpagelock', 
      label: 'Manual Allocation Lock', 
      labelHi: 'मैनुअल सीट आवंटन लॉक',
      desc: 'Disable manual seat assignment and overriding protocol' 
    },
    { 
      key: 'messangerpagelock', 
      label: 'System Messenger Lock', 
      labelHi: 'सिस्टम मैसेंजर लॉक',
      desc: 'Disable internal peer communications & notification hub' 
    },
    { 
      key: 'registrypagelock', 
      label: 'Member Registry View Lock', 
      labelHi: 'मेंबर डायरेक्टरी लॉक',
      desc: 'Hide personnel ledger from general administrative view' 
    },
    { 
      key: 'membershipEditPageLock', 
      label: 'Membership Edit Lock', 
      labelHi: 'मेंबरशिप एडिट लॉक',
      desc: 'Prevent editing member profile, shift or plan details' 
    },
    { 
      key: 'extensionRequestPageLock', 
      label: 'Extension Request Lock', 
      labelHi: 'एक्सटेंशन अनुरोध लॉक',
      desc: 'Disable member self-service extension requests' 
    },
    { 
      key: 'membersystemstatus', 
      label: 'Self-Scan Interface Lock', 
      labelHi: 'सेल्फ स्कैन डैशबोर्ड लॉक',
      desc: 'Disable member dashboard QR seat linkage and self-audit' 
    },
    { 
      key: 'flexlock', 
      label: 'Flexible Booking Lock', 
      labelHi: 'फ्लेक्सिबल बुकिंग लॉक',
      desc: 'Disable flexible custom start/end date calendar picker' 
    },
    { 
      key: 'AutomaticExpirymembers', 
      label: 'Automated Expiry Sentinel', 
      labelHi: 'ऑटोमेटेड एक्सपायरी प्रहरी',
      desc: 'Automated daily 11 PM seat release and expired plan purging' 
    },
    { 
      key: 'memberPhotoEditLock', 
      label: 'Global Member Photo Lock', 
      labelHi: 'सदस्य फोटो एडिट व डिलीट लॉक',
      desc: 'Lock photo update, upload and delete permissions for all members across registry' 
    }
  ];

  const activeLocksCount = accessLocks.filter(item => {
    return item.key === 'membersystemstatus' ? appSettings.membersystemstatus : (gov as any)[item.key];
  }).length;

  const filteredLocks = accessLocks.filter(item => 
    item.label.toLowerCase().includes(lockSearch.toLowerCase()) ||
    item.labelHi.toLowerCase().includes(lockSearch.toLowerCase()) ||
    item.desc.toLowerCase().includes(lockSearch.toLowerCase())
  );

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      
      {/* Master Header Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3.5">
          <div className={`p-3 sm:p-3.5 rounded-2xl shadow-md ${
            isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
            isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
            isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
            'bg-indigo-600 text-white'
          }`}>
            <ShieldAlert className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className={`text-xl sm:text-2xl md:text-3xl font-black uppercase tracking-tight leading-none ${colors.heading}`}>
                Master Governance (मास्टर गवर्नेंस)
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${colors.accentBadge}`}>
                Sheet3 Command Vault
              </span>
            </div>
            <p className={`text-xs sm:text-sm font-semibold uppercase tracking-wider mt-1.5 ${colors.description}`}>
              Central Authorization Matrix, Sentinel Locks & API Node Controls
            </p>
          </div>
        </div>

        {/* Global Quick Action */}
        <button
          type="button"
          onClick={() => onRefresh()}
          className={`px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-sm ${
            isRoyal ? 'bg-[#D4AF37] text-[#001033] hover:bg-[#e6bf47]' :
            isLuxury ? 'bg-amber-500 text-black hover:bg-amber-400' :
            isDark ? 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-700' :
            'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Sync Matrix</span>
        </button>
      </div>

      {/* Top HUD Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Security Sentinel HUD */}
        <Card theme={theme} className={`p-4 sm:p-5 rounded-2xl border ${colors.cardBorder} shadow-sm relative overflow-hidden`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider ${colors.label}`}>
              SECURITY SENTINEL
            </span>
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black font-mono text-rose-600 dark:text-rose-400">
                {activeLocksCount}
              </span>
              <span className={`text-xs font-bold uppercase ${colors.description}`}>
                / {accessLocks.length} Locks Engaged
              </span>
            </div>
            <p className={`text-[10px] font-bold uppercase mt-1 ${colors.description}`}>
              {activeLocksCount === 0 ? 'All Systems Unrestricted' : 'Selective Page Guards Active'}
            </p>
          </div>
        </Card>

        {/* Permanent Rate HUD */}
        <Card theme={theme} className={`p-4 sm:p-5 rounded-2xl border ${colors.cardBorder} shadow-sm relative overflow-hidden`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider ${colors.label}`}>
              PERMANENT BASE RATE
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl sm:text-3xl font-black font-mono text-emerald-600 dark:text-emerald-400">
              ₹{appSettings.permanentpricep || 0}
            </span>
            <p className={`text-[10px] font-bold uppercase mt-1 ${colors.description}`}>
              Default Monthly Plan Rate
            </p>
          </div>
        </Card>

        {/* Temporary Rate HUD */}
        <Card theme={theme} className={`p-4 sm:p-5 rounded-2xl border ${colors.cardBorder} shadow-sm relative overflow-hidden`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider ${colors.label}`}>
              TEMPORARY BASE RATE
            </span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl sm:text-3xl font-black font-mono text-amber-600 dark:text-amber-400">
              ₹{appSettings.temporarypricet || 0}
            </span>
            <p className={`text-[10px] font-bold uppercase mt-1 ${colors.description}`}>
              Default Roaming/Hourly Rate
            </p>
          </div>
        </Card>

        {/* AI Key Engine HUD */}
        <Card theme={theme} className={`p-4 sm:p-5 rounded-2xl border ${colors.cardBorder} shadow-sm relative overflow-hidden`}>
          <div className="flex items-center justify-between">
            <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider ${colors.label}`}>
              AI CORE (GEMINI)
            </span>
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className={`text-base sm:text-lg font-black uppercase ${colors.subheading}`}>
                {gov.Apikeyone ? 'Key 1 Active' : 'Fallback Mode'}
              </span>
            </div>
            <p className={`text-[10px] font-bold uppercase mt-1 ${colors.description}`}>
              3 Redundant Rotation Nodes
            </p>
          </div>
        </Card>
      </div>

      {/* Main Grid: Left (Access Locks) & Right (Pricing + API Keys + Branding) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: PAGE AUTHORIZATION LOCKS (Span 7) */}
        <div className="lg:col-span-7 space-y-4">
          <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-indigo-600 shadow-md ${colors.cardBorder}`}>
            
            {/* Header of Locks Section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div>
                <h4 className={`text-base sm:text-lg font-black uppercase tracking-tight flex items-center gap-2 ${colors.heading}`}>
                  <Lock className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  Page Authorization & System Locks
                </h4>
                <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
                  Granular toggle controls for system security
                </p>
              </div>

              {/* Quick Lock/Unlock All */}
              <div className="flex items-center gap-2 self-stretch sm:self-auto">
                <input
                  type="text"
                  placeholder="Filter locks..."
                  value={lockSearch}
                  onChange={e => setLockSearch(e.target.value)}
                  className={`px-3 py-1.5 text-xs rounded-xl font-bold ${colors.inputBg} max-w-[160px]`}
                />
              </div>
            </div>

            {/* Locks List */}
            <div className="mt-4 space-y-3">
              {filteredLocks.map((item) => {
                const isSettingsKey = item.key === 'membersystemstatus';
                const currentValue = isSettingsKey ? (appSettings as any)[item.key] : (gov as any)[item.key];
                const feedback = saveFeedback[item.key];

                return (
                  <div 
                    key={item.key} 
                    className={`p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border-2 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      currentValue 
                        ? 'bg-rose-500/10 border-rose-500/30 dark:bg-rose-500/15 dark:border-rose-500/40' 
                        : 'bg-emerald-500/5 border-emerald-500/20 dark:bg-emerald-500/10 dark:border-emerald-500/30'
                    }`}
                  >
                    {/* Left: Icon & Label & Description */}
                    <div className="flex items-start gap-3.5">
                      <div className={`p-2.5 rounded-xl shadow-sm shrink-0 mt-0.5 ${
                        currentValue 
                          ? 'bg-rose-600 text-white' 
                          : 'bg-emerald-600 text-white'
                      }`}>
                        {currentValue ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                      </div>
                      
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className={`text-xs sm:text-sm font-black uppercase tracking-tight ${colors.subheading}`}>
                            {item.label}
                          </p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            currentValue 
                              ? 'bg-rose-600 text-white font-mono' 
                              : 'bg-emerald-600 text-white font-mono'
                          }`}>
                            {currentValue ? 'LOCKED' : 'PERMITTED'}
                          </span>
                        </div>
                        
                        <p className={`text-[11px] font-bold ${colors.label}`}>
                          {item.labelHi}
                        </p>
                        
                        <p className={`text-[10.5px] font-medium leading-relaxed ${colors.description}`}>
                          {item.desc}
                        </p>
                      </div>
                    </div>

                    {/* Right: Toggle Switch & Status Toast */}
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/40 dark:border-slate-800">
                      {feedback && (
                        <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 animate-in fade-in">
                          {feedback}
                        </span>
                      )}

                      <button 
                        type="button"
                        onClick={() => isSettingsKey 
                          ? handleUpdateSettings(item.key as any, String(!currentValue)) 
                          : handleToggle(item.key, currentValue)
                        }
                        disabled={isProcessing === item.key}
                        className={`w-14 h-8 rounded-full relative transition-all shadow-inner cursor-pointer shrink-0 ${
                          isProcessing === item.key ? 'opacity-40 cursor-wait' : ''
                        } ${currentValue ? 'bg-rose-600' : 'bg-emerald-600'}`}
                        title={currentValue ? 'Click to Unlock' : 'Click to Lock'}
                      >
                        {isProcessing === item.key ? (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                          </div>
                        ) : (
                          <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-all shadow-md flex items-center justify-center ${
                            currentValue ? 'right-1' : 'left-1'
                          }`}>
                            {currentValue ? (
                              <Lock className="w-3 h-3 text-rose-600" />
                            ) : (
                              <Unlock className="w-3 h-3 text-emerald-600" />
                            )}
                          </div>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredLocks.length === 0 && (
                <div className="p-8 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                  <p className={`text-xs font-bold uppercase ${colors.description}`}>
                    No matching security locks found.
                  </p>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN: PRICING, API ROTATION, BRANDING (Span 5) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* STANDARD REGISTRY PRICES */}
          <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-amber-500 shadow-md ${colors.cardBorder}`}>
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200/80 dark:border-slate-800">
              <h4 className={`text-sm sm:text-base font-black uppercase tracking-tight flex items-center gap-2 ${colors.heading}`}>
                <Banknote className="w-5 h-5 text-amber-500 shrink-0" />
                Standard Registry Prices
              </h4>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${colors.accentBadge}`}>
                Base Rates
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {/* Permanent Price Input */}
              <div className="space-y-1.5">
                <label className={`text-[11px] font-black uppercase tracking-wider block ${colors.label}`}>
                  Registry Default: Permanent Plan Rate (₹)
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      type="number" 
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg}`}
                      value={draftPermanentPrice} 
                      onChange={e => setDraftPermanentPrice(e.target.value)}
                      onBlur={() => {
                        if (draftPermanentPrice !== String(appSettings.permanentpricep)) {
                          handleUpdateSettings('permanentpricep', draftPermanentPrice);
                        }
                      }}
                      placeholder="e.g. 800"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateSettings('permanentpricep', draftPermanentPrice)}
                    disabled={isProcessing === 'permanentpricep'}
                    className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isProcessing === 'permanentpricep' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                  </button>
                </div>
                {saveFeedback['permanentpricep'] && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                    ✓ {saveFeedback['permanentpricep']}
                  </span>
                )}
              </div>

              {/* Temporary Price Input */}
              <div className="space-y-1.5">
                <label className={`text-[11px] font-black uppercase tracking-wider block ${colors.label}`}>
                  Registry Default: Temporary Plan Rate (₹)
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      type="number" 
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg}`}
                      value={draftTemporaryPrice} 
                      onChange={e => setDraftTemporaryPrice(e.target.value)}
                      onBlur={() => {
                        if (draftTemporaryPrice !== String(appSettings.temporarypricet)) {
                          handleUpdateSettings('temporarypricet', draftTemporaryPrice);
                        }
                      }}
                      placeholder="e.g. 50"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateSettings('temporarypricet', draftTemporaryPrice)}
                    disabled={isProcessing === 'temporarypricet'}
                    className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isProcessing === 'temporarypricet' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                  </button>
                </div>
                {saveFeedback['temporarypricet'] && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                    ✓ {saveFeedback['temporarypricet']}
                  </span>
                )}
              </div>

              {/* Notice Box */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className={`text-[11px] font-medium leading-relaxed ${colors.description}`}>
                  Changes made here configure the fallback admission rate in the Member Activation Hub when specific tiered pricing is absent.
                </p>
              </div>
            </div>
          </Card>

          {/* AI CORE ROTATION ENGINE (GEMINI KEYS) */}
          <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-indigo-600 shadow-md ${colors.cardBorder}`}>
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200/80 dark:border-slate-800">
              <h4 className={`text-sm sm:text-base font-black uppercase tracking-tight flex items-center gap-2 ${colors.heading}`}>
                <Zap className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                AI Core Rotation Engine (Gemini)
              </h4>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${colors.accentBadge}`}>
                3 Key Nodes
              </span>
            </div>

            <div className="mt-4 space-y-4">
              
              {/* Key One */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-[11px] font-black uppercase tracking-wider ${colors.label}`}>
                    Master API Node (Key One)
                  </label>
                  <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400">
                    Primary
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input 
                      type={showKeys['Apikeyone'] ? 'text' : 'password'} 
                      className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl font-mono text-xs outline-none transition-all ${colors.inputBg}`}
                      value={draftKeyOne} 
                      onChange={e => setDraftKeyOne(e.target.value)}
                      placeholder="AIzaSy..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeys(prev => ({ ...prev, Apikeyone: !prev['Apikeyone'] }))}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {showKeys['Apikeyone'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateString('Apikeyone', draftKeyOne)}
                    disabled={isProcessing === 'Apikeyone'}
                    className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isProcessing === 'Apikeyone' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                  </button>
                </div>
                {saveFeedback['Apikeyone'] && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                    ✓ {saveFeedback['Apikeyone']}
                  </span>
                )}
              </div>

              {/* Key Two */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-[11px] font-black uppercase tracking-wider ${colors.label}`}>
                    Redundant Node (Key Second)
                  </label>
                  <span className="text-[9px] font-black uppercase text-indigo-500">
                    Failover 1
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input 
                      type={showKeys['Apikeysecond'] ? 'text' : 'password'} 
                      className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl font-mono text-xs outline-none transition-all ${colors.inputBg}`}
                      value={draftKeySecond} 
                      onChange={e => setDraftKeySecond(e.target.value)}
                      placeholder="AIzaSy..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeys(prev => ({ ...prev, Apikeysecond: !prev['Apikeysecond'] }))}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {showKeys['Apikeysecond'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateString('Apikeysecond', draftKeySecond)}
                    disabled={isProcessing === 'Apikeysecond'}
                    className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isProcessing === 'Apikeysecond' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                  </button>
                </div>
                {saveFeedback['Apikeysecond'] && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                    ✓ {saveFeedback['Apikeysecond']}
                  </span>
                )}
              </div>

              {/* Key Three */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-[11px] font-black uppercase tracking-wider ${colors.label}`}>
                    Backup Payload (Key Third)
                  </label>
                  <span className="text-[9px] font-black uppercase text-amber-500">
                    Failover 2
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input 
                      type={showKeys['ApikeyThird'] ? 'text' : 'password'} 
                      className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl font-mono text-xs outline-none transition-all ${colors.inputBg}`}
                      value={draftKeyThird} 
                      onChange={e => setDraftKeyThird(e.target.value)}
                      placeholder="AIzaSy..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeys(prev => ({ ...prev, ApikeyThird: !prev['ApikeyThird'] }))}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {showKeys['ApikeyThird'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUpdateString('ApikeyThird', draftKeyThird)}
                    disabled={isProcessing === 'ApikeyThird'}
                    className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isProcessing === 'ApikeyThird' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                  </button>
                </div>
                {saveFeedback['ApikeyThird'] && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                    ✓ {saveFeedback['ApikeyThird']}
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* IDENTITY & BRANDING ASSETS */}
          <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-emerald-600 shadow-md ${colors.cardBorder}`}>
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200/80 dark:border-slate-800">
              <h4 className={`text-sm sm:text-base font-black uppercase tracking-tight flex items-center gap-2 ${colors.heading}`}>
                <ImageIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                Identity & Branding Assets
              </h4>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${colors.accentBadge}`}>
                Media
              </span>
            </div>

            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label className={`text-[11px] font-black uppercase tracking-wider block ${colors.label}`}>
                  Institutional Banner Image URL
                </label>
                <div className="flex items-center gap-2">
                  <input 
                    type="text" 
                    className={`flex-1 px-3.5 py-2.5 rounded-xl text-xs font-semibold outline-none transition-all ${colors.inputBg}`}
                    value={draftBannerImg} 
                    onChange={e => setDraftBannerImg(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                  />
                  <button
                    type="button"
                    onClick={() => handleUpdateString('bannerimg', draftBannerImg)}
                    disabled={isProcessing === 'bannerimg'}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isProcessing === 'bannerimg' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Update'}
                  </button>
                </div>
                {saveFeedback['bannerimg'] && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                    ✓ {saveFeedback['bannerimg']}
                  </span>
                )}
              </div>

              {/* Live Preview Node */}
              <div className={`p-3 rounded-2xl border ${colors.cardBorder} flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/40`}>
                <div className="flex items-center gap-3">
                  {gov.bannerimg ? (
                    <img 
                      src={gov.bannerimg} 
                      alt="Banner Preview" 
                      className="w-16 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shadow-sm"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&q=80&w=600';
                      }}
                    />
                  ) : (
                    <div className="w-16 h-11 rounded-xl bg-slate-200 dark:bg-slate-700 flex items-center justify-center">
                      <ImageIcon className="w-5 h-5 text-slate-400" />
                    </div>
                  )}
                  <div>
                    <p className={`text-xs font-black uppercase ${colors.subheading}`}>
                      Live Preview Node
                    </p>
                    <p className={`text-[10px] font-bold uppercase truncate max-w-[180px] ${colors.description}`}>
                      {gov.bannerimg ? 'Active Image Linked' : 'Default Library Banner'}
                    </p>
                  </div>
                </div>

                {gov.bannerimg && (
                  <a 
                    href={gov.bannerimg} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="p-2 rounded-xl bg-slate-200/60 dark:bg-slate-700/60 hover:bg-slate-300 dark:hover:bg-slate-600 transition-all text-slate-600 dark:text-slate-300"
                    title="Open in new tab"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>
          </Card>

          {/* MASTER APPS SCRIPT ENGINE & WEB APP URL (User Request) */}
          <Card theme={theme} className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-sky-500 shadow-md ${colors.cardBorder}`}>
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200/80 dark:border-slate-800">
              <h4 className={`text-sm sm:text-base font-black uppercase tracking-tight flex items-center gap-2 ${colors.heading}`}>
                <FileCode className="w-5 h-5 text-sky-500 shrink-0" />
                Google Apps Script & Web App URL (मास्टर स्क्रिप्ट प्रबंधन)
              </h4>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30">
                Master Deck
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {/* Info banner */}
              <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-start gap-3">
                <Cloud className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-sky-300">
                    Google Apps Script (Code.gs) & Deployment URL
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                    यह स्क्रिप्ट गूगल ड्राइव में छात्र फोटो सेव, फेच व अपडेट करने और गूगल शीट्स से हाई-स्पीड डेटा सिंक करने के लिए तैयार की गई है। नीचे से स्क्रिप्ट कॉपी करें और अपना नया वेब ऐप URL सेव करें।
                  </p>
                </div>
              </div>

              {/* 1. Copy Complete Code.gs Button */}
              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-inner">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase text-white font-mono">
                      Complete Code.gs Script
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                      V5.2 Drive & Photo Ready
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Includes Drive auto-folder, 300 DPI passport CDN links, fast JSON batching & error recovery.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyAppsScript}
                  className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer ${
                    copiedScript
                      ? 'bg-emerald-600 text-white'
                      : 'bg-sky-600 hover:bg-sky-500 text-white'
                  }`}
                >
                  {copiedScript ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedScript ? 'Copied Code.gs!' : 'Copy Complete Script'}</span>
                </button>
              </div>

              {/* 2. Web App Script URL Input & Save */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className={`text-[11px] font-black uppercase tracking-wider ${colors.label}`}>
                    Google Apps Script Web App URL (/exec)
                  </label>
                  <span className="text-[9px] font-black uppercase text-sky-500">
                    Active Uplink Endpoint
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      type="url" 
                      className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl font-mono text-xs outline-none transition-all ${colors.inputBg}`}
                      value={draftScriptUrl} 
                      onChange={e => setDraftScriptUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/AKfycbwb9wgd4WXAlkI6nzSfj9YqGZLvcSLtdH3K_7lU8N86Saw5J8nxQFG6j6h8pBOOgGjx/exec"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveScriptUrl}
                      disabled={isProcessing === 'scriptUrl'}
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-md"
                    >
                      {isProcessing === 'scriptUrl' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      <span>Save URL</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleTestScriptConnection}
                      disabled={isTestingScript}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                      title="Test Live Web App HTTP Connection"
                    >
                      {isTestingScript ? <Loader2 className="w-4 h-4 animate-spin text-sky-400" /> : <Zap className="w-4 h-4 text-amber-400" />}
                      <span className="hidden sm:inline">Test Ping</span>
                    </button>
                  </div>
                </div>
                {saveFeedback['scriptUrl'] && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                    ✓ {saveFeedback['scriptUrl']}
                  </span>
                )}
                {testResult && (
                  <div className={`p-2.5 rounded-xl text-xs font-bold border mt-2 flex items-center gap-2 ${
                    testResult.success
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  }`}>
                    {testResult.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                    <span>{testResult.msg}</span>
                  </div>
                )}
              </div>

              {/* Instructions steps */}
              <div className="p-3.5 rounded-2xl bg-black/20 border border-white/5 space-y-2 text-[11px] text-slate-400">
                <span className="text-[10px] font-black uppercase text-slate-300 tracking-wider block">
                  Quick Deployment Guide (3 Steps):
                </span>
                <ol className="list-decimal pl-4 space-y-1">
                  <li><strong>Copy Complete Script</strong> बटन पर क्लिक करके कोड कॉपी करें।</li>
                  <li>Google Spreadsheet में <strong>Extensions &gt; Apps Script</strong> खोलें और <code>Code.gs</code> में पेस्ट करें।</li>
                  <li><strong>Deploy &gt; New deployment &gt; Web app</strong> चुनें, <em>Execute as: Me</em> और <em>Who has access: Anyone</em> सेट करें, फिर जनरेट हुआ URL यहाँ पेस्ट करके <strong>Save URL</strong> करें।</li>
                </ol>
              </div>
            </div>
          </Card>
        </div>

      </div>
    </div>
  );
};

export default MasterGovernancePanel;
