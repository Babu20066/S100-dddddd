
import React, { useState, useEffect, useMemo } from 'react';
import { User, Role } from './types';
import { X, User as UserIcon, Lock, CheckCircle, ShieldAlert, Loader2, ShieldCheck } from 'lucide-react';
import { AppTheme } from './UI';
import { useBackHandler } from './src/utils/navigationManager';
import { MockDb } from './services/mockDb';
import { StudentPhotoUploadBox } from './src/components/StudentPhotoUploadBox';

interface MemberEditViewProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, updates: Partial<User>) => Promise<void>;
  member: User | null;
  theme: AppTheme;
  currentUser: User;
  users?: User[];
}

const MemberEditView: React.FC<MemberEditViewProps> = ({ isOpen, onClose, onSave, member, theme, currentUser, users = [] }) => {
  useBackHandler(isOpen, onClose, 40, 'memberEditView');

  const [formData, setFormData] = useState<Partial<User>>({});
  const [loading, setLoading] = useState(false);
  const [refSearchText, setRefSearchText] = useState('');
  const [showRefDropdown, setShowRefDropdown] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  useEffect(() => {
    if (member) {
      setFormData({ ...member });
      setRefSearchText(member.parentIdname || '');
      setFormNotice(null);
    }
  }, [member]);

  const hasActiveBooking = useMemo(() => {
    if (!member) return false;
    return MockDb.hasCurrentApprovedBooking(member.id, member.phone);
  }, [member]);

  const filteredSponsors = React.useMemo(() => {
    if (!refSearchText) return [];
    const query = refSearchText.toLowerCase();
    const seen = new Set<string>();
    return (users || []).filter(u => {
      if (!u || u.id === member?.id) return false;
      if (!u.id || seen.has(u.id)) return false;
      seen.add(u.id);
      return (String(u.name || '').toLowerCase().includes(query) || 
              String(u.phone || '').includes(query));
    }).slice(0, 5);
  }, [refSearchText, users, member?.id]);

  if (!isOpen || !member) return null;

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK' || isLuxury || isRoyal;

  const cardBg = isLuxury
    ? 'bg-[#121212] border-amber-500/35 text-neutral-100'
    : isRoyal
      ? 'bg-[#031236] border-[#D4AF37]/40 text-slate-100'
      : isDark
        ? 'bg-slate-900 border-slate-700 text-slate-100'
        : 'bg-white border-slate-200 text-slate-900 shadow-2xl';
  const inputBg = isLuxury
    ? 'bg-neutral-900 border-neutral-700 text-neutral-100 placeholder:text-neutral-500 focus:border-amber-400'
    : isRoyal
      ? 'bg-slate-900/90 border-[#D4AF37]/30 text-slate-100 placeholder:text-slate-400 focus:border-[#D4AF37]'
      : isDark
        ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-teal-400'
        : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white';
  const labelColor = isLuxury ? 'text-amber-400 font-black' : isRoyal ? 'text-[#FFE885] font-black' : isDark ? 'text-teal-400 font-black' : 'text-slate-900 font-black';
  const fieldLabelClass = isLuxury
    ? 'text-neutral-300 font-bold text-[10px] uppercase tracking-wider mb-1.5 block'
    : isRoyal
      ? 'text-slate-300 font-bold text-[10px] uppercase tracking-wider mb-1.5 block'
      : isDark
        ? 'text-slate-300 font-bold text-[10px] uppercase tracking-wider mb-1.5 block'
        : 'text-slate-700 font-bold text-[10px] uppercase tracking-wider mb-1.5 block';

  const isRoleModificationAllowed = currentUser.role === Role.MASTER;

  const handleAction = async () => {
    setFormNotice(null);
    if (!formData.name || !formData.phone || !formData.pin || !formData.password) {
      setFormNotice('Name, Phone, PIN and Password are required for system sync.');
      return;
    }
    setLoading(true);
    try {
      const targetStatus = hasActiveBooking && formData.status === 'INACTIVE' ? 'ACTIVE' : formData.status;

      await onSave(member.id, {
          name: formData.name,
          phone: formData.phone,
          pin: formData.pin,
          password: formData.password,
          role: formData.role,
          status: targetStatus,
          parentId: formData.parentId,
          parentIdname: formData.parentIdname,
          photoUrl: formData.photoUrl,
          drivePhotoId: formData.drivePhotoId,
          drivePhotoUrl: formData.drivePhotoUrl
      });
      if (typeof localStorage !== 'undefined' && currentUser?.id === member.id && formData.pin) {
          localStorage.setItem('SUPER100_AUTH_PIN', String(formData.pin).trim());
      }
      onClose();
    } catch (err: any) {
      setFormNotice('Failed to sync updates: ' + (err?.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-[70] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className={`w-full max-w-2xl rounded-3xl shadow-2xl border overflow-hidden flex flex-col max-h-[92dvh] ${cardBg}`}>
        {/* EXECUTIVE FORM HEADER */}
        <div className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
          isRoyal
            ? 'bg-[#D4AF37]/10 border-[#D4AF37]/25'
            : isLuxury
              ? 'bg-amber-500/10 border-amber-500/25'
              : isDark
                ? 'bg-slate-950/60 border-slate-800'
                : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 font-black text-sm ${
              isRoyal
                ? 'bg-[#D4AF37]/20 text-[#FFE885] border border-[#D4AF37]/40'
                : isLuxury
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-teal-600 text-white'
            }`}>
              <UserIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black tracking-tight truncate">
                  Edit Member Profile
                </h3>
                <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase tracking-wider ${
                  hasActiveBooking
                    ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                    : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                }`}>
                  {hasActiveBooking ? 'Active Plan' : (formData.status || 'MEMBER')}
                </span>
              </div>
              <p className="text-[11px] opacity-70 truncate font-medium">
                {member.name} • ID: {member.username || member.phone}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 md:p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
          {formNotice && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-500 dark:text-rose-300 text-xs font-bold flex items-center justify-between gap-2">
              <span>{formNotice}</span>
              <button type="button" onClick={() => setFormNotice(null)} className="p-1 rounded hover:bg-black/10 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Passport Photo Upload & Drive Sync Box */}
          <StudentPhotoUploadBox
            currentPhotoUrl={formData.photoUrl}
            studentName={formData.name || member.name}
            studentPhone={formData.phone || member.phone}
            userId={member.id}
            drivePhotoId={formData.drivePhotoId}
            drivePhotoUrl={formData.drivePhotoUrl}
            onPhotoChanged={(url, driveId, dUrl) => {
              setFormData(prev => ({
                ...prev,
                photoUrl: url,
                drivePhotoId: driveId || prev.drivePhotoId,
                drivePhotoUrl: dUrl || prev.drivePhotoUrl
              }));
            }}
            theme={theme}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 pt-2 border-t border-gray-200/20">
            <div className="space-y-4">
              <h4 className={`text-xs uppercase tracking-[2px] mb-2 pb-1 border-b border-gray-200/20 ${labelColor}`}>Identity Details</h4>
              <div className="space-y-3">
              <div>
                <label className={fieldLabelClass}>FULL NAME</label>
                <input 
                  type="text" 
                  className={`w-full px-4 py-2.5 rounded-xl border outline-none text-sm font-bold transition-all ${inputBg} focus:ring-2 focus:ring-brand-500`} 
                  value={formData.name || ''} 
                  onChange={e => setFormData({...formData, name: e.target.value})} 
                />
              </div>
              <div>
                <label className={fieldLabelClass}>SYSTEM ID (Phone Number)</label>
                <input 
                  type="tel" 
                  className={`w-full px-4 py-2.5 rounded-xl border outline-none text-sm font-bold transition-all ${inputBg} focus:ring-2 focus:ring-brand-500`} 
                  value={formData.phone || ''} 
                  onChange={e => setFormData({...formData, phone: e.target.value})} 
                />
              </div>
              <div className="relative">
                <label className={fieldLabelClass}>REFERRING SPONSOR (REFERENCE)</label>
                <input 
                  type="text" 
                  placeholder="Type reference name or phone..." 
                  className={`w-full px-4 py-2.5 rounded-xl border outline-none text-sm font-bold transition-all ${inputBg} focus:ring-2 focus:ring-brand-500`} 
                  value={refSearchText} 
                  onChange={e => {
                    setRefSearchText(e.target.value);
                    setShowRefDropdown(true);
                  }}
                  onFocus={() => setShowRefDropdown(true)}
                  onBlur={() => setTimeout(() => setShowRefDropdown(false), 200)}
                />
                {(formData.parentId || formData.parentIdname) && (
                  <button 
                    type="button" 
                    onClick={() => {
                      setFormData({ ...formData, parentId: '', parentIdname: '' });
                      setRefSearchText('');
                    }}
                    className="absolute right-3 top-[34px] text-[9px] font-black text-rose-500 hover:scale-105 transition-transform"
                  >
                    Clear
                  </button>
                )}
                {showRefDropdown && refSearchText.trim().length > 0 && (
                  <div className={`absolute left-0 right-0 z-[100] mt-1 max-h-40 overflow-y-auto rounded-xl border shadow-xl ${isLuxury ? 'bg-neutral-800 border-neutral-700 text-neutral-100' : isRoyal ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'}`}>
                    {filteredSponsors.length === 0 ? (
                      <div className="p-3 text-[10px] opacity-60 uppercase font-black">No match found</div>
                    ) : (
                      filteredSponsors.map((u, idx) => (
                        <button
                          key={`${u.id}-${idx}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault(); // prevent blur before selecting
                            setFormData({ ...formData, parentId: u.id, parentIdname: u.name });
                            setRefSearchText(u.name);
                            setShowRefDropdown(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-xs font-bold transition-colors ${isLuxury ? 'hover:bg-neutral-700 text-neutral-100' : isRoyal ? 'hover:bg-slate-700 text-slate-100' : 'hover:bg-slate-100 text-slate-900'}`}
                        >
                          <div className="flex justify-between items-center">
                            <span className="uppercase">{u.name}</span>
                            <span className="text-[9px] opacity-60 font-mono">{u.phone}</span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
                {formData.parentIdname && (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="text-[9px] font-black uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                      Linked Sponsor: {formData.parentIdname} {users.find(u => u.id === formData.parentId)?.phone ? `(${users.find(u => u.id === formData.parentId)?.phone})` : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h4 className={`text-xs uppercase tracking-[2px] mb-2 pb-1 border-b border-gray-200/20 ${labelColor}`}>Security & Role</h4>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={fieldLabelClass}>LOGIN PIN</label>
                    <input 
                      type="text" 
                      className={`w-full px-4 py-2.5 rounded-xl border outline-none text-sm font-black tracking-widest transition-all ${inputBg} focus:ring-2 focus:ring-brand-500`} 
                    value={formData.pin || ''} 
                    onChange={e => setFormData({...formData, pin: e.target.value})} 
                    maxLength={6}
                  />
                </div>
                <div>
                  <label className={fieldLabelClass}>PASSWORD</label>
                  <input 
                    type="text" 
                    className={`w-full px-4 py-2.5 rounded-xl border outline-none text-sm font-bold transition-all ${inputBg} focus:ring-2 focus:ring-brand-500`} 
                    value={formData.password || ''} 
                    onChange={e => setFormData({...formData, password: e.target.value})} 
                  />
                </div>
              </div>
              <div>
                <label className={fieldLabelClass}>ACCESS ROLE</label>
                <div className="relative group">
                    <select 
                        className={`w-full px-4 py-2.5 rounded-xl border outline-none text-sm font-bold transition-all ${inputBg} ${!isRoleModificationAllowed ? 'opacity-60 cursor-not-allowed' : 'focus:ring-2 focus:ring-brand-500'}`} 
                        value={formData.role} 
                        onChange={e => setFormData({...formData, role: e.target.value as Role})}
                        disabled={!isRoleModificationAllowed}
                    >
                        {Object.values(Role).map(r => (
                            <option key={r} value={r} className={isLuxury ? 'bg-neutral-900 text-neutral-100' : isRoyal ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>{r}</option>
                        ))}
                    </select>
                    {!isRoleModificationAllowed && (
                        <div className="absolute right-3 top-1/2 -translate-y-1/2">
                            <Lock className="w-3.5 h-3.5 opacity-50" />
                        </div>
                    )}
                </div>
                {!isRoleModificationAllowed && (
                    <p className="text-[8px] mt-1.5 text-slate-500 dark:text-slate-400 font-bold uppercase flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3 text-amber-500" /> Identity roles managed by Level 1 Root authority.
                    </p>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className={fieldLabelClass}>ACCOUNT STATUS</label>
                  {hasActiveBooking && (
                    <span className="text-[9px] font-black uppercase text-emerald-500 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Auto-Protected Active
                    </span>
                  )}
                </div>
                <select 
                  className={`w-full px-4 py-2.5 rounded-xl border outline-none text-sm font-bold transition-all ${inputBg} focus:ring-2 focus:ring-brand-500`} 
                  value={hasActiveBooking && formData.status === 'INACTIVE' ? 'ACTIVE' : (formData.status || 'ACTIVE')} 
                  onChange={e => {
                    if (hasActiveBooking && e.target.value === 'INACTIVE') {
                      setFormNotice('Active Membership Detected: This member holds a currently approved booking and remains ACTIVE automatically.');
                      return;
                    }
                    setFormData({...formData, status: e.target.value as any});
                  }}
                >
                  <option value="ACTIVE" className={isLuxury ? 'bg-neutral-900 text-neutral-100' : isRoyal ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>ACTIVE</option>
                  <option value="INACTIVE" disabled={hasActiveBooking} className={isLuxury ? 'bg-neutral-900 text-neutral-100' : isRoyal ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>
                    INACTIVE {hasActiveBooking ? '(Locked: Booking Currently Approved)' : ''}
                  </option>
                  <option value="PENDING" className={isLuxury ? 'bg-neutral-900 text-neutral-100' : isRoyal ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>PENDING APPROVAL</option>
                </select>
                {hasActiveBooking && (
                  <p className="text-[8.5px] text-emerald-400 font-bold uppercase tracking-tight">
                    🛡️ Vartaman me booking APPROVED hai — Sadashyata swatah ACTIVE rahegi.
                  </p>
                )}
              </div>
              </div>
            </div>
          </div>
        </div>
 
        <div className="p-4 border-t border-gray-200/20 flex gap-3">
          <button 
            onClick={onClose} 
            className={`flex-1 px-4 py-2.5 rounded-xl font-bold text-xs transition-all ${isLuxury ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700' : isRoyal ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700' : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'}`}
          >
            Discard Changes
          </button>
          <button 
            onClick={handleAction} 
            disabled={loading}
            className={`flex-[2] px-4 py-2.5 rounded-xl font-black text-xs text-white shadow-md flex items-center justify-center gap-2 transition-all ${isLuxury ? 'bg-gradient-to-r from-amber-600 to-yellow-600 shadow-amber-900/40 text-neutral-950 hover:brightness-110' : isRoyal ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-900/40' : 'bg-brand-600 hover:bg-brand-700'}`}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
            Sync Profile Updates
          </button>
        </div>
      </div>
    </div>
  );
};

export default MemberEditView;
