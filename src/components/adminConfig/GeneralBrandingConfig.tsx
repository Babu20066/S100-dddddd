import React from 'react';
import { Globe, SmartphoneIcon, Share2, Code, Info } from 'lucide-react';
import { AppSettings } from '../../../types';

interface GeneralBrandingConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
}

export const GeneralBrandingConfig: React.FC<GeneralBrandingConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass
}) => {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h4 className={`text-base sm:text-lg font-black uppercase tracking-tight ${colors.heading}`}>
              General & Brand Identity
            </h4>
            <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
              App Names, Taglines, Social Links & Hotline
            </p>
          </div>
        </div>
        <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${colors.badge}`}>
          Identity Hub
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* App Display Name */}
        <div className="space-y-1.5">
          <label className={labelClass}>Application Display Name</label>
          <input 
            type="text" 
            disabled={!isEditing} 
            className={`w-full px-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
            value={settings.app_name || ''} 
            onChange={e => setSettings({ ...settings, app_name: e.target.value })}
            placeholder="e.g. Super 100 Library Automation"
          />
        </div>

        {/* Currency Symbol */}
        <div className="space-y-1.5">
          <label className={labelClass}>Currency Display Symbol</label>
          <select
            disabled={!isEditing}
            className={`w-full px-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
            value={settings.currency_symbol || '₹'}
            onChange={e => setSettings({ ...settings, currency_symbol: e.target.value })}
          >
            <option value="₹">₹ (INR - Indian Rupee)</option>
            <option value="$">$ (USD - US Dollar)</option>
            <option value="€">€ (EUR - Euro)</option>
            <option value="£">£ (GBP - British Pound)</option>
            <option value="AED">AED (United Arab Emirates Dirham)</option>
          </select>
        </div>

        {/* Front Page Tagline */}
        <div className="space-y-1.5 md:col-span-2">
          <label className={labelClass}>Front Page Tagline & Motto (frontpgeds)</label>
          <textarea 
            disabled={!isEditing} 
            rows={2}
            className={`w-full px-4 py-2.5 rounded-xl font-semibold text-xs leading-relaxed outline-none transition-all resize-none ${colors.inputBg(!isEditing)}`}
            value={settings.frontpgeds || ''} 
            onChange={e => setSettings({ ...settings, frontpgeds: e.target.value })} 
            placeholder="e.g. Architecting Tomorrow's Success with Smart Seat Allocation & Focus Atmosphere."
          />
        </div>

        {/* Master Contact Phone */}
        <div className="space-y-1.5">
          <label className={labelClass}>Master Owner Contact Phone</label>
          <div className="relative">
            <SmartphoneIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              disabled={!isEditing} 
              type="text" 
              className={`w-full pl-10 pr-4 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
              value={settings.owner_contact_phone || ''} 
              onChange={e => setSettings({ ...settings, owner_contact_phone: e.target.value })} 
              placeholder="e.g. 9752228593"
            />
          </div>
        </div>

        {/* Share App Link */}
        <div className="space-y-1.5">
          <label className={labelClass}>Share Link (Web / Portal URL)</label>
          <div className="relative">
            <Share2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              disabled={!isEditing} 
              type="text" 
              className={`w-full pl-10 pr-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
              value={settings.Sharelink || ''} 
              onChange={e => setSettings({ ...settings, Sharelink: e.target.value })} 
              placeholder="https://..."
            />
          </div>
        </div>

        {/* Studio Link */}
        <div className="space-y-1.5">
          <label className={labelClass}>Circuit Developer Studio Link</label>
          <div className="relative">
            <Code className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              disabled={!isEditing} 
              type="text" 
              className={`w-full pl-10 pr-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
              value={settings.CircuitStodiolink || ''} 
              onChange={e => setSettings({ ...settings, CircuitStodiolink: e.target.value })} 
              placeholder="https://script.google.com/macros/s/AKfycbwb9wgd4WXAlkI6nzSfj9YqGZLvcSLtdH3K_7lU8N86Saw5J8nxQFG6j6h8pBOOgGjx/exec"
            />
          </div>
        </div>

        {/* System Version */}
        <div className="space-y-1.5">
          <label className={labelClass}>System Version Tag</label>
          <input 
            disabled={!isEditing} 
            type="text" 
            className={`w-full px-4 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
            value={settings.system_version || 'v4.8.0'} 
            onChange={e => setSettings({ ...settings, system_version: e.target.value })} 
          />
        </div>

        {/* Screen Viewport DP Setting */}
        <div className="space-y-1.5">
          <label className={labelClass}>Default Screen Viewport DP (स्क्रीन व्यू विड्थ)</label>
          <select
            disabled={!isEditing}
            className={`w-full px-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
            value={settings.screenViewDp || 'FULL'}
            onChange={e => {
              const val = e.target.value as any;
              setSettings({ ...settings, screenViewDp: val });
              try {
                localStorage.setItem('s100_screen_dp_width', val);
              } catch {}
            }}
          >
            <option value="FULL">Full Responsive (100% Fluid Auto - पूरा स्क्रीन)</option>
            <option value="400">400 DP (Mobile Compact - 400px विड्थ)</option>
            <option value="500">500 DP (Phablet / Medium - 500px विड्थ)</option>
            <option value="600">600 DP (Tablet / Wide - 600px विड्थ)</option>
          </select>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-start gap-3">
        <Info className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
          Branding changes reflect instantly across Student Receipt downloads, Identity Cards, Web Portals, and WhatsApp notification footers.
        </p>
      </div>
    </div>
  );
};
