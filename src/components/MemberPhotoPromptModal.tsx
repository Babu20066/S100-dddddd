import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Upload,
  X,
  RotateCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  User as UserIcon,
  RefreshCw,
} from 'lucide-react';
import { AppTheme } from '../../UI';
import { AppSettings, User } from '../../types';
import { MockDb } from '../../services/mockDb';
import {
  compressAndCropToPassport,
  ProcessedPhotoResult,
} from '../utils/studentPhotoHelper';

interface MemberPhotoPromptModalProps {
  isOpen: boolean;
  user: User;
  theme: AppTheme;
  appSettings?: AppSettings | null;
  onPhotoUploaded: (updatedUser: User) => void;
  onSkip: () => void;
}

/**
 * Checks whether a member currently has a real, non-empty profile photo saved.
 * Returns false if photo is missing, blank, or cleared.
 */
export function hasValidMemberPhoto(user?: User | null): boolean {
  if (!user) return false;
  const raw = String(user.photoUrl || user.drivePhotoUrl || '').trim();
  if (!raw) return false;
  const lowered = raw.toLowerCase();
  if (
    lowered === 'null' ||
    lowered === 'undefined' ||
    lowered === 'none' ||
    lowered === 'n/a' ||
    lowered === 'na' ||
    lowered === 'false' ||
    lowered === '0' ||
    lowered === '-' ||
    lowered === 'default' ||
    lowered === 'placeholder'
  ) {
    return false;
  }
  return raw.length >= 6;
}

export const MemberPhotoPromptModal: React.FC<MemberPhotoPromptModalProps> = ({
  isOpen,
  user,
  theme,
  appSettings,
  onPhotoUploaded,
  onSkip,
}) => {
  const [previewPhoto, setPreviewPhoto] = useState<ProcessedPhotoResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadDone, setUploadDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live camera state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  }, []);

  // Reset internal state when closed or when user changes
  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      setIsCameraOpen(false);
      setCameraError(null);
      setPreviewPhoto(null);
      setErrorMsg(null);
      setIsProcessing(false);
      setIsSaving(false);
      setUploadDone(false);
    }
  }, [isOpen, user.id, stopCameraStream]);

  // Clean up camera stream on unmount
  useEffect(() => {
    return () => stopCameraStream();
  }, [stopCameraStream]);

  // Close on Escape (acts as Skip unless currently saving)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving && !uploadDone) {
        if (isCameraOpen) {
          stopCameraStream();
          setIsCameraOpen(false);
        } else {
          onSkip();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, uploadDone, isCameraOpen, stopCameraStream, onSkip]);

  const startCamera = async (facing: 'user' | 'environment' = cameraFacing) => {
    setErrorMsg(null);
    setCameraError(null);
    stopCameraStream();
    setIsCameraOpen(true);

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        throw new Error('Camera is not supported on this browser. Please upload from Gallery.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1080 },
          height: { ideal: 1440 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err: any) {
      setCameraError(
        err?.message || 'Camera permission denied. Please choose a photo from your device gallery.'
      );
    }
  };

  const handleFlipCamera = () => {
    const next = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(next);
    void startCamera(next);
  };

  const handleCapturePhoto = async () => {
    if (!videoRef.current) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to capture photo from camera.');

      if (cameraFacing === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const snapshot = canvas.toDataURL('image/jpeg', 0.94);

      stopCameraStream();
      setIsCameraOpen(false);

      const processed = await compressAndCropToPassport(snapshot, 360, 450, 0.84);
      setPreviewPhoto(processed);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Photo capture failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const processed = await compressAndCropToPassport(file, 360, 450, 0.84);
      setPreviewPhoto(processed);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process selected image. Please choose a JPG or PNG photo.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmUpload = async () => {
    if (!previewPhoto || isSaving) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const driveFolderId = appSettings?.googleDriveConfig?.folderId;
      const result = await MockDb.uploadStudentPhoto({
        userId: user.id,
        studentName: user.name,
        studentPhone: user.phone || '',
        photoSource: previewPhoto.dataUrl,
        driveFolderId,
      });

      if (!result.success) {
        throw new Error(result.message || 'Photo upload failed. Please try again.');
      }

      const updatedUser: User = result.user || {
        ...user,
        photoUrl: result.dataUrl || previewPhoto.dataUrl,
        photoEditLocked: true,
      };

      try {
        localStorage.setItem('SUPER100_USER_SNAPSHOT', JSON.stringify(updatedUser));
      } catch {}

      setUploadDone(true);
      window.setTimeout(() => {
        onPhotoUploaded(updatedUser);
      }, 900);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save photo right now. Please try again.');
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK' || isRoyal || isLuxury;

  const modalSurface = isRoyal
    ? 'bg-[#04102b] border-[#D4AF37]/40 text-slate-100'
    : isLuxury
    ? 'bg-[#120e0a] border-amber-500/35 text-amber-50'
    : isDark
    ? 'bg-[#0b1324] border-slate-700/80 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const subtleSurface = isDark
    ? 'bg-white/[0.04] border-white/10'
    : 'bg-slate-50 border-slate-200';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';

  const primaryBtn = isRoyal
    ? 'bg-[#D4AF37] hover:bg-[#e1be4c] text-slate-950'
    : isLuxury
    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
    : 'bg-teal-600 hover:bg-teal-500 text-white';

  const secondaryBtn = isDark
    ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
    : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-photo-prompt-title"
      className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        className={`relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border shadow-2xl flex flex-col ${modalSurface}`}
      >
        {/* Header */}
        <div
          className={`px-5 pt-5 pb-4 border-b flex items-start justify-between gap-3 ${
            isDark ? 'border-white/10' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <h2
              id="member-photo-prompt-title"
              className="font-display text-lg font-bold tracking-tight leading-snug text-balance"
            >
              Upload Your Profile Photo
            </h2>
            <p className={`text-xs mt-1 ${mutedText}`}>
              <span>{user.name}</span>
              {user.phone ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">{user.phone}</span>
                </>
              ) : null}
              <span aria-hidden="true"> · </span>
              <span>Passport 35×45 mm</span>
            </p>
          </div>

          {!isSaving && !uploadDone && (
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                setIsCameraOpen(false);
                onSkip();
              }}
              aria-label="Skip photo upload for now"
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${secondaryBtn}`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Success Confirmation View */}
          {uploadDone ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold">Photo Uploaded Successfully</h3>
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  आपकी पासपोर्ट फोटो सेव हो गई है। अब यह रिमाइंडर दोबारा नहीं दिखेगा।
                </p>
              </div>
            </div>
          ) : isCameraOpen ? (
            /* Inline Live Camera Capture */
            <div className="space-y-4">
              <div className="relative aspect-[3/4] w-full max-w-[280px] mx-auto rounded-xl overflow-hidden bg-black border border-slate-700">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    cameraFacing === 'user' ? '-scale-x-100' : ''
                  }`}
                />

                {/* Passport Face Guide Overlay */}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-5">
                  <div className="w-40 h-52 border-2 border-dashed border-white/80 rounded-[44px] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                </div>

                {cameraError && (
                  <div className="absolute inset-0 bg-slate-950/90 p-4 flex flex-col items-center justify-center text-center gap-2.5">
                    <AlertCircle className="w-7 h-7 text-rose-400" />
                    <p className="text-xs text-rose-200 leading-relaxed">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => void startCamera(cameraFacing)}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${primaryBtn}`}
                    >
                      Retry Camera
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setIsCameraOpen(false);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${secondaryBtn}`}
                >
                  Back
                </button>

                <button
                  type="button"
                  onClick={handleFlipCamera}
                  aria-label="Switch front or back camera"
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${secondaryBtn}`}
                >
                  <RotateCw className="w-4 h-4" />
                  <span>Flip</span>
                </button>

                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  disabled={isProcessing || Boolean(cameraError)}
                  className={`flex-1 min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 ${primaryBtn}`}
                >
                  {isProcessing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <span>Capture Photo</span>
                </button>
              </div>
            </div>
          ) : (
            /* Main Prompt & Upload View */
            <>
              <p className={`text-sm leading-relaxed ${mutedText}`}>
                आपकी प्रोफ़ाइल फोटो अभी अपलोड नहीं हुई है। कृपया अपनी पासपोर्ट साइज फोटो अपलोड करें ताकि आपका Digital ID Card, रसीद और लाइब्रेरी वेरिफिकेशन पूरा हो सके।
              </p>

              {/* Portrait Preview Frame */}
              <div className={`p-4 rounded-xl border flex flex-col items-center gap-3 ${subtleSurface}`}>
                <div
                  className={`w-32 h-40 rounded-xl border-2 overflow-hidden flex flex-col items-center justify-center relative ${
                    previewPhoto
                      ? 'border-emerald-500/70 bg-white dark:bg-slate-950'
                      : isDark
                      ? 'border-dashed border-slate-600 bg-slate-900/60'
                      : 'border-dashed border-slate-300 bg-white'
                  }`}
                >
                  {isProcessing ? (
                    <div className="flex flex-col items-center gap-2 text-center px-2">
                      <Loader2 className="w-6 h-6 animate-spin text-teal-500" />
                      <span className={`text-[11px] font-medium ${mutedText}`}>
                        Preparing photo...
                      </span>
                    </div>
                  ) : previewPhoto ? (
                    <img
                      src={previewPhoto.dataUrl}
                      alt={`${user.name} passport preview`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover select-none"
                    />
                  ) : (
                    <div className={`flex flex-col items-center gap-2 text-center px-3 ${mutedText}`}>
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center ${
                          isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <UserIcon className="w-6 h-6" />
                      </div>
                      <span className="text-[11px] font-medium leading-tight">
                        No photo uploaded yet
                      </span>
                    </div>
                  )}
                </div>

                {previewPhoto && (
                  <div className={`text-xs font-mono tabular-nums ${mutedText}`}>
                    Passport Ready · {previewPhoto.width}×{previewPhoto.height}px · {previewPhoto.sizeKB} KB
                  </div>
                )}

                {/* Camera / Gallery Picker Buttons */}
                <div className="w-full grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void startCamera('user')}
                    disabled={isProcessing || isSaving}
                    className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50 ${
                      previewPhoto ? secondaryBtn : `${primaryBtn} border-transparent`
                    }`}
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>{previewPhoto ? 'Retake Camera' : 'Take Photo'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessing || isSaving}
                    className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50 ${secondaryBtn}`}
                  >
                    {previewPhoto ? (
                      <RefreshCw className="w-4 h-4 shrink-0" />
                    ) : (
                      <Upload className="w-4 h-4 shrink-0" />
                    )}
                    <span>{previewPhoto ? 'Choose Another' : 'Upload Photo'}</span>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/jpg"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

              {errorMsg && (
                <div className="px-3.5 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Primary Save Action (shown once a photo is selected/captured) */}
              {previewPhoto && (
                <button
                  type="button"
                  onClick={handleConfirmUpload}
                  disabled={isSaving || isProcessing}
                  className={`w-full min-h-[46px] px-5 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all shadow-sm disabled:opacity-60 ${primaryBtn}`}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Uploading Photo...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save & Upload Photo</span>
                    </>
                  )}
                </button>
              )}

              {/* Footer Skip Option */}
              <div
                className={`pt-3 border-t flex flex-col sm:flex-row items-center justify-between gap-2.5 ${
                  isDark ? 'border-white/10' : 'border-slate-200'
                }`}
              >
                <p className={`text-[11px] leading-snug text-center sm:text-left ${mutedText}`}>
                  फोटो अपलोड होने तक लॉगिन पर यह संदेश फिर दिखाई देगा।
                </p>
                <button
                  type="button"
                  onClick={onSkip}
                  disabled={isSaving}
                  className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${secondaryBtn}`}
                >
                  Skip for Now
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MemberPhotoPromptModal;
