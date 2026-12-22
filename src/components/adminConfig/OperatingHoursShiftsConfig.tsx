import React, { useState } from 'react';
import { Clock, Moon, Sun, Plus, Trash2, CheckCircle2, AlertCircle, Info, Calendar } from 'lucide-react';
import { AppSettings } from '../../../types';

interface OperatingHoursShiftsConfigProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings | null>>;
  isEditing: boolean;
  colors: any;
  labelClass: string;
}

export const OperatingHoursShiftsConfig: React.FC<OperatingHoursShiftsConfigProps> = ({
  settings,
  setSettings,
  isEditing,
  colors,
  labelClass
}) => {
  const operatingHours = settings.operatingHours || {
    openingTime: '06:00',
    closingTime: '23:00',
    is24x7: false,
    noticeText: 'Daily library hours: 06:00 AM to 11:00 PM. Please maintain silence in study zones.'
  };

  const shifts = settings.shiftPresets || [
    { id: 'shift-morning', name: 'Morning Shift', timeRange: '06:00 AM - 02:00 PM', defaultSlot: '6AM-2PM', active: true },
    { id: 'shift-evening', name: 'Evening Shift', timeRange: '02:00 PM - 10:00 PM', defaultSlot: '2PM-10PM', active: true },
    { id: 'shift-fullday', name: 'Full Day Shift', timeRange: '06:00 AM - 11:00 PM', defaultSlot: '6AM-11PM', active: true },
    { id: 'shift-night', name: 'Night Owl Shift', timeRange: '10:00 PM - 06:00 AM', defaultSlot: '10PM-6AM', active: true }
  ];

  const [newShiftName, setNewShiftName] = useState('');
  const [newShiftTimeRange, setNewShiftTimeRange] = useState('');
  const [newShiftSlot, setNewShiftSlot] = useState('');

  const handleUpdateHours = (field: string, value: any) => {
    setSettings({
      ...settings,
      operatingHours: {
        ...operatingHours,
        [field]: value
      }
    });
  };

  const handleToggleShiftActive = (id: string) => {
    const updated = shifts.map(s => s.id === id ? { ...s, active: !s.active } : s);
    setSettings({
      ...settings,
      shiftPresets: updated
    });
  };

  const handleDeleteShift = (id: string) => {
    const updated = shifts.filter(s => s.id !== id);
    setSettings({
      ...settings,
      shiftPresets: updated
    });
  };

  const handleAddShift = () => {
    if (!newShiftName.trim() || !newShiftTimeRange.trim()) return;
    const newShift = {
      id: `shift-custom-${Date.now()}`,
      name: newShiftName.trim(),
      timeRange: newShiftTimeRange.trim(),
      defaultSlot: newShiftSlot.trim() || newShiftName.trim(),
      active: true
    };
    setSettings({
      ...settings,
      shiftPresets: [...shifts, newShift]
    });
    setNewShiftName('');
    setNewShiftTimeRange('');
    setNewShiftSlot('');
  };

  return (
    <div className="space-y-8">
      {/* FACILITY OPERATING HOURS */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Operating Hours & Facility Schedule
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Daily Access Gates & 24/7 Mode Rules
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            {operatingHours.is24x7 ? '24/7 Facility Mode' : 'Standard Gates'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Opening Time */}
          <div className="space-y-1.5">
            <label className={labelClass}>Facility Opening Time</label>
            <div className="relative">
              <Sun className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-500" />
              <input 
                type="time" 
                disabled={!isEditing || operatingHours.is24x7} 
                className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing || operatingHours.is24x7)}`}
                value={operatingHours.openingTime || '06:00'} 
                onChange={e => handleUpdateHours('openingTime', e.target.value)} 
              />
            </div>
          </div>

          {/* Closing Time */}
          <div className="space-y-1.5">
            <label className={labelClass}>Facility Closing Time</label>
            <div className="relative">
              <Moon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-500" />
              <input 
                type="time" 
                disabled={!isEditing || operatingHours.is24x7} 
                className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl font-bold text-sm outline-none transition-all ${colors.inputBg(!isEditing || operatingHours.is24x7)}`}
                value={operatingHours.closingTime || '23:00'} 
                onChange={e => handleUpdateHours('closingTime', e.target.value)} 
              />
            </div>
          </div>

          {/* 24/7 Toggle */}
          <div className="space-y-1.5">
            <label className={labelClass}>Round-The-Clock Access</label>
            <div className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 ${
              operatingHours.is24x7 
                ? 'bg-emerald-500/10 border-emerald-500/30' 
                : 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
            }`}>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-black uppercase tracking-tight ${operatingHours.is24x7 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                  {operatingHours.is24x7 ? '24/7 OPEN' : 'Timed Gates'}
                </span>
              </div>
              <button
                type="button"
                disabled={!isEditing}
                onClick={() => handleUpdateHours('is24x7', !operatingHours.is24x7)}
                className={`w-11 h-6 rounded-full relative transition-all shadow-inner shrink-0 cursor-pointer disabled:opacity-40 ${
                  operatingHours.is24x7 ? 'bg-emerald-600' : 'bg-slate-400 dark:bg-slate-700'
                }`}
              >
                <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all shadow-md ${
                  operatingHours.is24x7 ? 'right-0.5' : 'left-0.5'
                }`} />
              </button>
            </div>
          </div>

          {/* Notice banner text */}
          <div className="md:col-span-3 space-y-1.5">
            <label className={labelClass}>Student Portal Notice Banner Text</label>
            <input 
              type="text" 
              disabled={!isEditing} 
              className={`w-full px-4 py-2.5 rounded-xl font-semibold text-xs outline-none transition-all ${colors.inputBg(!isEditing)}`}
              value={operatingHours.noticeText || ''} 
              onChange={e => handleUpdateHours('noticeText', e.target.value)} 
              placeholder="e.g. Daily library hours: 06:00 AM to 11:00 PM. Please maintain silence in study zones."
            />
          </div>
        </div>
      </div>

      {/* SHIFT PRESETS CONFIGURATOR */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h4 className={`text-base font-black uppercase tracking-tight ${colors.heading}`}>
                Shift Presets & Time Slots Engine
              </h4>
              <p className={`text-xs font-semibold uppercase ${colors.description}`}>
                Presets for Seat Allocations, ID Cards & Flexible Passes
              </p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${colors.badge}`}>
            {shifts.filter(s => s.active).length} Active Presets
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {shifts.map((shift) => (
            <div key={shift.id} className={`p-4 rounded-2xl border transition-all space-y-2.5 ${
              shift.active 
                ? 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 shadow-xs' 
                : 'bg-slate-100/50 dark:bg-slate-900/20 border-slate-200/50 opacity-60'
            }`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h5 className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    {shift.name}
                  </h5>
                  <p className="text-[11px] font-bold text-sky-600 dark:text-sky-400 mt-0.5 font-mono">
                    {shift.timeRange}
                  </p>
                </div>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => handleDeleteShift(shift.id)}
                    className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                <span className="text-slate-400 font-medium">Slot Tag:</span>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 font-mono font-bold">
                  {shift.defaultSlot}
                </span>
              </div>

              {isEditing && (
                <button
                  type="button"
                  onClick={() => handleToggleShiftActive(shift.id)}
                  className={`w-full mt-1 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors ${
                    shift.active ? 'bg-slate-200/60 dark:bg-slate-800 text-slate-700 dark:text-slate-300' : 'bg-emerald-600 text-white'
                  }`}
                >
                  {shift.active ? 'Deactivate' : 'Activate'}
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Add custom shift slot */}
        {isEditing && (
          <div className="p-4 rounded-2xl border border-dashed border-sky-500/40 bg-sky-500/5 space-y-3">
            <h5 className="text-xs font-black uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add Custom Shift Slot Preset
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input 
                type="text"
                placeholder="Shift Name (e.g. Afternoon Focus)"
                className="px-3 py-2 rounded-xl text-xs font-bold outline-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                value={newShiftName}
                onChange={e => setNewShiftName(e.target.value)}
              />
              <input 
                type="text"
                placeholder="Time Range (e.g. 12:00 PM - 06:00 PM)"
                className="px-3 py-2 rounded-xl text-xs font-bold outline-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                value={newShiftTimeRange}
                onChange={e => setNewShiftTimeRange(e.target.value)}
              />
              <div className="flex gap-2">
                <input 
                  type="text"
                  placeholder="Short Slot (e.g. 12PM-6PM)"
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-bold outline-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  value={newShiftSlot}
                  onChange={e => setNewShiftSlot(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleAddShift}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black text-xs uppercase tracking-wider cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
