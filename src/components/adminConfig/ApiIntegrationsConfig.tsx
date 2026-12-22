import React, { useState } from 'react';
import { Key, Eye, EyeOff, Sparkles, Image as ImageIcon, ExternalLink, ShieldCheck, Check, Copy } from 'lucide-react';
import { AppSettings } from '../../../types';

interface ApiIntegrationsConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
}

export const ApiIntegrationsConfig: React.FC<ApiIntegrationsConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass
}) => {
  const [showKeys, setShowKeys] = useState<{ [key: string]: boolean }>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const toggleKey = (key: string) => {
    setShowKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const gov = settings.gov || {
    loginjoinpagelock: false,
    adminRegistryGuardpagelock: false,
    adminManualSeatpagelock: false,
    messangerpagelock: false,
    registrypagelock: false,
    extensionRequestPageLock: false,
    membershipEditPageLock: false,
    flexlock: false,
    smartDataDefragmentation: true,
    Apikeyone: '',
    Apikeysecond: '',
    ApikeyThird: '',
    AutomaticExpirymembers: true,
    bannerimg: ''
  };

  return (
    <div className="space-y-8">
      {/* SECTION 1: AI & API KEYS */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                AI Engine & Cloud API Gateways
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Gemini Intelligence & Multi-Sheet Sync Credentials
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            Encrypted Vault
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Gemini AI Key */}
          <div className="space-y-1.5 md:col-span-2">
            <label className={labelClass}>Gemini AI Intelligence Key (onlinekeygem)</label>
            <div className="relative">
              <Sparkles className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-500" />
              <input 
                type={showKeys['gemini'] ? 'text' : 'password'}
                disabled={!isEditing} 
                className={`w-full pl-10 pr-20 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                value={settings.onlinekeygem || ''} 
                onChange={e => setSettings({ ...settings, onlinekeygem: e.target.value })} 
                placeholder="AIzaSy..."
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => toggleKey('gemini')}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  {showKeys['gemini'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                {settings.onlinekeygem && (
                  <button
                    type="button"
                    onClick={() => handleCopy(settings.onlinekeygem, 'gemini')}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    {copiedKey === 'gemini' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sheet API Key 1 */}
          <div className="space-y-1.5">
            <label className={labelClass}>Cloud Gateway Key #1 (Apikeyone)</label>
            <div className="relative">
              <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type={showKeys['key1'] ? 'text' : 'password'}
                disabled={!isEditing} 
                className={`w-full pl-10 pr-12 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                value={gov.Apikeyone || ''} 
                onChange={e => setSettings({ ...settings, gov: { ...gov, Apikeyone: e.target.value } })} 
                placeholder="Primary Sync Key"
              />
              <button
                type="button"
                onClick={() => toggleKey('key1')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showKeys['key1'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Sheet API Key 2 */}
          <div className="space-y-1.5">
            <label className={labelClass}>Cloud Gateway Key #2 (Apikeysecond)</label>
            <div className="relative">
              <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type={showKeys['key2'] ? 'text' : 'password'}
                disabled={!isEditing} 
                className={`w-full pl-10 pr-12 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                value={gov.Apikeysecond || ''} 
                onChange={e => setSettings({ ...settings, gov: { ...gov, Apikeysecond: e.target.value } })} 
                placeholder="Secondary Mirror Key"
              />
              <button
                type="button"
                onClick={() => toggleKey('key2')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showKeys['key2'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Sheet API Key 3 */}
          <div className="space-y-1.5">
            <label className={labelClass}>Cloud Gateway Key #3 (ApikeyThird)</label>
            <div className="relative">
              <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type={showKeys['key3'] ? 'text' : 'password'}
                disabled={!isEditing} 
                className={`w-full pl-10 pr-12 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                value={gov.ApikeyThird || ''} 
                onChange={e => setSettings({ ...settings, gov: { ...gov, ApikeyThird: e.target.value } })} 
                placeholder="Disaster Recovery Key"
              />
              <button
                type="button"
                onClick={() => toggleKey('key3')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showKeys['key3'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: HERO BANNER ASSET */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Hero Visual Banner Asset
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Portal Welcome Background & Mobile Header
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            Visual Asset
          </span>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className={labelClass}>Hero Banner Image URL (bannerimg)</label>
            <input 
              type="text" 
              disabled={!isEditing} 
              className={`w-full px-4 py-2.5 rounded-xl font-medium text-xs outline-none transition-all ${colors.inputBg(!isEditing)}`}
              value={gov.bannerimg || ''} 
              onChange={e => setSettings({ ...settings, gov: { ...gov, bannerimg: e.target.value } })} 
              placeholder="https://images.unsplash.com/..."
            />
          </div>

          {/* Live Banner Preview */}
          {gov.bannerimg && (
            <div className="relative rounded-2xl overflow-hidden border-2 border-slate-200 dark:border-slate-800 h-36 bg-slate-950 flex items-center justify-center">
              <img 
                src={gov.bannerimg} 
                alt="Banner Preview" 
                className="w-full h-full object-cover opacity-80"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-4">
                <div>
                  <span className="text-[10px] font-bold uppercase text-white/70">Live Header Preview</span>
                  <p className="text-sm font-black text-white">{settings.app_name || 'Library System'}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
