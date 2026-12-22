import React, { useState, useRef, useEffect } from 'react';
import { 
  Camera, Upload, Image as ImageIcon, Link as LinkIcon, Trash2, 
  Check, RefreshCw, Loader2, Sparkles, AlertCircle, Cloud, CloudCheck, 
  ExternalLink, Eye, RotateCw, CheckCircle2, User as UserIcon, Lock
} from 'lucide-react';
import { AppTheme } from '../../UI';
import { 
  compressAndCropToPassport, 
  convertGoogleDriveUrlToDirect,
  handleStudentPhotoError, 
  ProcessedPhotoResult 
} from '../utils/studentPhotoHelper';
import { MockDb } from '../../services/mockDb';
import { Role } from '../../types';
import { openStudentPhotoLightbox } from './StudentPhotoLightboxModal';
import { PhotoSkeletonLoader } from './SkeletonLoader';

interface StudentPhotoUploadBoxProps {
  currentPhotoUrl?: string;
  studentName?: string;
  studentPhone?: string;
  userId?: string;
  drivePhotoId?: string;
  drivePhotoUrl?: string;
  onPhotoChanged: (photoUrl: string, driveFileId?: string, driveUrl?: string) => void;
  theme?: AppTheme;
  driveFolderId?: string;
  compact?: boolean;
  label?: string;
  isLocked?: boolean;
  lockNotice?: string;
  hideDriveOptions?: boolean;
}

export const StudentPhotoUploadBox: React.FC<StudentPhotoUploadBoxProps> = ({
  currentPhotoUrl,
  studentName = 'Student',
  studentPhone = '',
  userId,
  drivePhotoId,
  drivePhotoUrl,
  onPhotoChanged,
  theme = 'STANDARD',
  driveFolderId,
  compact = false,
  label = 'STUDENT PASSPORT PHOTO / छात्र की पासपोर्ट फोटो',
  isLocked = false,
  lockNotice,
  hideDriveOptions
}) => {
  const shouldHideDrive = hideDriveOptions ?? (MockDb.getCurrentUser()?.role === Role.USER);
  const [photoUrl, setPhotoUrl] = useState<string>(currentPhotoUrl || '');
  const [isImageLoaded, setIsImageLoaded] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDriveSyncing, setIsDriveSyncing] = useState(false);
  const [driveSyncSuccess, setDriveSyncSuccess] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Live Camera states
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Link input toggle
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkInputVal, setLinkInputVal] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPhotoUrl(currentPhotoUrl || '');
    setIsImageLoaded(false);
  }, [currentPhotoUrl]);

  // Clean up camera on unmount or close
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (e) {}
      });
      streamRef.current = null;
    }
  };

  const startCamera = async (facing: 'user' | 'environment' = cameraFacing) => {
    if (isLocked) {
      setStatusMessage("फोटो अपडेट अनुमति मैट्रिक्स द्वारा लॉक है।");
      return;
    }
    setCameraError(null);
    stopCameraStream();
    setIsCameraOpen(true);

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser environment.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err: any) {
      console.error('Camera open failed:', err);
      setCameraError(err?.message || 'Camera permission denied or camera not found.');
    }
  };

  const handleFlipCamera = () => {
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    startCamera(nextFacing);
  };

  const handleCaptureSnapshot = async () => {
    if (!videoRef.current) return;
    setIsProcessing(true);
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context not available');

      // Mirror if front camera for natural selfie feel
      if (cameraFacing === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const snapshotDataUrl = canvas.toDataURL('image/jpeg', 0.95);

      // Stop camera
      stopCameraStream();
      setIsCameraOpen(false);

      // Process and optimize to passport size
      await applyPhotoSource(snapshotDataUrl);
    } catch (err: any) {
      console.error('Snapshot capture failed:', err);
      setStatusMessage('Capture failed: ' + err?.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isLocked) {
      setStatusMessage("फोटो अपडेट अनुमति मैट्रिक्स द्वारा लॉक है।");
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setStatusMessage('Compressing to passport photo standard...');
    try {
      await applyPhotoSource(file);
    } catch (err: any) {
      console.error('File process failed:', err);
      setStatusMessage('Photo processing error: ' + err?.message);
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyLink = async () => {
    if (isLocked) {
      setStatusMessage("फोटो अपडेट अनुमति मैट्रिक्स द्वारा लॉक है।");
      return;
    }
    if (!linkInputVal.trim()) return;
    setIsProcessing(true);
    try {
      const directUrl = convertGoogleDriveUrlToDirect(linkInputVal);
      setPhotoUrl(directUrl);
      onPhotoChanged(directUrl);
      setShowLinkInput(false);
      setLinkInputVal('');
      setStatusMessage('Linked photo applied successfully!');
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err: any) {
      setStatusMessage('Invalid photo URL: ' + err?.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const applyPhotoSource = async (source: File | Blob | string) => {
    setIsProcessing(true);
    setStatusMessage('Compressing to passport photo standard...');
    try {
      // 1. High-speed client-side crop & compression to 35:45 passport ratio
      const processed: ProcessedPhotoResult = await compressAndCropToPassport(source, 360, 450, 0.84);
      setPhotoUrl(processed.dataUrl);
      setIsImageLoaded(true);

      // 2. If student userId exists, trigger non-blocking background drive upload
      if (userId) {
        setIsDriveSyncing(true);
        setStatusMessage(
          shouldHideDrive
            ? 'Saving & syncing photo...'
            : 'Syncing photo in background to Google Drive...'
        );
        
        // Optimistically apply photo to UI in 0ms!
        onPhotoChanged(processed.dataUrl, drivePhotoId, drivePhotoUrl);

        // Run drive upload in background without freezing UI
        MockDb.uploadStudentPhoto({
          userId,
          studentName,
          studentPhone,
          photoSource: processed.dataUrl,
          driveFolderId
        }).then(syncResult => {
          setIsDriveSyncing(false);
          if (syncResult.success) {
            const finalUrl = syncResult.user?.photoUrl || processed.dataUrl;
            setPhotoUrl(finalUrl);
            onPhotoChanged(
              finalUrl,
              syncResult.driveInfo?.fileId || drivePhotoId,
              syncResult.driveInfo?.driveUrl || drivePhotoUrl
            );
            setDriveSyncSuccess(true);
            setStatusMessage(
              typeof navigator !== 'undefined' && !navigator.onLine
                ? '✅ Offline saved — ऑनलाइन आते ही Google Drive व Sheet में अपलोड होगा!'
                : shouldHideDrive
                  ? '✅ Photo saved & synced successfully!'
                  : (syncResult.isDriveSaved
                      ? '✅ Saved in Google Drive folder & USERS Sheet!'
                      : '✅ Saved in Local Cache! (Cloud sync running)')
            );
            setTimeout(() => setDriveSyncSuccess(false), 4000);
          } else {
            setStatusMessage('Photo saved locally: ' + (syncResult.message || 'Ready'));
          }
        }).catch(err => {
          setIsDriveSyncing(false);
          console.warn("Background drive sync error:", err);
          setStatusMessage('Photo saved offline in local cache.');
        });
      } else {
        // Unsaved user (e.g. creating brand new student)
        onPhotoChanged(processed.dataUrl);
        setStatusMessage(`Photo optimized (${processed.sizeKB} KB) • 35:45 Passport Size`);
      }

      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      console.error('Photo optimization error:', err);
      setStatusMessage('Failed to optimize photo: ' + err?.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualDriveSync = async () => {
    if (!photoUrl || !userId) return;
    setIsDriveSyncing(true);
    setStatusMessage('Uploading photo to Google Drive folder...');
    try {
      const syncResult = await MockDb.uploadStudentPhoto({
        userId,
        studentName,
        studentPhone,
        photoSource: photoUrl,
        driveFolderId
      });
      setIsDriveSyncing(false);
      if (syncResult.success && syncResult.driveInfo?.fileId) {
        setDriveSyncSuccess(true);
        const finalUrl = syncResult.user?.photoUrl || photoUrl;
        setPhotoUrl(finalUrl);
        onPhotoChanged(
          finalUrl,
          syncResult.driveInfo.fileId,
          syncResult.driveInfo.driveUrl
        );
        setStatusMessage('✅ Successfully uploaded to Google Drive Folder: ' + (syncResult.driveInfo.folderName || 'SUPER100_STUDENT_PHOTOS'));
        setTimeout(() => setDriveSyncSuccess(false), 4000);
      } else {
        setStatusMessage(syncResult.message || 'Drive sync queued for next background cycle.');
      }
    } catch (err: any) {
      setIsDriveSyncing(false);
      setStatusMessage('Drive upload error: ' + err?.message);
    }
  };

  const handleRemovePhoto = async () => {
    if (isLocked) {
      setStatusMessage("फोटो डिलीट अनुमति मैट्रिक्स द्वारा लॉक है।");
      return;
    }
    setPhotoUrl('');
    onPhotoChanged('', '', '');
    setStatusMessage('Removing photo...');
    if (userId) {
      try {
        await MockDb.removeStudentPhoto(userId);
        setStatusMessage(
          shouldHideDrive
            ? '✅ Photo removed.'
            : '✅ Photo cleared from profile and Google Drive.'
        );
      } catch (err: any) {
        setStatusMessage('Photo cleared locally.');
      }
    } else {
      setStatusMessage('Photo cleared.');
    }
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';
  const isDarkSurface = isDark || isRoyal || isLuxury;

  const isDriveConfigured = Boolean(drivePhotoId || drivePhotoUrl || (photoUrl && photoUrl.includes('googleusercontent.com')));

  const compactContainerClass = isRoyal
    ? 'bg-[#041438] border-[#D4AF37]/30 text-slate-100'
    : isLuxury
      ? 'bg-[#1a1510] border-amber-500/30 text-amber-50'
      : isDark
        ? 'bg-slate-900/90 border-slate-800 text-slate-100'
        : 'bg-slate-50 border-slate-200 text-slate-900';

  const compactIconBtnClass = isRoyal
    ? 'bg-[#081f52] hover:bg-[#0c296b] border-[#D4AF37]/35 text-[#FFE885]'
    : isLuxury
      ? 'bg-[#261e16] hover:bg-[#33271c] border-amber-500/30 text-amber-200'
      : isDark
        ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
        : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700';

  const compactPrimaryIconBtnClass = isRoyal
    ? 'bg-[#D4AF37] hover:brightness-110 border-[#D4AF37] text-slate-950'
    : isLuxury
      ? 'bg-amber-500 hover:brightness-110 border-amber-400 text-slate-950'
      : isDark
        ? 'bg-cyan-500 hover:bg-cyan-400 border-cyan-400 text-slate-950'
        : 'bg-teal-600 hover:bg-teal-500 border-teal-600 text-white';

  return (
    <div className="w-full space-y-2">
      {/* Hidden File Input (shared across compact & standard layouts) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/jpg"
        className="hidden"
        onChange={handleFileSelected}
      />

      {compact ? (
        /* COMPACT MOBILE-APP PHOTO ROW: Small Passport Thumbnail + Compact Icon Buttons */
        <div className={`rounded-2xl border p-2.5 space-y-2 transition-colors ${compactContainerClass}`}>
          <div className="flex items-center gap-3">
            {/* Small Passport Thumbnail (48x60px, 4:5 ratio) */}
            <button
              type="button"
              onClick={() => {
                if (photoUrl && isImageLoaded) {
                  openStudentPhotoLightbox({
                    photoUrl,
                    studentName,
                    studentPhone,
                    drivePhotoId,
                    drivePhotoUrl
                  });
                } else if (!isLocked) {
                  fileInputRef.current?.click();
                }
              }}
              title={photoUrl ? 'Tap to preview full photo' : 'Tap to upload passport photo'}
              className={`relative w-12 h-[60px] rounded-xl border overflow-hidden shrink-0 flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                photoUrl
                  ? 'border-emerald-500/60 bg-slate-950/10'
                  : isDarkSurface
                    ? 'border-dashed border-slate-600 bg-slate-950/40 text-slate-400'
                    : 'border-dashed border-slate-300 bg-white text-slate-400'
              }`}
            >
              {isProcessing || isDriveSyncing ? (
                <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
              ) : photoUrl ? (
                <>
                  {!isImageLoaded && <Loader2 className="w-4 h-4 animate-spin text-teal-500" />}
                  <img
                    src={convertGoogleDriveUrlToDirect(photoUrl)}
                    alt={studentName}
                    referrerPolicy="no-referrer"
                    onLoad={() => setIsImageLoaded(true)}
                    onError={(e) => {
                      if (handleStudentPhotoError(e, photoUrl, drivePhotoId)) return;
                      setIsImageLoaded(true);
                      setStatusMessage('Photo link failed to load.');
                    }}
                    className={`w-full h-full object-cover select-none ${isImageLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0'}`}
                  />
                  {isImageLoaded && (
                    <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-0.5">
                  <UserIcon className="w-4 h-4 opacity-75" />
                  <span className="text-[8px] font-semibold leading-none opacity-75">Photo</span>
                </div>
              )}
            </button>

            {/* Title & Quiet Metadata */}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold leading-snug truncate">
                Passport Photo · छात्र की फोटो
              </div>
              <div className={`text-[11px] truncate mt-0.5 ${isDarkSurface ? 'text-slate-400' : 'text-slate-500'}`}>
                {isLocked
                  ? 'Locked by admin'
                  : photoUrl
                    ? isDriveConfigured && !shouldHideDrive
                      ? 'Synced to Drive · Tap photo to zoom'
                      : 'Ready (35×45mm) · Tap photo to zoom'
                    : 'Optional · Auto ID & Receipt photo'}
              </div>
            </div>

            {/* Compact Small Icon Controls */}
            {isLocked ? (
              <div className="w-9 h-9 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0" title="Photo locked">
                <Lock className="w-4 h-4" />
              </div>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startCamera('user')}
                  disabled={isProcessing}
                  title="Take Photo with Camera / कैमरा"
                  aria-label="Take Photo with Camera"
                  className={`w-10 h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-50 ${compactPrimaryIconBtnClass}`}
                >
                  <Camera className="w-4 h-4" />
                  <span className="text-[8.5px] font-semibold leading-none">Cam</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                  title="Upload Photo File / फ़ाइल चुनें"
                  aria-label="Upload Photo File"
                  className={`w-10 h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-50 ${compactIconBtnClass}`}
                >
                  <Upload className="w-4 h-4 text-teal-500" />
                  <span className="text-[8.5px] font-semibold leading-none">File</span>
                </button>

                {!shouldHideDrive && (
                  <button
                    type="button"
                    onClick={() => setShowLinkInput(prev => !prev)}
                    title="Paste Drive or Image Link / लिंक"
                    aria-label="Paste Photo Link"
                    className={`w-10 h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer ${
                      showLinkInput
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : compactIconBtnClass
                    }`}
                  >
                    <LinkIcon className={`w-4 h-4 ${showLinkInput ? 'text-white' : 'text-indigo-400'}`} />
                    <span className="text-[8.5px] font-semibold leading-none">Link</span>
                  </button>
                )}

                {photoUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    title="Remove Photo / फोटो हटाएं"
                    aria-label="Remove Photo"
                    className="w-9 h-11 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Inline Drive Link Input (only when Link icon tapped) */}
          {!shouldHideDrive && showLinkInput && !isLocked && (
            <div className="flex items-center gap-1.5 pt-1">
              <input
                type="url"
                placeholder="Paste Drive or image link..."
                value={linkInputVal}
                onChange={e => setLinkInputVal(e.target.value)}
                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-mono outline-none ${
                  isDarkSurface ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                }`}
              />
              <button
                type="button"
                onClick={handleApplyLink}
                className="min-h-[38px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                Apply
              </button>
            </div>
          )}

          {statusMessage && (
            <p className="text-[11px] font-medium text-teal-600 dark:text-teal-400 truncate">
              {statusMessage}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* Label and Badge */}
          <div className="flex items-center justify-between">
            <label className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
              isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-cyan-400' : 'text-slate-700'
            }`}>
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </label>

            {isDriveConfigured && !shouldHideDrive ? (
              <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <CloudCheck className="w-3 h-3 text-emerald-500" /> Google Drive Synced
              </span>
            ) : photoUrl ? (
              <span className="text-[8.5px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                <Cloud className="w-3 h-3 text-amber-500" /> {shouldHideDrive ? 'Verified Passport Photo' : 'Local High-Def Photo'}
              </span>
            ) : null}
          </div>

          {/* Main Container */}
          <div className={`p-3 sm:p-4 rounded-2xl border flex flex-col sm:flex-row items-center gap-4 transition-all ${
            isRoyal ? 'bg-[#001438]/60 border-[#D4AF37]/30' :
            isLuxury ? 'bg-[#15151c] border-amber-500/30' :
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            {/* Passport Photo Frame (35mm x 45mm ~ 7:9 ratio) */}
            <div className="relative shrink-0">
              <div 
                onClick={() => {
                  if (photoUrl && isImageLoaded) {
                    openStudentPhotoLightbox({
                      photoUrl,
                      studentName,
                      studentPhone,
                      drivePhotoId,
                      drivePhotoUrl
                    });
                  }
                }}
                title={photoUrl ? 'Click to view full photo' : 'No photo uploaded'}
                className={`w-24 h-32 sm:w-28 sm:h-36 rounded-xl border-2 overflow-hidden shadow-md flex flex-col items-center justify-center relative transition-all ${
                photoUrl 
                  ? 'border-emerald-500/50 bg-white dark:bg-slate-950 cursor-zoom-in hover:scale-105' 
                  : 'border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40'
              }`}>
                {isProcessing ? (
                  <PhotoSkeletonLoader 
                    theme={theme} 
                    label="Compressing..." 
                    subLabel="Passport 35×45mm" 
                  />
                ) : isDriveSyncing ? (
                  <PhotoSkeletonLoader 
                    theme={theme} 
                    label="Cloud Upload..." 
                    subLabel={shouldHideDrive ? 'Optimizing & Saving...' : 'Google Drive Sync'} 
                  />
                ) : photoUrl ? (
                  <>
                    {!isImageLoaded && (
                      <PhotoSkeletonLoader 
                        theme={theme} 
                        label="Loading Photo..." 
                        subLabel="Fetching image..." 
                      />
                    )}
                    <img 
                      src={convertGoogleDriveUrlToDirect(photoUrl)} 
                      alt={studentName} 
                      referrerPolicy="no-referrer"
                      onLoad={() => setIsImageLoaded(true)}
                      onError={(e) => {
                        if (handleStudentPhotoError(e, photoUrl, drivePhotoId)) return;
                        setIsImageLoaded(true);
                        setStatusMessage('Image link failed to load. Try another photo.');
                      }}
                      className={`w-full h-full object-cover select-none transition-opacity duration-300 ${
                        isImageLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
                      }`}
                    />
                    {isImageLoaded && (
                      <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-xs text-[7px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-0.5 shadow-xs">
                        <CheckCircle2 className="w-2 h-2 text-emerald-400" /> PASSPORT
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center p-2 space-y-1 text-slate-400 dark:text-slate-500">
                    <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center mx-auto text-slate-400">
                      <UserIcon className="w-5 h-5" />
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-wider block">No Photo</span>
                    <span className="text-[7px] font-bold block opacity-70">Passport 35×45mm</span>
                  </div>
                )}
              </div>
            </div>

            {/* Action Controls */}
            <div className="flex-1 w-full space-y-2.5 text-left">
              {isLocked ? (
                <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 shadow-xs ${
                  isRoyal ? 'bg-[#001438]/80 border-[#D4AF37]/30 text-[#FFF8E7]' :
                  isLuxury ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' :
                  isDark ? 'bg-slate-800/80 border-slate-700 text-slate-200' :
                  'bg-amber-50/90 border-amber-200 text-amber-950'
                }`}>
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black uppercase tracking-wider text-xs">Photo Update & Delete Locked</span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-500 text-white tracking-wider">
                          LOCKED
                        </span>
                      </div>
                      <p className="text-[11px] font-medium opacity-85 mt-0.5">
                        {lockNotice || 'Permission Matrix द्वारा फोटो अपडेट व डिलीट लॉक है। यदि आपको फोटो बदलनी है तो लाइब्रेरी एडमिन से संपर्क करें।'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {/* Live Camera Button */}
                  <button
                    type="button"
                    onClick={() => startCamera('user')}
                    disabled={isProcessing}
                    className="px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer bg-teal-600 hover:bg-teal-500 text-white active:scale-95 disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Camera (कैमरा)</span>
                  </button>

                  {/* Choose File Button */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessing}
                    className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
                      isRoyal ? 'bg-[#002255] hover:bg-[#003377] text-[#FFF9E6] border-[#D4AF37]/40' :
                      isLuxury ? 'bg-neutral-800 hover:bg-neutral-700 text-amber-100 border-amber-500/30' :
                      isDark ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700' :
                      'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 text-teal-500" />
                    <span>Upload File (फ़ाइल)</span>
                  </button>

                  {/* Google Drive / Web Link Toggle (Admins only) */}
                  {!shouldHideDrive && (
                    <button
                      type="button"
                      onClick={() => setShowLinkInput(!showLinkInput)}
                      className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border shadow-sm transition-all cursor-pointer ${
                        showLinkInput
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      <LinkIcon className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Drive Link (लिंक)</span>
                    </button>
                  )}

                  {/* Manual Sync to Drive (Admins only) */}
                  {!shouldHideDrive && photoUrl && userId && !isDriveConfigured && (
                    <button
                      type="button"
                      onClick={handleManualDriveSync}
                      disabled={isDriveSyncing}
                      className="px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      {isDriveSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
                      <span>Save to Drive</span>
                    </button>
                  )}

                  {/* Remove Photo */}
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="px-2.5 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 border border-rose-500/20 transition-all cursor-pointer ml-auto"
                      title="Remove Photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Drive Link Input Box (Admins only) */}
              {!shouldHideDrive && showLinkInput && (
                <div className="flex gap-2 pt-1 animate-in fade-in duration-200">
                  <input 
                    type="text" 
                    placeholder="Paste Google Drive share link or image web link..."
                    value={linkInputVal}
                    onChange={e => setLinkInputVal(e.target.value)}
                    className={`flex-1 px-3 py-1.5 rounded-xl border text-xs font-mono outline-none ${
                      isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleApplyLink}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              )}

              {/* Help Description & Status Feedback */}
              <div className="space-y-1">
                <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
                  पासपोर्ट साइज फोटो (35mm x 45mm) रसीद (Receipt), पहचान पत्र (ID Card) व चेकिंग पोर्टल पर स्वतः प्रदर्शित होगी।
                </p>
                {statusMessage && (
                  <p className="text-[9.5px] font-black text-teal-600 dark:text-teal-400 flex items-center gap-1 animate-in fade-in duration-200">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{statusMessage}</span>
                  </p>
                )}
                {!shouldHideDrive && drivePhotoUrl && (
                  <a 
                    href={drivePhotoUrl} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="text-[9px] font-mono text-indigo-500 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open in Google Drive</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* LIVE CAMERA MODAL */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-[10050] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-slate-900 rounded-3xl border border-slate-700 overflow-hidden shadow-2xl flex flex-col">
            {/* Header */}
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-teal-500/20 text-teal-400">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-white">
                    Passport Photo Capture
                  </h3>
                  <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">
                    Position Face Inside The Guide
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-all cursor-pointer"
                  title="Switch Front/Back Camera"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setIsCameraOpen(false);
                  }}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Video Viewport with Passport Guide */}
            <div className="relative aspect-[3/4] bg-black flex items-center justify-center overflow-hidden">
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                muted 
                className={`w-full h-full object-cover ${cameraFacing === 'user' ? '-scale-x-100' : ''}`}
              />

              {/* Passport Face Oval Frame Guide */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6">
                <div className="w-48 h-64 border-2 border-dashed border-teal-400/80 rounded-[50px] shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] flex flex-col items-center justify-between p-3 relative">
                  <span className="text-[8px] font-black tracking-widest uppercase bg-teal-500 text-slate-950 px-2 py-0.5 rounded-full">
                    FACE / चेहरा
                  </span>
                  <div className="w-16 h-0.5 bg-teal-400/60 rounded-full mb-4"></div>
                </div>
                <p className="text-[9px] font-bold text-white/90 drop-shadow mt-3 uppercase tracking-wider">
                  Align face in frame and snap
                </p>
              </div>

              {cameraError && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-4 text-center space-y-2">
                  <AlertCircle className="w-8 h-8 text-rose-500" />
                  <p className="text-xs font-bold text-rose-400">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold uppercase"
                  >
                    Retry Camera
                  </button>
                </div>
              )}
            </div>

            {/* Capture Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setIsCameraOpen(false);
                }}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleCaptureSnapshot}
                disabled={isProcessing || !!cameraError}
                className="px-8 py-3 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:brightness-110 active:scale-95 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-teal-500/25 cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4 text-slate-950" />
                <span>Take Passport Photo</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentPhotoUploadBox;
