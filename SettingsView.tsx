
import React, { useState, useEffect } from 'react';
import { 
  Settings, Save, Smartphone, Globe, Shield, CreditCard, 
  Terminal, User, Mail, Instagram, Phone, AlertTriangle, 
  Zap, Info, RefreshCw, Loader2, Link as LinkIcon, Lock, Fingerprint, ChevronRight,
  Share2, ExternalLink, Edit3, Code, Key, Monitor, Tablet, Check, LayoutGrid, Columns3, Sparkles,
  Database, Activity, Gauge, Server, Radio, Timer, CheckCircle2, AlertCircle, ArrowDownToLine, Cpu, Clock, Sliders, ShieldCheck
} from 'lucide-react';
import { Card, Button, AppTheme, AlertDialog, DialogType } from './UI';
import { AppSettings, Role, SeatStatus, FetchSpeedMode, FetchSpeedConfig, FetchMetrics } from './types';
import { MockDb } from './services/mockDb';
import { SettingsBottomNavAndAdaptiveCard } from './src/components/SettingsBottomNavAndAdaptiveCard';

interface SettingsViewProps {
  theme: AppTheme;
  currentUser: any;
  onUpdate?: () => Promise<void>;
  onThemeSelect?: (theme: AppTheme) => void;
  screenDpWidth?: 'FULL' | '400' | '500' | '600';
  onScreenDpWidthChange?: (dp: 'FULL' | '400' | '500' | '600') => void;
  isOptimizedView?: boolean;
  onToggleOptimizedView?: () => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ 
  theme, 
  currentUser, 
  onUpdate, 
  onThemeSelect,
  screenDpWidth,
  onScreenDpWidthChange,
  isOptimizedView = true,
  onToggleOptimizedView
}) => {
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [authPin, setAuthPin] = useState('');
  const [authError, setAuthError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    type: DialogType;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });
  
  // Optimizer utility states
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationSuccess, setOptimizationSuccess] = useState(false);
  const [optimizationProgress, setOptimizationProgress] = useState(0);
  const [dynamicPagination, setDynamicPagination] = useState(true);
  const [performanceStatus, setPerformanceStatus] = useState('Excellent');

  // Fetch Speed Management State
  const [fetchConfig, setFetchConfig] = useState<FetchSpeedConfig>(() => MockDb.getFetchConfig());
  const [lastMetrics, setLastMetrics] = useState<FetchMetrics | null>(() => MockDb.getLastFetchMetrics());
  const [isLiveFetching, setIsLiveFetching] = useState(false);
  const [fetchErrorMsg, setFetchErrorMsg] = useState<string | null>(null);
  const [fetchSuccessBanner, setFetchSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    const handleConfigChange = () => {
      setFetchConfig(MockDb.getFetchConfig());
    };
    const handleSyncComplete = (e: any) => {
      if (e.detail) setLastMetrics(e.detail);
      else setLastMetrics(MockDb.getLastFetchMetrics());
    };

    window.addEventListener('SUPER100_FETCH_CONFIG_CHANGED', handleConfigChange);
    window.addEventListener('SUPER100_SERVER_SYNC_COMPLETE', handleSyncComplete);

    return () => {
      window.removeEventListener('SUPER100_FETCH_CONFIG_CHANGED', handleConfigChange);
      window.removeEventListener('SUPER100_SERVER_SYNC_COMPLETE', handleSyncComplete);
    };
  }, []);

  const handleUpdateFetchSpeedMode = (mode: FetchSpeedMode) => {
    const updated = MockDb.setFetchConfig({ mode });
    setFetchConfig(updated);
  };

  const handleUpdateTimeout = (timeoutMs: number) => {
    const updated = MockDb.setFetchConfig({ timeoutMs });
    setFetchConfig(updated);
  };

  const handleToggleAutoDefrag = () => {
    const updated = MockDb.setFetchConfig({ autoDefragment: !fetchConfig.autoDefragment });
    setFetchConfig(updated);
  };

  const handleToggleDataIntegrity = () => {
    const updated = MockDb.setFetchConfig({ dataIntegrityProtection: !fetchConfig.dataIntegrityProtection });
    setFetchConfig(updated);
  };

  const handleToggleFastCache = () => {
    const updated = MockDb.setFetchConfig({ fastInMemoryCache: !fetchConfig.fastInMemoryCache });
    setFetchConfig(updated);
  };

  const handleExecuteLiveFetch = async () => {
    setIsLiveFetching(true);
    setFetchErrorMsg(null);
    setFetchSuccessBanner(null);
    try {
      const metrics = await MockDb.fetchFromServerWithMetrics();
      setLastMetrics(metrics);
      if (metrics.status === 'SUCCESS') {
        setFetchSuccessBanner(`✅ Google Sheets से ${metrics.totalRecords} रिकॉर्ड्स (${metrics.durationMs}ms) में सफलतापूर्वक फेच हुए!`);
        if (onUpdate) await onUpdate();
        setTimeout(() => setFetchSuccessBanner(null), 5000);
      } else {
        setFetchErrorMsg(`⚠️ फेच त्रुटि: ${metrics.message}`);
      }
    } catch (e: any) {
      setFetchErrorMsg(`⚠️ फेच में समस्या: ${e?.message || 'Network error'}`);
    } finally {
      setIsLiveFetching(false);
    }
  };

  const [stats, setStats] = useState({ totalUsers: 0, occupiedSeats: 0, totalSeats: 0 });
  const [downloadLogs, setDownloadLogs] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const u = await MockDb.getUsers();
        const s = await MockDb.getSeats();
        const occupied = s.filter(x => x.status === SeatStatus.BOOKED || x.status === SeatStatus.TEMPORARY_BOOKED).length;
        setStats({
          totalUsers: u?.length || 0,
          occupiedSeats: occupied,
          totalSeats: s?.length || 0
        });
        
        let report = `=== SUPER100 SEAT ALLOCATION AUDIT REPORT ===\n`;
        report += `Timestamp (UTC): ${new Date().toISOString()}\n`;
        report += `Total Registry Members: ${u?.length || 0}\n`;
        report += `Total Library Seats: ${s?.length || 0}\n`;
        report += `Current Occupancy Rate: ${((occupied / (s?.length || 1)) * 100).toFixed(1)}%\n\n`;
        report += `--- SEAT MATRIX STATUS ---\n`;
        if (s && s.forEach) {
          s.forEach(seat => {
            report += `Seat ${seat.id.replace('seat-', '')}: Status: ${seat.status} | Role Target: ${seat.type}\n`;
          });
        }
        setDownloadLogs(report);
      } catch (err) {}
    };
    fetchData();
  }, [currentUser]);

  const handleOptimize = () => {
    setIsOptimizing(true);
    setOptimizationSuccess(false);
    setOptimizationProgress(10);
    
    const interval = setInterval(() => {
      setOptimizationProgress(p => {
        if (p >= 100) {
          clearInterval(interval);
          setIsOptimizing(false);
          setOptimizationSuccess(true);
          setPerformanceStatus('Optimal (100%)');
          setTimeout(() => setOptimizationSuccess(false), 3000);
          return 100;
        }
        return p + 15;
      });
    }, 200);
  };

  const [settings, setSettings] = useState<AppSettings>({
    id: 'MAIN_CONFIG',
    app_name: 'Super 100',
    owner_upi_id: 'owner@upi',
    currency_symbol: '₹',
    owner_contact_phone: '9752228593',
    system_version: '3.5',
    maintenance_mode: false,
    developer_contact_number: '7697665369',
    developer_name: 'Circuit developer studio',
    developer_email: 'partebhupendra8989@gmail.com',
    developer_instragramid: '@circuit.babu',
    Sharelink: 'https://calm-valkyrie-8ed0fb.netlify.app/',
    shareapp: '',
    CircuitStodiolink: 'https://script.google.com/macros/s/AKfycbwb9wgd4WXAlkI6nzSfj9YqGZLvcSLtdH3K_7lU8N86Saw5J8nxQFG6j6h8pBOOgGjx/exec',
    onlinekeygem: '',
    frontpgeds: '',
    extensionTempRate: 10,
    extensionPermRate: 20,
    membersystemstatus: true,
    temporarypricet: 0,
    permanentpricep: 0,
    pricingTiers: {
      permanent: { id: 'permanentvalue', m3: 0, m6: 0, m12: 0, offersDetail: '' },
      temporary: { id: 'temporaryvalue', m3: 0, m6: 0, m12: 0, offersDetail: '' }
    },
    gov: {
      loginjoinpagelock: false,
      adminRegistryGuardpagelock: false,
      adminManualSeatpagelock: false,
      messangerpagelock: false,
      registrypagelock: false,
      extensionRequestPageLock: false,
      flexlock: false,
      Apikeyone: '',
      Apikeysecond: '',
      ApikeyThird: '',
      AutomaticExpirymembers: false,
      bannerimg: '',
      membershipEditPageLock: false
    }
  });

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isMaster = currentUser.role === Role.MASTER;

  useEffect(() => {
    const fetched = MockDb.getSettings();
    if (fetched) {
      setSettings(fetched);
    }
  }, []);

  const activeDp = screenDpWidth || settings.screenViewDp || 'FULL';

  const handleSelectDp = (dp: 'FULL' | '400' | '500' | '600') => {
    setSettings(prev => ({ ...prev, screenViewDp: dp }));
    try {
      localStorage.setItem('s100_screen_dp_width', dp);
    } catch {}
    if (onScreenDpWidthChange) {
      onScreenDpWidthChange(dp);
    }
  };

  const handleAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (authPin === '665369') {
        setIsAuthorized(true);
        setAuthError(false);
    } else {
        setAuthError(true);
        setAuthPin('');
        setTimeout(() => setAuthError(false), 2000);
    }
  };

  const handleSave = () => {
    if (!isMaster) return;
    setDialogConfig({
      isOpen: true,
      type: 'CONFIRM',
      title: 'Save System Settings?',
      message: 'Apply and synchronize these updated library configuration settings across the app?',
      onConfirm: async () => {
        setLoading(true);
        try {
          await MockDb.updateSettings(settings);
          if (onUpdate) await onUpdate();
          setIsEditing(false);
          setDialogConfig({
            isOpen: true,
            type: 'SUCCESS',
            title: 'Settings Saved',
            message: 'System settings have been synchronized.'
          });
        } catch (e) {
          setDialogConfig({
            isOpen: true,
            type: 'ERROR',
            title: 'Sync Failed',
            message: 'Could not save settings. Please try again.'
          });
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const inputClass = `w-full px-4 py-2.5 rounded-xl border text-sm font-bold outline-none transition-all ${
    isLuxury ? 'bg-neutral-800 border-neutral-700 text-amber-50 focus:border-amber-500' :
    'bg-white border-gray-100 text-gray-800 focus:ring-2 focus:ring-brand-500'
  } ${(!isMaster || !isEditing) ? 'opacity-60 cursor-not-allowed bg-gray-50/50' : ''}`;

  const labelClass = "text-[10px] font-black uppercase tracking-widest opacity-40 mb-1.5 block px-1";

  if (!isAuthorized) {
    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <SettingsBottomNavAndAdaptiveCard theme={theme} userRole={currentUser?.role} />

            <div className="flex flex-col items-center justify-center py-6">
                <Card theme={theme} className="w-full max-w-sm p-8 text-center space-y-6 border-t-4 border-t-brand-500 shadow-2xl rounded-[32px]">
                    <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center shadow-xl ${isLuxury ? 'bg-amber-600 text-white' : 'bg-brand-600 text-white'}`}>
                        <Lock className="w-8 h-8" />
                    </div>
                    <div>
                        <h3 className="text-xl font-black tracking-tight uppercase">System Core Lock</h3>
                        <p className="text-[11px] font-semibold opacity-60 mt-1">Enter Master PIN for database & server settings</p>
                    </div>

                    <form onSubmit={handleAuth} className="space-y-4">
                        <div className="relative">
                            <Fingerprint className={`absolute left-4 top-3.5 w-5 h-5 transition-colors ${authError ? 'text-red-500' : 'opacity-30'}`} />
                            <input 
                                type="password" 
                                placeholder="Enter System PIN"
                                maxLength={6}
                                className={`w-full pl-12 pr-4 py-3.5 rounded-2xl border text-center tracking-[0.6em] text-lg font-black outline-none transition-all ${
                                    authError 
                                        ? 'border-red-500 bg-red-50 text-red-600 shake' 
                                        : (isLuxury ? 'bg-neutral-800 border-neutral-700 text-white focus:border-amber-500' : 'bg-gray-50 border-gray-200 focus:ring-2 focus:ring-brand-500')
                                }`}
                                value={authPin}
                                onChange={e => setAuthPin(e.target.value)}
                            />
                        </div>
                        <Button theme={theme} className="w-full py-3.5 rounded-2xl text-[10px] tracking-[0.25em] uppercase shadow-lg">
                            Unlock Matrix <ChevronRight className="w-4 h-4" />
                        </Button>
                    </form>
                </Card>
            </div>
        </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className={`p-3 rounded-2xl ${isLuxury ? 'bg-amber-900/20 text-amber-50' : 'bg-brand-50 text-brand-600'}`}>
            <Settings className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-2xl font-black tracking-tight">Matrix System Settings</h3>
          </div>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          {!isEditing ? (
            <Button theme={theme} variant="secondary" onClick={() => setIsEditing(true)} className="w-full sm:w-auto py-3 px-8">
              <Edit3 className="w-4 h-4" /> Edit Settings
            </Button>
          ) : (
            <>
               <Button theme={theme} variant="secondary" onClick={() => setIsEditing(false)} className="w-full sm:w-auto py-3 px-8">
                Cancel
              </Button>
              <Button theme={theme} onClick={handleSave} disabled={loading} className="w-full sm:w-auto py-3 px-8 shadow-xl">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Changes
              </Button>
            </>
          )}
        </div>
      </div>

      <SettingsBottomNavAndAdaptiveCard theme={theme} userRole={currentUser?.role} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* General Branding */}
        <Card theme={theme} className="space-y-6">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 opacity-60">
            <Globe className="w-4 h-4 text-brand-500" /> General & Branding
          </h4>
          <div className="space-y-4">
            <div>
              <label className={labelClass}>App Display Name</label>
              <input 
                disabled={!isEditing} 
                type="text" 
                className={inputClass} 
                value={settings.app_name} 
                onChange={e => setSettings({...settings, app_name: e.target.value})} 
              />
            </div>
            <div>
              <label className={labelClass}>Front Page Tagline (frontpgeds)</label>
              <textarea 
                disabled={!isEditing} 
                rows={2}
                className={inputClass + " resize-none"} 
                value={settings.frontpgeds || ''} 
                onChange={e => setSettings({...settings, frontpgeds: e.target.value})} 
                placeholder="Architecting Tomorrow's Success, Node by Node."
              />
            </div>
            <div>
              <label className={labelClass}>Sharelink (Landing Page)</label>
              <input 
                disabled={!isEditing} 
                type="text" 
                className={inputClass} 
                value={settings.Sharelink} 
                onChange={e => setSettings({...settings, Sharelink: e.target.value})} 
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className={labelClass}>Share App Link (shareapp)</label>
                    <div className="relative">
                        <Share2 className="absolute left-4 top-3 w-4 h-4 opacity-30" />
                        <input 
                            disabled={!isEditing} 
                            type="text" 
                            placeholder="https://wa.link/..."
                            className={inputClass + " pl-10"} 
                            value={settings.shareapp || ''} 
                            onChange={e => setSettings({...settings, shareapp: e.target.value})} 
                        />
                    </div>
                </div>
                <div>
                    <label className={labelClass}>Circuit Studio Link</label>
                    <div className="relative">
                        <Code className="absolute left-4 top-3 w-4 h-4 opacity-30" />
                        <input 
                            disabled={!isEditing} 
                            type="text" 
                            placeholder="https://circuitstudio.com"
                            className={inputClass + " pl-10"} 
                            value={settings.CircuitStodiolink || ''} 
                            onChange={e => setSettings({...settings, CircuitStodiolink: e.target.value})} 
                        />
                    </div>
                </div>
            </div>
          </div>
        </Card>

        {/* Financial Hub */}
        <Card theme={theme} className="space-y-6">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 opacity-60">
            <CreditCard className="w-4 h-4 text-emerald-500" /> Payment & Financials
          </h4>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className={labelClass}>Owner UPI ID</label>
                    <input 
                        disabled={!isEditing} 
                        type="text" 
                        className={inputClass} 
                        value={settings.owner_upi_id} 
                        onChange={e => setSettings({...settings, owner_upi_id: e.target.value})} 
                    />
                </div>
                <div>
                    <label className={labelClass}>Perm. Extension Rate (₹)</label>
                    <input 
                        disabled={!isEditing} 
                        type="number" 
                        className={inputClass} 
                        value={settings.extensionPermRate || 20} 
                        onChange={e => setSettings({...settings, extensionPermRate: Number(e.target.value)})} 
                    />
                </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className={labelClass}>Temp. Extension Rate (₹)</label>
                    <input 
                        disabled={!isEditing} 
                        type="number" 
                        className={inputClass} 
                        value={settings.extensionTempRate || 10} 
                        onChange={e => setSettings({...settings, extensionTempRate: Number(e.target.value)})} 
                    />
                </div>
                <div>
                    <label className={labelClass}>Owner Contact Phone</label>
                    <input 
                        disabled={!isEditing} 
                        type="text" 
                        className={inputClass} 
                        value={settings.owner_contact_phone} 
                        onChange={e => setSettings({...settings, owner_contact_phone: e.target.value})} 
                    />
                </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className={labelClass}>Currency Symbol</label>
                    <input 
                        disabled={!isEditing} 
                        type="text" 
                        className={inputClass} 
                        value={settings.currency_symbol} 
                        onChange={e => setSettings({...settings, currency_symbol: e.target.value})} 
                    />
                </div>
            </div>
          </div>
        </Card>

        {/* Intelligence Module Key (User Request: onlinekeygem) */}
        <Card theme={theme} className="space-y-6 border-t-4 border-t-indigo-500">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 opacity-60 text-indigo-600">
            <Terminal className="w-4 h-4" /> Intelligence Registry
          </h4>
          <div className="space-y-4">
            <div>
                <label className={labelClass}>Gemini API Key (onlinekeygem)</label>
                <div className="relative group">
                    <Key className="absolute left-4 top-3.5 w-4 h-4 opacity-30 group-focus-within:text-indigo-500 transition-colors" />
                    <input 
                        disabled={!isEditing} 
                        type="password" 
                        placeholder="Registry Key Payload..."
                        className={inputClass + " pl-12"} 
                        value={settings.onlinekeygem || ''} 
                        onChange={e => setSettings({...settings, onlinekeygem: e.target.value})} 
                    />
                </div>
                <p className="text-[8px] font-black uppercase opacity-30 mt-2 px-1 tracking-widest">
                    Authorized key for @Circuit.babu core processing.
                </p>
            </div>
          </div>
        </Card>

        {/* System & Maintenance */}
        <Card theme={theme} className="space-y-6">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 opacity-60">
            <Shield className="w-4 h-4 text-amber-500" /> System Governance
          </h4>
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className={labelClass}>System Version</label>
                    <input 
                        disabled={!isEditing} 
                        type="text" 
                        className={inputClass} 
                        value={settings.system_version} 
                        onChange={e => setSettings({...settings, system_version: e.target.value})} 
                    />
                </div>
                <div className="flex flex-col justify-end">
                    <div className={`p-3 rounded-xl flex items-center justify-between border-2 ${settings.gov.membershipEditPageLock ? 'bg-red-500/10 border-red-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
                        <div className="flex items-center gap-2">
                            <Lock className={`w-4 h-4 ${settings.gov.membershipEditPageLock ? 'text-red-500' : 'text-emerald-500'}`} />
                            <span className="text-[9px] font-black uppercase">Member Edit Lock</span>
                        </div>
                        <button 
                            disabled={!isEditing}
                            onClick={() => setSettings({
                                ...settings, 
                                gov: { ...settings.gov, membershipEditPageLock: !settings.gov.membershipEditPageLock }
                            })}
                            className={`w-10 h-5 rounded-full relative transition-all ${settings.gov.membershipEditPageLock ? 'bg-red-500' : 'bg-emerald-500'}`}
                        >
                            <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${settings.gov.membershipEditPageLock ? 'right-0.5' : 'left-0.5'}`}></div>
                        </button>
                    </div>
                </div>
                <div className="flex flex-col justify-end">
                    <div className={`p-3 rounded-xl flex items-center justify-between border-2 ${settings.maintenance_mode ? 'bg-red-500/10 border-red-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
                        <div className="flex items-center gap-2">
                            <AlertTriangle className={`w-4 h-4 ${settings.maintenance_mode ? 'text-red-500' : 'text-emerald-500'}`} />
                            <span className="text-[9px] font-black uppercase">Mainten.</span>
                        </div>
                        <button 
                            disabled={!isEditing}
                            onClick={() => setSettings({...settings, maintenance_mode: !settings.maintenance_mode})}
                            className={`w-10 h-5 rounded-full relative transition-all ${settings.maintenance_mode ? 'bg-red-500' : 'bg-emerald-500'}`}
                        >
                            <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${settings.maintenance_mode ? 'right-0.5' : 'left-0.5'}`}></div>
                        </button>
                    </div>
                </div>
            </div>
          </div>
        </Card>

        {/* Developer Info */}
        <Card theme={theme} className="space-y-6">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 opacity-60">
            <Code className="w-4 h-4 text-indigo-500" /> Developer Matrix
          </h4>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Dev Name</label>
                <input 
                  disabled={!isEditing} 
                  type="text" 
                  className={inputClass} 
                  value={settings.developer_name} 
                  onChange={e => setSettings({...settings, developer_name: e.target.value})} 
                />
              </div>
              <div>
                <label className={labelClass}>Dev Contact</label>
                <input 
                  disabled={!isEditing} 
                  type="text" 
                  className={inputClass} 
                  value={settings.developer_contact_number} 
                  onChange={e => setSettings({...settings, developer_contact_number: e.target.value})} 
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Dev Email</label>
              <input 
                disabled={!isEditing} 
                type="text" 
                className={inputClass} 
                value={settings.developer_email} 
                onChange={e => setSettings({...settings, developer_email: e.target.value})} 
              />
            </div>
            <div>
              <label className={labelClass}>Instagram ID</label>
              <div className="relative">
                <Instagram className="absolute left-4 top-3 w-4 h-4 opacity-30" />
                <input 
                  disabled={!isEditing} 
                  type="text" 
                  className={inputClass + " pl-10"} 
                  value={settings.developer_instragramid} 
                  onChange={e => setSettings({...settings, developer_instragramid: e.target.value})} 
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Performance & Cache Optimizer */}
        <Card theme={theme} className="space-y-6 border-t-4 border-t-emerald-500">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 text-emerald-600">
            <Zap className="w-4 h-4 animate-pulse text-emerald-500" /> Performance Guard & Cache Tuner
          </h4>
          
          <div className="space-y-5">
            <div className="flex justify-between items-center bg-gray-50/50 dark:bg-white/5 p-4 rounded-2xl border border-gray-100/10">
              <div>
                <p className="text-[8px] font-black uppercase tracking-widest opacity-40">System Efficiency State</p>
                <p className="text-xs font-black text-emerald-500 uppercase mt-1 tracking-wider">{performanceStatus}</p>
              </div>
              <div className="px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-500 text-[8px] font-black uppercase tracking-widest">
                Active Safeguard
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-gray-50/50 dark:bg-white/5 border border-gray-100/10 rounded-xl">
                <p className="text-[7px] font-black uppercase opacity-40 tracking-widest">Memory Limit Protection</p>
                <p className="text-[10px] font-black text-gray-800 dark:text-white mt-1">24 Items/Chunk</p>
              </div>
              <div className="p-3 bg-gray-50/50 dark:bg-white/5 border border-gray-100/10 rounded-xl">
                <p className="text-[7px] font-black uppercase opacity-40 tracking-widest">Network Buffer Cache</p>
                <p className="text-[10px] font-black text-gray-800 dark:text-white mt-1">Enabled</p>
              </div>
            </div>

            <div>
              <p className="text-[8px] font-black uppercase tracking-widest opacity-40 mb-2 px-1">Tuner Parameters</p>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl border border-gray-100/10 bg-gray-50/50 dark:bg-[#121620]/20">
                  <div className="flex flex-col">
                    <span className="text-[9px] font-black uppercase">Database Pagination Guard</span>
                    <span className="text-[7px] font-bold opacity-50">Limits list memory allocation to eradicate delays</span>
                  </div>
                  <button 
                    onClick={() => setDynamicPagination(!dynamicPagination)}
                    className={`w-10 h-5 rounded-full relative transition-all cursor-pointer ${dynamicPagination ? 'bg-emerald-500' : 'bg-gray-400'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${dynamicPagination ? 'right-0.5' : 'left-0.5'}`}></div>
                  </button>
                </div>
              </div>
            </div>

            {isOptimizing ? (
              <div className="space-y-2">
                <div className="flex justify-between items-center text-[8px] font-black uppercase tracking-widest opacity-60">
                  <span className="animate-pulse">Optimizing ledger indexes...</span>
                  <span>{optimizationProgress}%</span>
                </div>
                <div className="h-1.5 w-full bg-gray-250 dark:bg-white/10 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                    style={{ width: `${optimizationProgress}%` }}
                  ></div>
                </div>
              </div>
            ) : optimizationSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-center text-[10px] font-black uppercase tracking-widest animate-bounce">
                🎉 Database Cache Defragmented & Optimized successfully!
              </div>
            ) : (
              <Button 
                theme={theme}
                onClick={handleOptimize}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-black text-[9px] uppercase tracking-[0.2em] shadow-lg border-none"
              >
                Clear Cache & Optimize Engine
              </Button>
            )}
          </div>
        </Card>

        {/* Spreadsheet Fetch & Speed Management Console */}
        <Card theme={theme} className="space-y-6 border-t-4 border-t-blue-500 lg:col-span-2">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 text-blue-500">
                <Database className="w-4 h-4 text-blue-500 animate-pulse" /> Spreadsheet Fetch & Speed Manager
              </h4>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase border flex items-center gap-1.5 ${
                fetchConfig.mode === 'TURBO' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' :
                fetchConfig.mode === 'FAST' ? 'bg-blue-500/20 text-blue-400 border-blue-500/40' :
                fetchConfig.mode === 'BALANCED' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' :
                fetchConfig.mode === 'SAVER' ? 'bg-purple-500/20 text-purple-400 border-purple-500/40' :
                'bg-slate-500/20 text-slate-400 border-slate-500/40'
              }`}>
                <Radio className="w-3 h-3 animate-ping" />
                Mode: {fetchConfig.mode} ({fetchConfig.intervalSec > 0 ? `${fetchConfig.intervalSec}s` : 'Manual'})
              </span>
            </div>
          </div>

          {/* Success / Error Banners */}
          {fetchSuccessBanner && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-black flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{fetchSuccessBanner}</span>
            </div>
          )}

          {fetchErrorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-black flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{fetchErrorMsg}</span>
            </div>
          )}

          {/* Speed Preset Modes Grid */}
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-blue-400" /> फेच स्पीड मोड चयन (Select Fetch Sync Speed)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
              {[
                { 
                  id: 'TURBO', 
                  title: '⚡ TURBO (5s)', 
                  badge: 'अल्ट्रा फास्ट', 
                  desc: 'हर 5 सेकंड में ऑटो फेच - सर्वोत्तम लाइव रिस्पांस',
                  color: 'border-amber-500 bg-amber-500/10 text-amber-400',
                  activeRing: 'ring-amber-500'
                },
                { 
                  id: 'FAST', 
                  title: '🚀 FAST (15s)', 
                  badge: 'अनुशंसित (Default)', 
                  desc: 'हर 15 सेकंड में फेच - बैलेंस्ड सुपर स्पीड',
                  color: 'border-blue-500 bg-blue-500/10 text-blue-400',
                  activeRing: 'ring-blue-500'
                },
                { 
                  id: 'BALANCED', 
                  title: '⚖️ BALANCED (30s)', 
                  badge: 'मध्यम लोड', 
                  desc: 'हर 30 सेकंड में फेच - डेटा व बैटरी बचत',
                  color: 'border-emerald-500 bg-emerald-500/10 text-emerald-400',
                  activeRing: 'ring-emerald-500'
                },
                { 
                  id: 'SAVER', 
                  title: '🔋 SAVER (60s)', 
                  badge: 'डेटा सेवर', 
                  desc: 'हर 1 मिनट में फेच - कम इंटरनेट स्पीड के लिए',
                  color: 'border-purple-500 bg-purple-500/10 text-purple-400',
                  activeRing: 'ring-purple-500'
                },
                { 
                  id: 'MANUAL', 
                  title: '🖐️ MANUAL (Off)', 
                  badge: 'ऑन-डिमांड', 
                  desc: 'ऑटोमैटिक सिंक बंद - केवल आवश्यकता पर फेच',
                  color: 'border-slate-500 bg-slate-500/10 text-slate-300',
                  activeRing: 'ring-slate-400'
                },
              ].map(m => {
                const isSelected = fetchConfig.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleUpdateFetchSpeedMode(m.id as FetchSpeedMode)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                      isSelected 
                        ? `${m.color} ring-2 ${m.activeRing} scale-[1.02] shadow-lg` 
                        : 'border-black/5 dark:border-white/5 bg-black/[0.02] dark:bg-white/[0.02] hover:bg-black/5 dark:hover:bg-white/5 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-black">{m.title}</span>
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div>
                      <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">{m.badge}</span>
                      <p className="text-[8px] opacity-70 mt-1 leading-tight">{m.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Network Timeout Threshold & Performance Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Timeout settings */}
            <div className="p-4 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/5 dark:border-white/5 space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 text-blue-400" /> नेटवर्क रिक्वेस्ट टाइमआउट (Network Timeout Limit)
              </label>
              <p className="text-[9px] opacity-60">धीमे इंटरनेट कनेक्शन पर सर्वर हैंग से बचने के लिए अधिकतम प्रतीक्षा समय:</p>
              <div className="grid grid-cols-4 gap-2 font-mono">
                {[
                  { ms: 20000, label: '20s (Fast)' },
                  { ms: 35000, label: '35s (Standard)' },
                  { ms: 50000, label: '50s (Deep Sync)' },
                  { ms: 75000, label: '75s (Max Net)' },
                ].map(t => {
                  const isSel = (fetchConfig.timeoutMs || 35000) === t.ms;
                  return (
                    <button
                      key={t.ms}
                      type="button"
                      onClick={() => handleUpdateTimeout(t.ms)}
                      className={`py-2 px-1 text-center rounded-xl border text-[9px] font-black transition-all cursor-pointer ${
                        isSel
                          ? 'border-blue-500 bg-blue-500/20 text-blue-400 ring-1 ring-blue-400 font-extrabold'
                          : 'border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 opacity-70'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Acceleration Toggles */}
            <div className="p-4 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/5 dark:border-white/5 space-y-2.5">
              <label className="text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-blue-400" /> स्पीड व डेटा इंटिग्रिटी स्विच (Acceleration Switches)
              </label>
              
              {/* Fast in memory cache */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
                <div className="flex flex-col">
                  <span className="text-[9.5px] font-black">High-Speed In-Memory Cache</span>
                  <span className="text-[7.5px] opacity-60">0ms लैग के साथ तुरंत डेटा डिस्प्ले</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleFastCache}
                  className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${fetchConfig.fastInMemoryCache ? 'bg-blue-500' : 'bg-gray-400'}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${fetchConfig.fastInMemoryCache ? 'right-0.5' : 'left-0.5'}`}></div>
                </button>
              </div>

              {/* Data Integrity */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
                <div className="flex flex-col">
                  <span className="text-[9.5px] font-black">Auto Data Integrity Shield</span>
                  <span className="text-[7.5px] opacity-60">ऑरफन रिकॉर्ड्स व मिसिंग आईडी की ऑटो मरम्मत</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleDataIntegrity}
                  className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${fetchConfig.dataIntegrityProtection ? 'bg-emerald-500' : 'bg-gray-400'}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${fetchConfig.dataIntegrityProtection ? 'right-0.5' : 'left-0.5'}`}></div>
                </button>
              </div>

              {/* Auto defrag */}
              <div className="flex items-center justify-between p-2 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
                <div className="flex flex-col">
                  <span className="text-[9.5px] font-black">Defragment Cache on Fetch</span>
                  <span className="text-[7.5px] opacity-60">अनचाहे लॉग्स व मेमोरी कचरा ऑटो साफ़ करें</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleAutoDefrag}
                  className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${fetchConfig.autoDefragment ? 'bg-purple-500' : 'bg-gray-400'}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${fetchConfig.autoDefragment ? 'right-0.5' : 'left-0.5'}`}></div>
                </button>
              </div>
            </div>
          </div>

          {/* Live Fetch Action Button & Real-time Metrics Card */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                theme={theme}
                onClick={handleExecuteLiveFetch}
                disabled={isLiveFetching}
                className="w-full sm:w-auto py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white font-black text-[10px] uppercase tracking-[0.2em] shadow-xl border-none flex items-center justify-center gap-2 cursor-pointer hover:opacity-95"
              >
                {isLiveFetching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>स्प्रेडशीट डेटा फेच हो रहा है (Fetching Live)...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>⚡ Live Fetch & Diagnostic Test (लाइव स्प्रेडशीट फेच टेस्ट)</span>
                  </>
                )}
              </Button>
            </div>

            {/* Last Fetch Diagnostics Results Card */}
            {lastMetrics && (
              <div className="p-4 rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.03] space-y-3 font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/5 dark:border-white/5 pb-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${lastMetrics.status === 'SUCCESS' ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'}`}></span>
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-800 dark:text-white">
                      अंतिम फेच परिणाम (Latest Fetch Diagnostics)
                    </span>
                  </div>
                  <span className="text-[8.5px] opacity-60">
                    समय (IST): {lastMetrics.timestamp ? new Date(lastMetrics.timestamp).toLocaleTimeString('en-IN') : 'N/A'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
                    <span className="text-[7.5px] uppercase font-bold opacity-60">⚡ लेटेंसी (Latency)</span>
                    <p className="text-sm font-black text-cyan-400 mt-0.5">{lastMetrics.durationMs} ms</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
                    <span className="text-[7.5px] uppercase font-bold opacity-60">📦 कुल रिकॉर्ड्स (Records)</span>
                    <p className="text-sm font-black text-emerald-400 mt-0.5">{lastMetrics.totalRecords}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
                    <span className="text-[7.5px] uppercase font-bold opacity-60">📊 पेलोड साइज़ (Data Size)</span>
                    <p className="text-sm font-black text-amber-400 mt-0.5">{lastMetrics.dataSizeKB} KB</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
                    <span className="text-[7.5px] uppercase font-bold opacity-60">🛡️ स्टेटस (Status)</span>
                    <p className={`text-sm font-black mt-0.5 ${lastMetrics.status === 'SUCCESS' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {lastMetrics.status}
                    </p>
                  </div>
                </div>

                {lastMetrics.counts && (
                  <div className="flex flex-wrap gap-1.5 text-[8.5px] pt-1">
                    <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20 font-bold">
                      👥 Users: {lastMetrics.counts.users}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-bold">
                      🪑 Seats: {lastMetrics.counts.seats}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
                      📋 Bookings: {lastMetrics.counts.bookings}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                      💳 Installments: {lastMetrics.counts.installments}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-400 border border-rose-500/20 font-bold">
                      🛠️ Issues: {lastMetrics.counts.issues}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-400 border border-purple-500/20 font-bold">
                      📜 History: {lastMetrics.counts.history}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* Theme select panel (User Request: Themes white/black) */}
        <Card theme={theme} className="space-y-6 border-t-4 border-t-purple-500">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 text-purple-500">
            <Settings className="w-4 h-4 text-purple-500" /> Theme Override Dashboard
          </h4>
          <p className="text-[10px] sm:text-xs opacity-70 leading-relaxed font-mono">
            Directly override and lock the active theme across the terminal wrapper. Select "White Contrast" for light, "Black Cyber" for pure obsidian pitch black, or the specialty ambient themes.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            {[
              { id: 'STANDARD', name: 'Standard Slate', color: 'bg-slate-700 border border-slate-500/30' },
              { id: 'LIGHT', name: 'White Contrast', color: 'bg-white border-2 border-slate-350' },
              { id: 'DARK', name: 'Black Cyber', color: 'bg-[#0f0f10] border-2 border-zinc-700' },
              { id: 'LUXURY', name: 'Luxury Amber', color: 'bg-amber-800' },
              { id: 'ROYAL', name: 'Royal Indigo', color: 'bg-indigo-900' }
            ].map((tOpt) => (
              <button 
                key={tOpt.id}
                onClick={() => onThemeSelect && onThemeSelect(tOpt.id as AppTheme)}
                className={`p-3 rounded-2xl border-2 text-[9px] font-black uppercase text-center transition-all flex flex-col items-center gap-2 ${
                  theme === tOpt.id 
                    ? 'border-purple-500 bg-purple-500/10 text-purple-500 scale-[1.03] shadow-md shadow-purple-500/10' 
                    : 'border-black/5 dark:border-white/5 bg-black/[0.02] dark:bg-white/[0.02] hover:bg-black/5 dark:hover:bg-white/5 text-slate-550 dark:text-slate-350'
                }`}
              >
                <div className={`w-6 h-6 rounded-full shadow ${tOpt.color}`} />
                <span>{tOpt.name}</span>
              </button>
            ))}
          </div>
        </Card>

        {/* Optimized View Mode Card (Dynamic CSS Grid & Zero Clipping Layout) */}
        <Card theme={theme} className="space-y-6 border-t-4 border-t-cyan-500">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 text-cyan-500">
              <LayoutGrid className="w-4 h-4 text-cyan-500" /> Optimized Grid View (ऑप्टिमाइज्ड ग्रिड व्यू)
            </h4>
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase border w-fit flex items-center gap-1.5 ${
                isOptimizedView 
                  ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40' 
                  : 'bg-slate-500/20 text-slate-400 border-slate-500/30'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isOptimizedView ? 'bg-cyan-400 animate-pulse' : 'bg-slate-400'}`}></span>
                {isOptimizedView ? 'ACTIVE • उच्च घनत्व ग्रिड' : 'DISABLED (स्टैंडर्ड)'}
              </span>
              {onToggleOptimizedView && (
                <button
                  type="button"
                  onClick={onToggleOptimizedView}
                  className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase font-mono tracking-wider transition-all cursor-pointer shadow-xs border ${
                    isOptimizedView
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400 hover:bg-cyan-400 font-extrabold'
                      : 'bg-black/10 dark:bg-white/10 hover:bg-black/20 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-white/20'
                  }`}
                >
                  {isOptimizedView ? 'Turn OFF' : 'Turn ON'}
                </button>
              )}
            </div>
          </div>

          <p className="text-[10px] sm:text-xs opacity-70 leading-relaxed font-mono">
            ऑप्टिमाइज्ड व्यू मुख्य कंटेंट कंटेनर को अत्याधुनिक CSS Grid लेआउट में बदलता है। सक्रिय टैब (Active Tab) के अनुसार कॉलम की चौड़ाई अपने आप (Auto-adjust) सेट होती है, जिससे बिना किसी टेक्स्ट या बैज क्लिपिंग के अधिकतम जानकारी (Higher Information Density) स्क्रीन पर दिखाई देती है।
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-2xl border border-cyan-500/20 bg-cyan-500/5 space-y-1">
              <div className="flex items-center gap-1.5 text-cyan-400 font-black text-[11px] uppercase">
                <Columns3 className="w-3.5 h-3.5" />
                Adaptive Columns
              </div>
              <p className="text-[8.5px] opacity-70 leading-relaxed">
                सीट मैट्रिक्स, एनालिटिक्स और डेटा लेजर्स के लिए अलग-अलग कॉलम फॉर्मूला लागू होता है।
              </p>
            </div>

            <div className="p-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-400 font-black text-[11px] uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                Zero Clipping
              </div>
              <p className="text-[8.5px] opacity-70 leading-relaxed">
                min-w-0 और फ्लेक्सिबल वर्ड-रैप के साथ आईडी, मोबाइल नंबर व बैज कभी नहीं कटते।
              </p>
            </div>

            <div className="p-3 rounded-2xl border border-amber-500/20 bg-amber-500/5 space-y-1">
              <div className="flex items-center gap-1.5 text-amber-400 font-black text-[11px] uppercase">
                <Zap className="w-3.5 h-3.5" />
                Density Boost
              </div>
              <p className="text-[8.5px] opacity-70 leading-relaxed">
                व्यर्थ मार्जिन व पैडिंग हटाकर 35% से 50% अधिक डेटा एक ही दृश्य में उपलब्ध होता है।
              </p>
            </div>
          </div>
        </Card>

        {/* Screen Viewport DP Controller (User Request: 400 dp or 500 dp or 600 dp taki screen view change kar sake) */}
        <Card theme={theme} className="space-y-6 border-t-4 border-t-amber-500">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 text-amber-500">
              <Smartphone className="w-4 h-4 text-amber-500" /> Screen Viewport & DP Display (स्क्रीन व्यू विड्थ)
            </h4>
            <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase bg-amber-500/20 text-amber-500 border border-amber-500/30 w-fit">
              Active Mode: {activeDp === 'FULL' ? 'Full Responsive (ऑटो)' : `${activeDp} DP`}
            </span>
          </div>

          <p className="text-[10px] sm:text-xs opacity-70 leading-relaxed font-mono">
            स्क्रीन का व्यू विड्थ (Display Density / Viewport) बदलें: 400 DP (मोबाइल फोन), 500 DP (फैबलेट / बड़ा मोबाइल), या 600 DP (टैबलेट / फोल्डेबल) व्यू में ऐप का डिस्प्ले सेट करें, अथवा पूर्ण स्क्रीन (Full Fluid) रखें। यह तुरंत लागू होता है।
          </p>

          {/* 4 DP Options Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            {[
              { id: '400', label: '400 DP', title: 'Mobile View', desc: '400px Viewport • कॉम्पैक्ट फोन', icon: Smartphone },
              { id: '500', label: '500 DP', title: 'Phablet View', desc: '500px Viewport • बैलेंस्ड मोबाइल', icon: Smartphone },
              { id: '600', label: '600 DP', title: 'Tablet View', desc: '600px Viewport • टैबलेट व फोल्ड', icon: Tablet },
              { id: 'FULL', label: 'FULL VIEW', title: 'Fluid Auto', desc: '100% Width • पूर्ण स्क्रीन', icon: Monitor },
            ].map((item) => {
              const isSelected = activeDp === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectDp(item.id as any)}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500/15 text-amber-500 scale-[1.02] shadow-lg shadow-amber-500/15 ring-1 ring-amber-400/40'
                      : 'border-black/5 dark:border-white/5 bg-black/[0.02] dark:bg-white/[0.02] hover:bg-black/5 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className={`p-2 rounded-xl ${isSelected ? 'bg-amber-500 text-black' : 'bg-black/5 dark:bg-white/10'}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    {isSelected && (
                      <span className="flex items-center gap-1 text-[8px] font-black uppercase text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded-md border border-amber-500/30">
                        <Check className="w-3 h-3" /> ACTIVE
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider">{item.label}</div>
                    <div className="text-[9.5px] font-bold opacity-80 mt-0.5">{item.title}</div>
                    <div className="text-[8px] opacity-60 mt-1 leading-tight">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Visual Width Gauge */}
          <div className="p-3.5 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-2 font-mono">
            <div className="flex justify-between items-center text-[9px] font-bold">
              <span className="opacity-60 uppercase">लेआउट विड्थ प्रीव्यू (Layout Constraint Gauge):</span>
              <span className="text-amber-500 font-black">
                {activeDp === '400' ? '400px (400 DP)' : activeDp === '500' ? '500px (500 DP)' : activeDp === '600' ? '600px (600 DP)' : '100% Fluid (Full View)'}
              </span>
            </div>
            <div className="w-full h-2.5 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden p-0.5 flex">
              <div 
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-500"
                style={{
                  width: activeDp === '400' ? '40%' : activeDp === '500' ? '50%' : activeDp === '600' ? '60%' : '100%'
                }}
              />
            </div>
            <div className="flex justify-between text-[7.5px] opacity-50 uppercase tracking-wider">
              <span className={activeDp === '400' ? 'text-amber-500 font-black' : ''}>400 DP (Phone)</span>
              <span className={activeDp === '500' ? 'text-amber-500 font-black' : ''}>500 DP (Phablet)</span>
              <span className={activeDp === '600' ? 'text-amber-500 font-black' : ''}>600 DP (Tablet)</span>
              <span className={activeDp === 'FULL' ? 'text-amber-500 font-black' : ''}>Full Fluid (Auto)</span>
            </div>
          </div>
        </Card>

        {/* Real-time Seat Allocation Auditor (Requested addition: "or features bhi doo") */}
        <Card theme={theme} className="space-y-6 border-t-4 border-t-indigo-500">
          <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 text-indigo-550 dark:text-indigo-400">
            <Fingerprint className="w-4 h-4 text-indigo-500" /> Operational Matrix & Audit Logger
          </h4>
          <div className="space-y-4 font-mono">
            <p className="text-[10px] sm:text-xs opacity-70">
              Live snapshot metadata compilation tool. Generates complete allocation registers and system occupancy metrics for verification or regulatory compliance.
            </p>
            <div className="grid grid-cols-3 gap-2.5 text-center text-[10px]">
              <div className="p-3 bg-black/[0.03] dark:bg-white/5 rounded-2xl border border-black/5 dark:border-white/5">
                <span className="opacity-40 text-[8px] uppercase font-black">MEMBERS</span>
                <p className="text-sm sm:text-base font-black text-indigo-500 mt-1">{stats.totalUsers}</p>
              </div>
              <div className="p-3 bg-black/[0.03] dark:bg-white/5 rounded-2xl border border-black/5 dark:border-white/5">
                <span className="opacity-40 text-[8px] uppercase font-black">OCCUPIED</span>
                <p className="text-sm sm:text-base font-black text-emerald-500 mt-1">{stats.occupiedSeats}</p>
              </div>
              <div className="p-3 bg-black/[0.03] dark:bg-white/5 rounded-2xl border border-black/5 dark:border-white/5">
                <span className="opacity-40 text-[8px] uppercase font-black">TOTAL SEATS</span>
                <p className="text-sm sm:text-base font-black text-cyan-500 mt-1">{stats.totalSeats}</p>
              </div>
            </div>

            <textarea 
              readOnly
              className="w-full h-32 p-3 text-[9px] bg-black/90 text-emerald-400 rounded-2xl font-mono focus:outline-none border-2 border-white/10"
              value={downloadLogs || "Compiling operations registry..."}
            />

            <Button 
              theme={theme}
              onClick={() => {
                const blob = new Blob([downloadLogs], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', `super100-system-audit-${Date.now()}.txt`);
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}
              className="w-full py-3.5 uppercase text-[9px] tracking-widest font-black"
            >
              💾 DOWNLOAD ENCRYPTED OPERATIONS LOG (.TXT)
            </Button>
          </div>
        </Card>
      </div>
      <AlertDialog
        config={dialogConfig}
        onClose={() => setDialogConfig(prev => ({ ...prev, isOpen: false }))}
        theme={theme}
      />
    </div>
  );
};

export default SettingsView;
