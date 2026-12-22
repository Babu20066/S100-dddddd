import React, { useState } from 'react';
import { 
  Cloud, Copy, Check, ExternalLink, HardDrive, 
  FolderPlus, Sparkles, RefreshCw, AlertCircle, ShieldCheck, 
  Image as ImageIcon, CheckCircle2, Terminal, Info, Zap, Loader2
} from 'lucide-react';
import { AppSettings, User } from '../../../types';
import { generateCompleteAppsScriptCode } from '../../utils/studentPhotoHelper';
import { MockDb } from '../../../services/mockDb';

interface GoogleDrivePhotoConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
  users?: User[];
}

export const GoogleDrivePhotoConfig: React.FC<GoogleDrivePhotoConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass,
  users = []
}) => {
  const [copiedScript, setCopiedScript] = useState(false);
  const [isTestingUplink, setIsTestingUplink] = useState(false);
  const [testResult, setTestResult] = useState<{ status: 'SUCCESS' | 'ERROR'; message: string } | null>(null);

  const driveConfig = settings.googleDriveConfig || {
    folderId: '',
    folderName: 'SUPER100_STUDENT_PHOTOS',
    autoUploadToDrive: true
  };

  const usersWithPhotos = (users || []).filter(u => u && u.photoUrl);
  const usersWithDrivePhotos = (users || []).filter(u => u && (u.drivePhotoId || (u.photoUrl && u.photoUrl.includes('googleusercontent.com'))));

  const handleCopyScript = () => {
    const cfg = MockDb.getConfig();
    const code = generateCompleteAppsScriptCode(driveConfig.folderId, cfg.spreadsheetId);
    navigator.clipboard.writeText(code);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 3000);
  };

  const handleTestDriveConnection = async () => {
    setIsTestingUplink(true);
    setTestResult(null);

    const cfg = MockDb.getConfig();
    if (!cfg.scriptUrl || !cfg.scriptUrl.startsWith('http')) {
      setIsTestingUplink(false);
      setTestResult({
        status: 'ERROR',
        message: 'Google Apps Script Web App URL is not set in Cloud Gateway settings.'
      });
      return;
    }

    try {
      // 1-pixel test JPEG blob
      const testPixelBase64 = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
      
      const res = await fetch(cfg.scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'UPLOAD_STUDENT_PHOTO',
          spreadsheetId: cfg.spreadsheetId,
          userId: 'test-ping-' + Date.now(),
          studentName: 'Diagnostic_Test',
          studentPhone: '0000000000',
          base64Data: testPixelBase64,
          mimeType: 'image/jpeg',
          folderId: driveConfig.folderId || '',
          folderName: driveConfig.folderName || 'SUPER100_STUDENT_PHOTOS'
        })
      });

      const json = await res.json();
      if (json.status === 'success' || json.fileId) {
        setTestResult({
          status: 'SUCCESS',
          message: `Drive connection verified! Test image saved to folder "${json.folderName || 'SUPER100_STUDENT_PHOTOS'}" (File ID: ${json.fileId.substring(0, 10)}...).`
        });
      } else {
        setTestResult({
          status: 'ERROR',
          message: json.message || 'Google Apps Script returned an error.'
        });
      }
    } catch (err: any) {
      setTestResult({
        status: 'ERROR',
        message: 'Drive Connection Test Failed: ' + (err?.message || 'Network error')
      });
    } finally {
      setIsTestingUplink(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
              Google Drive & Student Photos Architecture
            </h4>
            <p className={`text-xs font-semibold uppercase ${colors.description}`}>
              Automatic Folder Storage, Fast Direct URLs & Ultra-Reliable Google Apps Script
            </p>
          </div>
        </div>
        <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
          Drive Integrated
        </span>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
          <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
            Total Members With Photo
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-white">
            {usersWithPhotos.length} <span className="text-xs font-bold text-slate-500">/ {users.length}</span>
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/25">
          <span className="text-[8.5px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 block mb-1">
            Google Drive Synchronized
          </span>
          <p className="text-xl font-black text-teal-600 dark:text-teal-400">
            {usersWithDrivePhotos.length} <span className="text-xs font-bold opacity-70">photos in cloud</span>
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25">
          <span className="text-[8.5px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block mb-1">
            Passport Photo Aspect Standard
          </span>
          <p className="text-sm font-black text-indigo-600 dark:text-indigo-300">
            35mm × 45mm <span className="text-[10px] font-bold block opacity-70">Auto-compressed ~35 KB</span>
          </p>
        </div>
      </div>

      {/* Drive Folder Settings Form */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className={labelClass}>Google Drive Target Folder Name (गूगल ड्राइव फोल्डर नाम)</label>
          <input
            type="text"
            disabled={!isEditing}
            value={driveConfig.folderName || 'SUPER100_STUDENT_PHOTOS'}
            onChange={e => {
              setSettings({
                ...settings,
                googleDriveConfig: {
                  ...driveConfig,
                  folderName: e.target.value
                }
              });
            }}
            placeholder="e.g. SUPER100_STUDENT_PHOTOS"
            className={`w-full px-4 py-2.5 rounded-xl font-mono text-xs font-bold outline-none transition-all ${colors.inputBg(!isEditing)}`}
          />
          <p className="text-[9px] text-slate-500 dark:text-slate-400">
            यदि यह फोल्डर आपके गूगल ड्राइव में नहीं है, तो एपस्क्रिप्ट इसे आपके ड्राइव में स्वतः बना देगा।
          </p>
        </div>

        <div className="space-y-1.5">
          <label className={labelClass}>Specific Drive Folder ID (वैकल्पिक - Folder ID)</label>
          <input
            type="text"
            disabled={!isEditing}
            value={driveConfig.folderId || ''}
            onChange={e => {
              setSettings({
                ...settings,
                googleDriveConfig: {
                  ...driveConfig,
                  folderId: e.target.value.trim()
                }
              });
            }}
            placeholder="e.g. 1A2b3C4d5E... (Leave blank to use Folder Name)"
            className={`w-full px-4 py-2.5 rounded-xl font-mono text-xs font-bold outline-none transition-all ${colors.inputBg(!isEditing)}`}
          />
          <p className="text-[9px] text-slate-500 dark:text-slate-400">
            यदि आप किसी विशेष ड्राइव फोल्डर का URL प्रयोग करना चाहते हैं तो उसका ID यहाँ पेस्ट करें।
          </p>
        </div>
      </div>

      {/* TEST UPLINK & ONE-CLICK APPS SCRIPT COPY */}
      <div className={`p-4 sm:p-5 rounded-2xl border ${colors.cardBorder} ${colors.cardBg} space-y-4 shadow-sm`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h5 className={`text-sm font-black uppercase tracking-tight flex items-center gap-2 ${colors.heading}`}>
              <Terminal className="w-4 h-4 text-purple-500" />
              <span>Full Google Apps Script (Code.gs) Generator</span>
            </h5>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              फोटो को गूगल ड्राइव में सेव, फेच, और अपडेट करने वाला संपूर्ण एडवांस एपस्क्रिप्ट कोड (0-एरर गारंटी)
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleTestDriveConnection}
              disabled={isTestingUplink}
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm disabled:opacity-50"
            >
              {isTestingUplink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              <span>Test Drive Uplink</span>
            </button>

            <button
              type="button"
              onClick={handleCopyScript}
              className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                copiedScript 
                  ? 'bg-emerald-600 text-white' 
                  : 'bg-purple-600 hover:bg-purple-500 text-white'
              }`}
            >
              {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedScript ? 'Copied Code.gs!' : 'Copy Complete Code.gs'}</span>
            </button>
          </div>
        </div>

        {testResult && (
          <div className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs animate-in fade-in duration-200 ${
            testResult.status === 'SUCCESS' 
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' 
              : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
          }`}>
            {testResult.status === 'SUCCESS' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span className="font-semibold">{testResult.message}</span>
          </div>
        )}

        {/* Step-by-Step Setup Guide */}
        <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-2 text-xs">
          <p className="font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[10.5px] flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-teal-500" />
            <span>Google Spreadsheet & Drive Setup Steps (आसान निर्देश):</span>
          </p>
          <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 font-medium text-[11px] leading-relaxed">
            <li>ऊपर <b>"Copy Complete Code.gs"</b> बटन पर क्लिक करें।</li>
            <li>अपनी गूगल शीट खोलें और ऊपर मेनू में <b>Extensions ➜ Apps Script</b> पर क्लिक करें।</li>
            <li>वहाँ मौजूद पुराने कोड को हटाकर यह नया कोड पेस्ट कर दें और <b>Save</b> (Ctrl+S) करें।</li>
            <li>ऊपर दाईं ओर <b>Deploy ➜ New deployment</b> चुनें, Type में <b>Web app</b> चुनें।</li>
            <li><b>Who has access</b> में अनिवार्य रूप से <b>"Anyone"</b> चुनें और Deploy करें।</li>
            <li>प्राप्त Web App URL को <b>Cloud Gateway Settings</b> में डाल दें। अब सभी छात्रों की फोटो सीधे आपके गूगल ड्राइव में सुरक्षित सेव और लोड होंगी!</li>
          </ol>
        </div>
      </div>
    </div>
  );
};

export default GoogleDrivePhotoConfig;
