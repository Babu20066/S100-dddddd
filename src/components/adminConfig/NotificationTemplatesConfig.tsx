import React, { useState } from 'react';
import { 
  MessageSquare, Send, Sparkles, Copy, 
  Check, ExternalLink, RefreshCw, Smartphone 
} from 'lucide-react';
import { AppSettings } from '../../../types';

interface NotificationTemplatesConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
}

export const NotificationTemplatesConfig: React.FC<NotificationTemplatesConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass
}) => {
  const templates = settings.notificationTemplates || {
    renewalReminder: 'Dear {name}, your library seat {seat} is expiring on {expiry_date}. Please renew your plan to ensure uninterrupted study seat booking. Thank you, {app_name}.',
    welcomeMsg: 'Welcome to {app_name}, {name}! Your seat {seat} has been successfully assigned. We wish you productive study sessions.',
    paymentReceiptMsg: 'Payment Received: ₹{amount} from {name} for seat {seat}. Receipt No: {receipt_no}. Verified by {app_name} desk.',
    maintenanceAlert: 'Notice from {app_name}: Scheduled maintenance is planned on {date}. Seat access and WiFi will remain active.'
  };

  const [activeTemplateTab, setActiveTemplateTab] = useState<'renewal' | 'welcome' | 'receipt'>('renewal');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleUpdateTemplate = (key: keyof typeof templates, value: string) => {
    setSettings({
      ...settings,
      notificationTemplates: {
        ...templates,
        [key]: value
      }
    });
  };

  const handleInsertTag = (key: keyof typeof templates, tag: string) => {
    if (!isEditing) return;
    const current = templates[key] || '';
    handleUpdateTemplate(key, current + ' ' + tag);
  };

  // Sample preview values
  const dummyValues: Record<string, string> = {
    '{name}': 'Rahul Sharma',
    '{seat}': 'A-12',
    '{expiry_date}': new Date(Date.now() + 86400000 * 3).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    '{amount}': '1200',
    '{receipt_no}': 'REC-1048',
    '{app_name}': settings.app_name || 'Super 100',
    '{date}': new Date().toLocaleDateString('en-IN')
  };

  const getRenderedPreview = (text: string) => {
    let result = text;
    Object.entries(dummyValues).forEach(([tag, val]) => {
      result = result.replaceAll(tag, val);
    });
    return result;
  };

  const handleCopyPreview = (text: string, id: string) => {
    navigator.clipboard.writeText(getRenderedPreview(text));
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const currentText = activeTemplateTab === 'renewal' 
    ? templates.renewalReminder 
    : activeTemplateTab === 'welcome' 
    ? templates.welcomeMsg 
    : templates.paymentReceiptMsg;

  const currentKey: keyof typeof templates = activeTemplateTab === 'renewal'
    ? 'renewalReminder'
    : activeTemplateTab === 'welcome'
    ? 'welcomeMsg'
    : 'paymentReceiptMsg';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
              WhatsApp & SMS Notification Engine
            </h4>
            <p className={`text-xs font-semibold uppercase ${colors.description}`}>
              Automated Dispatch Templates with Variable Tags
            </p>
          </div>
        </div>
        <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
          Dispatch Studio
        </span>
      </div>

      {/* Template Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTemplateTab('renewal')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
            activeTemplateTab === 'renewal'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
          }`}
        >
          Renewal Expiry Alert
        </button>
        <button
          type="button"
          onClick={() => setActiveTemplateTab('welcome')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
            activeTemplateTab === 'welcome'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
          }`}
        >
          Seat Allocation Welcome
        </button>
        <button
          type="button"
          onClick={() => setActiveTemplateTab('receipt')}
          className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
            activeTemplateTab === 'receipt'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
          }`}
        >
          Payment Receipt SMS
        </button>
      </div>

      {/* Editor & Live Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Template Editor (Span 7) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <label className={labelClass}>Template Message Content</label>
            <span className="text-[10px] font-bold text-slate-400 font-mono">
              {currentText.length} characters
            </span>
          </div>

          <textarea
            disabled={!isEditing}
            rows={5}
            value={currentText}
            onChange={e => handleUpdateTemplate(currentKey, e.target.value)}
            className={`w-full p-3.5 rounded-2xl font-medium text-xs leading-relaxed outline-none transition-all resize-none ${colors.inputBg(!isEditing)}`}
          />

          {/* Quick Variable Tag Inserters */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black uppercase text-slate-400">
              Click to insert dynamic variable tag:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {['{name}', '{seat}', '{expiry_date}', '{amount}', '{receipt_no}', '{app_name}', '{date}'].map(tag => (
                <button
                  key={tag}
                  type="button"
                  disabled={!isEditing}
                  onClick={() => handleInsertTag(currentKey, tag)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-mono font-bold hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
                >
                  + {tag}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Interactive WhatsApp Bubble Preview (Span 5) */}
        <div className="lg:col-span-5 p-4 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <Smartphone className="w-4 h-4" />
              <span className="text-xs font-black uppercase tracking-tight">Live WhatsApp Preview</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopyPreview(currentText, activeTemplateTab)}
              className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-800 dark:text-white hover:bg-white/20 text-[10px] font-bold uppercase flex items-center gap-1 transition-colors cursor-pointer"
            >
              {copiedKey === activeTemplateTab ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === activeTemplateTab ? 'Copied' : 'Copy Text'}</span>
            </button>
          </div>

          {/* Chat Bubble */}
          <div className="p-3.5 rounded-2xl bg-[#DCF8C6] dark:bg-[#054D44] text-slate-900 dark:text-[#E9EDEF] shadow-sm space-y-1.5">
            <p className="text-xs font-normal leading-relaxed whitespace-pre-wrap">
              {getRenderedPreview(currentText)}
            </p>
            <div className="text-[9px] text-right text-slate-500 dark:text-slate-400 font-medium">
              10:45 AM • ✓✓
            </div>
          </div>

          <p className="text-[10px] text-slate-400 leading-tight">
            * Dummy student details (Rahul Sharma, A-12, REC-1048) are injected for interactive previewing.
          </p>
        </div>
      </div>
    </div>
  );
};
