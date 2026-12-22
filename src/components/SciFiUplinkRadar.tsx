import React from 'react';
import { Cloud, Wifi, Shield, Cpu, Activity, RefreshCw, Radio, Zap } from 'lucide-react';
import { usePerformanceView } from '../utils/displayPreferences';

interface SciFiUplinkRadarProps {
  theme?: string;
  isSyncing: boolean;
  isPinging: boolean;
  pingStatus: 'ONLINE' | 'OFFLINE' | 'IDLE';
  pingLatency: number | null;
  pendingQueueCount: number;
  totalCoreRecords: number;
  onTestPing: () => void;
  onForceSync: () => void;
  soundEnabled?: boolean;
}

export const SciFiUplinkRadar: React.FC<SciFiUplinkRadarProps> = ({
  theme = 'DARK',
  isSyncing,
  isPinging,
  pingStatus,
  pingLatency,
  pendingQueueCount,
  totalCoreRecords,
  onTestPing,
  onForceSync
}) => {
  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL' || theme === 'dark';
  const isLuxury = theme === 'LUXURY' || theme === 'luxury';
  const isRoyal = theme === 'ROYAL' || theme === 'royal';
  const isPerformanceView = usePerformanceView();

  // Palette colors based on active theme
  const accentColor = isRoyal ? '#D4AF37' : isLuxury ? '#f59e0b' : isDark ? '#06b6d4' : '#0284c7';
  const glowBorderClass = isRoyal
    ? 'border-[#D4AF37]/30 bg-[#001033]/80 text-amber-100 shadow-[0_0_25px_rgba(212,175,55,0.15)]'
    : isLuxury
    ? 'border-amber-600/30 bg-neutral-950/80 text-neutral-100 shadow-[0_0_25px_rgba(245,158,11,0.12)]'
    : isDark
    ? 'border-cyan-500/30 bg-[#060b18]/80 text-cyan-100 shadow-[0_0_30px_rgba(6,182,212,0.12)]'
    : 'border-cyan-200 bg-white/90 text-slate-900 shadow-lg';

  const radarBg = isRoyal
    ? 'radial-gradient(circle, rgba(212,175,55,0.12) 0%, rgba(0,16,51,0.95) 75%)'
    : isLuxury
    ? 'radial-gradient(circle, rgba(245,158,11,0.1) 0%, rgba(10,10,12,0.95) 75%)'
    : isDark
    ? 'radial-gradient(circle, rgba(6,182,212,0.15) 0%, rgba(3,7,18,0.95) 75%)'
    : 'radial-gradient(circle, rgba(14,165,233,0.08) 0%, rgba(248,250,252,0.95) 75%)';

  return (
    <div className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border p-4 sm:p-6 backdrop-blur-xl transition-all duration-300 ${glowBorderClass}`}>
      {/* Sci-Fi Decorative Corner Brackets */}
      <div className="absolute top-2 left-2 text-[10px] font-mono text-cyan-400/40 pointer-events-none select-none">
        [SYS://ORBITAL_RADAR_V5.2]
      </div>
      <div className="absolute top-2 right-2 text-[10px] font-mono text-cyan-400/40 pointer-events-none select-none">
        [CARRIER_LOCK: ACTIVE]
      </div>
      <div className="absolute bottom-2 left-2 text-[10px] font-mono text-cyan-400/40 pointer-events-none select-none">
        SEC://AES-256-GCM
      </div>
      <div className="absolute bottom-2 right-2 text-[10px] font-mono text-cyan-400/40 pointer-events-none select-none">
        SYNC://ZERO_LOSS
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Radar Hologram Screen (lightweight summary card in Performance View) */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
          {isPerformanceView ? (
            <div className={`w-full max-w-[260px] rounded-2xl border p-5 flex flex-col items-center justify-center gap-3 ${
              isDark ? 'bg-slate-900/90 border-white/15' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className={`p-3.5 rounded-xl border ${
                isSyncing
                  ? 'bg-amber-500/20 border-amber-400 text-amber-400'
                  : pingStatus === 'ONLINE'
                  ? 'bg-cyan-500/15 border-cyan-400 text-cyan-400'
                  : 'bg-slate-800/80 border-slate-700 text-slate-400'
              }`}>
                {isSyncing ? <RefreshCw className="w-7 h-7" /> : <Cloud className="w-7 h-7" />}
              </div>
              <div className="text-center">
                <span className="text-[11px] font-mono font-black tracking-widest uppercase block text-cyan-500">
                  {isSyncing ? 'TRANSMITTING' : pingStatus === 'ONLINE' ? 'UPLINK LOCKED' : 'STANDBY'}
                </span>
                <span className="text-[10px] font-mono opacity-70">
                  {pingLatency !== null ? `${pingLatency}ms LATENCY` : 'CARRIER SEARCH'}
                </span>
              </div>
            </div>
          ) : (
            <div 
              className="w-56 h-56 sm:w-64 sm:h-64 rounded-full relative flex items-center justify-center border border-white/10 shadow-2xl"
              style={{ background: radarBg }}
            >
              {/* Concentric Orbital Target Rings */}
              <div className="absolute inset-4 rounded-full border border-dashed border-cyan-500/25 animate-[spin_60s_linear_infinite]" />
              <div className="absolute inset-10 rounded-full border border-cyan-500/30" />
              <div className="absolute inset-16 rounded-full border border-dashed border-emerald-500/30 animate-[spin_35s_linear_infinite_reverse]" />
              <div className="absolute inset-24 rounded-full border border-cyan-400/40" />

              {/* Crosshairs & Grid Lines */}
              <div className="absolute w-full h-[1px] bg-cyan-500/20" />
              <div className="absolute h-full w-[1px] bg-cyan-500/20" />
              <div className="absolute w-full h-[1px] bg-cyan-500/10 rotate-45" />
              <div className="absolute w-full h-[1px] bg-cyan-500/10 -rotate-45" />

              {/* Radar Sweeping Beam */}
              <div 
                className={`absolute inset-0 rounded-full pointer-events-none ${
                  isPinging || isSyncing 
                    ? 'animate-[spin_1.5s_linear_infinite]' 
                    : 'animate-[spin_4s_linear_infinite]'
                }`}
                style={{
                  background: `conic-gradient(from 0deg, transparent 0deg, transparent 270deg, ${accentColor}44 340deg, ${accentColor}aa 360deg)`
                }}
              />

              {/* Orbiting Satellite Data Nodes */}
              <div className="absolute inset-2 animate-[spin_18s_linear_infinite] pointer-events-none">
                <div 
                  className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399] absolute top-1 left-1/2 -translate-x-1/2 flex items-center justify-center text-[7px] font-mono text-black font-bold"
                  title="Node 1: Google Cloud Core"
                >
                  1
                </div>
              </div>

              <div className="absolute inset-8 animate-[spin_12s_linear_infinite_reverse] pointer-events-none">
                <div 
                  className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] absolute bottom-1 left-1/2 -translate-x-1/2"
                  title="Node 2: Local Memory Vault"
                />
              </div>

              <div className="absolute inset-14 animate-[spin_24s_linear_infinite] pointer-events-none">
                <div 
                  className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24] absolute top-1/2 right-1 -translate-y-1/2"
                  title="Node 3: Quantum Sync Ledger"
                />
              </div>

              {/* Center Cloud Core Beacon */}
              <div className="relative z-10 flex flex-col items-center justify-center">
                <div className={`p-4 rounded-2xl border transition-all duration-300 relative ${
                  isSyncing 
                    ? 'bg-amber-500/30 border-amber-400 text-amber-300 shadow-[0_0_30px_rgba(245,158,11,0.6)] animate-pulse'
                    : pingStatus === 'ONLINE'
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300 shadow-[0_0_25px_rgba(6,182,212,0.5)]'
                    : 'bg-slate-800/80 border-slate-700 text-slate-400'
                }`}>
                  {isSyncing ? (
                    <RefreshCw className="w-8 h-8 animate-spin" />
                  ) : (
                    <Cloud className="w-8 h-8" />
                  )}
                  
                  {/* Live Uplink Transmission Particles Ring */}
                  {isSyncing && (
                    <div className="absolute -inset-2 rounded-2xl border-2 border-amber-400/60 animate-ping pointer-events-none" />
                  )}
                </div>
                
                <div className="mt-2 text-center">
                  <span className="text-[10px] font-mono font-black tracking-widest uppercase block text-cyan-400">
                    {isSyncing ? 'TRANSMITTING' : pingStatus === 'ONLINE' ? 'UPLINK LOCKED' : 'STANDBY'}
                  </span>
                  <span className="text-[9px] font-mono text-white/60">
                    {pingLatency !== null ? `${pingLatency}ms LATENCY` : 'CARRIER SEARCH'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Quick Radar Ping Trigger */}
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={onTestPing}
              disabled={isPinging}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
                isDark 
                  ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30' 
                  : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin text-cyan-400' : ''}`} />
              <span>{isPinging ? 'PINGING UPLINK...' : 'PING ORBITAL NODE (पिंग टेस्ट)'}</span>
            </button>
          </div>
        </div>

        {/* Telemetry Readouts & Quantum Metrics */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]" />
                <h3 className="font-black text-sm sm:text-base uppercase tracking-wider font-mono">
                  Quantum Cloud Matrix Telemetry
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Google Apps Script Distributed Cloud Relational Ledger
              </p>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className={`px-2 py-0.5 rounded-md border font-bold ${
                pingStatus === 'ONLINE' 
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                  : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              }`}>
                {pingStatus === 'ONLINE' ? '● NODE ONLINE' : '○ OFFLINE'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300">
                PORT 443 HTTPS
              </span>
            </div>
          </div>

          {/* 4 Telemetry Spec Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1">
              <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between">
                <span>LATENCY</span>
                <Activity className="w-3 h-3 text-cyan-400" />
              </div>
              <div className="text-lg font-black font-mono text-cyan-300">
                {pingLatency !== null ? `${pingLatency} ms` : '--'}
              </div>
              <div className="text-[9px] text-slate-500 font-mono">
                {pingLatency && pingLatency < 100 ? '⚡ ULTRA-LOW' : 'STABLE UPLINK'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1">
              <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between">
                <span>QUEUE</span>
                <Radio className="w-3 h-3 text-amber-400" />
              </div>
              <div className={`text-lg font-black font-mono ${pendingQueueCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {pendingQueueCount} <span className="text-xs font-normal">items</span>
              </div>
              <div className="text-[9px] text-slate-500 font-mono">
                {pendingQueueCount > 0 ? 'BUFFER QUEUED' : '100% IN SYNC'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1">
              <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between">
                <span>DATABASE</span>
                <Cpu className="w-3 h-3 text-purple-400" />
              </div>
              <div className="text-lg font-black font-mono text-purple-300">
                {totalCoreRecords} <span className="text-xs font-normal">recs</span>
              </div>
              <div className="text-[9px] text-slate-500 font-mono">
                CORE VAULT CACHE
              </div>
            </div>

            <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1">
              <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between">
                <span>CIPHER</span>
                <Shield className="w-3 h-3 text-emerald-400" />
              </div>
              <div className="text-xs font-black font-mono text-emerald-300 pt-1 truncate">
                AES-256-GCM
              </div>
              <div className="text-[9px] text-slate-500 font-mono">
                SHA-384 INTEGRITY
              </div>
            </div>
          </div>

          {/* Holographic Signal Carrier Bar */}
          <div className="p-3 rounded-xl bg-black/25 border border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                <span>Quantum Carrier Wave Integrity:</span>
              </span>
              <span className="font-bold text-emerald-400">99.98% OPTIMAL</span>
            </div>
            {/* Animated frequency carrier track */}
            <div className="h-2 w-full bg-black/50 rounded-full overflow-hidden p-0.5 border border-white/10 flex gap-0.5">
              <div className="h-full w-1/4 rounded-sm bg-gradient-to-r from-cyan-500 to-teal-400 animate-pulse" />
              <div className="h-full w-1/3 rounded-sm bg-gradient-to-r from-teal-400 to-emerald-400" />
              <div className="h-full w-1/5 rounded-sm bg-emerald-400" />
              <div className="h-full flex-1 rounded-sm bg-cyan-400 animate-pulse" />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>Google Cloud Infrastructure Node</span>
              <span>Spreadsheet Target: Super 100 Master DB</span>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={onForceSync}
              disabled={isSyncing}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-mono font-bold text-xs sm:text-sm shadow-xl transition-all active:scale-95 ${
                isSyncing 
                  ? 'bg-amber-600 text-white cursor-wait opacity-80' 
                  : isRoyal
                  ? 'bg-gradient-to-r from-[#D4AF37] to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/20'
                  : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-cyan-500/25'
              }`}
            >
              <Zap className={`w-4 h-4 ${isSyncing ? 'animate-bounce' : ''}`} />
              <span>{isSyncing ? '⚡ TRANSMITTING PACKETS TO CLOUD...' : 'EXECUTE FORCE SYNC (तुरंत सिंक करें)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SciFiUplinkRadar;
