import React, { useState } from 'react';
import { 
  ShieldCheck, ShieldAlert, Lock, Unlock, 
  Search, AlertTriangle, CheckCircle2, Zap 
} from 'lucide-react';
import { AppSettings } from '../../../types';

interface GovernanceSecurityConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
}

export const GovernanceSecurityConfig: React.FC<GovernanceSecurityConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass
}) => {
  const [search, setSearch] = useState('');

  const gov = settings.gov || {
    loginjoinpagelock: false,
    adminRegistryGuardpagelock: false,
    adminManualSeatpagelock: false,
    messangerpagelock: false,
    registrypagelock: false,
    extensionRequestPageLock: false,
    membershipEditPageLock: false,
    flexlock: false,
    smartDataDefragmentation: true,
    Apikeyone: '',
    Apikeysecond: '',
    ApikeyThird: '',
    AutomaticExpirymembers: true,
    bannerimg: ''
  };

  const lockItems = [
    {
      id: 'membersystemstatus',
      title: 'Self-Scan Interface Lock',
      description: 'Disable student QR self-audit and seat occupancy claims',
      isLocked: settings.membersystemstatus,
      toggle: () => setSettings({ ...settings, membersystemstatus: !settings.membersystemstatus }),
      category: 'Student Portal'
    },
    {
      id: 'extensionRequestPageLock',
      title: 'Extension Request Lock',
      description: 'Block student online plan extension and renewal requests',
      isLocked: gov.extensionRequestPageLock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, extensionRequestPageLock: !gov.extensionRequestPageLock } }),
      category: 'Renewals'
    },
    {
      id: 'membershipEditPageLock',
      title: 'Membership Edit Lock',
      description: 'Restrict staff from modifying student registration & shift info',
      isLocked: gov.membershipEditPageLock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, membershipEditPageLock: !gov.membershipEditPageLock } }),
      category: 'Staff Operations'
    },
    {
      id: 'flexlock',
      title: 'Flexible Booking Lock',
      description: 'Disable customized day-pass date duration calculator',
      isLocked: gov.flexlock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, flexlock: !gov.flexlock } }),
      category: 'Seat Allocation'
    },
    {
      id: 'loginjoinpagelock',
      title: 'Login & Admission Gate Lock',
      description: 'Temporarily pause new student self-registration',
      isLocked: gov.loginjoinpagelock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, loginjoinpagelock: !gov.loginjoinpagelock } }),
      category: 'Admissions'
    },
    {
      id: 'adminRegistryGuardpagelock',
      title: 'Admin Registry Guard Lock',
      description: 'Enforce strict 2FA PIN verification on all staff edits',
      isLocked: gov.adminRegistryGuardpagelock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, adminRegistryGuardpagelock: !gov.adminRegistryGuardpagelock } }),
      category: 'Security'
    },
    {
      id: 'adminManualSeatpagelock',
      title: 'Manual Seat Assignment Lock',
      description: 'Disable direct overrides without pre-approved booking voucher',
      isLocked: gov.adminManualSeatpagelock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, adminManualSeatpagelock: !gov.adminManualSeatpagelock } }),
      category: 'Seat Allocation'
    },
    {
      id: 'messangerpagelock',
      title: 'Internal Messenger Lock',
      description: 'Disable library announcement broadcasts and student inbox',
      isLocked: gov.messangerpagelock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, messangerpagelock: !gov.messangerpagelock } }),
      category: 'Communication'
    },
    {
      id: 'registrypagelock',
      title: 'Member Registry Export Lock',
      description: 'Prevent staff CSV export and bulk student phone downloads',
      isLocked: gov.registrypagelock,
      toggle: () => setSettings({ ...settings, gov: { ...gov, registrypagelock: !gov.registrypagelock } }),
      category: 'Data Privacy'
    },
    {
      id: 'AutomaticExpirymembers',
      title: 'Automatic Expiry Sentinel',
      description: 'Auto-release seats when validity expires at 11:59 PM',
      isLocked: !gov.AutomaticExpirymembers,
      toggle: () => setSettings({ ...settings, gov: { ...gov, AutomaticExpirymembers: !gov.AutomaticExpirymembers } }),
      category: 'Automation'
    }
  ];

  const filteredLocks = lockItems.filter(item => 
    item.title.toLowerCase().includes(search.toLowerCase()) || 
    item.description.toLowerCase().includes(search.toLowerCase()) ||
    item.category.toLowerCase().includes(search.toLowerCase())
  );

  const activeLocksCount = lockItems.filter(i => i.isLocked).length;

  const handleMasterToggleAll = (targetState: boolean) => {
    if (!isEditing) return;
    setSettings({
      ...settings,
      membersystemstatus: targetState,
      gov: {
        ...gov,
        loginjoinpagelock: targetState,
        adminRegistryGuardpagelock: targetState,
        adminManualSeatpagelock: targetState,
        messangerpagelock: targetState,
        registrypagelock: targetState,
        extensionRequestPageLock: targetState,
        membershipEditPageLock: targetState,
        flexlock: targetState
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
              Governance Access Matrix & Security Locks
            </h4>
            <p className={`text-xs font-semibold uppercase ${colors.description}`}>
              Granular Module Permissions & Master Defense
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${activeLocksCount > 0 ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400' : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'}`}>
            {activeLocksCount} of {lockItems.length} Locks Engaged
          </span>
        </div>
      </div>

      {/* Search & Master Quick Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input 
            type="text"
            placeholder="Search security locks..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {isEditing && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => handleMasterToggleAll(true)}
              className="flex-1 sm:flex-initial px-3 py-1.5 rounded-xl bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Engage All</span>
            </button>
            <button
              type="button"
              onClick={() => handleMasterToggleAll(false)}
              className="flex-1 sm:flex-initial px-3 py-1.5 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Open All</span>
            </button>
          </div>
        )}
      </div>

      {/* Grid of Lock Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filteredLocks.map((item) => (
          <div 
            key={item.id}
            className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
              item.isLocked 
                ? 'bg-rose-500/5 border-rose-500/30 shadow-xs' 
                : 'bg-white dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-xl shrink-0 text-white shadow-xs ${item.isLocked ? 'bg-rose-600' : 'bg-emerald-600'}`}>
                {item.isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h5 className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    {item.title}
                  </h5>
                  <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded font-mono ${
                    item.isLocked ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                  }`}>
                    {item.isLocked ? 'LOCKED' : 'OPEN'}
                  </span>
                </div>
                <p className="text-[11px] font-medium leading-tight mt-0.5 text-slate-500 dark:text-slate-400">
                  {item.description}
                </p>
                <span className="text-[9px] font-bold uppercase text-slate-400 mt-1 block">
                  Category: {item.category}
                </span>
              </div>
            </div>

            <button 
              type="button"
              disabled={!isEditing}
              onClick={item.toggle}
              className={`w-12 h-7 rounded-full relative transition-all shadow-inner shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                item.isLocked ? 'bg-rose-600' : 'bg-emerald-600'
              }`}
            >
              <div className={`absolute top-0.5 w-6 h-6 bg-white rounded-full transition-all shadow-md flex items-center justify-center ${
                item.isLocked ? 'right-0.5' : 'left-0.5'
              }`}>
                {item.isLocked ? <Lock className="w-3 h-3 text-rose-600" /> : <Unlock className="w-3 h-3 text-emerald-600" />}
              </div>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
