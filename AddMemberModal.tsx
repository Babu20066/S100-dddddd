import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  X, UserPlus, User as UserIcon, Smartphone, 
  Fingerprint, Loader2, Save, AlertCircle, CheckCircle, Armchair, Sparkles,
  Zap, ArrowRight, ShieldCheck, Check
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { User, Role, Seat } from './types';
import { AppTheme } from './UI';
import { MockDb } from './services/mockDb';
import { useBackHandler } from './src/utils/navigationManager';
import { formatCleanSeatNumber } from './src/utils/seatHelper';
import { StudentPhotoUploadBox } from './src/components/StudentPhotoUploadBox';

interface AddMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: AppTheme;
  currentUser: User;
  onSuccess: (user: User) => void;
  users: User[];
  targetSeat?: Seat | null;
}

const AddMemberModal: React.FC<AddMemberModalProps> = ({ 
  isOpen, onClose, theme, currentUser, onSuccess, users, targetSeat 
}) => {
  useBackHandler(isOpen, onClose, 40, 'addMemberModal');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [regForm, setRegForm] = useState({
      name: '',
      username: '',
      phone: '',
      pin: '',
      password: '123',
      photoUrl: '',
      drivePhotoId: '',
      drivePhotoUrl: ''
  });

  // State to hold live registry data from sheets/mockDb
  const [allUsers, setAllUsers] = useState<User[]>(users || []);
  const [allSeats, setAllSeats] = useState<Seat[]>([]);
  const [allBookings, setAllBookings] = useState<any[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(false);

  const formScrollRef = useRef<HTMLFormElement>(null);

  // Admin Optional Form Choice: Instant Direct Form (Quick Entry/Renew) vs Full Regular Activation Form
  type ActivationFormChoice = 'DIRECT_INSTANT' | 'FULL_FORM';
  const [selectedFormChoice, setSelectedFormChoice] = useState<ActivationFormChoice>(() => {
    try {
      const saved = localStorage.getItem('s100_add_member_form_choice');
      return saved === 'DIRECT_INSTANT' ? 'DIRECT_INSTANT' : 'FULL_FORM';
    } catch {
      return 'FULL_FORM';
    }
  });
  const handleChangeFormChoice = (choice: ActivationFormChoice) => {
    setSelectedFormChoice(choice);
    try {
      localStorage.setItem('s100_add_member_form_choice', choice);
    } catch {}
  };

  const resetForm = () => {
    setRegForm({ 
      name: '', 
      username: '', 
      phone: '', 
      pin: '', 
      password: '123',
      photoUrl: '',
      drivePhotoId: '',
      drivePhotoUrl: ''
    });
  };

  // Synchronize and fetch latest sheets data on modal open
  useEffect(() => {
    if (isOpen) {
      setAllUsers(users || []);
      let isMounted = true;
      const loadSheetData = async () => {
        setIsDataLoading(true);
        try {
          const [u, s, b] = await Promise.all([
            MockDb.getUsers(),
            MockDb.getSeats(),
            MockDb.getBookings()
          ]);
          if (isMounted) {
            if (Array.isArray(u) && u.length > 0) setAllUsers(u);
            if (Array.isArray(s)) setAllSeats(s);
            if (Array.isArray(b)) setAllBookings(b);
          }
        } catch (e) {
          console.warn("Failed to load fresh sheet data for AddMemberModal:", e);
        } finally {
          if (isMounted) setIsDataLoading(false);
        }
      };
      loadSheetData();

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, users]);

  // Quick lookup map: userId -> seat
  const seatByUserId = useMemo(() => {
    const map = new Map<string, Seat>();
    (allSeats || []).forEach(seat => {
      if (seat.currentUserId) map.set(seat.currentUserId, seat);
      if (seat.seattemporaryuserid) map.set(seat.seattemporaryuserid, seat);
    });
    return map;
  }, [allSeats]);

  // Quick lookup map: userId -> latest booking & membership info
  const latestBookingByUserId = useMemo(() => {
    const map = new Map<string, any>();
    (allBookings || []).forEach(bk => {
      if (!bk || !bk.userId) return;
      const existing = map.get(bk.userId);
      if (!existing || new Date(bk.endDate || bk.timestamp || 0) > new Date(existing.endDate || existing.timestamp || 0)) {
        map.set(bk.userId, bk);
      }
    });
    return map;
  }, [allBookings]);

  // AUTO-GENERATE USERNAME & PIN logic
  useEffect(() => {
    if (isOpen) {
        const cleanName = regForm.name.toLowerCase().replace(/\s+/g, '');
        const phoneSuffix = String(regForm.phone).slice(-4);
        const autoUsername = cleanName ? `${cleanName}${phoneSuffix}` : String(regForm.phone);
        
        setRegForm(prev => {
            const updates: any = {};
            if (autoUsername !== prev.username) {
                updates.username = autoUsername;
            }
            
            // Auto-fill PIN with first 4 digits of phone as requested ("saamne k 4 digit")
            const firstFour = String(regForm.phone).slice(0, 4);
            const prevFirstFour = String(prev.phone).slice(0, 4);
            
            if (regForm.phone.length >= 4) {
                if (prev.pin === '' || prev.pin === prevFirstFour) {
                    updates.pin = firstFour;
                }
            } else if (regForm.phone.length === 0) {
                if (prev.pin === prevFirstFour) {
                    updates.pin = '';
                }
            }

            if (Object.keys(updates).length > 0) {
                return { ...prev, ...updates };
            }
            return prev;
        });
    }
  }, [regForm.name, regForm.phone, isOpen]);

  const isRoyal = theme === 'ROYAL';
  const isLuxury = theme === 'LUXURY';
  const isDark = theme === 'DARK';
  const isStandard = theme === 'STANDARD';

  // Matched members from Sheet based on entered mobile number (clean digits / text query)
  const matchedMembers = useMemo(() => {
    const raw = regForm.phone.trim();
    if (raw.length < 2) return [];

    const cleanDigits = raw.replace(/\D/g, '');
    const queryText = raw.toLowerCase();
    const memberUsers = (allUsers || []).filter(u => u.role === Role.USER);

    return memberUsers
      .filter(u => {
        const rawPhone = String(u.phone || '').trim();
        const cleanPhone = rawPhone.replace(/\D/g, '');
        const n = String(u.name || '').trim().toLowerCase();
        const un = String(u.username || '').trim().toLowerCase();
        
        // Check phone digit match
        const phoneMatch = cleanDigits.length >= 2 && (
          cleanPhone.includes(cleanDigits) ||
          cleanPhone.endsWith(cleanDigits) ||
          cleanPhone.startsWith(cleanDigits) ||
          rawPhone.includes(raw)
        );

        // Check text match if user types name or characters
        const textMatch = queryText.length >= 3 && (n.includes(queryText) || un.includes(queryText));

        return phoneMatch || textMatch;
      })
      .sort((a, b) => {
        const pa = String(a.phone || '').replace(/\D/g, '');
        const pb = String(b.phone || '').replace(/\D/g, '');

        // 1. Exact phone match first
        if (cleanDigits.length >= 2) {
          if (pa === cleanDigits && pb !== cleanDigits) return -1;
          if (pb === cleanDigits && pa !== cleanDigits) return 1;

          // 2. Starts with query next
          if (pa.startsWith(cleanDigits) && !pb.startsWith(cleanDigits)) return -1;
          if (pb.startsWith(cleanDigits) && !pa.startsWith(cleanDigits)) return 1;
        }

        // 3. Inactive members first to easily reactivate directly
        if (a.status === 'INACTIVE' && b.status !== 'INACTIVE') return -1;
        if (b.status === 'INACTIVE' && a.status !== 'INACTIVE') return 1;

        return (a.name || '').localeCompare(b.name || '');
      })
      .slice(0, 15);
  }, [regForm.phone, allUsers]);

  // Exact 10-digit match check
  const exactMatchUser = useMemo(() => {
    const cleanDigits = regForm.phone.replace(/\D/g, '');
    if (cleanDigits.length !== 10) return null;
    return allUsers.find(u => {
      const p = String(u.phone || '').replace(/\D/g, '');
      return p === cleanDigits && u.role === Role.USER;
    }) || null;
  }, [regForm.phone, allUsers]);

  // Handler to select a member from the matched list (or exact match)
  // Re-activates inactive member if needed, and opens Membership Activation Form directly!
  const handleSelectMember = async (targetMember: User, formChoiceOverride?: ActivationFormChoice) => {
    const chosenForm = formChoiceOverride || selectedFormChoice;
    handleChangeFormChoice(chosenForm);
    setIsSubmitting(true);
    try {
      let finalUser: User = { ...targetMember };

      // 1. If member is INACTIVE, make them ACTIVE directly in database & sheet
      if (targetMember.status === 'INACTIVE') {
        await MockDb.updateUser(targetMember.id, { 
          status: 'ACTIVE' 
        }, currentUser.id, 'Add Member Direct Activation');

        await MockDb.createLog(
          'MEMBER_ACTIVATED', 
          `Member ${targetMember.name} (${targetMember.phone}) activated via Add Member module by ${currentUser.name}.`, 
          currentUser.id, 
          {
            hindiDesc: `सदस्य सक्रिय: ऐड मेंबर मॉड्यूल से निष्क्रिय सदस्य "${targetMember.name}" (${targetMember.phone}) को तत्काल सक्रिय किया गया।`,
            latest: `Name: ${targetMember.name} | Phone: ${targetMember.phone} | Status: ACTIVE`,
            targetName: targetMember.name,
            entityId: targetMember.id,
            module: 'USERS'
          }
        );
        finalUser.status = 'ACTIVE';

        // Update local users array
        setAllUsers(prev => prev.map(u => u.id === targetMember.id ? { ...u, status: 'ACTIVE' } : u));
      }

      // 2. Attach target seat (if provided) & preferred form mode chosen by Admin
      const memberToSend = {
        ...(targetSeat
          ? { ...finalUser, targetSeatId: targetSeat.id, targetSeatNumber: targetSeat.seatNumber }
          : finalUser),
        preferredActivationForm: chosenForm
      } as User;

      // Clear any previous backed-out member draft so this selected member opens cleanly
      try {
        localStorage.removeItem('super100_activation_form_draft');
      } catch (e) {}

      // 3. Close Add Member modal and open chosen Activation Form directly
      onClose();
      resetForm();
      onSuccess(memberToSend);
    } catch (error) {
      console.error("Failed to select/activate member:", error);
      setFormError("सदस्य सक्रिय करने में त्रुटि आई। कृपया पुनः प्रयास करें।");
    } finally {
      setIsSubmitting(false);
    }
  };

  const [formError, setFormError] = useState<string | null>(null);

  // Direct Form Submission (supports both Direct Instant Form & Full Regular Form)
  const submitRegistrationWithMode = async (formChoiceOverride?: ActivationFormChoice) => {
    const chosenForm = formChoiceOverride || selectedFormChoice;
    handleChangeFormChoice(chosenForm);
    setFormError(null);
    if (!regForm.name || !regForm.phone || !regForm.pin) {
        setFormError("कृपया सभी आवश्यक फ़ील्ड भरें (नाम, मोबाइल नंबर, पिन)।");
        return;
    }

    if (regForm.phone.length < 10) {
        setFormError("मोबाइल नंबर पूरे 10 अंकों का होना चाहिए।");
        return;
    }

    // Check if user already exists in Sheet/Database (normalized 10-digit phone check)
    const cleanTargetPhone = String(regForm.phone || '').replace(/\D/g, '').slice(-10);
    const existingUser = allUsers.find(u => {
      const uPhone = String(u.phone || '').replace(/\D/g, '').slice(-10);
      return uPhone === cleanTargetPhone && cleanTargetPhone.length === 10 && u.role === Role.USER;
    });
    if (existingUser) {
      // Direct activate if inactive, and directly open chosen Activation Form!
      await handleSelectMember(existingUser, chosenForm);
      return;
    }

    // Brand New Member Registration (Single Atomic Sync with status: 'ACTIVE')
    setIsSubmitting(true);
    try {
        const newUser = await MockDb.registerUser({
            name: regForm.name.trim(),
            username: regForm.username || regForm.phone.trim(),
            phone: regForm.phone.trim(),
            pin: regForm.pin.trim(),
            password: regForm.password || '123',
            role: Role.USER,
            status: 'ACTIVE',
            photoUrl: regForm.photoUrl || '',
            drivePhotoId: regForm.drivePhotoId || '',
            drivePhotoUrl: regForm.drivePhotoUrl || '',
            photoEditLocked: Boolean(regForm.photoUrl && regForm.photoUrl.trim().length > 0) // Lock if photo provided, else keep unlocked
        }, currentUser.id);


        if (regForm.photoUrl && !regForm.drivePhotoId) {
          MockDb.uploadStudentPhoto({
            userId: newUser.id,
            studentName: newUser.name,
            studentPhone: newUser.phone,
            photoSource: regForm.photoUrl
          }).catch(e => console.warn('Drive photo sync note:', e));
        }

        await MockDb.createLog('DIRECT_ADMISSION', `Admin ${currentUser.name} performed direct admission for ${regForm.name}.`, currentUser.id, {
            hindiDesc: `प्रत्यक्ष प्रवेश: संचालक ${currentUser.name} द्वारा "${regForm.name}" का पंजीकरण और पहचान सत्यापन सफलतापूर्वक किया गया है।`,
            latest: `Name: ${regForm.name} | Phone: ${regForm.phone} | PIN: ${regForm.pin} | Role: MEMBER`
        });

        const memberToSend = {
          ...(targetSeat 
            ? { ...newUser, targetSeatId: targetSeat.id, targetSeatNumber: targetSeat.seatNumber }
            : newUser),
          preferredActivationForm: chosenForm
        } as User;

        // Clear any previous backed-out member draft so the newly registered member opens cleanly
        try {
          localStorage.removeItem('super100_activation_form_draft');
        } catch (e) {}

        onClose();
        resetForm();
        onSuccess(memberToSend);
    } catch (e) {
        setFormError("पंजीकरण विफल रहा। कृपया पुनः प्रयास करें।");
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleDirectRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRegistrationWithMode(selectedFormChoice);
  };

  // Theme-specific styling classes (Modern Executive Bento + Mobile App Sheet across all 5 themes)
  const isDarkSurface = isRoyal || isLuxury || isDark;

  const sheetContainerClass = isRoyal
    ? 'bg-[#030f2b] border-t sm:border border-[#D4AF37]/35 text-slate-100 shadow-2xl'
    : isLuxury
      ? 'bg-[#14100b] border-t sm:border border-amber-500/35 text-amber-50 shadow-2xl'
      : isDark
        ? 'bg-[#0b1120] border-t sm:border border-slate-800 text-slate-100 shadow-2xl'
        : 'bg-white border-t sm:border border-slate-200 text-slate-900 shadow-2xl';

  const headerSurfaceClass = isRoyal
    ? 'bg-[#041438] border-b border-[#D4AF37]/25'
    : isLuxury
      ? 'bg-[#1a140d] border-b border-amber-500/25'
      : isDark
        ? 'bg-slate-950/90 border-b border-slate-800'
        : 'bg-white border-b border-slate-200';

  const footerSurfaceClass = isRoyal
    ? 'bg-[#041438]/95 border-t border-[#D4AF37]/25'
    : isLuxury
      ? 'bg-[#1a140d]/95 border-t border-amber-500/25'
      : isDark
        ? 'bg-slate-950/95 border-t border-slate-800'
        : 'bg-white/95 border-t border-slate-200';

  const sectionCardClass = isRoyal
    ? 'bg-[#061842]/75 border border-[#D4AF37]/20'
    : isLuxury
      ? 'bg-[#1d1711] border border-amber-500/20'
      : isDark
        ? 'bg-slate-900/75 border border-slate-800'
        : 'bg-slate-50/90 border border-slate-200/90';

  const mutedText = isDarkSurface ? 'text-slate-400' : 'text-slate-500';

  const accentText = isRoyal
    ? 'text-[#FFE885]'
    : isLuxury
      ? 'text-amber-400'
      : isDark
        ? 'text-cyan-400'
        : 'text-teal-700';

  const inputClass = isRoyal
    ? 'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D4AF37]/30 bg-[#020c24] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25 text-sm font-semibold outline-none transition-colors'
    : isLuxury
      ? 'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-amber-500/30 bg-[#120e09] text-amber-50 placeholder:text-amber-200/35 focus:border-amber-400 focus:ring-2 focus:ring-amber-500/25 text-sm font-semibold outline-none transition-colors'
      : isDark
        ? 'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 text-sm font-semibold outline-none transition-colors'
        : 'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-sm font-semibold outline-none transition-colors';

  const readOnlyInputClass = isRoyal
    ? 'w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[#D4AF37]/20 bg-[#020c24]/70 text-[#FFE885]/85 text-xs font-mono font-semibold outline-none cursor-not-allowed'
    : isLuxury
      ? 'w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-amber-500/20 bg-[#120e09]/70 text-amber-300/85 text-xs font-mono font-semibold outline-none cursor-not-allowed'
      : isDark
        ? 'w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-950/70 text-cyan-300/85 text-xs font-mono font-semibold outline-none cursor-not-allowed'
        : 'w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 text-xs font-mono font-semibold outline-none cursor-not-allowed';

  const iconClass = isRoyal
    ? 'text-[#D4AF37]'
    : isLuxury
      ? 'text-amber-400'
      : isDark
        ? 'text-cyan-400'
        : 'text-teal-600';

  const primaryCtaClass = isRoyal
    ? 'bg-gradient-to-r from-[#FFE885] via-[#D4AF37] to-[#B8891F] text-slate-950'
    : isLuxury
      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950'
      : isDark
        ? 'bg-gradient-to-r from-cyan-400 to-teal-500 text-slate-950'
        : 'bg-teal-600 hover:bg-teal-700 text-white';

  const requiredFilledCount =
    (regForm.phone.length === 10 ? 1 : 0) +
    (regForm.name.trim().length > 0 ? 1 : 0) +
    (regForm.pin.trim().length >= 4 ? 1 : 0);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[10001] flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
      data-ai-contrast-ignore="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        className={`w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[88vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl ${sheetContainerClass}`}
      >
        {/* MOBILE BOTTOM-SHEET DRAG HANDLE + COMPACT APP HEADER */}
        <div className={`shrink-0 px-4 pt-2 sm:pt-3.5 pb-3 ${headerSurfaceClass}`}>
          <div className="w-10 h-1 rounded-full bg-slate-400/40 mx-auto mb-2.5 sm:hidden" />

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isRoyal
                    ? 'bg-[#D4AF37]/15 text-[#FFE885]'
                    : isLuxury
                      ? 'bg-amber-500/15 text-amber-400'
                      : isDark
                        ? 'bg-cyan-500/15 text-cyan-400'
                        : 'bg-teal-50 text-teal-700'
                }`}
              >
                <UserPlus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold tracking-tight leading-tight truncate">
                  Add Member · नया प्रवेश
                </h3>
                <p className={`text-xs truncate mt-0.5 ${mutedText}`}>
                  Step 1 of 2 · <span className="font-mono tabular-nums">{requiredFilledCount}/3</span> required
                  {targetSeat ? ` · Seat #${targetSeat.seatNumber}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Add Member Form"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isDarkSurface ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* SCROLLABLE FORM BODY (Auto-adjusts active focused input above mobile keyboard) */}
        <form
          ref={formScrollRef}
          id="s100-add-member-form"
          data-keyboard-scroll-container="true"
          onSubmit={handleDirectRegistration}
          className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-3.5 custom-scrollbar"
        >
          {formError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-500 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFormError(null)}
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Target Seat Summary Strip (when opened directly from a seat) */}
          {targetSeat && (
            <div className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs ${sectionCardClass}`}>
              <div className="flex items-center gap-2 min-w-0">
                <Armchair className={`w-4 h-4 shrink-0 ${iconClass}`} />
                <span className="font-semibold truncate">Selected Seat</span>
              </div>
              <span className={`font-mono font-bold tabular-nums shrink-0 ${accentText}`}>
                #{targetSeat.seatNumber} · {targetSeat.cabinId || 'General'}
              </span>
            </div>
          )}

          {/* SECTION 1: UPWARD REFERENCE MATCH PANEL + MOBILE NUMBER INPUT */}
          <div className={`rounded-2xl p-3 space-y-2 ${sectionCardClass}`}>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="add-member-phone" className="text-xs font-semibold flex items-center gap-1.5">
                <span className={`font-mono text-[11px] ${accentText}`}>01.</span>
                <span>Mobile Number · मोबाइल नंबर *</span>
              </label>
              <span className={`text-[11px] font-mono tabular-nums ${regForm.phone.length === 10 ? 'text-emerald-500 font-bold' : mutedText}`}>
                {isDataLoading ? 'Syncing...' : `${regForm.phone.length}/10`}
              </span>
            </div>

            {/* UPWARD REFERENCE LIST PANEL (Opens directly ABOVE the Mobile Number input so keyboard never hides it) */}
            <AnimatePresence initial={false}>
              {(exactMatchUser || (regForm.phone.length >= 2 && matchedMembers.length > 0)) && (
                <motion.div
                  key="upward-reference-panel"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className="space-y-1.5"
                >
                  {/* Exact 10-Digit Match Quick Action Bar */}
                  {exactMatchUser && (
                    <div
                      className={`p-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                        isDarkSurface
                          ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold min-w-0">
                        <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span className="truncate">
                          {exactMatchUser.name} ({exactMatchUser.status === 'INACTIVE' ? 'Inactive' : 'Registered'})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleSelectMember(exactMatchUser, 'DIRECT_INSTANT')}
                          className="min-h-[32px] px-2.5 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                        >
                          <Zap className="w-3 h-3 fill-slate-950" />
                          <span>Direct</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleSelectMember(exactMatchUser, 'FULL_FORM')}
                          className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                        >
                          <span>Full Form</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Compact Scrollable Existing Members Reference List (3-4 rows cleanly visible above keyboard) */}
                  {regForm.phone.length >= 2 && matchedMembers.length > 0 && (
                    <div
                      className={`rounded-xl border p-2 space-y-1.5 ${
                        isRoyal
                          ? 'bg-[#020c24]/95 border-[#D4AF37]/30'
                          : isLuxury
                            ? 'bg-[#120d08]/95 border-amber-500/30'
                            : isDark
                              ? 'bg-slate-950/95 border-cyan-500/25'
                              : 'bg-white border-teal-200/90 shadow-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between px-0.5 text-[11px]">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          Matching Members ({matchedMembers.length})
                        </span>
                        <span className={`text-[10.5px] ${mutedText}`}>Tap to open</span>
                      </div>

                      <div className="space-y-1 max-h-[196px] overflow-y-auto overscroll-contain custom-scrollbar pr-0.5">
                        {matchedMembers.map(member => {
                          const isInactive = member.status === 'INACTIVE';
                          const assignedSeat = seatByUserId.get(member.id);
                          const latestBk = latestBookingByUserId.get(member.id);
                          const cleanSeat = assignedSeat
                            ? formatCleanSeatNumber(assignedSeat.seatNumber, allSeats) || assignedSeat.seatNumber
                            : null;
                          const todayStr = new Date().toISOString().split('T')[0];
                          const isBookingActive =
                            latestBk &&
                            latestBk.status !== 'CANCELLED' &&
                            (latestBk.endDate ? latestBk.endDate.split('T')[0] >= todayStr : false);

                          return (
                            <button
                              key={member.id}
                              type="button"
                              onClick={() => handleSelectMember(member)}
                              className={`w-full min-h-[46px] px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors active:scale-[0.99] cursor-pointer ${
                                isDarkSurface
                                  ? 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/75'
                                  : 'bg-slate-50/90 hover:bg-teal-50/60 border-slate-200/90'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                    isInactive
                                      ? 'bg-amber-500/20 text-amber-500'
                                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {member.name ? member.name.charAt(0).toUpperCase() : <UserIcon className="w-3.5 h-3.5" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold leading-tight truncate">
                                    {member.name || 'Member'}
                                  </div>
                                  <div className={`text-[10.5px] font-mono tabular-nums truncate mt-0.5 ${mutedText}`}>
                                    {member.phone || 'N/A'} · {cleanSeat ? `#${cleanSeat}` : 'No seat'} ·{' '}
                                    <span className={isInactive ? 'text-amber-500 font-semibold' : 'text-emerald-500 font-semibold'}>
                                      {isInactive ? 'Inactive' : isBookingActive ? 'Active' : 'Expired'}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <span
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold whitespace-nowrap shrink-0 flex items-center gap-0.5 ${
                                  isInactive
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-teal-600 text-white'
                                }`}
                              >
                                <span>{isInactive ? 'Activate' : 'Open'}</span>
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Mobile Number Input (Anchored right below the upward match panel) */}
            <div className="relative">
              <Smartphone className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${iconClass}`} />
              <input
                id="add-member-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                maxLength={10}
                autoFocus
                placeholder="10-digit mobile number डालें"
                className={`${inputClass} pl-10 pr-10 font-mono tracking-wider tabular-nums`}
                value={regForm.phone}
                onChange={e => setRegForm({ ...regForm, phone: e.target.value.replace(/\D/g, '') })}
                required
              />
              {regForm.phone && (
                <button
                  type="button"
                  onClick={() => setRegForm({ ...regForm, phone: '', username: '', pin: '' })}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title="Clear number"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Subtle New Number Hint when no existing matches found */}
            {regForm.phone.length >= 4 && matchedMembers.length === 0 && (
              <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 px-0.5">
                New mobile number · नीचे नाम भरकर नया प्रवेश दर्ज करें।
              </p>
            )}
          </div>

          {/* SECTION 2: STUDENT DETAILS + COMPACT PASSPORT PHOTO */}
          <div className={`rounded-2xl p-3 space-y-3 ${sectionCardClass}`}>
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <span className={`font-mono text-[11px] ${accentText}`}>02.</span>
              <span>Student Details &amp; Photo · छात्र विवरण</span>
            </div>

            {/* Full Name */}
            <div className="space-y-1">
              <label htmlFor="add-member-name" className={`text-[11px] font-semibold block px-0.5 ${mutedText}`}>
                Full Name · पूरा नाम *
              </label>
              <div className="relative">
                <UserIcon className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${iconClass}`} />
                <input
                  id="add-member-name"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Rahul Sharma"
                  className={`${inputClass} pl-10`}
                  value={regForm.name}
                  onChange={e => setRegForm({ ...regForm, name: e.target.value })}
                  required
                />
              </div>
            </div>

            {/* Compact Side-by-Side Security PIN + Auto System ID */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="add-member-pin" className={`text-[11px] font-semibold block px-0.5 ${mutedText}`}>
                  Login PIN · पिन *
                </label>
                <div className="relative">
                  <Fingerprint className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${iconClass}`} />
                  <input
                    id="add-member-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="4-6 Digits"
                    className={`${inputClass} pl-9 font-mono tracking-widest tabular-nums`}
                    value={regForm.pin}
                    onChange={e => setRegForm({ ...regForm, pin: e.target.value.replace(/\D/g, '') })}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="add-member-sysid" className={`text-[11px] font-semibold block px-0.5 ${mutedText}`}>
                  Auto Login ID
                </label>
                <div className="relative">
                  <Sparkles className={`absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 opacity-60 ${iconClass}`} />
                  <input
                    id="add-member-sysid"
                    readOnly
                    type="text"
                    placeholder="Auto generated"
                    className={`${readOnlyInputClass} pl-8`}
                    value={regForm.username}
                  />
                </div>
              </div>
            </div>

            {/* Compact Student Passport Photo Box (Small Photo Preview + Small Icon Controls) */}
            <StudentPhotoUploadBox
              compact={true}
              currentPhotoUrl={regForm.photoUrl}
              studentName={regForm.name || 'Student'}
              studentPhone={regForm.phone}
              onPhotoChanged={(url, driveId, dUrl) => {
                setRegForm(prev => ({
                  ...prev,
                  photoUrl: url,
                  drivePhotoId: driveId || prev.drivePhotoId,
                  drivePhotoUrl: dUrl || prev.drivePhotoUrl
                }));
              }}
              theme={theme}
            />
          </div>

          {/* SECTION 3: NEXT ACTIVATION FORM CHOICE (SEGMENTED CONTROL) */}
          <div className={`rounded-2xl p-3 space-y-2 ${sectionCardClass}`}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <span className={`font-mono text-[11px] ${accentText}`}>03.</span>
                <span>Next Form · आगे कौन सा फॉर्म खोलें</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleChangeFormChoice('DIRECT_INSTANT')}
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  selectedFormChoice === 'DIRECT_INSTANT'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-300'
                    : isDarkSurface
                      ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                      : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>Direct Form</span>
                  </span>
                  {selectedFormChoice === 'DIRECT_INSTANT' && <Check className="w-3.5 h-3.5 shrink-0" />}
                </div>
                <div className={`text-[10.5px] truncate mt-0.5 ${mutedText}`}>तेज़ 1-पेज एंट्री</div>
              </button>

              <button
                type="button"
                onClick={() => handleChangeFormChoice('FULL_FORM')}
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  selectedFormChoice === 'FULL_FORM'
                    ? isRoyal
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FFE885]'
                      : 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                    : isDarkSurface
                      ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                      : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Full Form</span>
                  </span>
                  {selectedFormChoice === 'FULL_FORM' && <Check className="w-3.5 h-3.5 shrink-0" />}
                </div>
                <div className={`text-[10.5px] truncate mt-0.5 ${mutedText}`}>पूरा रेगुलर फॉर्म</div>
              </button>
            </div>
          </div>
        </form>

        {/* STICKY THUMB-ZONE ACTION BAR */}
        <div className={`shrink-0 px-4 py-3 pb-safe backdrop-blur-md ${footerSurfaceClass}`}>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => submitRegistrationWithMode('DIRECT_INSTANT')}
              className="min-h-[46px] px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {isSubmitting && selectedFormChoice === 'DIRECT_INSTANT' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Zap className="w-4 h-4 fill-slate-950 shrink-0" />
              )}
              <span>Direct Form</span>
            </button>

            <button
              type="submit"
              form="s100-add-member-form"
              disabled={isSubmitting}
              onClick={() => handleChangeFormChoice('FULL_FORM')}
              className={`min-h-[46px] px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-md transition-transform active:scale-[0.98] disabled:opacity-50 cursor-pointer whitespace-nowrap ${primaryCtaClass}`}
            >
              {isSubmitting && selectedFormChoice === 'FULL_FORM' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Save className="w-4 h-4 shrink-0" />
              )}
              <span>Save &amp; Full Form</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddMemberModal;
