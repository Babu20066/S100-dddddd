import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  MessageSquare, Send, Search, User, Shield, Crown, 
  Clock, Check, CheckCheck, MoreVertical, Phone, PhoneOff,
  Image as ImageIcon, Paperclip, Smile, X, Megaphone,
  ArrowLeft, Users, ShieldCheck, Zap, Bell, BellOff, Filter,
  Globe, RefreshCw, Trash2, Edit2, Calendar, Pin, PinOff,
  Reply, Copy, Download, Sparkles, BookOpen, HelpCircle, 
  FileText, CheckCircle2, AlertTriangle, Plus, ChevronDown,
  Hash, AtSign, Eye, EyeOff, Volume2, VolumeX, Maximize2,
  Mic, MicOff, Play, Pause, Ban, UserX, UserCheck, ShieldAlert,
  Flag, Sliders, Type, Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { User as UserType, Role, ChatRoom, ChatMessage } from '../../types';
import { AppTheme, formatIST, AlertDialog, DialogType } from '../../UI';
import { MockDb } from '../../services/mockDb';

interface MessengerProps {
  currentUser: UserType;
  theme: AppTheme;
  onRefresh: () => Promise<void>;
}

// Quick study & library announcement templates
const QUICK_TEMPLATES = [
  { label: '🤫 Silent Zone Reminder', text: 'Reminder to all members: Please keep your mobile phones on silent mode and maintain pin-drop silence in the study cabins.' },
  { label: '📶 High-Speed WiFi', text: 'Optical fiber WiFi is active. Connect to Super100_5G for uninterrupted high-speed video lectures.' },
  { label: '🧹 Desk Cleanliness', text: 'Please clean up your study desk before leaving and place all trash in the designated bins.' },
  { label: '💡 Power & AC Support', text: 'If you need AC temperature adjustment or power socket assistance, ping the helpdesk or raise a ticket.' },
  { label: '🎯 Daily Motivation', text: '“Success is the sum of small efforts, repeated day in and day out.” Keep pushing towards your goals!' }
];

const EMOJI_LIST = ['👍', '❤️', '🔥', '👏', '💡', '✅', '📌', '🎯', '📚', '🚀', '💯', '🙏', '⚡', '☕', '⚠️', '🤫'];

type ChatThemeMode = 'DEFAULT' | 'HIGH_CONTRAST' | 'AMOLED_DARK' | 'CRISP_LIGHT';
type FontSize = 'COMPACT' | 'NORMAL' | 'LARGE';

export const Messenger: React.FC<MessengerProps> = ({ currentUser, theme, onRefresh }) => {
  const [rooms, setRooms] = useState<ChatRoom[]>(() => MockDb.getChatRooms());
  const [activeRoomId, setActiveRoomId] = useState<string | null>('cr-general');
  const [messages, setMessages] = useState<ChatMessage[]>(() => MockDb.getChatMessages('cr-general'));
  const [newMessage, setNewMessage] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [inChatSearch, setInChatSearch] = useState('');
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'ALL' | 'CHANNELS' | 'DMS' | 'ADMIN'>('ALL');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [showRoomList, setShowRoomList] = useState(true); // For mobile responsiveness
  const [soundEnabled, setSoundEnabled] = useState(true);
  
  // Customization & Readability state
  const [chatThemeMode, setChatThemeMode] = useState<ChatThemeMode>('DEFAULT');
  const [fontSize, setFontSize] = useState<FontSize>('NORMAL');
  const [mutedRooms, setMutedRooms] = useState<string[]>([]);
  
  // Blocked users state
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [showBlockedModal, setShowBlockedModal] = useState(false);
  const [showHiddenBlocked, setShowHiddenBlocked] = useState<Record<string, boolean>>({});

  // Voice Note Recording Simulator
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);

  // Modals & Drawers
  const [showNewDmModal, setShowNewDmModal] = useState(false);
  const [showCreateChannelModal, setShowCreateChannelModal] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showReportModal, setShowReportModal] = useState<{ message: ChatMessage; targetName: string } | null>(null);
  const [reportReason, setReportReason] = useState('Study Cabin Disturbance / Noise');
  const [showImageModal, setShowImageModal] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showMediaInput, setShowMediaInput] = useState(false);
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [isBroadcastMode, setIsBroadcastMode] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    type: DialogType;
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, type: 'INFO', title: '', message: '' });

  // New Channel Form State
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelDesc, setNewChannelDesc] = useState('');
  const [newChannelType, setNewChannelType] = useState<'GLOBAL' | 'STUDY_GROUP' | 'HELPDESK' | 'ADMIN_ONLY'>('GLOBAL');

  // User list for DMs
  const [allUsers, setAllUsers] = useState<UserType[]>(() => MockDb.getUsers());
  const [dmUserSearch, setDmUserSearch] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const voiceTimerRef = useRef<any>(null);

  const isAdmin = currentUser.role === Role.ADMIN || currentUser.role === Role.OWNER || currentUser.role === Role.MASTER;
  const isStaffRole = (role?: Role) => role === Role.ADMIN || role === Role.OWNER || role === Role.MASTER;
  const getSafeSenderName = (senderId: string, senderName: string, senderRole?: Role) => {
    if (isAdmin || senderId === currentUser.id || isStaffRole(senderRole)) return senderName;
    return 'Library Member';
  };

  const activeRoom = useMemo(() => rooms.find(r => r.id === activeRoomId), [rooms, activeRoomId]);

  // Audio beep synthesis for chat alerts
  const playPingSound = () => {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1); // A5
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {
      // Audio autoplay policy catch
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Load blocked users from mockDb
  useEffect(() => {
    const blocked = MockDb.getBlockedUsers(currentUser.id);
    setBlockedUserIds(blocked);
  }, [currentUser.id]);

  useEffect(() => {
    loadRooms();
    setAllUsers(MockDb.getUsers());
    const interval = setInterval(loadRooms, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (activeRoomId) {
      loadMessages(activeRoomId);
      const interval = setInterval(() => loadMessages(activeRoomId), 3000);
      return () => clearInterval(interval);
    }
  }, [activeRoomId]);

  useEffect(() => {
    if (!inChatSearch) {
      scrollToBottom();
    }
  }, [messages.length]);

  // Voice note timer
  useEffect(() => {
    if (isRecordingVoice) {
      voiceTimerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } else {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      setRecordingSeconds(0);
    }
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    };
  }, [isRecordingVoice]);

  const loadRooms = async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const allRooms = MockDb.getChatRooms();
      
      // Filter rooms based on user role and participation (Role.USER can only DM Staff/Helpdesk, never other students)
      const latestUsers = MockDb.getUsers();
      const visibleRooms = allRooms.filter(room => {
        if (room.type === 'GLOBAL' || room.type === 'ANNOUNCEMENT' || room.type === 'STUDY_GROUP' || room.type === 'HELPDESK') return true;
        if (room.type === 'ADMIN_ONLY') return isAdmin;
        if (!room.participants.includes(currentUser.id)) return false;
        if (!isAdmin && room.type === 'PRIVATE') {
          const otherId = room.participants.find(id => id !== currentUser.id);
          const otherUser = latestUsers.find(u => u.id === otherId);
          if (otherUser && !isStaffRole(otherUser.role)) return false;
        }
        return true;
      });

      const sorted = visibleRooms.sort((a, b) => 
        new Date(b.lastTimestamp || 0).getTime() - new Date(a.lastTimestamp || 0).getTime()
      );

      setRooms(prev => {
        if (prev.length === sorted.length && prev.every((r, idx) => r.id === sorted[idx]?.id && r.lastTimestamp === sorted[idx]?.lastTimestamp)) {
          return prev;
        }
        return sorted;
      });

      if (!activeRoomId && visibleRooms.length > 0) {
        setActiveRoomId(visibleRooms[0].id);
      }
    } catch (error) {
      console.error('Failed to load rooms:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMessages = (roomId: string) => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const roomMessages = MockDb.getChatMessages(roomId);
    const sorted = roomMessages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    setMessages(prev => {
      if (prev.length === sorted.length && prev[prev.length - 1]?.id === sorted[sorted.length - 1]?.id && prev[prev.length - 1]?.message === sorted[sorted.length - 1]?.message) {
        return prev;
      }
      return sorted;
    });
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!newMessage.trim() && !mediaUrlInput) || !activeRoomId || isSending) return;

    setIsSending(true);
    try {
      if (editingMessage) {
        await MockDb.updateChatMessage(editingMessage.id, {
          message: newMessage.trim(),
          expiryDate: expiryDate || undefined,
          mediaUrl: mediaUrlInput || undefined
        });
        setEditingMessage(null);
        showToast('Message updated successfully');
      } else {
        await MockDb.sendChatMessage({
          roomId: activeRoomId,
          senderId: currentUser.id,
          senderName: currentUser.name,
          senderRole: currentUser.role,
          message: newMessage.trim(),
          isBroadcast: isBroadcastMode && isAdmin,
          priority: isBroadcastMode ? 'OFFICIAL' : 'NORMAL',
          expiryDate: expiryDate || undefined,
          mediaUrl: mediaUrlInput || undefined,
          mediaType: mediaUrlInput ? 'IMAGE' : undefined,
          replyTo: replyingTo ? {
            id: replyingTo.id,
            senderName: replyingTo.senderName,
            message: replyingTo.message.length > 60 ? replyingTo.message.substring(0, 57) + '...' : replyingTo.message
          } : undefined
        });
        playPingSound();
      }
      setNewMessage('');
      setExpiryDate('');
      setMediaUrlInput('');
      setShowMediaInput(false);
      setReplyingTo(null);
      setIsBroadcastMode(false);
      loadMessages(activeRoomId);
      loadRooms();
    } catch (error) {
      console.error('Failed to send message:', error);
      showToast('Error sending message');
    } finally {
      setIsSending(false);
    }
  };

  // Voice Note send simulation
  const handleSendVoiceNote = async () => {
    if (!activeRoomId || isSending) return;
    setIsRecordingVoice(false);
    const duration = recordingSeconds || 4;
    setIsSending(true);
    try {
      await MockDb.sendChatMessage({
        roomId: activeRoomId,
        senderId: currentUser.id,
        senderName: currentUser.name,
        senderRole: currentUser.role,
        message: `🎤 Voice Note (${duration}s)`,
        mediaType: 'AUDIO',
        mediaName: `Voice_${duration}s.mp3`,
        replyTo: replyingTo ? {
          id: replyingTo.id,
          senderName: replyingTo.senderName,
          message: replyingTo.message.length > 60 ? replyingTo.message.substring(0, 57) + '...' : replyingTo.message
        } : undefined
      });
      playPingSound();
      showToast(`Voice note (${duration}s) sent`);
      setReplyingTo(null);
      loadMessages(activeRoomId);
      loadRooms();
    } catch (e) {
      console.error('Voice send error:', e);
    } finally {
      setIsSending(false);
    }
  };

  const handleToggleBlockUser = async (targetUserId: string, targetName: string) => {
    if (targetUserId === currentUser.id) return;
    const isCurrentlyBlocked = blockedUserIds.includes(targetUserId);

    if (isCurrentlyBlocked) {
      const updated = await MockDb.unblockUser(currentUser.id, targetUserId);
      setBlockedUserIds(updated);
      showToast(`Unblocked ${targetName}. Messages are visible again.`);
    } else {
      setDialogConfig({
        isOpen: true,
        type: 'CONFIRM',
        title: `Block ${targetName}?`,
        message: `You will no longer see messages from ${targetName} in channels or direct chats.`,
        onConfirm: async () => {
          const updated = await MockDb.blockUser(currentUser.id, targetUserId);
          setBlockedUserIds(updated);
          showToast(`Blocked ${targetName}. Their messages are now hidden.`);
        }
      });
    }
  };

  const handleDeleteMessage = (id: string) => {
    setDialogConfig({
      isOpen: true,
      type: 'CONFIRM',
      title: 'Delete Message?',
      message: 'This message will be permanently removed from the conversation.',
      onConfirm: async () => {
        try {
          await MockDb.deleteChatMessage(id);
          if (activeRoomId) loadMessages(activeRoomId);
          showToast('Message deleted');
        } catch (error) {
          console.error('Failed to delete message:', error);
        }
      }
    });
  };

  const handleReaction = async (messageId: string, emoji: string) => {
    try {
      await MockDb.toggleMessageReaction(messageId, emoji, currentUser.id);
      if (activeRoomId) loadMessages(activeRoomId);
    } catch (e) {
      console.error('Failed to toggle reaction:', e);
    }
  };

  const handleTogglePin = async (messageId: string) => {
    if (!isAdmin || !activeRoomId) return;
    try {
      await MockDb.togglePinMessage(messageId, activeRoomId);
      loadMessages(activeRoomId);
      loadRooms();
      showToast('Pinned status updated');
    } catch (e) {
      console.error('Failed to pin message:', e);
    }
  };

  const handleClearChat = () => {
    if (!isAdmin || !activeRoomId) return;
    setDialogConfig({
      isOpen: true,
      type: 'CONFIRM',
      title: 'Clear Chat History?',
      message: `All messages in "${activeRoom?.name || 'this room'}" will be permanently cleared.`,
      onConfirm: async () => {
        try {
          await MockDb.clearRoomMessages(activeRoomId, currentUser.id);
          loadMessages(activeRoomId);
          loadRooms();
          showToast('Chat history cleared');
        } catch (e) {
          console.error('Failed to clear chat:', e);
        }
      }
    });
  };

  const handleStartDm = async (targetUser: UserType) => {
    try {
      const dmRoom = await MockDb.getOrCreateDirectMessageRoom(currentUser, targetUser);
      setShowNewDmModal(false);
      setRooms(prev => [dmRoom, ...prev.filter(r => r.id !== dmRoom.id)]);
      setActiveRoomId(dmRoom.id);
      setShowRoomList(false);
      showToast(`Direct chat with ${targetUser.name} opened`);
    } catch (e) {
      console.error('Failed to open DM:', e);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;

    try {
      const newRoom = await MockDb.createChatRoom({
        name: newChannelName.trim(),
        description: newChannelDesc.trim() || 'Custom library channel',
        type: newChannelType,
        participants: [],
        icon: newChannelType === 'STUDY_GROUP' ? 'book' : newChannelType === 'HELPDESK' ? 'help' : newChannelType === 'ADMIN_ONLY' ? 'shield' : 'globe',
        createdBy: currentUser.id
      });
      setShowCreateChannelModal(false);
      setNewChannelName('');
      setNewChannelDesc('');
      await loadRooms();
      setActiveRoomId(newRoom.id);
      showToast(`Channel "${newRoom.name}" created!`);
    } catch (e) {
      console.error('Failed to create channel:', e);
    }
  };

  const handleToggleMuteRoom = (roomId: string) => {
    setMutedRooms(prev => {
      const isMuted = prev.includes(roomId);
      const next = isMuted ? prev.filter(id => id !== roomId) : [...prev, roomId];
      showToast(isMuted ? 'Channel unmuted' : 'Channel notifications muted');
      return next;
    });
  };

  const handleReportMessage = () => {
    if (!showReportModal) return;
    showToast(`Report submitted to Library Desk for review`);
    setShowReportModal(null);
  };

  const handleExportChat = () => {
    if (!activeRoom || messages.length === 0) {
      showToast('No messages to export');
      return;
    }

    const lines = [
      `======================================================`,
      `SUPER 100 LIBRARY - CHAT LOG ARCHIVE`,
      `Room: ${activeRoom.name} (${activeRoom.type})`,
      `Exported By: ${currentUser.name} on ${new Date().toLocaleString()}`,
      `Total Messages: ${messages.length}`,
      `======================================================\n`
    ];

    messages.forEach(m => {
      const time = formatIST(m.timestamp);
      const safeName = getSafeSenderName(m.senderId, m.senderName, m.senderRole);
      lines.push(`[${time}] ${safeName} (${m.senderRole}):`);
      if (m.replyTo) {
        lines.push(`  ↳ Replying to: "${m.replyTo.message}"`);
      }
      lines.push(`  ${m.message}`);
      if (m.mediaUrl) {
        lines.push(`  [Attachment: ${m.mediaUrl}]`);
      }
      lines.push(``);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Super100_Chat_${activeRoom.name.replace(/\s+/g, '_')}_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Chat log downloaded');
  };

  const startEditing = (msg: ChatMessage) => {
    setEditingMessage(msg);
    setNewMessage(msg.message);
    setExpiryDate(msg.expiryDate || '');
    setMediaUrlInput(msg.mediaUrl || '');
    setReplyingTo(null);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    showToast('Copied to clipboard');
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Filtered rooms based on search and tabs
  const filteredRooms = useMemo(() => {
    return rooms.filter(r => {
      const matchSearch = r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (r.lastMessage || '').toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchSearch) return false;

      if (sidebarTab === 'CHANNELS') return r.type !== 'PRIVATE' && r.type !== 'ADMIN_ONLY';
      if (sidebarTab === 'DMS') return r.type === 'PRIVATE';
      if (sidebarTab === 'ADMIN') return r.type === 'ADMIN_ONLY';
      return true;
    });
  }, [rooms, searchQuery, sidebarTab]);

  // Filtered messages inside chat (accounting for search AND blocked users)
  const filteredMessages = useMemo(() => {
    let list = messages;
    if (inChatSearch.trim()) {
      const q = inChatSearch.toLowerCase();
      list = list.filter(m => 
        m.message.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q)
      );
    }
    return list;
  }, [messages, inChatSearch]);

  const pinnedMessages = useMemo(() => {
    return messages.filter(m => m.isPinned);
  }, [messages]);

  // Target User in DM
  const dmTargetUser = useMemo(() => {
    if (!activeRoom || activeRoom.type !== 'PRIVATE') return null;
    const otherId = activeRoom.participants.find(id => id !== currentUser.id);
    return otherId ? allUsers.find(u => u.id === otherId) : null;
  }, [activeRoom, allUsers, currentUser.id]);

  const dmTargetPresence = useMemo(() => {
    if (!dmTargetUser) return null;
    return MockDb.getUserPresence(dmTargetUser.id);
  }, [dmTargetUser]);

  const getRoleIcon = (role: Role) => {
    switch (role) {
      case Role.MASTER: return <Crown className="w-3.5 h-3.5 text-red-500 shrink-0" />;
      case Role.OWNER: return <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
      case Role.ADMIN: return <ShieldCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
      default: return <User className="w-3 h-3 text-slate-400 shrink-0" />;
    }
  };

  const getRoomIcon = (room: ChatRoom) => {
    if (room.type === 'ANNOUNCEMENT') return <Megaphone className="w-4 h-4 sm:w-5 sm:h-5" />;
    if (room.type === 'STUDY_GROUP') return <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />;
    if (room.type === 'HELPDESK') return <HelpCircle className="w-4 h-4 sm:w-5 sm:h-5" />;
    if (room.type === 'ADMIN_ONLY') return <Shield className="w-4 h-4 sm:w-5 sm:h-5" />;
    if (room.type === 'PRIVATE') return <Users className="w-4 h-4 sm:w-5 sm:h-5" />;
    return <Globe className="w-4 h-4 sm:w-5 sm:h-5" />;
  };

  // Dynamic theme wrapper classes for maximum readability (Black & White high contrast support)
  const themeClasses = useMemo(() => {
    switch (chatThemeMode) {
      case 'HIGH_CONTRAST':
        return 'bg-white text-black border-black/20';
      case 'AMOLED_DARK':
        return 'bg-black text-white border-white/15';
      case 'CRISP_LIGHT':
        return 'bg-slate-50 text-slate-950 border-slate-300';
      default:
        return 'bg-white dark:bg-neutral-900 text-slate-900 dark:text-slate-50 border-black/10 dark:border-white/10';
    }
  }, [chatThemeMode]);

  const fontSizeClass = useMemo(() => {
    switch (fontSize) {
      case 'COMPACT': return 'text-[12px] sm:text-[13px] leading-relaxed';
      case 'LARGE': return 'text-[15px] sm:text-[16px] leading-relaxed';
      default: return 'text-[13px] sm:text-[14px] leading-relaxed';
    }
  }, [fontSize]);

  // Group messages by date divider
  const renderMessageDateDivider = (timestamp: string, prevTimestamp?: string) => {
    const curDate = new Date(timestamp).toDateString();
    const prevDate = prevTimestamp ? new Date(prevTimestamp).toDateString() : null;

    if (curDate !== prevDate) {
      const today = new Date().toDateString();
      const yesterday = new Date(Date.now() - 86400000).toDateString();
      let label = curDate;
      if (curDate === today) label = 'Today';
      else if (curDate === yesterday) label = 'Yesterday';

      return (
        <div className="flex items-center justify-center my-3 sm:my-4">
          <div className="px-3 py-1 rounded-full bg-slate-200/80 dark:bg-neutral-800 text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 shadow-sm border border-black/5 dark:border-white/10">
            {label}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className={`h-[calc(100vh-135px)] sm:h-[calc(100vh-160px)] min-h-[520px] flex flex-col sm:flex-row gap-2 sm:gap-3 relative font-sans select-none sm:select-auto ${themeClasses}`}>
      
      {/* 🔔 FLOATING TOAST NOTIFIER */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border border-white/20"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================
          📱 SIDEBAR: CHANNELS & DIRECT MESSAGES LIST
      ======================================================== */}
      <div className={`${showRoomList ? 'flex' : 'hidden'} sm:flex flex-col w-full sm:w-80 md:w-88 h-full bg-white dark:bg-neutral-900 rounded-2xl sm:rounded-[28px] border border-black/10 dark:border-white/10 shadow-lg overflow-hidden shrink-0`}>
        
        {/* Header & Controls */}
        <div className="p-3 sm:p-4 border-b border-black/10 dark:border-white/10 space-y-2.5 bg-slate-50/70 dark:bg-black/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-400">
                <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  Library Chat
                </h3>
                <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-600 dark:text-slate-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Online Workspace</span>
                </div>
              </div>
            </div>

            {/* Quick Action Header Buttons */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowBlockedModal(true)}
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 transition-all relative"
                title={`Manage Blocked Users (${blockedUserIds.length})`}
              >
                <Ban className="w-4 h-4 text-red-500" />
                {blockedUserIds.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[8px] font-black flex items-center justify-center">
                    {blockedUserIds.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setShowSettingsDrawer(true)}
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 transition-all"
                title="Chat Display & Contrast Settings"
              >
                <Sliders className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowNewDmModal(true)}
                className="p-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white transition-all shadow-md shadow-brand-500/20"
                title={isAdmin ? "Start Direct Student Chat" : "Message Library Helpdesk / Staff"}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search conversations..."
              className="w-full pl-9 pr-3 py-1.5 sm:py-2 rounded-xl bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-brand-500 transition-all shadow-inner"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Filter Tabs */}
          <div className="flex p-1 bg-black/5 dark:bg-white/5 rounded-xl gap-1">
            {[
              { id: 'ALL', label: 'All', icon: Globe },
              { id: 'CHANNELS', label: 'Channels', icon: Hash },
              { id: 'DMS', label: 'Direct', icon: AtSign },
              ...(isAdmin ? [{ id: 'ADMIN', label: 'Staff', icon: Shield }] : [])
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setSidebarTab(tab.id as any)}
                className={`flex-1 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-all ${
                  sidebarTab === tab.id 
                    ? 'bg-white dark:bg-neutral-800 text-brand-600 dark:text-brand-400 shadow-sm border border-black/5 dark:border-white/10' 
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <tab.icon className="w-3 h-3" />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Room List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 opacity-40">
              <RefreshCw className="w-6 h-6 animate-spin mb-2" />
              <p className="text-[10px] font-black uppercase tracking-widest">Connecting Channels...</p>
            </div>
          ) : filteredRooms.length > 0 ? (
            filteredRooms.map(room => {
              const isActive = activeRoomId === room.id;
              const isMuted = mutedRooms.includes(room.id);
              
              // For DM rooms, check other participant presence
              let presenceDot = null;
              if (room.type === 'PRIVATE') {
                const otherId = room.participants.find(id => id !== currentUser.id);
                if (otherId) {
                  const p = MockDb.getUserPresence(otherId);
                  presenceDot = (
                    <span className={`w-2.5 h-2.5 rounded-full ${p.color} border-2 border-white dark:border-neutral-900 shrink-0`} title={p.label} />
                  );
                }
              }

              return (
                <button
                  key={room.id}
                  onClick={() => {
                    setActiveRoomId(room.id);
                    setShowRoomList(false);
                    setShowInChatSearch(false);
                    setInChatSearch('');
                  }}
                  className={`w-full p-2.5 sm:p-3 rounded-2xl flex items-center gap-2.5 transition-all text-left group relative ${
                    isActive 
                      ? 'bg-brand-600 text-white shadow-md shadow-brand-500/25 font-bold' 
                      : 'hover:bg-slate-100 dark:hover:bg-neutral-800/70 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {/* Room Icon with Presence Indicator */}
                  <div className="relative shrink-0">
                    <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${
                      isActive ? 'bg-white/20 text-white' : 'bg-brand-500/10 text-brand-600 dark:text-brand-400'
                    }`}>
                      {getRoomIcon(room)}
                    </div>
                    {presenceDot && (
                      <div className="absolute -bottom-0.5 -right-0.5">
                        {presenceDot}
                      </div>
                    )}
                  </div>

                  {/* Room Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center mb-0.5">
                      <h4 className="text-xs font-black uppercase truncate tracking-tight flex items-center gap-1">
                        {room.type === 'PRIVATE' ? '@' : '#'} {room.name}
                      </h4>
                      {room.lastTimestamp && (
                        <span className={`text-[8px] font-bold shrink-0 ml-1 opacity-70 ${isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                          {formatIST(room.lastTimestamp, { timeOnly: true })}
                        </span>
                      )}
                    </div>
                    <p className={`text-[10px] truncate ${isActive ? 'text-white/90 font-medium' : 'text-slate-600 dark:text-slate-400'}`}>
                      {room.lastMessage || (room.description || 'Open channel ready')}
                    </p>
                  </div>

                  {/* Pinned / Muted status */}
                  <div className="flex items-center gap-1 shrink-0">
                    {isMuted && (
                      <BellOff className={`w-3 h-3 ${isActive ? 'text-white/70' : 'text-slate-400'}`} />
                    )}
                    {room.pinnedMessageId && (
                      <Pin className={`w-3 h-3 ${isActive ? 'text-amber-300' : 'text-amber-500'}`} />
                    )}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center py-16 opacity-40 text-center px-4">
              <MessageSquare className="w-8 h-8 mb-2" />
              <p className="text-[10px] font-black uppercase tracking-wider">No conversations found</p>
              <p className="text-[9px] mt-0.5">Start a direct chat or choose another tab.</p>
            </div>
          )}
        </div>

        {/* Sidebar Footer: Privacy Indicator & Channel Creator */}
        <div className="p-2.5 sm:p-3 border-t border-black/10 dark:border-white/10 bg-slate-50/70 dark:bg-black/30 space-y-2">
          <div className="flex items-center justify-between px-1 text-[9px] font-bold text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3 h-3" /> Phone Privacy Active
            </span>
            <span>End-to-End Secure</span>
          </div>

          {isAdmin && (
            <button
              onClick={() => setShowCreateChannelModal(true)}
              className="w-full py-2 px-3 rounded-xl border border-dashed border-brand-500/40 text-brand-600 dark:text-brand-400 hover:bg-brand-500/10 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Custom Channel
            </button>
          )}
        </div>
      </div>

      {/* ========================================================
          💬 MAIN CHAT CONVERSATION VIEW
      ======================================================== */}
      <div className={`${!showRoomList ? 'flex' : 'hidden'} sm:flex flex-col flex-1 h-full bg-white dark:bg-neutral-900 rounded-2xl sm:rounded-[28px] border border-black/10 dark:border-white/10 shadow-lg overflow-hidden relative`}>
        {activeRoom ? (
          <>
            {/* 🔝 CHAT HEADER */}
            <div className="p-2.5 sm:p-3.5 border-b border-black/10 dark:border-white/10 flex items-center justify-between bg-slate-50/90 dark:bg-black/40 backdrop-blur-sm z-10">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button 
                  onClick={() => setShowRoomList(true)}
                  className="sm:hidden p-1.5 hover:bg-black/5 dark:hover:bg-white/5 rounded-xl text-slate-700 dark:text-slate-200"
                  title="Back to Conversations"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-md shadow-brand-500/20 shrink-0">
                  {getRoomIcon(activeRoom)}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-xs sm:text-sm font-black uppercase tracking-tight truncate text-slate-900 dark:text-white">
                      {activeRoom.type === 'PRIVATE' ? '@' : '#'} {activeRoom.name}
                    </h3>
                    
                    {/* Live presence in DM Header */}
                    {dmTargetPresence && (
                      <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-neutral-800 text-[8px] font-bold">
                        <span className={`w-1.5 h-1.5 rounded-full ${dmTargetPresence.color}`} />
                        <span className="text-slate-700 dark:text-slate-300">{dmTargetPresence.label}</span>
                      </div>
                    )}

                    <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider ${
                      activeRoom.type === 'ADMIN_ONLY' ? 'bg-red-500/15 text-red-600 dark:text-red-400' :
                      activeRoom.type === 'ANNOUNCEMENT' ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' :
                      'bg-brand-500/15 text-brand-600 dark:text-brand-400'
                    }`}>
                      {activeRoom.type.replace('_', ' ')}
                    </span>
                  </div>

                  {/* Masked phone and status subline for DM or Channel info */}
                  <div className="flex items-center gap-2 text-[9px] text-slate-500 dark:text-slate-400 truncate">
                    {dmTargetUser ? (
                      isAdmin ? (
                        <span className="flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5 text-emerald-500" />
                          Phone: {MockDb.formatMaskedPhone(dmTargetUser.phone, currentUser.role, dmTargetUser.id === currentUser.id)}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <ShieldCheck className="w-2.5 h-2.5 text-emerald-500" />
                          Official Library Desk Support
                        </span>
                      )
                    ) : (
                      <span className="truncate">{activeRoom.description || 'Open library communication channel'}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-0.5 sm:gap-1">
                {/* Block / Unblock in direct message */}
                {dmTargetUser && (
                  <button
                    onClick={() => handleToggleBlockUser(dmTargetUser.id, dmTargetUser.name)}
                    className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                      blockedUserIds.includes(dmTargetUser.id)
                        ? 'bg-red-500/15 text-red-600 font-bold'
                        : 'text-slate-500 hover:text-red-500 hover:bg-red-500/10'
                    }`}
                    title={blockedUserIds.includes(dmTargetUser.id) ? 'Unblock Student' : 'Block Student'}
                  >
                    {blockedUserIds.includes(dmTargetUser.id) ? <UserCheck className="w-4 h-4" /> : <UserX className="w-4 h-4" />}
                  </button>
                )}

                {/* Mute toggle */}
                <button
                  onClick={() => handleToggleMuteRoom(activeRoom.id)}
                  className={`p-1.5 sm:p-2 rounded-xl transition-all ${
                    mutedRooms.includes(activeRoom.id)
                      ? 'text-amber-500 bg-amber-500/10'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                  title={mutedRooms.includes(activeRoom.id) ? 'Unmute Channel' : 'Mute Channel'}
                >
                  {mutedRooms.includes(activeRoom.id) ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                </button>

                {/* In-chat search toggle */}
                <button 
                  onClick={() => setShowInChatSearch(!showInChatSearch)}
                  className={`p-1.5 sm:p-2 rounded-xl transition-all ${showInChatSearch ? 'bg-brand-500/15 text-brand-600' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'}`}
                  title="Search inside this conversation"
                >
                  <Search className="w-4 h-4" />
                </button>

                {/* Quick Templates Drawer */}
                <button 
                  onClick={() => setShowTemplatesModal(true)}
                  className="p-1.5 sm:p-2 rounded-xl text-amber-500 hover:bg-amber-500/10 transition-all"
                  title="Quick Study & Library Notices"
                >
                  <Sparkles className="w-4 h-4" />
                </button>

                {/* Export Chat */}
                <button 
                  onClick={handleExportChat}
                  className="p-1.5 sm:p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-all"
                  title="Export Transcript"
                >
                  <Download className="w-4 h-4" />
                </button>

                {/* Admin Clear Chat */}
                {isAdmin && (
                  <button 
                    onClick={handleClearChat}
                    className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-all"
                    title="Clear Chat Room History"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* 🔍 IN-CHAT SEARCH BAR */}
            <AnimatePresence>
              {showInChatSearch && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="px-3 sm:px-4 py-2 bg-brand-500/10 border-b border-brand-500/20 flex items-center gap-2 sm:gap-3"
                >
                  <Search className="w-4 h-4 text-brand-500 shrink-0" />
                  <input
                    type="text"
                    placeholder="Search in this chat..."
                    className="flex-1 bg-transparent text-xs font-bold outline-none text-slate-900 dark:text-white"
                    value={inChatSearch}
                    onChange={e => setInChatSearch(e.target.value)}
                    autoFocus
                  />
                  {inChatSearch && (
                    <span className="text-[9px] font-black text-brand-600 dark:text-brand-400 uppercase">
                      {filteredMessages.length} match{filteredMessages.length !== 1 ? 'es' : ''}
                    </span>
                  )}
                  <button 
                    onClick={() => { setShowInChatSearch(false); setInChatSearch(''); }}
                    className="p-1 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg text-slate-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 📌 PINNED ANNOUNCEMENT BANNER */}
            {pinnedMessages.length > 0 && (
              <div className="px-3 sm:px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                    <Pin className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[8px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                      Pinned Notice ({getSafeSenderName(pinnedMessages[pinnedMessages.length - 1].senderId, pinnedMessages[pinnedMessages.length - 1].senderName, pinnedMessages[pinnedMessages.length - 1].senderRole)})
                    </span>
                    <p className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">
                      {pinnedMessages[pinnedMessages.length - 1].message}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => handleTogglePin(pinnedMessages[pinnedMessages.length - 1].id)}
                    className="p-1 text-amber-600 hover:bg-amber-500/20 rounded-lg text-[9px] font-black uppercase tracking-wider shrink-0 ml-2"
                    title="Unpin Notice"
                  >
                    <PinOff className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* 📜 MESSAGES STREAM */}
            <div 
              ref={chatContainerRef}
              className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 custom-scrollbar bg-slate-50/40 dark:bg-black/20"
            >
              {filteredMessages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center opacity-40 space-y-2">
                  <MessageSquare className="w-10 h-10 text-slate-400" />
                  <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    No signals in this channel yet
                  </p>
                  <p className="text-[10px] text-slate-500">Send a greeting or share study notes below.</p>
                </div>
              ) : (
                filteredMessages.map((msg, idx) => {
                  const isMe = msg.senderId === currentUser.id;
                  const isSenderBlocked = blockedUserIds.includes(msg.senderId);
                  const prevMsg = idx > 0 ? filteredMessages[idx - 1] : undefined;
                  const showSender = idx === 0 || prevMsg?.senderId !== msg.senderId;

                  // 🚫 IF SENDER IS BLOCKED: Provide option to unhide or keep blocked
                  if (isSenderBlocked && !showHiddenBlocked[msg.id]) {
                    return (
                      <div key={msg.id} className="flex justify-center my-1.5">
                        <div className="px-3 py-1.5 rounded-xl bg-red-500/10 border border-red-500/20 text-[10px] text-red-600 dark:text-red-400 flex items-center gap-2">
                          <Ban className="w-3 h-3" />
                          <span>Message hidden from blocked user ({getSafeSenderName(msg.senderId, msg.senderName, msg.senderRole)})</span>
                          <button
                            onClick={() => setShowHiddenBlocked(prev => ({ ...prev, [msg.id]: true }))}
                            className="underline font-black hover:opacity-80 ml-1"
                          >
                            Show Once
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // 📢 SPECIAL OFFICIAL BROADCAST CARD
                  if (msg.isBroadcast) {
                    return (
                      <React.Fragment key={msg.id}>
                        {renderMessageDateDivider(msg.timestamp, prevMsg?.timestamp)}
                        <motion.div 
                          initial={{ opacity: 0, scale: 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="flex justify-center my-3 px-1 sm:px-2"
                        >
                          <div className="max-w-xl w-full p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-brand-700 via-brand-800 to-slate-950 text-white shadow-xl shadow-brand-500/25 relative overflow-hidden group border border-brand-500/40">
                            <div className="absolute -top-12 -right-12 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
                            
                            <div className="relative z-10 space-y-2.5 sm:space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <div className="p-1.5 rounded-xl bg-white/20 backdrop-blur-md">
                                    <Megaphone className="w-4 h-4 text-white" />
                                  </div>
                                  <div>
                                    <span className="text-[8px] font-black uppercase tracking-widest text-white/70">Official Dispatch</span>
                                    <h4 className="text-xs font-black uppercase tracking-tight text-white">Library Broadcast</h4>
                                  </div>
                                </div>
                                
                                <div className="flex items-center gap-1.5">
                                  {msg.isPinned && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[8px] font-black uppercase tracking-wider flex items-center gap-1">
                                      <Pin className="w-2.5 h-2.5" /> Pinned
                                    </span>
                                  )}
                                  {isAdmin && (
                                    <div className="flex items-center gap-0.5 bg-white/10 rounded-lg p-0.5">
                                      <button 
                                        onClick={() => handleTogglePin(msg.id)} 
                                        className="p-1 hover:bg-white/20 rounded" 
                                        title={msg.isPinned ? "Unpin" : "Pin"}
                                      >
                                        <Pin className="w-3 h-3 text-white" />
                                      </button>
                                      <button 
                                        onClick={() => startEditing(msg)} 
                                        className="p-1 hover:bg-white/20 rounded" 
                                        title="Edit"
                                      >
                                        <Edit2 className="w-3 h-3 text-white" />
                                      </button>
                                      <button 
                                        onClick={() => handleDeleteMessage(msg.id)} 
                                        className="p-1 hover:bg-red-500/40 rounded" 
                                        title="Delete"
                                      >
                                        <Trash2 className="w-3 h-3 text-white" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <p className="text-sm sm:text-base font-black leading-snug tracking-tight text-white uppercase italic">
                                {msg.message}
                              </p>

                              {msg.mediaUrl && (
                                <div 
                                  onClick={() => setShowImageModal(msg.mediaUrl!)}
                                  className="rounded-xl overflow-hidden cursor-pointer border border-white/20 hover:opacity-90 transition-all max-h-56"
                                >
                                  <img src={msg.mediaUrl} alt="Broadcast Media" className="w-full h-full object-cover" />
                                </div>
                              )}

                              {msg.expiryDate && (
                                <div className="flex items-center gap-1.5 text-[9px] font-bold text-white/70">
                                  <Calendar className="w-3 h-3" />
                                  Active Until: {new Date(msg.expiryDate).toLocaleDateString()}
                                </div>
                              )}

                              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[9px] font-bold text-white/80">
                                <span className="flex items-center gap-1">
                                  <ShieldCheck className="w-3 h-3" /> By: {msg.senderName}
                                </span>
                                <span>{formatIST(msg.timestamp)}</span>
                              </div>

                              {/* Reactions for broadcast */}
                              <div className="flex flex-wrap gap-1 pt-1">
                                {EMOJI_LIST.slice(0, 5).map(emoji => {
                                  const count = msg.reactions?.[emoji]?.length || 0;
                                  const userReacted = msg.reactions?.[emoji]?.includes(currentUser.id);
                                  return (
                                    <button
                                      key={emoji}
                                      onClick={() => handleReaction(msg.id, emoji)}
                                      className={`px-2 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 transition-all ${
                                        userReacted 
                                          ? 'bg-white text-slate-900 shadow-md font-black' 
                                          : 'bg-white/15 hover:bg-white/25 text-white'
                                      }`}
                                    >
                                      <span>{emoji}</span>
                                      {count > 0 && <span className="text-[9px]">{count}</span>}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      </React.Fragment>
                    );
                  }

                  // 💬 STANDARD REGULAR MESSAGE
                  return (
                    <React.Fragment key={msg.id}>
                      {renderMessageDateDivider(msg.timestamp, prevMsg?.timestamp)}
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex ${isMe ? 'justify-end' : 'justify-start'} group relative`}
                      >
                        <div className={`max-w-[88%] sm:max-w-[72%] space-y-1 ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                          
                          {/* Sender Name & Presence Dot */}
                          {showSender && !isMe && (
                            <div className="flex items-center gap-1.5 ml-1.5 mb-0.5">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                                {getSafeSenderName(msg.senderId, msg.senderName, msg.senderRole)}
                              </span>
                              {getRoleIcon(msg.senderRole)}
                              <span className="text-[8px] font-bold text-slate-500 dark:text-slate-400">
                                {isAdmin || isStaffRole(msg.senderRole) ? msg.senderRole : 'MEMBER'}
                              </span>
                            </div>
                          )}

                          {/* Message Bubble Card with crisp Black & White contrast */}
                          <div className={`p-2.5 sm:p-3.5 rounded-[20px] shadow-sm relative group transition-all ${
                            isMe 
                              ? 'bg-brand-600 text-white rounded-tr-none' 
                              : chatThemeMode === 'HIGH_CONTRAST'
                                ? 'bg-white text-black border-2 border-black rounded-tl-none font-bold'
                                : chatThemeMode === 'AMOLED_DARK'
                                  ? 'bg-neutral-900 text-white border border-white/20 rounded-tl-none font-medium'
                                  : 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-50 border border-black/10 dark:border-white/10 rounded-tl-none font-medium'
                          } ${msg.isPinned ? 'ring-2 ring-amber-400' : ''}`}>
                            
                            {/* Pinned notice tag */}
                            {msg.isPinned && (
                              <div className="flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-amber-500 mb-1">
                                <Pin className="w-2.5 h-2.5" /> Pinned in channel
                              </div>
                            )}

                            {/* Quoted Reply */}
                            {msg.replyTo && (
                              <div className={`mb-1.5 p-1.5 sm:p-2 rounded-xl border-l-2 text-xs ${
                                isMe 
                                  ? 'bg-black/20 border-white/70 text-white' 
                                  : 'bg-slate-100 dark:bg-neutral-700/60 border-brand-500 text-slate-800 dark:text-slate-200'
                              }`}>
                                <span className="font-black block text-[8px] uppercase tracking-wider opacity-80">
                                  Replying to {isAdmin ? msg.replyTo.senderName : 'Member'}
                                </span>
                                <p className="truncate text-[10px] italic">{msg.replyTo.message}</p>
                              </div>
                            )}

                            {/* Image Attachment */}
                            {msg.mediaUrl && (
                              <div 
                                onClick={() => setShowImageModal(msg.mediaUrl!)}
                                className="mb-2 rounded-xl overflow-hidden cursor-pointer border border-black/10 dark:border-white/10 hover:opacity-95 transition-all max-h-52"
                              >
                                <img src={msg.mediaUrl} alt="Attached Media" className="w-full h-full object-cover" />
                              </div>
                            )}

                            {/* Voice Note Audio Simulator */}
                            {msg.mediaType === 'AUDIO' && (
                              <div className="flex items-center gap-2 p-2 rounded-xl bg-black/10 dark:bg-white/10 my-1">
                                <button
                                  onClick={() => setPlayingVoiceId(playingVoiceId === msg.id ? null : msg.id)}
                                  className="w-8 h-8 rounded-full bg-brand-500 text-white flex items-center justify-center shrink-0 shadow"
                                >
                                  {playingVoiceId === msg.id ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                                </button>
                                <div className="flex-1 space-y-1">
                                  <div className="h-2 bg-black/20 dark:bg-white/20 rounded-full overflow-hidden">
                                    <div className={`h-full bg-brand-400 rounded-full ${playingVoiceId === msg.id ? 'w-3/4 animate-pulse' : 'w-1/4'}`} />
                                  </div>
                                  <div className="flex justify-between text-[8px] opacity-75 font-bold">
                                    <span>{msg.mediaName || 'Voice note'}</span>
                                    <span>0:04</span>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Message Text with chosen Font Size */}
                            <p className={`${fontSizeClass} whitespace-pre-wrap break-words`}>
                              {msg.message}
                            </p>

                            {/* Edited Stamp */}
                            {msg.editedAt && (
                              <span className={`text-[8px] font-bold italic block mt-0.5 ${isMe ? 'text-white/70' : 'text-slate-500 dark:text-slate-400'}`}>
                                (edited)
                              </span>
                            )}

                            {/* HOVER / TAP ACTION BAR */}
                            <div className={`absolute -top-3.5 ${isMe ? 'left-0 -translate-x-1/4' : 'right-0 translate-x-1/4'} hidden group-hover:flex items-center gap-0.5 bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 rounded-full px-1.5 py-0.5 shadow-xl z-20`}>
                              {/* Reply */}
                              <button 
                                onClick={() => setReplyingTo(msg)}
                                className="p-1 text-slate-600 dark:text-slate-300 hover:text-brand-500 rounded-full transition-all"
                                title="Reply to message"
                              >
                                <Reply className="w-3 h-3" />
                              </button>

                              {/* Copy */}
                              <button 
                                onClick={() => copyToClipboard(msg.message)}
                                className="p-1 text-slate-600 dark:text-slate-300 hover:text-brand-500 rounded-full transition-all"
                                title="Copy message text"
                              >
                                <Copy className="w-3 h-3" />
                              </button>

                              {/* Quick React 👍 */}
                              <button 
                                onClick={() => handleReaction(msg.id, '👍')}
                                className="p-1 hover:scale-125 transition-all text-xs"
                                title="React 👍"
                              >
                                👍
                              </button>
                              <button 
                                onClick={() => handleReaction(msg.id, '❤️')}
                                className="p-1 hover:scale-125 transition-all text-xs"
                                title="React ❤️"
                              >
                                ❤️
                              </button>

                              {/* Block User Button (if not me) */}
                              {!isMe && (
                                <button
                                  onClick={() => handleToggleBlockUser(msg.senderId, getSafeSenderName(msg.senderId, msg.senderName, msg.senderRole))}
                                  className="p-1 text-slate-400 hover:text-red-500 rounded-full transition-all"
                                  title={`Block ${getSafeSenderName(msg.senderId, msg.senderName, msg.senderRole)}`}
                                >
                                  <Ban className="w-3 h-3" />
                                </button>
                              )}

                              {/* Report message to admin */}
                              {!isMe && (
                                <button
                                  onClick={() => setShowReportModal({ message: msg, targetName: getSafeSenderName(msg.senderId, msg.senderName, msg.senderRole) })}
                                  className="p-1 text-slate-400 hover:text-amber-500 rounded-full transition-all"
                                  title="Report Message / Disturbance"
                                >
                                  <Flag className="w-3 h-3" />
                                </button>
                              )}

                              {/* Pin (Admin) */}
                              {isAdmin && (
                                <button 
                                  onClick={() => handleTogglePin(msg.id)}
                                  className={`p-1 hover:text-amber-500 rounded-full transition-all ${msg.isPinned ? 'text-amber-500' : 'text-slate-600 dark:text-slate-300'}`}
                                  title={msg.isPinned ? "Unpin message" : "Pin message"}
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                              )}

                              {/* Edit (Me or Admin) */}
                              {(isMe || isAdmin) && (
                                <button 
                                  onClick={() => startEditing(msg)}
                                  className="p-1 text-slate-600 dark:text-slate-300 hover:text-brand-500 rounded-full transition-all"
                                  title="Edit message"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              )}

                              {/* Delete (Me or Admin) */}
                              {(isMe || isAdmin) && (
                                <button 
                                  onClick={() => handleDeleteMessage(msg.id)}
                                  className="p-1 text-slate-400 hover:text-red-500 rounded-full transition-all"
                                  title="Delete message"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Emoji Reactions Tray */}
                          {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                            <div className="flex flex-wrap gap-1 px-1 mt-0.5">
                              {Object.entries(msg.reactions).map(([emoji, userIds]) => {
                                if (userIds.length === 0) return null;
                                const userReacted = userIds.includes(currentUser.id);
                                return (
                                  <button
                                    key={emoji}
                                    onClick={() => handleReaction(msg.id, emoji)}
                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border transition-all ${
                                      userReacted
                                        ? 'bg-brand-500/15 border-brand-500/40 text-brand-600 dark:text-brand-400 shadow-sm'
                                        : 'bg-white dark:bg-neutral-800 border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:opacity-100'
                                    }`}
                                  >
                                    <span>{emoji}</span>
                                    <span className="text-[9px]">{userIds.length}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Timestamp & Read Receipts */}
                          <div className={`flex items-center gap-1 text-[8px] font-bold px-1 ${
                            isMe ? 'text-slate-500 dark:text-slate-400 justify-end' : 'text-slate-500 dark:text-slate-400 justify-start'
                          }`}>
                            <span>{formatIST(msg.timestamp, { timeOnly: true })}</span>
                            {isMe && <CheckCheck className="w-3 h-3 text-brand-500" />}
                          </div>
                        </div>
                      </motion.div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ========================================================
                ⌨️ ERGONOMIC MOBILE & DESKTOP INPUT BAR
            ======================================================== */}
            <div className="p-2 sm:p-3 border-t border-black/10 dark:border-white/10 bg-slate-50/90 dark:bg-black/50 backdrop-blur-sm space-y-2">
              
              {/* Replying Banner */}
              {replyingTo && (
                <div className="p-2 bg-brand-500/10 border-l-4 border-brand-500 rounded-r-xl flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <span className="font-black text-brand-600 dark:text-brand-400 block text-[9px] uppercase tracking-wider">
                      Replying to {replyingTo.senderName}
                    </span>
                    <p className="truncate text-slate-700 dark:text-slate-300 text-[10px]">{replyingTo.message}</p>
                  </div>
                  <button 
                    onClick={() => setReplyingTo(null)}
                    className="p-1 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg text-slate-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Editing Banner */}
              {editingMessage && (
                <div className="p-2 bg-amber-500/10 border-l-4 border-amber-500 rounded-r-xl flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <span className="font-black text-amber-600 dark:text-amber-400 block text-[9px] uppercase tracking-wider">
                      Editing Message
                    </span>
                    <p className="truncate text-slate-700 dark:text-slate-300 text-[10px]">{editingMessage.message}</p>
                  </div>
                  <button 
                    onClick={() => { setEditingMessage(null); setNewMessage(''); }}
                    className="p-1 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg text-slate-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Media URL Preview Input Drawer */}
              {showMediaInput && (
                <div className="p-2 bg-white dark:bg-neutral-800 rounded-xl border border-black/10 dark:border-white/10 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-brand-500 shrink-0" />
                  <input
                    type="url"
                    placeholder="Paste image / diagram URL (https://...)"
                    className="flex-1 bg-transparent text-xs font-bold outline-none text-slate-900 dark:text-white"
                    value={mediaUrlInput}
                    onChange={e => setMediaUrlInput(e.target.value)}
                  />
                  {mediaUrlInput && (
                    <button 
                      onClick={() => setMediaUrlInput('')}
                      className="p-1 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Quick Emojis Row for Mobile Ergonomics */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {EMOJI_LIST.slice(0, 10).map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setNewMessage(prev => prev + emoji)}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/10 flex items-center justify-center text-xs hover:scale-115 active:scale-95 transition-transform shrink-0"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Input Form */}
              <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 sm:gap-2">
                
                {/* Media Attachment Toggle */}
                <button
                  type="button"
                  onClick={() => setShowMediaInput(!showMediaInput)}
                  className={`p-2 sm:p-2.5 rounded-xl border transition-all ${
                    showMediaInput || mediaUrlInput
                      ? 'bg-brand-500/15 border-brand-500 text-brand-600'
                      : 'border-black/10 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-neutral-800'
                  }`}
                  title="Attach Image URL"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>

                {/* Official Broadcast mode toggle for Admins */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsBroadcastMode(!isBroadcastMode)}
                    className={`p-2 sm:p-2.5 rounded-xl border transition-all ${
                      isBroadcastMode
                        ? 'bg-amber-500 text-white border-amber-600 shadow'
                        : 'border-black/10 dark:border-white/10 text-slate-500 hover:text-amber-600 bg-white dark:bg-neutral-800'
                    }`}
                    title="Send as Official Broadcast"
                  >
                    <Megaphone className="w-4 h-4" />
                  </button>
                )}

                {/* Main Text Input Field */}
                <div className="flex-1 relative">
                  <input
                    type="text"
                    placeholder={
                      isBroadcastMode 
                        ? "Dispatch Official Broadcast to all members..." 
                        : replyingTo 
                          ? `Reply to ${replyingTo.senderName}...`
                          : `Type message in #${activeRoom.name}...`
                    }
                    className="w-full pl-3 pr-3 py-2 sm:py-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-xs sm:text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-brand-500 transition-all shadow-inner"
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    disabled={isRecordingVoice}
                  />
                </div>

                {/* Voice Note Simulator Mic Button */}
                {isRecordingVoice ? (
                  <button
                    type="button"
                    onClick={handleSendVoiceNote}
                    className="p-2 sm:p-2.5 rounded-xl bg-red-500 text-white flex items-center gap-1.5 shadow-md shadow-red-500/30 animate-pulse text-xs font-black shrink-0"
                    title="Stop and send voice note"
                  >
                    <Send className="w-4 h-4" />
                    <span>0:0{recordingSeconds}s</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsRecordingVoice(true)}
                    className="p-2 sm:p-2.5 rounded-xl border border-black/10 dark:border-white/10 text-slate-500 hover:text-brand-600 bg-white dark:bg-neutral-800 transition-all shrink-0"
                    title="Record Voice Note"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )}

                {/* Send Button */}
                <button
                  type="submit"
                  disabled={(!newMessage.trim() && !mediaUrlInput) || isSending}
                  className="p-2 sm:p-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-40 disabled:hover:bg-brand-600 text-white font-black text-xs flex items-center justify-center gap-1 shadow-md shadow-brand-500/25 transition-all shrink-0 min-w-[40px]"
                  title="Send Message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center opacity-40 space-y-3">
            <MessageSquare className="w-12 h-12 text-slate-400" />
            <h4 className="text-sm font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Select or Open a Conversation
            </h4>
            <p className="text-xs text-slate-500 max-w-sm">
              {isAdmin
                ? 'Connect with fellow members, review official library circulars, or ping team channels.'
                : 'Review official library circulars or ping the admin helpdesk.'}
            </p>
          </div>
        )}
      </div>

      {/* ========================================================
          🚫 MODAL: MANAGE BLOCKED STUDENTS
      ======================================================== */}
      <AnimatePresence>
        {showBlockedModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-3xl p-5 sm:p-6 border border-black/10 dark:border-white/10 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-black/10 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400">
                    <Ban className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                      Blocked Students
                    </h3>
                    <p className="text-[10px] text-slate-500">
                      Messages from these members are hidden from your feeds
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowBlockedModal(false)}
                  className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2 custom-scrollbar pr-1">
                {blockedUserIds.length === 0 ? (
                  <div className="py-8 text-center opacity-40 space-y-1">
                    <UserCheck className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                    <p className="text-xs font-black uppercase">No blocked students</p>
                    <p className="text-[10px]">Your feed is open to all community discussions.</p>
                  </div>
                ) : (
                  blockedUserIds.map((bId, idx) => {
                    const u = allUsers.find(user => user.id === bId);
                    const name = isAdmin || (u && isStaffRole(u.role)) ? (u?.name || 'Member') : 'Library Member';
                    return (
                      <div
                        key={`${bId}-${idx}`}
                        className="p-3 rounded-2xl bg-slate-50 dark:bg-neutral-800/80 border border-black/5 dark:border-white/5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-red-500/20 text-red-600 flex items-center justify-center font-black text-xs shrink-0">
                            {name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-black uppercase truncate text-slate-900 dark:text-white">
                              {name}
                            </h4>
                            {isAdmin && (
                              <span className="text-[9px] text-slate-500 block">
                                Phone: {MockDb.formatMaskedPhone(u?.phone, currentUser.role, false)}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={() => handleToggleBlockUser(bId, name)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm shrink-0 transition-all"
                        >
                          <UserCheck className="w-3 h-3" />
                          Unblock
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-2 border-t border-black/10 dark:border-white/10 flex justify-end">
                <button
                  onClick={() => setShowBlockedModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-black uppercase tracking-wider"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================
          ⚙️ MODAL: DISPLAY & CONTRAST SETTINGS
      ======================================================== */}
      <AnimatePresence>
        {showSettingsDrawer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-3xl p-5 sm:p-6 border border-black/10 dark:border-white/10 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-black/10 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-400">
                    <Sliders className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                      Chat Appearance & Contrast
                    </h3>
                    <p className="text-[10px] text-slate-500">
                      Customize text contrast and readability modes
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSettingsDrawer(false)}
                  className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Theme / Contrast Selector */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Contrast & Theme Palette
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'DEFAULT', name: 'Standard Auto', desc: 'Default system balance' },
                    { id: 'HIGH_CONTRAST', name: 'High Contrast (B&W)', desc: 'Pure black & white crisp text' },
                    { id: 'AMOLED_DARK', name: 'AMOLED Night', desc: 'Deep black dark mode' },
                    { id: 'CRISP_LIGHT', name: 'Crisp Slate Light', desc: 'High readability light' }
                  ].map(t => (
                    <button
                      key={t.id}
                      onClick={() => setChatThemeMode(t.id as any)}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        chatThemeMode === t.id
                          ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400 shadow-sm font-black'
                          : 'border-black/10 dark:border-white/10 bg-slate-50 dark:bg-neutral-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <h5 className="text-xs font-black">{t.name}</h5>
                      <p className="text-[9px] opacity-70 mt-0.5">{t.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Size Selector */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Reading Text Size
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'COMPACT', label: 'Compact' },
                    { id: 'NORMAL', label: 'Standard' },
                    { id: 'LARGE', label: 'Large (Comfort)' }
                  ].map(s => (
                    <button
                      key={s.id}
                      onClick={() => setFontSize(s.id as any)}
                      className={`py-2 rounded-xl text-center text-xs font-black transition-all border ${
                        fontSize === s.id
                          ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400'
                          : 'border-black/10 dark:border-white/10 bg-slate-50 dark:bg-neutral-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sound toggle */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-neutral-800/80 border border-black/5 dark:border-white/5 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white">Audio Dispatch Chime</h4>
                  <p className="text-[10px] text-slate-500">Play subtle ping tone when sending messages</p>
                </div>
                <button
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`p-2 rounded-xl transition-all ${soundEnabled ? 'bg-brand-500 text-white' : 'bg-black/10 dark:bg-white/10 text-slate-400'}`}
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              </div>

              <div className="pt-2 border-t border-black/10 dark:border-white/10 flex justify-end">
                <button
                  onClick={() => setShowSettingsDrawer(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-black uppercase tracking-wider"
                >
                  Apply & Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================
          👤 MODAL: START DIRECT MESSAGE MEMBER PICKER
      ======================================================== */}
      <AnimatePresence>
        {showNewDmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-3xl p-5 sm:p-6 border border-black/10 dark:border-white/10 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-black/10 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-400">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                      {isAdmin ? 'Direct Student Chat' : 'Library Helpdesk Chat'}
                    </h3>
                    <p className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5 text-emerald-500" /> Member privacy &amp; security active
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowNewDmModal(false)}
                  className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search User Input */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder={isAdmin ? "Search by student name or role..." : "Search library staff / admin..."}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-xs font-bold outline-none focus:border-brand-500 text-slate-900 dark:text-white"
                  value={dmUserSearch}
                  onChange={e => setDmUserSearch(e.target.value)}
                  autoFocus
                />
              </div>

              {/* User List (Strictly Staff-only for Role.USER to protect member privacy) */}
              <div className="max-h-72 overflow-y-auto space-y-1.5 custom-scrollbar pr-1">
                {(() => {
                  const seen = new Set<string>();
                  return allUsers
                    .filter(u => u && u.id !== currentUser.id)
                    .filter(u => isAdmin || isStaffRole(u.role))
                    .filter(u => {
                      if (!u.id || seen.has(u.id)) return false;
                      seen.add(u.id);
                      return true;
                    })
                    .filter(u => 
                      u.name.toLowerCase().includes(dmUserSearch.toLowerCase()) ||
                      u.role.toLowerCase().includes(dmUserSearch.toLowerCase())
                    )
                    .map((user, idx) => {
                      const presence = MockDb.getUserPresence(user.id);
                      const isBlocked = blockedUserIds.includes(user.id);

                      return (
                        <button
                          key={`${user.id}-${idx}`}
                          onClick={() => handleStartDm(user)}
                        className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-neutral-800/80 hover:bg-brand-500/10 border border-black/5 dark:border-white/5 flex items-center justify-between text-left group transition-all"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <div className="w-9 h-9 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center font-black text-xs">
                              {user.name.charAt(0)}
                            </div>
                            <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ${presence.color} border-2 border-white dark:border-neutral-900`} />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-xs font-black uppercase truncate text-slate-900 dark:text-white">
                                {user.name}
                              </h4>
                              {getRoleIcon(user.role)}
                            </div>
                            <span className="text-[9px] text-slate-500 flex items-center gap-1">
                              <span className={`w-1.5 h-1.5 rounded-full ${presence.color}`} />
                              {isAdmin
                                ? `${presence.label} • Phone: ${MockDb.formatMaskedPhone(user.phone, currentUser.role, false)}`
                                : `${presence.label} • Library Helpdesk Staff`}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {isBlocked && (
                            <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 text-[8px] font-black uppercase">
                              Blocked
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider ${
                            user.role === Role.ADMIN || user.role === Role.MASTER || user.role === Role.OWNER
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-black/5 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                          }`}>
                            {user.role}
                          </span>
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================
          💡 MODAL: QUICK STUDY & LIBRARY TEMPLATES
      ======================================================== */}
      <AnimatePresence>
        {showTemplatesModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-3xl p-5 sm:p-6 border border-black/10 dark:border-white/10 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-black/10 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                      Quick Study Notices
                    </h3>
                    <p className="text-[10px] text-slate-500">
                      1-Click standardized library communications
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowTemplatesModal(false)}
                  className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                {QUICK_TEMPLATES.map((tmpl, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setNewMessage(tmpl.text);
                      setShowTemplatesModal(false);
                      showToast('Template copied into message bar');
                    }}
                    className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-neutral-800/80 hover:bg-brand-500/10 border border-black/5 dark:border-white/5 text-left transition-all group"
                  >
                    <h5 className="text-xs font-black uppercase text-slate-900 dark:text-white mb-1 group-hover:text-brand-600 dark:group-hover:text-brand-400">
                      {tmpl.label}
                    </h5>
                    <p className="text-[10px] text-slate-600 dark:text-slate-400 line-clamp-2">
                      {tmpl.text}
                    </p>
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================
          🚩 MODAL: REPORT MESSAGE / DISTURBANCE
      ======================================================== */}
      <AnimatePresence>
        {showReportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-3xl p-5 sm:p-6 border border-black/10 dark:border-white/10 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-black/10 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <Flag className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                      Report to Library Desk
                    </h3>
                    <p className="text-[10px] text-slate-500">
                      Notify admin about cabin noise or inappropriate communication
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowReportModal(null)}
                  className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-2xl bg-slate-100 dark:bg-neutral-800 text-xs italic text-slate-700 dark:text-slate-300">
                "{showReportModal.message.message}"
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Select Reason
                </label>
                {[
                  'Study Cabin Disturbance / Noise',
                  'Inappropriate / Disrespectful language',
                  'Spam / Promotional links',
                  'Harassment / Unsolicited messages'
                ].map(r => (
                  <label key={r} className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-neutral-800 text-xs font-bold cursor-pointer">
                    <input
                      type="radio"
                      name="reportReason"
                      checked={reportReason === r}
                      onChange={() => setReportReason(r)}
                      className="accent-brand-600"
                    />
                    <span>{r}</span>
                  </label>
                ))}
              </div>

              <div className="pt-2 border-t border-black/10 dark:border-white/10 flex justify-end gap-2">
                <button
                  onClick={() => setShowReportModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-neutral-800 text-slate-700 dark:text-slate-300 text-xs font-black uppercase tracking-wider"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReportMessage}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-red-500/25"
                >
                  Submit Report
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================
          🖼️ LIGHTBOX: FULL IMAGE MODAL VIEWER
      ======================================================== */}
      <AnimatePresence>
        {showImageModal && (
          <div 
            onClick={() => setShowImageModal(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in cursor-pointer"
          >
            <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl">
              <img src={showImageModal} alt="Enlarged media" className="w-full h-full object-contain" />
              <button
                onClick={() => setShowImageModal(null)}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </AnimatePresence>

      <AlertDialog
        config={dialogConfig}
        onClose={() => setDialogConfig(prev => ({ ...prev, isOpen: false }))}
        theme={theme}
      />

    </div>
  );
};

export default Messenger;
