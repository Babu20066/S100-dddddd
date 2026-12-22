import React, { useState } from 'react';
import { 
  CreditCard, IndianRupee, Banknote, Sparkles, 
  QrCode, Copy, Check, ExternalLink, ShieldCheck, 
  Users, Layers 
} from 'lucide-react';
import { AppSettings, User, Role } from '../../../types';
import OfflineQrImg from '../OfflineQrImg';

interface FinancialUpiRoutingConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
  users?: User[];
}

export const FinancialUpiRoutingConfig: React.FC<FinancialUpiRoutingConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass,
  users = []
}) => {
  const [copiedUpi, setCopiedUpi] = useState<string | null>(null);
  const [previewQrUpi, setPreviewQrUpi] = useState<{ name: string; upi: string } | null>(null);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedUpi(text);
    setTimeout(() => setCopiedUpi(null), 2000);
  };

  const adminUsers = users.filter(u => u.role === Role.ADMIN || u.role === Role.OWNER || u.role === Role.MASTER);

  return (
    <div className="space-y-8">
      {/* SECTION 1: GLOBAL BASE RATES & UPI */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <Banknote className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Core Rates & Primary Payee UPI
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Master Settlement Gateway & Base Pricing
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            Primary Gateway
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Owner Primary UPI */}
          <div className="sm:col-span-2 lg:col-span-1 space-y-1.5">
            <label className={labelClass}>Master Owner UPI ID (Global Fallback)</label>
            <div className="relative flex items-center">
              <CreditCard className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500" />
              <input 
                type="text" 
                disabled={!isEditing} 
                className={`w-full pl-10 pr-20 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                value={settings.owner_upi_id || ''} 
                onChange={e => setSettings({ ...settings, owner_upi_id: e.target.value })} 
                placeholder="example@upi"
              />
              {settings.owner_upi_id && (
                <div className="absolute right-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(settings.owner_upi_id)}
                    title="Copy UPI ID"
                    className="p-1.5 rounded-lg bg-slate-200/60 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition-colors"
                  >
                    {copiedUpi === settings.owner_upi_id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewQrUpi({ name: settings.app_name || 'Primary Payee', upi: settings.owner_upi_id })}
                    title="Preview QR Code"
                    className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Permanent Base Rate */}
          <div className="space-y-1.5">
            <label className={labelClass}>Permanent Base Rate (Monthly ₹)</label>
            <div className="relative">
              <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
              <input 
                type="number" 
                disabled={!isEditing} 
                className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                value={settings.permanentpricep || 0} 
                onChange={e => setSettings({ ...settings, permanentpricep: parseInt(e.target.value) || 0 })} 
              />
            </div>
          </div>

          {/* Temporary Base Rate */}
          <div className="space-y-1.5">
            <label className={labelClass}>Temporary Base Rate (Short Term ₹)</label>
            <div className="relative">
              <IndianRupee className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-600" />
              <input 
                type="number" 
                disabled={!isEditing} 
                className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                value={settings.temporarypricet || 0} 
                onChange={e => setSettings({ ...settings, temporarypricet: parseInt(e.target.value) || 0 })} 
              />
            </div>
          </div>

          {/* Extension Perm Rate */}
          <div className="space-y-1.5">
            <label className={labelClass}>Permanent Extension Rate (₹ / Day)</label>
            <input 
              type="number" 
              disabled={!isEditing} 
              className={`w-full px-4 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
              value={settings.extensionPermRate || 20} 
              onChange={e => setSettings({ ...settings, extensionPermRate: parseInt(e.target.value) || 0 })} 
            />
          </div>

          {/* Extension Temp Rate */}
          <div className="space-y-1.5">
            <label className={labelClass}>Temporary Extension Rate (₹ / Day)</label>
            <input 
              type="number" 
              disabled={!isEditing} 
              className={`w-full px-4 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
              value={settings.extensionTempRate || 10} 
              onChange={e => setSettings({ ...settings, extensionTempRate: parseInt(e.target.value) || 0 })} 
            />
          </div>
        </div>
      </div>

      {/* SECTION 2: TIERED PACKAGE OFFERS (SHEET 5) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Tiered Offer Management (Sheet 5 Matrix)
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Quarterly, Semi-Annual & Annual Special Rates
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            Discount Packages
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Permanent Tiers */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Permanent Membership Plans
              </span>
              <span className="text-[10px] font-bold uppercase text-slate-500">Reserved Seats</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={labelClass}>3 Mo (₹)</label>
                <input 
                  type="number" 
                  disabled={!isEditing} 
                  className={`w-full px-3 py-2 rounded-xl font-bold text-sm outline-none ${colors.inputBg(!isEditing)}`}
                  value={settings.pricingTiers?.permanent?.m3 || 0} 
                  onChange={e => setSettings({
                    ...settings,
                    pricingTiers: {
                      ...settings.pricingTiers,
                      permanent: { ...settings.pricingTiers.permanent, m3: Number(e.target.value) || 0 }
                    }
                  })}
                />
              </div>
              <div>
                <label className={labelClass}>6 Mo (₹)</label>
                <input 
                  type="number" 
                  disabled={!isEditing} 
                  className={`w-full px-3 py-2 rounded-xl font-bold text-sm outline-none ${colors.inputBg(!isEditing)}`}
                  value={settings.pricingTiers?.permanent?.m6 || 0} 
                  onChange={e => setSettings({
                    ...settings,
                    pricingTiers: {
                      ...settings.pricingTiers,
                      permanent: { ...settings.pricingTiers.permanent, m6: Number(e.target.value) || 0 }
                    }
                  })}
                />
              </div>
              <div>
                <label className={labelClass}>12 Mo (₹)</label>
                <input 
                  type="number" 
                  disabled={!isEditing} 
                  className={`w-full px-3 py-2 rounded-xl font-bold text-sm outline-none ${colors.inputBg(!isEditing)}`}
                  value={settings.pricingTiers?.permanent?.m12 || 0} 
                  onChange={e => setSettings({
                    ...settings,
                    pricingTiers: {
                      ...settings.pricingTiers,
                      permanent: { ...settings.pricingTiers.permanent, m12: Number(e.target.value) || 0 }
                    }
                  })}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Permanent Offers Detail Description</label>
              <textarea 
                rows={2} 
                disabled={!isEditing} 
                className={`w-full px-3 py-2 rounded-xl font-semibold text-xs leading-relaxed outline-none resize-none ${colors.inputBg(!isEditing)}`}
                value={settings.pricingTiers?.permanent?.offersDetail || ''} 
                onChange={e => setSettings({
                  ...settings,
                  pricingTiers: {
                    ...settings.pricingTiers,
                    permanent: { ...settings.pricingTiers.permanent, offersDetail: e.target.value }
                  }
                })}
                placeholder="Include free locker, Wi-Fi 6 priority, and extended night study benefits..."
              />
            </div>
          </div>

          {/* Temporary Tiers */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-black uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Temporary / Flexi Plans
              </span>
              <span className="text-[10px] font-bold uppercase text-slate-500">Flexible Seats</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={labelClass}>3 Mo (₹)</label>
                <input 
                  type="number" 
                  disabled={!isEditing} 
                  className={`w-full px-3 py-2 rounded-xl font-bold text-sm outline-none ${colors.inputBg(!isEditing)}`}
                  value={settings.pricingTiers?.temporary?.m3 || 0} 
                  onChange={e => setSettings({
                    ...settings,
                    pricingTiers: {
                      ...settings.pricingTiers,
                      temporary: { ...settings.pricingTiers.temporary, m3: Number(e.target.value) || 0 }
                    }
                  })}
                />
              </div>
              <div>
                <label className={labelClass}>6 Mo (₹)</label>
                <input 
                  type="number" 
                  disabled={!isEditing} 
                  className={`w-full px-3 py-2 rounded-xl font-bold text-sm outline-none ${colors.inputBg(!isEditing)}`}
                  value={settings.pricingTiers?.temporary?.m6 || 0} 
                  onChange={e => setSettings({
                    ...settings,
                    pricingTiers: {
                      ...settings.pricingTiers,
                      temporary: { ...settings.pricingTiers.temporary, m6: Number(e.target.value) || 0 }
                    }
                  })}
                />
              </div>
              <div>
                <label className={labelClass}>12 Mo (₹)</label>
                <input 
                  type="number" 
                  disabled={!isEditing} 
                  className={`w-full px-3 py-2 rounded-xl font-bold text-sm outline-none ${colors.inputBg(!isEditing)}`}
                  value={settings.pricingTiers?.temporary?.m12 || 0} 
                  onChange={e => setSettings({
                    ...settings,
                    pricingTiers: {
                      ...settings.pricingTiers,
                      temporary: { ...settings.pricingTiers.temporary, m12: Number(e.target.value) || 0 }
                    }
                  })}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Temporary Offers Detail Description</label>
              <textarea 
                rows={2} 
                disabled={!isEditing} 
                className={`w-full px-3 py-2 rounded-xl font-semibold text-xs leading-relaxed outline-none resize-none ${colors.inputBg(!isEditing)}`}
                value={settings.pricingTiers?.temporary?.offersDetail || ''} 
                onChange={e => setSettings({
                  ...settings,
                  pricingTiers: {
                    ...settings.pricingTiers,
                    temporary: { ...settings.pricingTiers.temporary, offersDetail: e.target.value }
                  }
                })}
                placeholder="Flexible pass access across all unassigned study spots..."
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: MULTI-ADMIN UPI & ROUTING PROFILES */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Multi-Admin Payee Routing Matrix
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Cabin-specific UPI & Staff QR Dispatches
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            {adminUsers.length} Admin Nodes
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {adminUsers.map((admin, idx) => (
            <div key={`${admin.id}-${idx}`} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 backdrop-blur-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h5 className="text-xs font-black uppercase tracking-tight text-slate-800 dark:text-slate-100">{admin.name}</h5>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 uppercase">
                    {admin.role}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {admin.upiId && (
                    <button
                      type="button"
                      onClick={() => setPreviewQrUpi({ name: admin.name, upi: admin.upiId || '' })}
                      className="p-1.5 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 hover:bg-teal-500/20 transition-colors"
                      title="View QR"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Assigned Cabins:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate max-w-[150px]">
                    {(admin.assignedCabins && admin.assignedCabins.length > 0) ? admin.assignedCabins.join(', ') : 'All Cabins'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">UPI ID:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {admin.upiId || settings.owner_upi_id || 'Not configured'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* QR Code Modal Preview */}
      {previewQrUpi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-sm p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl text-center space-y-4">
            <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 w-12 h-12 mx-auto flex items-center justify-center">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                {previewQrUpi.name}
              </h4>
              <p className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {previewQrUpi.upi}
              </p>
            </div>

            <div className="p-4 bg-white rounded-2xl border-2 border-slate-100 shadow-inner flex items-center justify-center">
              <OfflineQrImg 
                value={`upi://pay?pa=${previewQrUpi.upi}&pn=${encodeURIComponent(previewQrUpi.name)}&cu=INR`}
                size={200}
                margin={1}
                alt="UPI QR Code" 
                className="w-44 h-44 object-contain"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleCopy(`upi://pay?pa=${previewQrUpi.upi}&pn=${encodeURIComponent(previewQrUpi.name)}&cu=INR`)}
                className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy URI</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewQrUpi(null)}
                className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 text-white text-xs font-black uppercase tracking-wider"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
