import React, { useState, useEffect } from 'react';
import { 
  Download, Smartphone, Apple, Monitor, X, CheckCircle2, 
  Sparkles, ExternalLink, Share2, PlusSquare, ArrowRight, ShieldCheck, HardDrive, Zap
} from 'lucide-react';
import { AppTheme } from '../../UI';
import { 
  getPreloadStats, 
  subscribePreloadProgress, 
  saveAllTsxFilesOnInstall, 
  PreloadStats 
} from '../utils/dashboardPreloader';

interface InstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInstall: () => void;
  onMarkInstalled: () => void;
  theme: AppTheme;
  canInstall: boolean;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isOpen,
  onClose,
  onInstall,
  onMarkInstalled,
  theme,
  canInstall
}) => {
  const [activeDeviceTab, setActiveDeviceTab] = useState<'ANDROID' | 'IOS' | 'DESKTOP'>(() => {
    if (typeof window !== 'undefined') {
      const ua = navigator.userAgent || '';
      if (/iPad|iPhone|iPod/.test(ua)) return 'IOS';
      if (/Android/.test(ua)) return 'ANDROID';
    }
    return 'ANDROID';
  });

  const [vaultStats, setVaultStats] = useState<PreloadStats>(getPreloadStats);

  useEffect(() => {
    if (!isOpen) return;
    saveAllTsxFilesOnInstall().catch(() => {});
    const unsub = subscribePreloadProgress((stats) => {
      setVaultStats(stats);
    });
    return unsub;
  }, [isOpen]);

  if (!isOpen) return null;

  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL';

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div 
        className={`relative w-full max-w-lg rounded-3xl border-2 shadow-2xl overflow-hidden transition-all ${
          theme === 'ROYAL'
            ? 'bg-[#001438] border-[#FFE885] text-white shadow-[0_0_40px_rgba(212,175,55,0.4)]'
            : theme === 'LUXURY'
            ? 'bg-[#14100c] border-amber-400 text-amber-100 shadow-[0_0_40px_rgba(245,158,11,0.4)]'
            : theme === 'DARK'
            ? 'bg-slate-900 border-emerald-400 text-white shadow-[0_0_40px_rgba(16,185,129,0.35)]'
            : 'bg-white border-emerald-500 text-slate-900 shadow-2xl'
        }`}
      >
        {/* Top Shimmering Accent */}
        <div className="h-1.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 animate-pulse" />

        {/* Modal Header */}
        <div className="p-4 sm:p-5 flex items-start justify-between border-b border-white/10 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl overflow-hidden flex items-center justify-center shadow-lg border border-white/20 shrink-0">
              <img
                src="https://iili.io/n5CbjNp.md.png"
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/app-icon.png'; }}
                alt="Super 100 App Icon"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black tracking-tight uppercase">
                  Install Super 100 App
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-400/40">
                  OFFICIAL PWA
                </span>
              </div>
              <p className="text-xs opacity-75 mt-0.5">
                सुपर 100 ऐप को अपने फोन या कंप्यूटर पर इंस्टॉल करें
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-400 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Direct 1-Click Install Button if supported */}
          {canInstall && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/15 border-2 border-emerald-400/60 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
              <div className="space-y-0.5 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs font-black text-emerald-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>ONE-CLICK AUTO INSTALL READY</span>
                </div>
                <p className="text-xs opacity-80">
                  आपका ब्राउज़र डायरेक्ट इंस्टॉलेशन सपोर्ट करता है।
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  saveAllTsxFilesOnInstall().catch(() => {});
                  onInstall();
                  onClose();
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>अभी इंस्टॉल करें</span>
              </button>
            </div>
          )}

          {/* All TSX Saved Vault Status Banner */}
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-wide text-emerald-400 flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  <span>
                    {vaultStats.isComplete
                      ? `All ${vaultStats.total} TSX Dashboards & Views Saved!`
                      : `Saving TSX Files: ${vaultStats.loaded}/${vaultStats.total} (${vaultStats.percent}%)`}
                  </span>
                </div>
                <p className="text-[10px] opacity-80">
                  सभी डैशबोर्ड और प्रोसेस मेमोरी में सेव हैं — बिना लोडिंग 0ms में तुरंत खुलेंगे।
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">
              {vaultStats.percent}% SAVED
            </span>
          </div>

          {/* Benefits Grid */}
          <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono font-bold">
            <div className="p-2.5 rounded-xl bg-black/20 border border-white/10 flex flex-col items-center gap-1">
              <span className="text-emerald-400 font-black text-xs">⚡ 0ms</span>
              <span className="opacity-80">Instant TSX</span>
            </div>
            <div className="p-2.5 rounded-xl bg-black/20 border border-white/10 flex flex-col items-center gap-1">
              <span className="text-teal-400 font-black text-xs">💾 100%</span>
              <span className="opacity-80">Saved Views</span>
            </div>
            <div className="p-2.5 rounded-xl bg-black/20 border border-white/10 flex flex-col items-center gap-1">
              <span className="text-cyan-400 font-black text-xs">📱 Native</span>
              <span className="opacity-80">Zero Reload</span>
            </div>
          </div>

          {/* Device Tabs */}
          <div>
            <div className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2 flex items-center justify-between">
              <span>Device Installation Steps (सरल निर्देश):</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/30 border border-white/10">
              <button
                type="button"
                onClick={() => setActiveDeviceTab('ANDROID')}
                className={`py-2 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeDeviceTab === 'ANDROID'
                    ? 'bg-emerald-500 text-slate-950 shadow-md scale-100'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Android</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDeviceTab('IOS')}
                className={`py-2 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeDeviceTab === 'IOS'
                    ? 'bg-emerald-500 text-slate-950 shadow-md scale-100'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Apple className="w-3.5 h-3.5" />
                <span>iPhone / iOS</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDeviceTab('DESKTOP')}
                className={`py-2 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeDeviceTab === 'DESKTOP'
                    ? 'bg-emerald-500 text-slate-950 shadow-md scale-100'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop / PC</span>
              </button>
            </div>
          </div>

          {/* Device Specific Step Cards */}
          {activeDeviceTab === 'ANDROID' && (
            <div className="space-y-2 p-3.5 rounded-2xl bg-black/20 border border-white/10 text-xs">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">1</span>
                <p>Chrome या ब्राउज़र में ऊपर दाईं ओर <strong>तीन बिंदु (⋮)</strong> पर टैप करें।</p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">2</span>
                <p>मेन्यू में <strong>"Install app"</strong> या <strong>"Add to Home screen"</strong> (ऐप इंस्टॉल करें / होम स्क्रीन में जोड़ें) चुनें।</p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">3</span>
                <p><strong>"Install"</strong> बटन पर क्लिक करें। ऐप आपकी मोबाइल स्क्रीन पर डायरेक्ट आ जाएगी।</p>
              </div>
            </div>
          )}

          {activeDeviceTab === 'IOS' && (
            <div className="space-y-2 p-3.5 rounded-2xl bg-black/20 border border-white/10 text-xs">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">1</span>
                <p className="flex items-center gap-1.5 flex-wrap">
                  Safari ब्राउज़र के निचले बार पर <strong>Share बटन</strong> <Share2 className="w-3.5 h-3.5 inline text-sky-400" /> पर टैप करें।
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">2</span>
                <p className="flex items-center gap-1.5 flex-wrap">
                  नीचे स्क्रॉल करके <strong>"Add to Home Screen"</strong> <PlusSquare className="w-3.5 h-3.5 inline text-emerald-400" /> पर टैप करें।
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">3</span>
                <p>ऊपर दाईं ओर <strong>"Add"</strong> पर टैप करें। सुपर 100 ऐप होम स्क्रीन पर इंस्टॉल हो जाएगी।</p>
              </div>
            </div>
          )}

          {activeDeviceTab === 'DESKTOP' && (
            <div className="space-y-2 p-3.5 rounded-2xl bg-black/20 border border-white/10 text-xs">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">1</span>
                <p>ब्राउज़र के एड्रेस बार (URL Bar) में दाईं ओर <strong>Install आइकन (💻 / ⊕)</strong> देखें।</p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">2</span>
                <p>या फिर ब्राउज़र मेन्यू <strong>(⋮) → "Install Super 100"</strong> पर क्लिक करें।</p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold font-mono flex items-center justify-center shrink-0">3</span>
                <p>कन्फर्मेशन डायलॉग में <strong>"Install"</strong> पर क्लिक करें। ऐप डेस्कटॉप पर अलग विंडो में खुलेगी।</p>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-white/10 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2.5 bg-black/10">
          <button
            type="button"
            onClick={onMarkInstalled}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-white/10"
            title="यदि आपने ऐप इंस्टॉल कर ली है, तो मेन्यू से यह ऑप्शन हटाने के लिए क्लिक करें"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>मैंने इंस्टॉल कर लिया (छुपाएं / Done)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all cursor-pointer"
          >
            बंद करें (Close)
          </button>
        </div>
      </div>
    </div>
  );
};
