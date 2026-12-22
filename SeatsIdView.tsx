
import React, { useState, useMemo } from 'react';
import { Seat } from './types';
import { Printer, QrCode, Scissors, Grid, Loader2, Filter, Search } from 'lucide-react';
import { Card, Button, AppTheme } from './UI';
import OfflineQrImg from './src/components/OfflineQrImg';
import { printHtmlElementDirect } from './src/utils/directPrintHelper';

interface SeatsIdViewProps {
  seats: Seat[];
  theme: AppTheme;
}

const SeatsIdView: React.FC<SeatsIdViewProps> = ({ seats, theme }) => {
  const [cabinFilter, setCabinFilter] = useState('ALL');
  const [rangeStart, setRangeStart] = useState<number>(0);
  const [rangeEnd, setRangeEnd] = useState<number>(0);
  
  // 4 columns x 5 rows = 20 labels per A4 page
  const itemsPerPage = 20;

  const cabins = useMemo(() => {
    return Array.from(new Set(seats.map(s => s?.cabinId))).sort();
  }, [seats]);

  const filteredSeats = useMemo(() => {
    let result = seats;
    if (cabinFilter !== 'ALL') {
      result = result.filter(s => s?.cabinId === cabinFilter);
    }
    
    result = [...result].sort((a, b) => a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true }));

    if (rangeStart > 0 || rangeEnd > 0) {
      result = result.filter(s => {
        const parts = s.seatNumber.split('-');
        const numPart = parseInt(parts[parts.length - 1]);
        const meetsStart = rangeStart > 0 ? numPart >= rangeStart : true;
        const meetsEnd = rangeEnd > 0 ? numPart <= rangeEnd : true;
        return meetsStart && meetsEnd;
      });
    }

    return result;
  }, [seats, cabinFilter, rangeStart, rangeEnd]);

  const paginatedSeats = useMemo(() => {
    const pages = [];
    for (let i = 0; i < filteredSeats.length; i += itemsPerPage) {
      pages.push(filteredSeats.slice(i, i + itemsPerPage));
    }
    return pages;
  }, [filteredSeats]);

  const handlePrint = () => {
    printHtmlElementDirect('printable-qr-matrix', {
      title: `Super100_Seat_QR_Labels_${cabinFilter}`,
      format: 'A4',
      extraCss: `
        @page { size: A4 portrait; margin: 0; }
        body, .print-wrapper, .print-content-host { margin: 0 !important; padding: 0 !important; background: #ffffff !important; }
        .qr-page { page-break-after: always; break-after: page; }
        .qr-page:last-child { page-break-after: auto; break-after: auto; }
        .qr-label { break-inside: avoid; page-break-inside: avoid; }
      `
    });
  };

  const isLuxury = theme === 'LUXURY';
  const isRoyal = theme === 'ROYAL';
  const isDark = theme === 'DARK';

  const colors = {
    heading: isRoyal ? 'text-[#D4AF37]' : isLuxury ? 'text-amber-400' : isDark ? 'text-white' : 'text-slate-900',
    subheading: isRoyal ? 'text-[#FFF9E6]' : isLuxury ? 'text-amber-100' : isDark ? 'text-slate-100' : 'text-slate-900',
    label: isRoyal ? 'text-[#E5D7B3]' : isLuxury ? 'text-amber-200/90' : isDark ? 'text-slate-300' : 'text-slate-700',
    description: isRoyal ? 'text-[#D4AF37]/80' : isLuxury ? 'text-amber-300/80' : isDark ? 'text-slate-400' : 'text-slate-600',
    cardBorder: isRoyal ? 'border-[#D4AF37]/30' : isLuxury ? 'border-amber-500/30' : isDark ? 'border-slate-800' : 'border-slate-200',
    cardBg: isRoyal ? 'bg-[#001033]' : isLuxury ? 'bg-[#15151c]' : isDark ? 'bg-slate-900' : 'bg-white',
    inputBg: isRoyal 
      ? 'bg-[#001438] border-2 border-[#D4AF37]/40 text-[#FFF9E6] placeholder:text-[#D4AF37]/40 focus:border-[#D4AF37]' 
      : isLuxury 
      ? 'bg-[#15151c] border-2 border-amber-500/40 text-amber-50 placeholder:text-amber-400/40 focus:border-amber-400' 
      : isDark 
      ? 'bg-slate-900 border-2 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400' 
      : 'bg-white border-2 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-600'
  };

  const inputClass = `px-3 py-2 rounded-xl border text-xs font-bold outline-none transition-all ${colors.inputBg}`;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">
      <Card theme={theme} className={`flex flex-col gap-6 p-4 sm:p-6 rounded-2xl border ${colors.cardBorder} ${colors.cardBg}`}>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-4">
            <div className={`p-3.5 rounded-2xl shadow-md ${
              isRoyal ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40' :
              isLuxury ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
              isDark ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40' :
              'bg-indigo-600 text-white'
            }`}>
              <QrCode className="w-7 h-7" />
            </div>
            <div>
              <h3 className={`text-xl sm:text-2xl font-black uppercase tracking-tight ${colors.heading}`}>QR Asset Generator</h3>
              <p className={`text-xs sm:text-sm font-semibold uppercase mt-0.5 ${colors.description}`}>Ready to print {filteredSeats.length} labels across {paginatedSeats.length} pages.</p>
            </div>
          </div>
          <div className="flex gap-2.5 w-full md:w-auto">
            <Button theme={theme} onClick={handlePrint} className="flex-1 min-w-[160px]">
              <Printer className="w-4 h-4" /> Print Labels Sheet
            </Button>
          </div>
        </div>

        <div className={`flex flex-wrap items-center gap-3.5 p-3.5 rounded-xl border ${
          isDark || isRoyal || isLuxury ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <span className={`text-[11px] font-black uppercase tracking-wider ${colors.label}`}>Matrix Filters:</span>
          </div>
          
          <select 
            value={cabinFilter} 
            onChange={e => setCabinFilter(e.target.value)} 
            className={inputClass}
          >
            <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">All Cabins</option>
            {cabins.map(c => <option key={c} value={c} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Cabin {c}</option>)}
          </select>

          <div className="flex items-center gap-2">
            <input 
              type="number" 
              placeholder="Start #" 
              className={`${inputClass} w-20 font-mono`} 
              value={rangeStart || ''} 
              onChange={e => setRangeStart(parseInt(e.target.value) || 0)} 
            />
            <span className="text-xs font-bold text-slate-400">to</span>
            <input 
              type="number" 
              placeholder="End #" 
              className={`${inputClass} w-20 font-mono`} 
              value={rangeEnd || ''} 
              onChange={e => setRangeEnd(parseInt(e.target.value) || 0)} 
            />
          </div>

          <button 
            onClick={() => { setCabinFilter('ALL'); setRangeStart(0); setRangeEnd(0); }}
            className="text-[11px] font-black uppercase text-indigo-600 dark:text-cyan-400 hover:underline cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      </Card>

      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-neutral-100 dark:bg-neutral-900 p-4 sm:p-8 flex justify-center">
        <div id="printable-qr-matrix" className="bg-white text-black shadow-2xl printable-document">
          <style>{`
            .printable-document { 
              width: 210mm; 
              background: white; 
              margin: 0 auto;
              box-sizing: border-box;
            }
            .qr-page { 
              display: grid; 
              grid-template-columns: repeat(4, 1fr); 
              grid-template-rows: repeat(5, 55mm); 
              gap: 2mm; 
              height: 297mm; 
              width: 210mm;
              padding: 10mm;
              box-sizing: border-box;
              page-break-after: always; 
              overflow: hidden;
            }
            /* Critical fix: Prevent label splitting */
            .qr-label { 
              border: 0.1mm dashed #ccc; 
              display: flex; 
              flex-direction: column; 
              align-items: center; 
              justify-content: center; 
              padding: 2mm; 
              background: white; 
              box-sizing: border-box;
              page-break-inside: avoid;
              break-inside: avoid;
              height: 53mm; /* Slightly smaller than row to ensure no spill */
            }
            .qr-label h4 { 
              font-family: sans-serif; 
              font-weight: 900; 
              font-size: 14pt; 
              margin: 0 0 1mm 0; 
              color: #000; 
              line-height: 1;
            }
            .qr-label .qr-img { 
              width: 32mm; 
              height: 32mm; 
            }
            .qr-label .footer-text { 
              margin: 1mm 0 0 0; 
              font-size: 6pt; 
              font-weight: 800; 
              text-transform: uppercase; 
              color: #555; 
              line-height: 1;
            }
            @media print {
              body * { visibility: hidden; }
              #printable-qr-matrix, #printable-qr-matrix * { visibility: visible; }
              #printable-qr-matrix { position: absolute; left: 0; top: 0; width: 210mm; }
              .qr-page { page-break-after: always; }
            }
          `}</style>
          
          {paginatedSeats.map((pageSeats, pageIdx) => (
            <div key={pageIdx} className="qr-page">
              {pageSeats.map((seat) => (
                <div key={seat.id} className="qr-label">
                  <h4>{seat.seatNumber}</h4>
                  <OfflineQrImg
                    value={`S100-SEAT-${seat.id}`}
                    size={180}
                    alt={`QR ${seat.seatNumber}`}
                    className="qr-img"
                  />
                  <p className="footer-text">Super 100</p>
                </div>
              ))}
            </div>
          ))}
          
          {filteredSeats.length === 0 && (
            <div className="h-[297mm] flex flex-col items-center justify-center opacity-20">
              <p className="text-2xl font-black">No seats match criteria.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SeatsIdView;
