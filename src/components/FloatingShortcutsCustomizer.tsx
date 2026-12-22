import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
    X, ArrowUp, ArrowDown, Check, RotateCcw,
    Sparkles, UserPlus, Scan, RefreshCw, ArrowLeftRight,
    Users, Megaphone, UserCheck, Clock, IndianRupee,
    BookOpen, SearchCode, ShieldCheck, Database, Command,
    SlidersHorizontal, ClipboardList, Layers, QrCode, IdCard,
    MessageSquare, Armchair, Minimize2, Sliders, Eye,
    HelpCircle, CheckCircle2, AlertCircle, GripVertical,
    Grid, Edit3, History, Calendar, UploadCloud,
    Receipt, Home, Settings, Lock, Zap, UserRound, MessageCircle, Activity, Coins
} from 'lucide-react';
import { AppTheme, Button, Badge } from '../../UI';
import { Role } from '../../types';

export type ShortcutActionType = 'TAB' | 'ADD_MEMBER' | 'BROADCAST' | 'AI_CHAT' | 'FORCE_SYNC' | 'MINIMIZE' | 'COMMAND_MATRIX' | 'CUSTOMIZE_SHORTCUTS';

export interface ShortcutDefinition {
    id: string;
    label: string;
    subLabel: string;
    category: 'OPS' | 'MEMBERS' | 'FINANCE' | 'SYSTEM' | 'TOOLS';
    icon: React.ComponentType<{ className?: string }>;
    colorClass: string;
    glowClass: string;
    borderClass: string;
    roles: Role[];
    actionType: ShortcutActionType;
    tabTarget?: string;
    description: string;
}

export const ALL_SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
    {
        id: 'COMMAND_MATRIX',
        label: 'Command Matrix',
        subLabel: 'Full System Menu',
        category: 'TOOLS',
        icon: Command,
        colorClass: 'bg-indigo-600',
        glowClass: 'shadow-[0_0_15px_rgba(99,102,241,0.4)]',
        borderClass: 'border-indigo-500/40 text-indigo-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'COMMAND_MATRIX',
        description: 'Open full command matrix with all categories, search, and WhatsApp dispatch.'
    },
    {
        id: 'CUSTOMIZE_SHORTCUTS',
        label: 'Customize Shortcuts',
        subLabel: 'Edit Quick Actions',
        category: 'TOOLS',
        icon: Sliders,
        colorClass: 'bg-cyan-600',
        glowClass: 'shadow-[0_0_15px_rgba(6,182,212,0.4)]',
        borderClass: 'border-cyan-500/40 text-cyan-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'CUSTOMIZE_SHORTCUTS',
        description: 'Choose which shortcuts appear in your floating menu, change order, or add new ones.'
    },
    {
        id: 'CUSTOMIZATION_HUB',
        label: 'Customization Master Hub',
        subLabel: 'WhatsApp & Plans Admin',
        category: 'SYSTEM',
        icon: Sliders,
        colorClass: 'bg-amber-600',
        glowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
        borderClass: 'border-amber-500/40 text-amber-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'CUSTOMIZATION_HUB',
        description: 'Comprehensive administrative dashboard for custom WhatsApp templates, dynamic membership month plans, dashboard navigation, and FAB shortcuts.'
    },
    {
        id: 'APP_PERFORMANCE',
        label: 'App Speed & Performance',
        subLabel: 'RAM & Network Telemetry',
        category: 'SYSTEM',
        icon: Activity,
        colorClass: 'bg-cyan-600',
        glowClass: 'shadow-[0_0_15px_rgba(6,182,212,0.4)]',
        borderClass: 'border-cyan-500/40 text-cyan-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'APP_PERFORMANCE',
        description: 'Real-time performance dashboard for monitoring RAM heap, 60fps frame rate, internet download & upload speed test, and storage defragmentation.'
    },
    {
        id: 'MINIMIZE_HUD',
        label: 'Minimize / Collapse',
        subLabel: 'HUD Mode',
        category: 'TOOLS',
        icon: Minimize2,
        colorClass: 'bg-amber-600',
        glowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
        borderClass: 'border-amber-500/40 text-amber-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'MINIMIZE',
        description: 'Collapse speed dial into an ultra-compact breathing HUD indicator pill.'
    },
    {
        id: 'WHATSAPP_DISPATCH',
        label: 'WhatsApp Dispatch Hub',
        subLabel: 'Member Broadcast & Queue',
        category: 'OPS',
        icon: MessageCircle,
        colorClass: 'bg-emerald-600',
        glowClass: 'shadow-[0_0_15px_rgba(16,185,129,0.4)]',
        borderClass: 'border-emerald-500/40 text-emerald-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'WHATSAPP_DISPATCH',
        description: 'Custom WhatsApp message dispatcher with dynamic tags, suggestions, cabin/status/date-range filters, and live queue.'
    },
    {
        id: 'DAILY_TASKS',
        label: 'Daily Tasks & Expiry Desk',
        subLabel: 'Follow-ups & Checklist',
        category: 'OPS',
        icon: CheckCircle2,
        colorClass: 'bg-teal-600',
        glowClass: 'shadow-[0_0_15px_rgba(13,148,136,0.4)]',
        borderClass: 'border-teal-500/40 text-teal-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'DAILY_TASKS',
        description: 'Daily expiry outreach calls, WhatsApp reminders, vacant seats desk, and staff routine checklist.'
    },
    {
        id: 'VACANCY_AUDIT_REPORT',
        label: 'Vacancy & Expiry Audit',
        subLabel: 'Highlighted Matrix & Print',
        category: 'OPS',
        icon: ClipboardList,
        colorClass: 'bg-rose-600',
        glowClass: 'shadow-[0_0_15px_rgba(225,29,72,0.4)]',
        borderClass: 'border-rose-500/40 text-rose-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'VACANCY_AUDIT_REPORT',
        description: 'Complete cabin seat matrix with red expired seat highlights, 7-day vacancy audit, and direct A4 print report.'
    },
    {
        id: 'AVAILABILITY',
        label: 'Interactive Grid',
        subLabel: 'Live Seat Matrix',
        category: 'OPS',
        icon: Grid,
        colorClass: 'bg-emerald-600',
        glowClass: 'shadow-[0_0_15px_rgba(16,185,129,0.4)]',
        borderClass: 'border-emerald-500/40 text-emerald-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'AVAILABILITY',
        description: 'Interactive visual grid of real-time seat occupancy, floor layout, and vacant desks.'
    },
    {
        id: 'ADD_MEMBER',
        label: 'New Enrollment Form',
        subLabel: 'Admit Student',
        category: 'OPS',
        icon: UserPlus,
        colorClass: 'bg-emerald-600',
        glowClass: 'shadow-[0_0_15px_rgba(16,185,129,0.4)]',
        borderClass: 'border-emerald-500/40 text-emerald-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'ADD_MEMBER',
        description: 'Quickly open new member registration and seat assignment modal.'
    },
    {
        id: 'OMNI_SCAN',
        label: 'Omni QR Scan',
        subLabel: 'Fast Camera Scanner',
        category: 'OPS',
        icon: Scan,
        colorClass: 'bg-indigo-600',
        glowClass: 'shadow-[0_0_15px_rgba(99,102,241,0.4)]',
        borderClass: 'border-indigo-500/40 text-indigo-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'OMNI_SCAN',
        description: 'Scan student QR codes, digital passes, and seat labels instantly.'
    },
    {
        id: 'MEMBERSHIP_HUB',
        label: 'Membership Hub',
        subLabel: 'Registry & Expiries',
        category: 'MEMBERS',
        icon: RefreshCw,
        colorClass: 'bg-cyan-600',
        glowClass: 'shadow-[0_0_15px_rgba(6,182,212,0.4)]',
        borderClass: 'border-cyan-500/40 text-cyan-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'MEMBERSHIP_HUB',
        description: 'Central operations hub for renewals, status toggles, and extensions.'
    },
    {
        id: 'MEMBERSHIP_EDIT',
        label: 'Membership Editor',
        subLabel: 'Plan & Date Updates',
        category: 'MEMBERS',
        icon: Edit3,
        colorClass: 'bg-amber-600',
        glowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
        borderClass: 'border-amber-500/40 text-amber-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'MEMBERSHIP_EDIT',
        description: 'Quickly modify member admission dates, plan durations, and assigned shifts.'
    },
    {
        id: 'FEE_INSTALLMENTS',
        label: 'Fee Installments',
        subLabel: 'Dues & Collections',
        category: 'FINANCE',
        icon: Coins,
        colorClass: 'bg-amber-500',
        glowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
        borderClass: 'border-amber-500/40 text-amber-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'FEE_INSTALLMENTS',
        description: 'Manage installments, pending fee balances, due dates, and record cash/UPI collections.'
    },
    {
        id: 'BROADCAST_UPDATE',
        label: 'Broadcast Alert',
        subLabel: 'Push Notices',
        category: 'OPS',
        icon: Megaphone,
        colorClass: 'bg-amber-500',
        glowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
        borderClass: 'border-amber-500/40 text-amber-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'BROADCAST',
        description: 'Publish instant announcements, WiFi alerts, and notifications to users.'
    },
    {
        id: 'ALLOCATION',
        label: 'Seat Matrix & Layout',
        subLabel: 'Physical Cabins',
        category: 'OPS',
        icon: ArrowLeftRight,
        colorClass: 'bg-sky-600',
        glowClass: 'shadow-[0_0_15px_rgba(2,132,199,0.4)]',
        borderClass: 'border-sky-500/40 text-sky-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'ALLOCATION',
        description: 'Visual cabin mapper, seat allocation grid, and shift manager.'
    },
    {
        id: 'SEAT_HISTORY',
        label: 'Historic Seat Logs',
        subLabel: 'Seat Activity & Shifts',
        category: 'OPS',
        icon: History,
        colorClass: 'bg-indigo-600',
        glowClass: 'shadow-[0_0_15px_rgba(99,102,241,0.4)]',
        borderClass: 'border-indigo-500/40 text-indigo-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'SEAT_HISTORY',
        description: 'Audit historic seat logs, previous occupants, and slot shift records.'
    },
    {
        id: 'APPROVALS',
        label: 'Approvals Queue',
        subLabel: 'Pending Requests',
        category: 'OPS',
        icon: UserCheck,
        colorClass: 'bg-orange-600',
        glowClass: 'shadow-[0_0_15px_rgba(234,88,12,0.4)]',
        borderClass: 'border-orange-500/40 text-orange-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'APPROVALS',
        description: 'Review pending renewal requests, student extensions, and approvals.'
    },
    {
        id: 'MEMBERS',
        label: 'Student Registry',
        subLabel: 'All Records',
        category: 'MEMBERS',
        icon: Users,
        colorClass: 'bg-blue-600',
        glowClass: 'shadow-[0_0_15px_rgba(37,99,235,0.4)]',
        borderClass: 'border-blue-500/40 text-blue-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'MEMBERS',
        description: 'Searchable member registry with complete profile cards and history.'
    },
    {
        id: 'FLEXIBLE_BOOKING',
        label: 'Flexible Booking',
        subLabel: 'Hour & Day Passes',
        category: 'MEMBERS',
        icon: Calendar,
        colorClass: 'bg-teal-600',
        glowClass: 'shadow-[0_0_15px_rgba(20,184,166,0.4)]',
        borderClass: 'border-teal-500/40 text-teal-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'FLEXIBLE_BOOKING',
        description: 'Manage flexible hourly slots, daily passes, and on-demand student reservations.'
    },
    {
        id: 'EXPIRY',
        label: 'Expiry Sentinel',
        subLabel: 'Lapsed Alerts',
        category: 'MEMBERS',
        icon: Clock,
        colorClass: 'bg-rose-600',
        glowClass: 'shadow-[0_0_15px_rgba(225,29,72,0.4)]',
        borderClass: 'border-rose-500/40 text-rose-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'EXPIRY',
        description: 'Monitor expiring plans, lapsed members, and overdue seats.'
    },
    {
        id: 'FINANCE',
        label: 'Financial Ledgers',
        subLabel: 'Revenue Analytics',
        category: 'FINANCE',
        icon: IndianRupee,
        colorClass: 'bg-purple-600',
        glowClass: 'shadow-[0_0_15px_rgba(147,51,234,0.4)]',
        borderClass: 'border-purple-500/40 text-purple-300',
        roles: [Role.OWNER, Role.MASTER, Role.ADMIN],
        actionType: 'TAB',
        tabTarget: 'FINANCE',
        description: 'Deep financial analytics, daily revenue breakdowns, and collection charts.'
    },
    {
        id: 'RECEIPTS',
        label: 'Receipts Ledger',
        subLabel: 'Payment Slips',
        category: 'FINANCE',
        icon: BookOpen,
        colorClass: 'bg-teal-600',
        glowClass: 'shadow-[0_0_15px_rgba(13,148,136,0.4)]',
        borderClass: 'border-teal-500/40 text-teal-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'RECEIPTS',
        description: 'Audit digital receipts, payment invoices, and direct print chamakdar slips.'
    },
    {
        id: 'RECEIPT_DOWNLOAD',
        label: 'My Receipts',
        subLabel: 'Invoices & Slips',
        category: 'FINANCE',
        icon: Receipt,
        colorClass: 'bg-emerald-700',
        glowClass: 'shadow-[0_0_15px_rgba(4,120,87,0.4)]',
        borderClass: 'border-emerald-500/40 text-emerald-300',
        roles: [Role.USER],
        actionType: 'TAB',
        tabTarget: 'RECEIPT_DOWNLOAD',
        description: 'Download and view personal library payment receipts and fee tokens.'
    },
    {
        id: 'IDENTITY_VERIFICATION',
        label: 'Identity Verifier',
        subLabel: 'Pass Verification',
        category: 'OPS',
        icon: ShieldCheck,
        colorClass: 'bg-emerald-700',
        glowClass: 'shadow-[0_0_15px_rgba(4,120,87,0.4)]',
        borderClass: 'border-emerald-600/40 text-emerald-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'IDENTITY_VERIFICATION',
        description: 'Verify identity credentials, Aadhaar/student badges and photo IDs.'
    },
    {
        id: 'ADMIN_OPERATIONS',
        label: 'Admin Operations',
        subLabel: 'Batch Utilities',
        category: 'OPS',
        icon: Sliders,
        colorClass: 'bg-fuchsia-600',
        glowClass: 'shadow-[0_0_15px_rgba(192,38,211,0.4)]',
        borderClass: 'border-fuchsia-500/40 text-fuchsia-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'ADMIN_OPERATIONS',
        description: 'Comprehensive batch actions, member status migrations, and quick utilities.'
    },
    {
        id: 'AI_CHAT',
        label: 'Workspace AI',
        subLabel: 'Management Intel',
        category: 'TOOLS',
        icon: Sparkles,
        colorClass: 'bg-indigo-700',
        glowClass: 'shadow-[0_0_15px_rgba(79,70,229,0.4)]',
        borderClass: 'border-indigo-400/40 text-indigo-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'AI_CHAT',
        description: 'Management-only AI assistant with full live access to all library records.'
    },
    {
        id: 'BACKUP_SYNC_HUB',
        label: 'Cloud Backup & Sync',
        subLabel: 'Data Operations Hub',
        category: 'SYSTEM',
        icon: UploadCloud,
        colorClass: 'bg-sky-600',
        glowClass: 'shadow-[0_0_15px_rgba(2,132,199,0.4)]',
        borderClass: 'border-sky-500/40 text-sky-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'BACKUP_SYNC_HUB',
        description: 'Real-time backup queue, manual cloud export, and live data telemetry.'
    },
    {
        id: 'FORCE_SYNC',
        label: 'Force Cloud Sync',
        subLabel: 'Database Refresh',
        category: 'SYSTEM',
        icon: Database,
        colorClass: 'bg-cyan-700',
        glowClass: 'shadow-[0_0_15px_rgba(14,116,144,0.4)]',
        borderClass: 'border-cyan-400/40 text-cyan-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'FORCE_SYNC',
        description: 'Force bilateral sync between browser cache and cloud spreadsheets.'
    },
    {
        id: 'DASHBOARD',
        label: 'Workspace Dashboard',
        subLabel: 'Central Overview',
        category: 'SYSTEM',
        icon: Home,
        colorClass: 'bg-slate-600',
        glowClass: 'shadow-[0_0_15px_rgba(71,85,105,0.4)]',
        borderClass: 'border-slate-500/40 text-slate-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'DASHBOARD',
        description: 'Main executive workspace overview with key metrics and announcements.'
    },
    {
        id: 'GOVERNANCE_MATRIX',
        label: 'Gov Matrix Locks',
        subLabel: 'Authority Control',
        category: 'SYSTEM',
        icon: Command,
        colorClass: 'bg-red-600',
        glowClass: 'shadow-[0_0_15px_rgba(220,38,38,0.4)]',
        borderClass: 'border-red-500/40 text-red-300',
        roles: [Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'GOVERNANCE_MATRIX',
        description: 'Configure lockdown switches, permission policies, and security guard rails.'
    },
    {
        id: 'GOVERNANCE',
        label: 'Permissions Matrix',
        subLabel: 'Staff Access Guards',
        category: 'SYSTEM',
        icon: Lock,
        colorClass: 'bg-rose-700',
        glowClass: 'shadow-[0_0_15px_rgba(190,18,60,0.4)]',
        borderClass: 'border-rose-500/40 text-rose-300',
        roles: [Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'GOVERNANCE',
        description: 'Manage staff role permissions, page lockdowns, and registry security guards.'
    },
    {
        id: 'CONTROL_APP',
        label: 'App Configuration',
        subLabel: 'Core Parameters',
        category: 'SYSTEM',
        icon: SlidersHorizontal,
        colorClass: 'bg-slate-700',
        glowClass: 'shadow-[0_0_15px_rgba(71,85,105,0.4)]',
        borderClass: 'border-slate-500/40 text-slate-300',
        roles: [Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'CONTROL_APP',
        description: 'Library branding, shift plans, pricing tables, and fee rules.'
    },
    {
        id: 'SYSTEM_AUDIT',
        label: 'Audit History',
        subLabel: 'Activity Telemetry',
        category: 'SYSTEM',
        icon: ClipboardList,
        colorClass: 'bg-stone-700',
        glowClass: 'shadow-[0_0_15px_rgba(120,113,108,0.4)]',
        borderClass: 'border-stone-500/40 text-stone-300',
        roles: [Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'SYSTEM_AUDIT',
        description: 'Chronological timeline of system events, logins, and modifications.'
    },
    {
        id: 'LAYOUT',
        label: 'Cabin Architecture',
        subLabel: 'Add & Edit Floors',
        category: 'SYSTEM',
        icon: Layers,
        colorClass: 'bg-lime-700',
        glowClass: 'shadow-[0_0_15px_rgba(101,163,13,0.4)]',
        borderClass: 'border-lime-500/40 text-lime-300',
        roles: [Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'LAYOUT',
        description: 'Cabin constructor, seating capacity adjustments, and floor configurations.'
    },
    {
        id: 'SEATS_ID',
        label: 'Seat Label QRs',
        subLabel: 'Bulk Print Pass',
        category: 'TOOLS',
        icon: QrCode,
        colorClass: 'bg-teal-700',
        glowClass: 'shadow-[0_0_15px_rgba(15,118,110,0.4)]',
        borderClass: 'border-teal-500/40 text-teal-300',
        roles: [Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'SEATS_ID',
        description: 'Bulk print aesthetic QR stickers to stick onto physical study desks.'
    },
    {
        id: 'SETTINGS',
        label: 'System Configuration',
        subLabel: 'Master Setup',
        category: 'SYSTEM',
        icon: Settings,
        colorClass: 'bg-zinc-800',
        glowClass: 'shadow-[0_0_15px_rgba(39,39,42,0.4)]',
        borderClass: 'border-zinc-600/40 text-zinc-300',
        roles: [Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'SETTINGS',
        description: 'Master infrastructure parameters, database hooks, and platform keys.'
    },
    {
        id: 'MEMBERSHIP_EXTENSION',
        label: 'Extend Membership',
        subLabel: 'Renewal Requests',
        category: 'MEMBERS',
        icon: Zap,
        colorClass: 'bg-amber-500',
        glowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
        borderClass: 'border-amber-500/40 text-amber-300',
        roles: [Role.USER],
        actionType: 'TAB',
        tabTarget: 'MEMBERSHIP_EXTENSION',
        description: 'Submit student membership renewal requests and plan extension forms.'
    },
    {
        id: 'MY_PROFILE',
        label: 'My Vault Profile',
        subLabel: 'Pass & Profile Cards',
        category: 'TOOLS',
        icon: UserRound,
        colorClass: 'bg-indigo-600',
        glowClass: 'shadow-[0_0_15px_rgba(99,102,241,0.4)]',
        borderClass: 'border-indigo-500/40 text-indigo-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'MY_PROFILE',
        description: 'View digital ID card, account credentials, secret PIN vault, and helpdesk.'
    },
    {
        id: 'PERSONAL_ID',
        label: 'My Digital ID',
        subLabel: 'Student Credentials',
        category: 'TOOLS',
        icon: IdCard,
        colorClass: 'bg-violet-600',
        glowClass: 'shadow-[0_0_15px_rgba(124,58,237,0.4)]',
        borderClass: 'border-violet-500/40 text-violet-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'PERSONAL_ID',
        description: 'Access digital membership badge with active seat number and QR.'
    },
    {
        id: 'MESSENGER',
        label: 'Broadcast Messenger',
        subLabel: 'Direct Signals',
        category: 'TOOLS',
        icon: MessageSquare,
        colorClass: 'bg-blue-700',
        glowClass: 'shadow-[0_0_15px_rgba(29,78,216,0.4)]',
        borderClass: 'border-blue-500/40 text-blue-300',
        roles: [Role.USER, Role.ADMIN, Role.OWNER, Role.MASTER],
        actionType: 'TAB',
        tabTarget: 'MESSENGER',
        description: 'Real-time internal bulletin and staff-member communication.'
    },
    {
        id: 'STUDENT_SEAT_PORTAL',
        label: 'Live Seat & Vacancy',
        subLabel: 'Available Desks',
        category: 'TOOLS',
        icon: Armchair,
        colorClass: 'bg-emerald-600',
        glowClass: 'shadow-[0_0_15px_rgba(5,150,105,0.4)]',
        borderClass: 'border-emerald-500/40 text-emerald-300',
        roles: [Role.USER],
        actionType: 'TAB',
        tabTarget: 'STUDENT_SEAT_PORTAL',
        description: 'Live floor occupancy viewer for students to check empty seats.'
    }
];

export const DEFAULT_SHORTCUT_SEQUENCE = [
    'ADD_MEMBER',
    'DAILY_TASKS',
    'AVAILABILITY',
    'VACANCY_AUDIT_REPORT',
    'OMNI_SCAN',
    'MEMBERSHIP_HUB'
];

export interface FloatingShortcutsCustomizerProps {
    isOpen: boolean;
    onClose: () => void;
    theme: AppTheme;
    currentUserRole: Role;
    enabledShortcutIds: string[];
    shortcutOrder: string[];
    onSaveConfig: (enabledIds: string[], order: string[]) => void;
    onResetToDefault: () => void;
}

const FloatingShortcutsCustomizer: React.FC<FloatingShortcutsCustomizerProps> = ({
    isOpen,
    onClose,
    theme,
    currentUserRole = Role.ADMIN,
    enabledShortcutIds = DEFAULT_SHORTCUT_SEQUENCE,
    shortcutOrder = DEFAULT_SHORTCUT_SEQUENCE,
    onSaveConfig,
    onResetToDefault
}) => {
    const [localEnabled, setLocalEnabled] = useState<string[]>(() => enabledShortcutIds || DEFAULT_SHORTCUT_SEQUENCE);
    const [localOrder, setLocalOrder] = useState<string[]>(() => shortcutOrder || DEFAULT_SHORTCUT_SEQUENCE);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTabFilter, setActiveTabFilter] = useState<'ALL' | 'ACTIVE' | 'OPS' | 'MEMBERS' | 'FINANCE' | 'SYSTEM'>('ALL');

    // Keep synced when modal opens
    useEffect(() => {
        if (isOpen) {
            setLocalEnabled(enabledShortcutIds || DEFAULT_SHORTCUT_SEQUENCE);
            setLocalOrder(shortcutOrder || DEFAULT_SHORTCUT_SEQUENCE);
        }
    }, [isOpen, enabledShortcutIds, shortcutOrder]);

    const isLuxury = theme === 'LUXURY';
    const isRoyal = theme === 'ROYAL';

    // Role-filtered catalog
    const allowedCatalog = useMemo(() => {
        return ALL_SHORTCUT_DEFINITIONS.filter(def => def.roles.includes(currentUserRole));
    }, [currentUserRole]);

    // Effective sequence of all allowed items
    const fullOrderedItems = useMemo(() => {
        const itemMap = new Map<string, ShortcutDefinition>();
        allowedCatalog.forEach(item => itemMap.set(item.id, item));

        const result: ShortcutDefinition[] = [];
        const seen = new Set<string>();

        // Add from localOrder first
        localOrder.forEach(id => {
            if (itemMap.has(id)) {
                result.push(itemMap.get(id)!);
                seen.add(id);
            }
        });

        // Add remaining allowed items
        allowedCatalog.forEach(item => {
            if (!seen.has(item.id)) {
                result.push(item);
            }
        });

        return result;
    }, [allowedCatalog, localOrder]);

    // Filtered items for display in table
    const displayedItems = useMemo(() => {
        return fullOrderedItems.filter(item => {
            const matchesSearch = 
                item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.subLabel.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.description.toLowerCase().includes(searchQuery.toLowerCase());
            
            if (!matchesSearch) return false;

            if (activeTabFilter === 'ACTIVE') {
                return localEnabled.includes(item.id);
            }
            if (activeTabFilter === 'ALL') {
                return true;
            }
            return item.category === activeTabFilter;
        });
    }, [fullOrderedItems, searchQuery, activeTabFilter, localEnabled]);

    // Reordering actions
    const moveItem = (id: string, direction: 'UP' | 'DOWN' | 'TOP' | 'BOTTOM') => {
        const orderList = fullOrderedItems.map(item => item.id);
        const currentIndex = orderList.indexOf(id);
        if (currentIndex === -1) return;

        let targetIndex = currentIndex;
        if (direction === 'UP' && currentIndex > 0) {
            targetIndex = currentIndex - 1;
        } else if (direction === 'DOWN' && currentIndex < orderList.length - 1) {
            targetIndex = currentIndex + 1;
        } else if (direction === 'TOP') {
            targetIndex = 0;
        } else if (direction === 'BOTTOM') {
            targetIndex = orderList.length - 1;
        }

        if (targetIndex === currentIndex) return;

        const newOrder = [...orderList];
        const [moved] = newOrder.splice(currentIndex, 1);
        newOrder.splice(targetIndex, 0, moved);

        setLocalOrder(newOrder);
    };

    // Toggle item enabled state
    const toggleItem = (id: string) => {
        setLocalEnabled(prev => {
            if (prev.includes(id)) {
                return prev.filter(x => x !== id);
            } else {
                return [...prev, id];
            }
        });
    };

    // Apply Presets
    const applyPreset = (presetName: 'ADMIN_SPEED' | 'SEAT_OPS' | 'OWNER_ANALYTICS' | 'COMPACT' | 'ALL_ACTIVE') => {
        let presetIds: string[] = [];
        if (presetName === 'ADMIN_SPEED') {
            presetIds = ['MINIMIZE_HUD', 'OMNI_SCAN', 'AVAILABILITY', 'ADD_MEMBER', 'MEMBERSHIP_HUB', 'BROADCAST_UPDATE'];
        } else if (presetName === 'SEAT_OPS') {
            presetIds = ['MINIMIZE_HUD', 'AVAILABILITY', 'ALLOCATION', 'SEAT_HISTORY'];
        } else if (presetName === 'OWNER_ANALYTICS') {
            presetIds = ['MINIMIZE_HUD', 'FINANCE', 'APPROVALS', 'AVAILABILITY', 'ALLOCATION', 'MEMBERS', 'BACKUP_SYNC_HUB', 'FORCE_SYNC'];
        } else if (presetName === 'COMPACT') {
            presetIds = ['MINIMIZE_HUD', 'AVAILABILITY', 'ADD_MEMBER', 'OMNI_SCAN'];
        } else if (presetName === 'ALL_ACTIVE') {
            presetIds = allowedCatalog.map(x => x.id);
        }

        // Filter by role
        const validPresetIds = presetIds.filter(id => allowedCatalog.some(c => c.id === id));
        setLocalEnabled(validPresetIds);
        
        // Put active preset items first in the order
        const rest = allowedCatalog.map(c => c.id).filter(id => !validPresetIds.includes(id));
        setLocalOrder([...validPresetIds, ...rest]);
    };

    const handleSave = () => {
        onSaveConfig(localEnabled, localOrder);
        onClose();
    };

    if (!isOpen) return null;

    // Active shortcuts in current sequence for live preview
    const activePreviewItems = fullOrderedItems.filter(item => localEnabled.includes(item.id));

    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
            {/* Backdrop */}
            <div 
                className="fixed inset-0 bg-black/80 backdrop-blur-md animate-in fade-in duration-300"
                onClick={onClose}
            />

            {/* Modal Container */}
            <div className={`relative w-full max-w-4xl max-h-[94vh] flex flex-col rounded-2xl sm:rounded-3xl shadow-2xl border transition-all duration-300 z-10 overflow-hidden ${
                isRoyal 
                    ? 'bg-[#000f2e] border-[#D4AF37]/30 text-[#F5F5DC]' 
                    : isLuxury 
                        ? 'bg-neutral-950 border-neutral-800 text-white' 
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
            }`}>
                
                {/* MODAL HEADER */}
                <div className={`p-3 sm:p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 ${
                    isRoyal 
                        ? 'bg-[#D4AF37]/10 border-[#D4AF37]/20' 
                        : isLuxury 
                            ? 'bg-neutral-900/60 border-neutral-800' 
                            : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                }`}>
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
                            <Sliders className="w-4 h-4 animate-pulse" />
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h2 className="text-sm sm:text-base font-black uppercase tracking-tight">Floating Shortcut Engine</h2>
                                <Badge status="ACTIVE" />
                            </div>
                            <p className="text-[8.5px] font-bold uppercase tracking-widest opacity-60">
                                Add, remove, and reorder speed dial icons appearing above the floating button
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto">
                        <button
                            type="button"
                            onClick={() => {
                                onResetToDefault();
                                setLocalEnabled(DEFAULT_SHORTCUT_SEQUENCE);
                                setLocalOrder(DEFAULT_SHORTCUT_SEQUENCE);
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-[8.5px] font-black uppercase tracking-widest bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 flex items-center gap-1 transition-all cursor-pointer"
                            title="Reset all shortcuts to defaults"
                        >
                            <RotateCcw className="w-3 h-3" />
                            <span className="hidden sm:inline">Reset Defaults</span>
                        </button>
                        <button 
                            type="button"
                            onClick={onClose} 
                            className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition-all opacity-70 hover:opacity-100 cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* QUICK PRESET CHIPS & STATS */}
                <div className="px-3 sm:px-4 py-2 border-b border-slate-100 dark:border-white/5 bg-cyan-500/5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Presets:</span>
                        <div className="flex flex-wrap items-center gap-1">
                            <button
                                type="button"
                                onClick={() => applyPreset('ADMIN_SPEED')}
                                className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[8px] font-black uppercase tracking-wider transition-all cursor-pointer"
                            >
                                ⚡ Admin
                            </button>
                            <button
                                type="button"
                                onClick={() => applyPreset('SEAT_OPS')}
                                className="px-2 py-0.5 rounded-md bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 text-[8px] font-black uppercase tracking-wider transition-all cursor-pointer"
                            >
                                🪑 Seats
                            </button>
                            {(currentUserRole === Role.OWNER || currentUserRole === Role.MASTER) && (
                                <button
                                    type="button"
                                    onClick={() => applyPreset('OWNER_ANALYTICS')}
                                    className="px-2 py-0.5 rounded-md bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-[8px] font-black uppercase tracking-wider transition-all cursor-pointer"
                                >
                                    👑 Exec
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => applyPreset('COMPACT')}
                                className="px-2 py-0.5 rounded-md bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-[8px] font-black uppercase tracking-wider transition-all cursor-pointer"
                            >
                                🎯 Mini
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto">
                        <span className="text-[8.5px] font-mono font-black uppercase tracking-widest px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-500 dark:text-cyan-300 border border-cyan-500/20">
                            {localEnabled.length} Active in Dial
                        </span>
                    </div>
                </div>

                {/* MODAL BODY (TWO COLUMNS: REORDER LIST + LIVE DIAL PREVIEW) */}
                <div className="flex-1 overflow-y-auto p-2 sm:p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 custom-scrollbar">
                    
                    {/* LEFT COLUMN: FILTER TABS & SHORTCUT LIST (8 COLS) */}
                    <div className="lg:col-span-8 space-y-2.5">
                        {/* SEARCH & CATEGORY BAR */}
                        <div className="flex flex-col sm:flex-row gap-1.5">
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    placeholder="Search shortcuts..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="w-full pl-3 pr-7 py-1.5 rounded-lg text-xs font-bold outline-none bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-slate-800 focus:border-cyan-500 transition-all"
                                />
                                {searchQuery && (
                                    <button 
                                        type="button"
                                        onClick={() => setSearchQuery('')} 
                                        className="absolute right-2 top-1/2 -translate-y-1/2 opacity-40 hover:opacity-100 cursor-pointer"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                )}
                            </div>

                            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                                {[
                                    { id: 'ALL', label: 'All' },
                                    { id: 'ACTIVE', label: `Active (${localEnabled.length})` },
                                    { id: 'OPS', label: 'Ops' },
                                    { id: 'MEMBERS', label: 'Members' },
                                    { id: 'FINANCE', label: 'Finance' },
                                    { id: 'SYSTEM', label: 'System' },
                                ].map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTabFilter(tab.id as any)}
                                        className={`px-2 py-1 rounded-md text-[8px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                                            activeTabFilter === tab.id
                                                ? 'bg-cyan-600 text-white shadow-xs'
                                                : 'bg-slate-100 dark:bg-white/5 opacity-60 hover:opacity-100 text-slate-700 dark:text-slate-300'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* ITEMS LIST */}
                        <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1 custom-scrollbar">
                            {displayedItems.length === 0 ? (
                                <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-800 opacity-60">
                                    <AlertCircle className="w-6 h-6 mx-auto mb-1.5 opacity-50" />
                                    <p className="text-xs font-bold uppercase">No matching shortcut items found</p>
                                </div>
                            ) : (
                                displayedItems.map((item, index) => {
                                    const isEnabled = localEnabled.includes(item.id);
                                    const sequenceNumber = fullOrderedItems.filter(i => localEnabled.includes(i.id)).findIndex(i => i.id === item.id) + 1;
                                    const ItemIcon = item.icon;

                                    return (
                                        <div
                                            key={item.id}
                                            className={`p-1.5 sm:p-2 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                                                isEnabled
                                                    ? 'bg-cyan-500/5 dark:bg-cyan-950/20 border-cyan-500/30 shadow-xs'
                                                    : 'bg-slate-50/70 dark:bg-white/[0.02] border-slate-200 dark:border-white/5 opacity-65 hover:opacity-100'
                                            }`}
                                        >
                                            {/* LEFT: ICON + LABELS */}
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    {isEnabled ? (
                                                        <span className="w-4 h-4 rounded-full bg-cyan-500 text-black text-[8px] font-black flex items-center justify-center shrink-0">
                                                            {sequenceNumber > 0 ? `#${sequenceNumber}` : '•'}
                                                        </span>
                                                    ) : (
                                                        <span className="w-4 h-4 rounded-full bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400 text-[7px] font-bold flex items-center justify-center shrink-0">
                                                            —
                                                        </span>
                                                    )}

                                                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0 ${item.colorClass} ${item.glowClass}`}>
                                                        <ItemIcon className="w-3.5 h-3.5" />
                                                    </div>
                                                </div>

                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1">
                                                        <h4 className="text-[11px] font-black uppercase tracking-tight truncate">{item.label}</h4>
                                                        <span className="text-[7px] font-bold px-1 py-0.2 rounded bg-black/5 dark:bg-white/10 opacity-60 uppercase font-mono">
                                                            {item.category}
                                                        </span>
                                                    </div>
                                                    <p className="text-[8.5px] font-medium opacity-60 truncate">{item.description}</p>
                                                </div>
                                            </div>

                                            {/* RIGHT: SEQUENCE BUTTONS & TOGGLE SWITCH */}
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {/* SEQUENCE CONTROLS */}
                                                <div className="flex items-center gap-0.5 bg-black/5 dark:bg-white/5 p-0.5 rounded-lg">
                                                    <button
                                                        type="button"
                                                        onClick={() => moveItem(item.id, 'UP')}
                                                        disabled={index === 0}
                                                        className="p-1 rounded hover:bg-cyan-500 hover:text-white disabled:opacity-20 disabled:hover:bg-transparent transition-all cursor-pointer"
                                                        title="Move Up in Dial sequence"
                                                    >
                                                        <ArrowUp className="w-3 h-3" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => moveItem(item.id, 'DOWN')}
                                                        disabled={index === fullOrderedItems.length - 1}
                                                        className="p-1 rounded hover:bg-cyan-500 hover:text-white disabled:opacity-20 disabled:hover:bg-transparent transition-all cursor-pointer"
                                                        title="Move Down in Dial sequence"
                                                    >
                                                        <ArrowDown className="w-3 h-3" />
                                                    </button>
                                                </div>

                                                {/* TOGGLE ON/OFF BUTTON */}
                                                <button
                                                    type="button"
                                                    onClick={() => toggleItem(item.id)}
                                                    className={`px-2 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer ${
                                                        isEnabled
                                                            ? 'bg-emerald-500 text-white shadow-xs hover:bg-emerald-600'
                                                            : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-white/20'
                                                    }`}
                                                >
                                                    {isEnabled ? (
                                                        <>
                                                            <CheckCircle2 className="w-3 h-3" />
                                                            <span>Active</span>
                                                        </>
                                                    ) : (
                                                        <span>+ Add</span>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* RIGHT COLUMN: LIVE SPEED DIAL SIMULATOR PREVIEW (4 COLS) */}
                    <div className="lg:col-span-4 flex flex-col items-center justify-between p-3 rounded-2xl bg-slate-900/90 dark:bg-black/80 border border-cyan-500/20 text-white relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-3 opacity-5 pointer-events-none">
                            <Sparkles className="w-24 h-24 text-cyan-400" />
                        </div>

                        <div className="w-full text-center space-y-0.5 z-10 mb-2">
                            <span className="text-[7.5px] font-mono font-black uppercase tracking-widest text-cyan-400">Live Satellite Dial Preview</span>
                            <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-300">Stack Order (Top to Bottom)</h3>
                        </div>

                        {/* SPEED DIAL MOCKUP STACK */}
                        <div className="flex flex-col items-center gap-1.5 my-auto z-10 max-h-[300px] overflow-y-auto py-1 px-1 custom-scrollbar w-full">
                            {activePreviewItems.length === 0 ? (
                                <div className="py-8 text-center text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                                    No shortcuts activated. Click "+ Add" on items to display above floating button.
                                </div>
                            ) : (
                                activePreviewItems.map((item, idx) => {
                                    const ItemIcon = item.icon;
                                    return (
                                        <div
                                            key={item.id}
                                            className="flex items-center gap-2 w-full animate-in slide-in-from-bottom-2 duration-300"
                                            style={{ animationDelay: `${idx * 40}ms` }}
                                        >
                                            <div className="flex-1 text-right">
                                                <span className="px-2 py-0.5 rounded-md bg-slate-800/90 text-cyan-300 border border-cyan-500/30 text-[8px] font-black uppercase tracking-wider inline-block shadow-xs">
                                                    {item.label}
                                                </span>
                                            </div>
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white ${item.colorClass} ${item.glowClass} border ${item.borderClass} shrink-0`}>
                                                <ItemIcon className="w-3.5 h-3.5" />
                                            </div>
                                        </div>
                                    );
                                })
                            )}

                            {/* MAIN FLOATING BUTTON BASE PREVIEW */}
                            <div className="mt-2 pt-2 border-t border-cyan-500/20 flex items-center justify-center w-full">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 border-2 border-cyan-400/50 shadow-[0_0_25px_rgba(6,182,212,0.4)] flex items-center justify-center text-white">
                                    <Sliders className="w-4 h-4 animate-pulse" />
                                </div>
                            </div>
                            <span className="text-[7px] font-mono uppercase tracking-widest text-cyan-400/70">Main Action Hub</span>
                        </div>

                        {/* FOOTER HELPER */}
                        <div className="w-full pt-2 mt-2 border-t border-white/10 text-center z-10">
                            <p className="text-[7.5px] font-bold uppercase opacity-50 text-slate-400">
                                Changes are saved locally on this browser instantly
                            </p>
                        </div>
                    </div>
                </div>

                {/* MODAL ACTIONS FOOTER */}
                <div className={`p-2.5 sm:p-3 border-t flex items-center justify-between gap-2.5 shrink-0 ${
                    isRoyal 
                        ? 'bg-[#D4AF37]/10 border-[#D4AF37]/20' 
                        : isLuxury 
                            ? 'bg-neutral-900/60 border-neutral-800' 
                            : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                }`}>
                    <div className="flex items-center gap-1.5">
                        <Badge status="SYNCED" />
                        <span className="text-[8.5px] font-bold opacity-60 uppercase tracking-widest hidden sm:inline">
                            {localEnabled.length} of {allowedCatalog.length} shortcuts active
                        </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <Button
                            variant="secondary"
                            theme={theme}
                            onClick={onClose}
                            className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider"
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="primary"
                            theme={theme}
                            onClick={handleSave}
                            className="px-4 py-1.5 text-[10px] font-black uppercase tracking-wider shadow-md bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white flex items-center gap-1.5"
                        >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save & Apply Shortcuts</span>
                        </Button>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default FloatingShortcutsCustomizer;
