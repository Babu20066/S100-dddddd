import React, { useState, useRef, useEffect } from 'react';
import { Terminal, Copy, Check, Trash2, Download, ChevronDown, ChevronUp, Radio } from 'lucide-react';

export interface TerminalLogEntry {
  id: string;
  timestamp: string;
  type: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR' | 'UPLINK';
  message: string;
}

interface SciFiLiveTerminalProps {
  theme?: string;
  logs: TerminalLogEntry[];
  onClear: () => void;
  isOpen: boolean;
  onToggleOpen: () => void;
}

export const SciFiLiveTerminal: React.FC<SciFiLiveTerminalProps> = ({
  theme = 'DARK',
  logs,
  onClear,
  isOpen,
  onToggleOpen
}) => {
  const isDark = theme === 'DARK' || theme === 'LUXURY' || theme === 'ROYAL' || theme === 'dark';
  const isRoyal = theme === 'ROYAL' || theme === 'royal';
  const isLuxury = theme === 'LUXURY' || theme === 'luxury';
  
  const [copied, setCopied] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new logs
  useEffect(() => {
    if (isOpen && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, isOpen]);

  const handleCopy = () => {
    const text = logs.map(l => `[${l.timestamp}] [${l.type}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const text = logs.map(l => `[${l.timestamp}] [${l.type}] ${l.message}`).join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quantum_telemetry_terminal_${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const containerClasses = isRoyal
    ? 'border-[#D4AF37]/30 bg-[#000e2b]/95 text-amber-100 shadow-xl'
    : isLuxury
    ? 'border-amber-700/30 bg-neutral-950/95 text-neutral-200 shadow-xl'
    : isDark
    ? 'border-cyan-500/25 bg-[#030712]/95 text-cyan-300 shadow-xl'
    : 'border-slate-300 bg-slate-900 text-cyan-300 shadow-xl';

  return (
    <div className={`rounded-2xl border overflow-hidden transition-all duration-300 ${containerClasses}`}>
      {/* Terminal Title Bar */}
      <div 
        onClick={onToggleOpen}
        className="flex items-center justify-between p-3 sm:px-4 cursor-pointer select-none bg-black/40 hover:bg-black/60 transition-colors border-b border-white/5"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
          </div>
          <div className="flex items-center gap-2 pl-2 border-l border-white/10 font-mono text-xs font-bold text-cyan-300">
            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
            <span>QUANTUM TRANSMISSION STREAM CONSOLE</span>
            <span className="text-[10px] px-2 py-0.2 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              {logs.length} EVENTS
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOpen ? (
            <ChevronUp className="w-4 h-4 text-cyan-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-cyan-400" />
          )}
        </div>
      </div>

      {/* Terminal Body */}
      {isOpen && (
        <div className="p-3 sm:p-4 space-y-3 font-mono text-xs">
          {/* Action Toolbar */}
          <div className="flex items-center justify-between text-[11px] pb-2 border-b border-white/10">
            <div className="flex items-center gap-2 text-slate-400">
              <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
              <span>LIVE CARRIER LOGGING • PORT 443 HTTPS</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center gap-1 transition-all"
                title="Copy terminal contents"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-cyan-400" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                onClick={handleDownload}
                className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center gap-1 transition-all"
                title="Export .log file"
              >
                <Download className="w-3 h-3 text-emerald-400" />
                <span>Save</span>
              </button>
              <button
                onClick={onClear}
                className="px-2 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 flex items-center gap-1 transition-all"
                title="Clear console"
              >
                <Trash2 className="w-3 h-3 text-rose-400" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* Scrolling Log Stream */}
          <div 
            ref={logContainerRef}
            className="h-44 sm:h-52 overflow-y-auto space-y-1.5 pr-2 scrollbar-thin scrollbar-thumb-cyan-500/30 scrollbar-track-black/40 text-[11px] leading-relaxed"
          >
            {logs.length === 0 ? (
              <div className="text-slate-500 italic text-center py-8">
                Console standing by. Awaiting quantum uplink activities...
              </div>
            ) : (
              logs.map(log => {
                const badgeColor = 
                  log.type === 'SUCCESS' ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' :
                  log.type === 'WARN' ? 'text-amber-400 bg-amber-500/10 border-amber-500/30' :
                  log.type === 'ERROR' ? 'text-rose-400 bg-rose-500/10 border-rose-500/30' :
                  log.type === 'UPLINK' ? 'text-purple-400 bg-purple-500/10 border-purple-500/30' :
                  'text-cyan-400 bg-cyan-500/10 border-cyan-500/30';

                return (
                  <div key={log.id} className="flex items-start gap-2 hover:bg-white/5 p-1 rounded transition-colors">
                    <span className="text-slate-500 select-none flex-shrink-0">
                      [{log.timestamp}]
                    </span>
                    <span className={`px-1.5 py-0.2 rounded border text-[9px] font-bold flex-shrink-0 ${badgeColor}`}>
                      {log.type}
                    </span>
                    <span className="text-slate-200 flex-1 break-all">
                      {log.message}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SciFiLiveTerminal;
