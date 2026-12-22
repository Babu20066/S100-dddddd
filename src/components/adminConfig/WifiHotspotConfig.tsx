import React, { useState, useRef, useEffect } from 'react';
import { 
  Wifi, QrCode, Camera, Upload, Copy, Check, Eye, EyeOff, 
  ExternalLink, Download, Printer, Megaphone, ShieldCheck, 
  Sparkles, RefreshCw, Smartphone, AlertCircle, X, CheckCircle2,
  Lock, ArrowRight, Radio, Server, Activity
} from 'lucide-react';
import { AppSettings, Role } from '../../../types';
import { Html5Qrcode } from 'html5-qrcode';
import { 
  parseWifiQrString, 
  generateWifiQrString, 
  startHtml5Camera,
  ParsedWifiDetails 
} from '../../utils/scannerHelper';
import { MockDb } from '../../../services/mockDb';
import QRCode from 'qrcode';
import OfflineQrImg from '../OfflineQrImg';
import { printHtmlElementDirect } from '../../utils/directPrintHelper';

interface WifiHotspotConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
  currentUser?: any;
  onRefresh?: () => void;
  showToastMsg: (msg: string) => void;
}

export const WifiHotspotConfig: React.FC<WifiHotspotConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass,
  currentUser,
  onRefresh,
  showToastMsg
}) => {
  const currentWifi = settings.wifiConfig || {
    ssid: 'SUPER_100_HIGH_SPEED_5G',
    password: 'StudyHard@2026',
    securityType: 'WPA2',
    hidden: false,
    ipOrGateway: '192.168.1.1',
    speedBandwidth: '300 Mbps Dual Band Optical Fiber',
    notes: 'High-speed 5GHz dedicated fiber for library students. Connect & maintain silence.',
    lastUpdated: new Date().toISOString()
  };

  const [showPassword, setShowPassword] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [isScanningActive, setIsScanningActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [broadcastSuccess, setBroadcastSuccess] = useState(false);
  const [scanSuccessFeedback, setScanSuccessFeedback] = useState<ParsedWifiDetails | null>(null);

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Play audio sound feedback on successful scan
  const playSuccessSound = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.15); // E6
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {}
  };

  const updateWifiField = (field: string, val: any) => {
    const updated = {
      ...currentWifi,
      [field]: val,
      lastUpdated: new Date().toISOString()
    };
    setSettings({
      ...settings,
      wifiConfig: updated
    });
  };

  const handleCopyPassword = () => {
    if (!currentWifi.password) return;
    navigator.clipboard.writeText(currentWifi.password);
    setCopiedPass(true);
    showToastMsg('WiFi Password copied to clipboard!');
    setTimeout(() => setCopiedPass(false), 2500);
  };

  // QR Code payload string for camera auto-connect
  const wifiQrData = generateWifiQrString({
    ssid: currentWifi.ssid,
    password: currentWifi.password,
    securityType: currentWifi.securityType,
    hidden: currentWifi.hidden
  });

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(wifiQrData, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M'
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wifiQrData]);

  const handleSaveWifiQrPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `WiFi_Standee_${currentWifi.ssid || 'Super100'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToastMsg('WiFi QR PNG saved offline!');
  };

  const handlePrintWifiStandee = () => {
    printHtmlElementDirect('wifi-standee-printable', {
      title: `${settings.app_name || 'Super 100'} Wi-Fi Standee`,
      format: 'A4',
      extraCss: `
        @page { size: A4 portrait; margin: 10mm; }
        .print-content-host { padding-top: 6mm; justify-content: center; }
        #wifi-standee-printable { max-width: 155mm !important; width: 100% !important; break-inside: avoid !important; page-break-inside: avoid !important; }
      `
    });
  };

  // Start live camera scanner
  const startScanner = async () => {
    setCameraError(null);
    setScanSuccessFeedback(null);
    setIsScanningActive(true);

    try {
      if (html5QrCodeRef.current) {
        try { await html5QrCodeRef.current.stop(); } catch {}
      }
      const scanner = new Html5Qrcode('wifi-camera-reader');
      html5QrCodeRef.current = scanner;

      await startHtml5Camera(
        scanner,
        (decodedText) => {
          handleScannedContent(decodedText);
        },
        { fps: 20 }
      );
    } catch (err: any) {
      console.error('Camera start error:', err);
      setCameraError(err?.message || 'Unable to access camera. Please check permissions or upload a QR image.');
      setIsScanningActive(false);
    }
  };

  const stopScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        await html5QrCodeRef.current.stop();
        html5QrCodeRef.current.clear();
      } catch {}
      html5QrCodeRef.current = null;
    }
    setIsScanningActive(false);
  };

  const handleCloseScanner = () => {
    stopScanner();
    setIsScannerModalOpen(false);
    setScanSuccessFeedback(null);
    setCameraError(null);
  };

  const handleScannedContent = (rawText: string) => {
    const parsed = parseWifiQrString(rawText);
    playSuccessSound();

    if (parsed.ssid || parsed.password) {
      setScanSuccessFeedback(parsed);
      stopScanner();

      // Automatically fill the form fields
      setSettings(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          wifiConfig: {
            ...currentWifi,
            ssid: parsed.ssid || currentWifi.ssid,
            password: parsed.password || currentWifi.password,
            securityType: parsed.securityType || currentWifi.securityType,
            hidden: parsed.hidden !== undefined ? parsed.hidden : currentWifi.hidden,
            lastUpdated: new Date().toISOString()
          }
        };
      });

      showToastMsg(`✓ WiFi Auto-filled! SSID: "${parsed.ssid || currentWifi.ssid}"`);

      setTimeout(() => {
        handleCloseScanner();
      }, 1500);
    } else {
      setCameraError(`Scanned code did not contain standard WiFi credentials. Raw text: "${rawText.slice(0, 40)}..."`);
    }
  };

  // Upload image file scan
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setCameraError(null);
      const scanner = new Html5Qrcode('wifi-camera-reader-temp');
      const result = await scanner.scanFile(file, true);
      scanner.clear();
      handleScannedContent(result);
    } catch (err: any) {
      setCameraError('Could not decode QR code from uploaded image. Please ensure the image is clear and well-lit.');
    }
  };

  // Broadcast current WiFi to all members
  const handleBroadcastWifi = async () => {
    if (!currentWifi.ssid) {
      alert('Please enter an SSID first.');
      return;
    }
    setIsBroadcasting(true);
    try {
      await MockDb.createBroadcast({
        title: `📶 Official High-Speed WiFi: ${currentWifi.ssid}`,
        message: `Library Members: High-speed 5G WiFi credentials updated. Connect now! Password: ${currentWifi.password}. ${currentWifi.notes || ''}`,
        type: 'WIFI',
        isPinned: true,
        targetRoles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        senderId: currentUser?.id || 'MASTER_ADMIN',
        senderName: currentUser?.name || 'Administrator',
        wifiName: currentWifi.ssid,
        wifiPassword: currentWifi.password
      });

      setBroadcastSuccess(true);
      showToastMsg('WiFi hotspot broadcasted to all member devices!');
      if (onRefresh) await onRefresh();
      setTimeout(() => setBroadcastSuccess(false), 3000);
    } catch (e) {
      console.error(e);
      alert('Failed to broadcast WiFi.');
    } finally {
      setIsBroadcasting(false);
    }
  };

  // Clean up scanner on unmount
  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current) {
        try { html5QrCodeRef.current.stop(); } catch {}
      }
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Hidden container for file scanning */}
      <div id="wifi-camera-reader-temp" style={{ display: 'none' }} />

      {/* SECTION HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal-600/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
            <Wifi className="w-5 h-5" />
          </div>
          <div>
            <h4 className={`text-base sm:text-lg font-black uppercase tracking-tight ${colors.heading}`}>
              High-Speed Wi-Fi & Hotspot Console
            </h4>
            <p className={`text-xs font-semibold uppercase mt-0.5 ${colors.description}`}>
              Official Library Fiber, QR Generator & Instant Router Scan Auto-Fill
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* SCAN ROUTER QR CODE BUTTON */}
          <button
            type="button"
            onClick={() => {
              setIsScannerModalOpen(true);
              setTimeout(() => startScanner(), 150);
            }}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-95"
            title="Scan existing router QR code or printed sticker to auto-fill SSID and password instantly"
          >
            <Camera className="w-4 h-4 animate-pulse" />
            <span>Scan Router QR (ऑटो-फिल)</span>
          </button>
        </div>
      </div>

      {/* QUICK HIGHLIGHT BANNER */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-500/10 via-emerald-500/5 to-cyan-500/10 border border-teal-500/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-teal-700 dark:text-teal-300">
                ACTIVE HOTSPOT: {currentWifi.ssid || 'Not Configured'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                {currentWifi.speedBandwidth || '5GHz Optical Fiber'}
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Password: <span className="font-mono font-bold">{showPassword ? currentWifi.password : '••••••••••••'}</span>
              {' '}· Security: <span className="font-mono">{currentWifi.securityType}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyPassword}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            {copiedPass ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
            <span>{copiedPass ? 'Copied' : 'Copy Key'}</span>
          </button>
          
          <button
            type="button"
            onClick={handleBroadcastWifi}
            disabled={isBroadcasting}
            className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            title="Send notification broadcast with WiFi credentials to all students"
          >
            {broadcastSuccess ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                <span>Broadcasted!</span>
              </>
            ) : (
              <>
                <Megaphone className="w-3.5 h-3.5" />
                <span>Broadcast to Students</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* MAIN TWO-COLUMN LAYOUT: CONFIG FORM (LEFT) & QR STANDEE PREVIEW (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: EDITABLE WIFI FIELDS */}
        <div className="lg:col-span-7 space-y-4">
          <div className="p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b pb-2.5 border-slate-100 dark:border-slate-800">
              <h5 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Server className="w-4 h-4 text-teal-600" />
                Router & Network Credentials
              </h5>
              <span className="text-[10px] font-mono text-slate-400">
                {isEditing ? '✏️ Editable Mode' : '🔒 Read Only (Click Modify Settings above)'}
              </span>
            </div>

            {/* Network SSID */}
            <div className="space-y-1">
              <label className={labelClass}>Network Name (SSID) / वाईफाई नाम</label>
              <div className="relative">
                <Wifi className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  disabled={!isEditing}
                  value={currentWifi.ssid || ''}
                  onChange={e => updateWifiField('ssid', e.target.value)}
                  placeholder="e.g. SUPER_100_LIBRARY_5G"
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                />
              </div>
            </div>

            {/* WiFi Password */}
            <div className="space-y-1">
              <label className={labelClass}>Wi-Fi Security Password / पासवर्ड</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  disabled={!isEditing}
                  value={currentWifi.password || ''}
                  onChange={e => updateWifiField('password', e.target.value)}
                  placeholder="e.g. StudyHard@2026"
                  className={`w-full pl-10 pr-24 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPassword}
                    className="p-1.5 text-slate-400 hover:text-teal-600 transition-colors cursor-pointer"
                    title="Copy password"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Security Protocol & Hidden Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className={labelClass}>Security Encryption / एन्क्रिप्शन</label>
                <select
                  disabled={!isEditing}
                  value={currentWifi.securityType || 'WPA2'}
                  onChange={e => updateWifiField('securityType', e.target.value)}
                  className={`w-full px-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                >
                  <option value="WPA2">WPA / WPA2-Personal (Standard Recommended)</option>
                  <option value="WPA3">WPA3-Personal (Next-Gen High Security)</option>
                  <option value="WEP">WEP (Legacy)</option>
                  <option value="nopass">None / Open Hotspot (No Password)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Hidden Network (SSID Broadcast)</label>
                <select
                  disabled={!isEditing}
                  value={currentWifi.hidden ? 'true' : 'false'}
                  onChange={e => updateWifiField('hidden', e.target.value === 'true')}
                  className={`w-full px-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                >
                  <option value="false">Visible (Normal Broadcast - Recommended)</option>
                  <option value="true">Hidden Network (Manual SSID Entry)</option>
                </select>
              </div>
            </div>

            {/* Speed Bandwidth & Router Gateway IP */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className={labelClass}>Bandwidth / Fiber Speed</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={currentWifi.speedBandwidth || ''}
                  onChange={e => updateWifiField('speedBandwidth', e.target.value)}
                  placeholder="e.g. 300 Mbps Optical Fiber (Dual Band)"
                  className={`w-full px-4 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Router Admin IP / Gateway</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    disabled={!isEditing}
                    value={currentWifi.ipOrGateway || ''}
                    onChange={e => updateWifiField('ipOrGateway', e.target.value)}
                    placeholder="192.168.1.1"
                    className={`flex-1 px-4 py-2.5 rounded-xl font-mono font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing)}`}
                  />
                  {currentWifi.ipOrGateway && (
                    <a
                      href={`http://${currentWifi.ipOrGateway}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-teal-600 transition-colors flex items-center justify-center"
                      title="Open Router Admin Gateway in new tab"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Student Note / Terms */}
            <div className="space-y-1">
              <label className={labelClass}>Student Policy / Notice Message</label>
              <textarea
                rows={2}
                disabled={!isEditing}
                value={currentWifi.notes || ''}
                onChange={e => updateWifiField('notes', e.target.value)}
                placeholder="Notice for study students using this WiFi network..."
                className={`w-full px-4 py-2.5 rounded-xl font-medium text-xs leading-relaxed outline-none transition-all resize-none ${colors.inputBg(!isEditing)}`}
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: OFFICIAL PRINTABLE STANDEE / QR CODE PREVIEW */}
        <div className="lg:col-span-5 space-y-4">
          <div id="wifi-standee-printable" className="p-5 rounded-2xl border-2 border-teal-500/30 bg-gradient-to-b from-white via-slate-50 to-teal-50/20 dark:from-slate-900 dark:via-slate-900/90 dark:to-teal-950/20 shadow-lg text-center flex flex-col items-center relative overflow-hidden">
            {/* Corner Decorative ribbon */}
            <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 font-mono text-[9px] font-black uppercase">
              SCAN TO CONNECT
            </div>

            <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md mb-2">
              <Wifi className="w-5 h-5 animate-pulse" />
            </div>

            <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
              {settings.app_name || 'Super 100'} Wi-Fi Standee
            </h4>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Point any mobile camera to connect instantly
            </p>

            {/* QR Code Container */}
            <div className="my-4 p-3 bg-white rounded-2xl shadow-md border-2 border-teal-500/40 inline-block">
              <OfflineQrImg
                value={wifiQrData}
                size={320}
                margin={1}
                alt={`WiFi QR Code for ${currentWifi.ssid}`}
                className="w-48 h-48 sm:w-52 sm:h-52 object-contain rounded-lg"
              />
            </div>

            {/* Credential summary capsule */}
            <div className="w-full max-w-xs p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-mono text-left space-y-1 mb-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-sans text-[10px] uppercase font-bold">Network SSID:</span>
                <span className="font-black text-teal-700 dark:text-teal-400 truncate max-w-[150px]">{currentWifi.ssid}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-sans text-[10px] uppercase font-bold">Password:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 select-all truncate max-w-[150px]">{currentWifi.password}</span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                <span>Speed: {currentWifi.speedBandwidth || '300 Mbps'}</span>
                <span>Security: {currentWifi.securityType}</span>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2 w-full max-w-xs">
              <button
                type="button"
                onClick={handleSaveWifiQrPng}
                disabled={!qrDataUrl}
                className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-black dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save QR Code</span>
              </button>

              <button
                type="button"
                onClick={handlePrintWifiStandee}
                className="py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-black text-xs uppercase transition-all flex items-center justify-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Standee</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SCANNER MODAL FOR AUTO-FILLING WIFI VIA CAMERA OR IMAGE */}
      {isScannerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border-2 border-teal-500/50 shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="p-4 bg-gradient-to-r from-teal-600 to-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-white/20 rounded-xl">
                  <Camera className="w-5 h-5 text-white animate-pulse" />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-tight">
                    Scan WiFi / Router QR Code
                  </h4>
                  <p className="text-[11px] text-white/80">
                    Scan router sticker or WiFi QR to auto-fill
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseScanner}
                className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Camera Viewfinder */}
            <div className="p-4 space-y-3">
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-square flex items-center justify-center border-2 border-teal-500/40">
                <div id="wifi-camera-reader" className="w-full h-full object-cover" />

                {/* Overlaid Target Reticle */}
                <div className="absolute inset-8 border-2 border-dashed border-teal-400/80 rounded-2xl pointer-events-none flex items-center justify-center">
                  <div className="w-12 h-12 border-2 border-teal-300 rounded-lg opacity-40 animate-ping" />
                </div>

                {/* Scan Success Overlay */}
                {scanSuccessFeedback && (
                  <div className="absolute inset-0 bg-emerald-600/90 flex flex-col items-center justify-center text-white p-4 text-center animate-in zoom-in-95">
                    <CheckCircle2 className="w-14 h-14 text-white mb-2 animate-bounce" />
                    <h5 className="text-base font-black uppercase">WiFi QR Decoded!</h5>
                    <p className="text-xs font-mono font-bold mt-1">SSID: {scanSuccessFeedback.ssid}</p>
                    <p className="text-[11px] opacity-80">Auto-filling settings now...</p>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <p className="font-semibold">{cameraError}</p>
                </div>
              )}

              {/* Upload image alternative */}
              <div className="pt-1 flex items-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-teal-600" />
                  <span>Upload QR Photo from Gallery</span>
                </button>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                💡 <span className="font-bold">Tip:</span> Router stickers, mobile hotspot QRs, and printed barcodes are all supported. Point your camera directly at the code.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default WifiHotspotConfig;
