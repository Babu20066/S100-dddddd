import React, { useState, useMemo } from 'react';
import { User, Booking, Seat, AppSettings } from './types';
import { AppTheme, Button, Card } from './UI';
import MemberIDCard from './MemberIDCard';
import { Search, Download, Share2, Loader2, MessageCircle } from 'lucide-react';
import { safeHtml2Canvas, getSafeHtml2CanvasOptions } from './src/utils/pdfExportHelper';
import { generateIDCardHinglishWhatsApp, openWhatsAppDirect } from './src/utils/whatsappHelper';
import { useIncrementalBatchList } from './src/hooks/useIncrementalBatchList';
import { LoadNextBatchBar } from './src/components/LoadNextBatchBar';

interface AllMemberCardsViewProps {
  users: User[];
  bookings: Booking[];
  seats: Seat[];
  appSettings: AppSettings | null;
  theme: AppTheme;
}

const AllMemberCardsView: React.FC<AllMemberCardsViewProps> = ({ users, bookings, seats, appSettings, theme }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const seatByUserId = useMemo(() => {
    const map = new Map<string, Seat>();
    for (const s of seats) {
      if (s.currentUserId && !map.has(s.currentUserId)) map.set(s.currentUserId, s);
    }
    return map;
  }, [seats]);

  const activeBookingByUserId = useMemo(() => {
    const map = new Map<string, Booking>();
    const tsMap = new Map<string, number>();
    for (const b of bookings) {
      if (b.status !== 'APPROVED' || !b.userId) continue;
      const t = new Date(b.timestamp || b.startDate || 0).getTime() || 0;
      if (!map.has(b.userId) || t > (tsMap.get(b.userId) || 0)) {
        map.set(b.userId, b);
        tsMap.set(b.userId, t);
      }
    }
    return map;
  }, [bookings]);

  const members = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return users.filter(u => {
      if (u.role !== 'USER') return false;
      if (!term) return true;
      const seat = seatByUserId.get(u.id);
      return (
        (u.name || '').toLowerCase().includes(term) ||
        String(u.phone || '').toLowerCase().includes(term) ||
        (u.username && String(u.username).toLowerCase().includes(term)) ||
        (seat && String(seat.seatNumber || '').toLowerCase().includes(term))
      );
    });
  }, [users, searchTerm, seatByUserId]);

  const cardsBatch = useIncrementalBatchList(members, {
    batchSize: 10,
    searchQuery: searchTerm
  });

  const visibleMembers = cardsBatch.visibleItems;

  const getMemberDetails = (userId: string) => ({
    activeBooking: activeBookingByUserId.get(userId),
    seat: seatByUserId.get(userId)
  });

  const generateCardImage = async (userId: string): Promise<File | null> => {
    const element = document.getElementById(`id-card-${userId}`);
    if (!element) return null;
    
    try {
      setProgress(20);
      const canvas = await safeHtml2Canvas(element, {
        scale: 3, // High quality for cards
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: element.scrollWidth,
        windowHeight: element.scrollHeight,
        onclone: (clonedDoc: Document) => {
          const clonedElement = clonedDoc.getElementById(`id-card-${userId}`);
          if (clonedElement) {
            clonedElement.style.transform = 'none';
          }
        }
      });
      
      setProgress(60);
      
      return new Promise((resolve) => {
        canvas.toBlob((blob) => {
          if (blob) {
            setProgress(90);
            const file = new File([blob], `ID_CARD_${userId}.jpg`, { type: 'image/jpeg' });
            resolve(file);
          } else {
            resolve(null);
          }
        }, 'image/jpeg', 1.0); // Maximum quality
      });
    } catch (e) {
      console.error("Failed to generate image", e);
      return null;
    }
  };

  const handleDownload = async (user: User) => {
    setProcessingId(`download-${user.id}`);
    setProgress(0);
    const file = await generateCardImage(user.id);
    if (file) {
      setProgress(100);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `S100_ID_${user.name.replace(/\s+/g, '_')}.jpg`;
      link.click();
      URL.revokeObjectURL(url);
    }
    setTimeout(() => {
      setProcessingId(null);
      setProgress(0);
    }, 500);
  };

  const handleWhatsAppDispatch = async (user: User) => {
    setProcessingId(`whatsapp-${user.id}`);
    setProgress(0);
    const { seat, activeBooking } = getMemberDetails(user.id);
    const file = await generateCardImage(user.id);
    
    const messageText = generateIDCardHinglishWhatsApp({
      user,
      seat,
      activeBooking,
      appSettings
    });

    if (file) {
      setProgress(95);
      
      // Try to share if supported, but handle the "user gesture" error
      let shared = false;
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `${appSettings?.app_name || 'Super 100'} Digital ID Pass`,
            text: messageText
          });
          shared = true;
          setProgress(100);
        } catch (error: any) {
          console.warn('Share failed, falling back to download + link:', error);
        }
      }

      if (!shared) {
        // Fallback: Download the file and then open WhatsApp
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = `S100_ID_${user.name.replace(/\s+/g, '_')}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        
        // Open WhatsApp with the message
        openWhatsAppDirect(user.phone, messageText);
        setProgress(100);
      }
    } else {
      openWhatsAppDirect(user.phone, messageText);
      setProgress(100);
    }
    setTimeout(() => {
      setProcessingId(null);
      setProgress(0);
    }, 500);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 px-2">
        <div>
          <h3 className="text-2xl font-black tracking-tighter uppercase">All Member ID Cards</h3>
          <p className="text-xs opacity-50 font-medium uppercase tracking-widest mt-1">
            Download & Dispatch Hub
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-40" />
          <input 
            type="text" 
            placeholder="Search members..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white/5 border border-gray-200 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 outline-none transition-all text-sm font-bold"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {visibleMembers.map((member, idx) => {
          const { activeBooking, seat } = getMemberDetails(member.id);
          return (
            <Card 
              key={`${member.id || 'mem'}-${idx}`} 
              theme={theme} 
              className="p-6 flex flex-col items-center gap-6 fast-render-card"
              style={{
                contentVisibility: 'auto',
                containIntrinsicSize: '0 360px'
              }}
            >
              <div className="w-full flex justify-center overflow-hidden rounded-xl border border-gray-100 bg-gray-50 p-4">
                <div id={`id-card-${member.id}`} className="scale-[0.8] origin-top">
                  <MemberIDCard 
                    user={member} 
                    appSettings={appSettings} 
                    theme={theme} 
                    seat={seat} 
                    validUntil={activeBooking?.endDate} 
                  />
                </div>
              </div>
              
              <div className="w-full space-y-3">
                <div className="text-center mb-4">
                  <p className="font-black uppercase text-lg truncate">{member.name}</p>
                  <p className="text-xs font-bold opacity-50 uppercase tracking-widest">{member.phone}</p>
                </div>
                
                <div className="grid grid-cols-2 gap-3">
                  <Button 
                    variant="secondary" 
                    theme={theme} 
                    onClick={() => handleDownload(member)}
                    disabled={processingId !== null}
                    className="w-full py-3 text-xs relative overflow-hidden"
                  >
                    {processingId === `download-${member.id}` ? (
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{progress}%</span>
                        <div className="absolute bottom-0 left-0 h-1 bg-brand-500 transition-all duration-300" style={{ width: `${progress}%` }} />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Download className="w-4 h-4" />
                        <span>Download</span>
                      </div>
                    )}
                  </Button>
                  <Button 
                    theme={theme} 
                    onClick={() => handleWhatsAppDispatch(member)}
                    disabled={processingId !== null}
                    className="w-full py-3 text-xs bg-green-600 hover:bg-green-700 text-white border-none relative overflow-hidden"
                  >
                    {processingId === `whatsapp-${member.id}` ? (
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{progress}%</span>
                        <div className="absolute bottom-0 left-0 h-1 bg-white/50 transition-all duration-300" style={{ width: `${progress}%` }} />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp</span>
                      </div>
                    )}
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
        {members.length === 0 && (
          <div className="col-span-full py-20 text-center opacity-40">
            <p className="font-black uppercase tracking-widest">No members found</p>
          </div>
        )}
      </div>

      <LoadNextBatchBar
        shownCount={cardsBatch.shownCount}
        totalCount={cardsBatch.totalCount}
        remainingCount={cardsBatch.remainingCount}
        nextBatchSize={cardsBatch.nextBatchSize}
        hasMore={cardsBatch.hasMore}
        isSearchBypassActive={cardsBatch.isSearchBypassActive}
        canCollapse={cardsBatch.canCollapse}
        batchSize={cardsBatch.batchSize}
        itemLabel="ID cards"
        theme={theme}
        onLoadNext={cardsBatch.loadNextBatch}
        onCollapse={cardsBatch.resetToInitial}
        className="mb-8"
      />
    </div>
  );
};

export default AllMemberCardsView;
