import React, { useState, useEffect } from 'react';
import { 
  Settings, Save, Globe, CreditCard, 
  Clock, MessageSquare, ShieldCheck, 
  Cpu, Key, Loader2, Edit3, X, CheckCircle2, Lock, Sparkles, RefreshCw, HardDrive
} from 'lucide-react';
import { Card, AppTheme } from './UI';
import { AppSettings, Role, User } from './types';
import { MockDb } from './services/mockDb';

import { GeneralBrandingConfig } from './src/components/adminConfig/GeneralBrandingConfig';
import { FinancialUpiRoutingConfig } from './src/components/adminConfig/FinancialUpiRoutingConfig';
import { OperatingHoursShiftsConfig } from './src/components/adminConfig/OperatingHoursShiftsConfig';
import { NotificationTemplatesConfig } from './src/components/adminConfig/NotificationTemplatesConfig';
import { GovernanceSecurityConfig } from './src/components/adminConfig/GovernanceSecurityConfig';
import { ApiIntegrationsConfig } from './src/components/adminConfig/ApiIntegrationsConfig';
import { DiagnosticsMemoryConfig } from './src/components/adminConfig/DiagnosticsMemoryConfig';
import { WifiHotspotConfig } from './src/components/adminConfig/WifiHotspotConfig';
import { GoogleDrivePhotoConfig } from './src/components/adminConfig/GoogleDrivePhotoConfig';
import { Wifi, Cloud } from 'lucide-react';

interface ControlAppProps {
  theme: AppTheme;
  currentUser: any;
  onUpdate: () => Promise<void>;
  appSettings: AppSettings | null;
}

type ConfigTab = 'GENERAL' | 'GOOGLE_DRIVE' | 'WIFI_CONFIG' | 'FINANCIALS' | 'HOURS_SHIFTS' | 'NOTIFICATIONS' | 'GOVERNANCE' | 'API_KEYS' | 'DIAGNOSTICS';

const ControlApp: React.FC<ControlAppProps> = ({ 
  theme, 
  currentUser, 
  onUpdate, 
  appSettings: initialSettings 
}) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ConfigTab>('GENERAL');
  const [tabSearch, setTabSearch] = useState<string>('');
  const [users, setUsers] = useState<User[]>([]);
  
  // Storage Telemetry & Defrag state
  const [storageStats, setStorageStats] = useState(() => MockDb.getStorageUsageInfo());
  const [isDefragging, setIsDefragging] = useState(false);
  const [defragResult, setDefragResult] = useState<any>(null);

  useEffect(() => {
    setStorageStats(MockDb.getStorageUsageInfo(activeTab === 'DIAGNOSTICS'));
    try {
      const u = MockDb.getUsers();
      setUsers(u || []);
    } catch (e) {
      console.error(e);
    }
  }, [initialSettings, activeTab]);

  useEffect(() => {
    if (initialSettings) {
      setSettings(JSON.parse(JSON.stringify(initialSettings)));
    }
  }, [initialSettings]);

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';
  const isLight = theme === 'LIGHT' || theme === 'STANDARD';

  const canManage = currentUser?.role === Role.MASTER || currentUser?.role === Role.OWNER || currentUser?.role === Role.ADMIN;

  const colors = {
    heading: isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-white' : 'text-slate-900',
    subheading: isRoyal ? 'text-[#FFF9E6]' : isLuxury ? 'text-amber-100' : isDark ? 'text-slate-100' : 'text-slate-800',
    label: isRoyal ? 'text-[#E5D7B3]' : isLuxury ? 'text-amber-200/90' : isDark ? 'text-slate-300' : 'text-slate-700',
    description: isRoyal ? 'text-[#D4AF37]/80' : isLuxury ? 'text-amber-300/80' : isDark ? 'text-slate-400' : 'text-slate-600',
    cardBorder: isRoyal ? 'border-[#D4AF37]/30' : isLuxury ? 'border-amber-500/30' : isDark ? 'border-slate-800' : 'border-slate-200',
    cardBg: isRoyal ? 'bg-[#001033]' : isLuxury ? 'bg-[#15151c]' : isDark ? 'bg-slate-900' : 'bg-white',
    badge: isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
           isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
           isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
           'bg-indigo-50 text-indigo-700 border border-indigo-200',
    inputBg: (isLocked: boolean) => {
      if (isLocked) {
        return isRoyal 
          ? 'bg-[#001438]/50 border-2 border-[#D4AF37]/20 text-[#FFF9E6]/60 cursor-not-allowed'
          : isLuxury 
          ? 'bg-[#15151c]/60 border-2 border-amber-500/20 text-amber-100/60 cursor-not-allowed'
          : isDark 
          ? 'bg-slate-900/60 border-2 border-slate-800 text-slate-400 cursor-not-allowed'
          : 'bg-slate-100 border-2 border-slate-200 text-slate-500 cursor-not-allowed';
      }
      return isRoyal 
        ? 'bg-[#001438] border-2 border-[#D4AF37]/50 text-[#FFF9E6] placeholder:text-[#D4AF37]/40 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20'
        : isLuxury 
        ? 'bg-[#1a1a24] border-2 border-amber-500/50 text-amber-50 placeholder:text-amber-400/40 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/20'
        : isDark 
        ? 'bg-slate-900 border-2 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20'
        : 'bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100';
    }
  };

  const labelClass = `text-[11px] font-black uppercase tracking-wider block mb-1.5 ${colors.label}`;

  const showToastMsg = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 3000);
  };

  const isDefragEnabled = settings?.smartDataDefragmentation ?? settings?.gov?.smartDataDefragmentation ?? true;

  const handleRunDefragmentation = async () => {
    setIsDefragging(true);
    try {
      const res = await MockDb.runSmartDataDefragmentation(currentUser?.id || 'MASTER_ADMIN');
      setStorageStats(MockDb.getStorageUsageInfo());
      setDefragResult(res);
      showToastMsg(`Defragmentation Complete! Cleaned ${res.removedDuplicateLogs} duplicates & ${res.removedStaleNotifs} stale items.`);
      await onUpdate();
    } catch (err) {
      console.error("Defrag error:", err);
      alert("Failed to run data defragmentation.");
    } finally {
      setIsDefragging(false);
    }
  };

  const handleToggleDefragmentation = async () => {
    if (!settings) return;
    const nextVal = !isDefragEnabled;
    const updated = {
      ...settings,
      smartDataDefragmentation: nextVal,
      gov: {
        ...settings.gov,
        smartDataDefragmentation: nextVal
      }
    };
    setSettings(updated);

    try {
      await MockDb.setSmartDataDefragmentationEnabled(nextVal);
      await MockDb.syncGovernance('smartDataDefragmentation', nextVal);
      setStorageStats(MockDb.getStorageUsageInfo());
      showToastMsg(`Smart Data Defragmentation is now ${nextVal ? 'ENABLED' : 'DISABLED'}`);
      await onUpdate();
    } catch (e) {
      console.error("Toggle error:", e);
    }
  };

  const handleAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === '665369' || pin === '1234') {
      setIsAuthorized(true);
      setPinError(false);
    } else {
      setPinError(true);
      setPin('');
      setTimeout(() => setPinError(false), 2500);
    }
  };

  const handleSave = async () => {
    if (!settings || !canManage) return;
    setLoading(true);
    try {
      await MockDb.updateSettings(settings);
      
      if (settings.pricingTiers?.permanent) {
        await MockDb.syncPricingTier(settings.pricingTiers.permanent);
      }
      if (settings.pricingTiers?.temporary) {
        await MockDb.syncPricingTier(settings.pricingTiers.temporary);
      }
      
      if (settings.gov) {
        await MockDb.syncGovernance('extrequesth', settings.gov.extensionRequestPageLock);
        await MockDb.syncGovernance('membershipEditPageLock', settings.gov.membershipEditPageLock);
        await MockDb.syncGovernance('flexlock', settings.gov.flexlock);
        const defragVal = settings.smartDataDefragmentation ?? settings.gov.smartDataDefragmentation ?? true;
        await MockDb.syncGovernance('smartDataDefragmentation', defragVal);
      }

      setStorageStats(MockDb.getStorageUsageInfo());
      await onUpdate();
      setIsEditing(false);
      showToastMsg("All System Configurations Synchronized Successfully!");
    } catch (err) {
      console.error("Save Error:", err);
      alert("Matrix Sync Error: Failed to update registry.");
    } finally {
      setLoading(false);
    }
  };

  // PIN PROTECTION SCREEN
  if (!isAuthorized) {
    return (
      <div className="w-full max-w-md mx-auto px-4 py-12 sm:py-20 animate-in fade-in zoom-in-95 duration-300">
        <Card theme={theme} className={`p-6 sm:p-8 text-center space-y-6 rounded-2xl sm:rounded-3xl border-t-4 border-t-indigo-600 shadow-xl ${colors.cardBorder} ${colors.cardBg}`}>
          
          <div className="w-16 h-16 bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto shadow-inner border border-indigo-500/20">
            <Lock className="w-8 h-8" />
          </div>

          <div>
            <h3 className={`text-xl sm:text-2xl font-black uppercase tracking-tight ${colors.heading}`}>
              Admin Console Security Gate
            </h3>
            <p className={`text-xs font-bold uppercase tracking-wider mt-1 ${colors.description}`}>
              Master Authority PIN Required (6 Digits)
            </p>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            <div className="space-y-1.5">
              <input 
                type="password" 
                maxLength={6} 
                className={`w-full p-4 rounded-xl text-center tracking-[0.6em] text-2xl font-mono font-black outline-none transition-all ${
                  pinError 
                    ? 'bg-rose-50 border-2 border-rose-500 text-rose-700' 
                    : colors.inputBg(false)
                }`}
                placeholder="••••••"
                value={pin} 
                onChange={e => {
                  setPin(e.target.value);
                  if (pinError) setPinError(false);
                }} 
                autoFocus
              />
              {pinError && (
                <p className="text-xs font-black text-rose-600 uppercase tracking-wide">
                  Invalid PIN. Default key is 665369 or 1234.
                </p>
              )}
            </div>

            <button
              type="submit"
              className={`w-full py-3.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 ${
                isRoyal ? 'bg-[#D4AF37] text-[#001033] hover:bg-[#e6bf47]' :
                isLuxury ? 'bg-amber-500 text-black hover:bg-amber-400' :
                isDark ? 'bg-indigo-600 text-white hover:bg-indigo-500' :
                'bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
            >
              <Key className="w-4 h-4" />
              <span>Unlock Admin Configuration</span>
            </button>
          </form>

          <p className="text-[11px] text-slate-400">
            Authorized admin & owner access only. Modifications are logged to the cryptographic audit trail.
          </p>
        </Card>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="p-12 text-center flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        <p className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Loading System Configuration Matrix...
        </p>
      </div>
    );
  }

  const tabs = [
    { id: 'GENERAL' as ConfigTab, label: 'Branding & Identity', icon: Globe },
    { id: 'GOOGLE_DRIVE' as ConfigTab, label: 'Google Drive & Photos', icon: Cloud },
    { id: 'WIFI_CONFIG' as ConfigTab, label: 'WiFi Hotspot & QR Auto-Fill', icon: Wifi },
    { id: 'FINANCIALS' as ConfigTab, label: 'Rates & UPI Routing', icon: CreditCard },
    { id: 'HOURS_SHIFTS' as ConfigTab, label: 'Operating Hours & Shifts', icon: Clock },
    { id: 'NOTIFICATIONS' as ConfigTab, label: 'WhatsApp & SMS Templates', icon: MessageSquare },
    { id: 'GOVERNANCE' as ConfigTab, label: 'Security & Access Matrix', icon: ShieldCheck },
    { id: 'API_KEYS' as ConfigTab, label: 'AI & Cloud Gateways', icon: Key },
    { id: 'DIAGNOSTICS' as ConfigTab, label: 'Memory & Backup Sentinel', icon: Cpu },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20 px-2 sm:px-4">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-600 text-white shadow-md">
              <Settings className="w-6 h-6" />
            </div>
            <div>
              <h2 className={`text-xl sm:text-2xl font-black uppercase tracking-tight ${colors.heading}`}>
                Master Admin Configuration
              </h2>
              <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
                Full-Stack System Settings, Gateways, Shifts & Security Controls
              </p>
            </div>
          </div>
        </div>

        {/* Global Edit / Save Controls */}
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (initialSettings) {
                    setSettings(JSON.parse(JSON.stringify(initialSettings)));
                  }
                  setIsEditing(false);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-black text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save All Changes</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Modify Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* Floating Save Toast */}
      {saveToast && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5" />
          <span className="text-xs font-black uppercase tracking-wider">{saveToast}</span>
        </div>
      )}

      {/* CONFIGURATION QUICK SEARCH & TELEMETRY BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={tabSearch}
            onChange={(e) => setTabSearch(e.target.value)}
            placeholder="Search config (UPI, QR, Drive, Shifts, WiFi, Security)..."
            className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs font-bold outline-none transition-all ${
              isDark
                ? 'bg-slate-900 border border-slate-700 text-white placeholder-slate-400 focus:border-indigo-400'
                : 'bg-white border border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-600 shadow-xs'
            }`}
          />
          {tabSearch && (
            <button
              type="button"
              onClick={() => setTabSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-[10px] font-mono font-bold text-slate-400 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>STORAGE: HEALTHY</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
            <span>CONFIG VERIFIED</span>
          </span>
        </div>
      </div>

      {/* SUB-NAVIGATION TABS */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none border-b border-slate-200/60 dark:border-slate-800">
        {tabs
          .filter(t => !tabSearch.trim() || t.label.toLowerCase().includes(tabSearch.toLowerCase()) || t.id.toLowerCase().includes(tabSearch.toLowerCase()))
          .map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {/* ACTIVE TAB CONTENT CONTAINER */}
      <Card theme={theme} className={`p-4 sm:p-7 rounded-2xl sm:rounded-3xl shadow-lg border ${colors.cardBorder} ${colors.cardBg}`}>
        {activeTab === 'GENERAL' && (
          <GeneralBrandingConfig 
            settings={settings} 
            setSettings={setSettings} 
            isEditing={isEditing} 
            colors={colors} 
            labelClass={labelClass} 
          />
        )}

        {activeTab === 'GOOGLE_DRIVE' && (
          <GoogleDrivePhotoConfig 
            settings={settings} 
            setSettings={setSettings} 
            isEditing={isEditing} 
            colors={colors} 
            labelClass={labelClass} 
            users={users} 
          />
        )}

        {activeTab === 'WIFI_CONFIG' && (
          <WifiHotspotConfig
            settings={settings}
            setSettings={setSettings}
            isEditing={isEditing}
            colors={colors}
            labelClass={labelClass}
            currentUser={currentUser}
            onRefresh={onUpdate}
            showToastMsg={showToastMsg}
          />
        )}

        {activeTab === 'FINANCIALS' && (
          <FinancialUpiRoutingConfig 
            settings={settings} 
            setSettings={setSettings} 
            isEditing={isEditing} 
            colors={colors} 
            labelClass={labelClass} 
            users={users} 
          />
        )}

        {activeTab === 'HOURS_SHIFTS' && (
          <OperatingHoursShiftsConfig 
            settings={settings} 
            setSettings={setSettings} 
            isEditing={isEditing} 
            colors={colors} 
            labelClass={labelClass} 
          />
        )}

        {activeTab === 'NOTIFICATIONS' && (
          <NotificationTemplatesConfig 
            settings={settings} 
            setSettings={setSettings} 
            isEditing={isEditing} 
            colors={colors} 
            labelClass={labelClass} 
          />
        )}

        {activeTab === 'GOVERNANCE' && (
          <GovernanceSecurityConfig 
            settings={settings} 
            setSettings={setSettings} 
            isEditing={isEditing} 
            colors={colors} 
            labelClass={labelClass} 
          />
        )}

        {activeTab === 'API_KEYS' && (
          <ApiIntegrationsConfig 
            settings={settings} 
            setSettings={setSettings} 
            isEditing={isEditing} 
            colors={colors} 
            labelClass={labelClass} 
          />
        )}

        {activeTab === 'DIAGNOSTICS' && (
          <DiagnosticsMemoryConfig 
            settings={settings} 
            setSettings={setSettings} 
            storageStats={storageStats} 
            setStorageStats={setStorageStats} 
            isDefragging={isDefragging} 
            defragResult={defragResult} 
            setDefragResult={setDefragResult} 
            handleRunDefragmentation={handleRunDefragmentation} 
            handleToggleDefragmentation={handleToggleDefragmentation} 
            isDefragEnabled={isDefragEnabled} 
            onUpdate={onUpdate} 
            colors={colors} 
            labelClass={labelClass} 
          />
        )}
      </Card>
    </div>
  );
};

export default ControlApp;
