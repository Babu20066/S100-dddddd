
// Data Models matching the "Google Sheets" structure

export enum Role {
  MASTER = 'MASTER', // Level 1
  OWNER = 'OWNER',   // Level 2
  ADMIN = 'ADMIN',   // Level 3
  USER = 'USER'      // Level 4
}

export enum SeatStatus {
  ACTIVE = 'ACTIVE',     // Available for booking
  PENDING = 'PENDING',   // Requested by user
  BOOKED = 'BOOKED',     // Approved and occupied (Permanent)
  TEMPORARY_BOOKED = 'TEMPORARY_BOOKED', // Approved and occupied (Temporary)
  FLEXIBLE_BOOKED = 'FLEXIBLE_BOOKED',   // Booked for specific dates
  MAINTENANCE = 'MAINTENANCE'
}

export enum SeatType {
  STANDARD = 'STANDARD',
  PREMIUM = 'PREMIUM',
  PRIVATE_CABIN = 'PRIVATE_CABIN'
}

export interface User {
  id: string;
  name: string;      // Full Name
  username: string;  // Display ID
  phone: string;     // Primary System ID
  pin: string;       // 4-6 digit login pin
  password: string;  // Recovery password
  role: Role;
  fatherName?: string;
  email?: string;
  address?: string;
  parentId?: string; // Who created/manages this user
  parentIdname?: string; // Name of the parent/approver
  status: 'ACTIVE' | 'INACTIVE' | 'PENDING';
  joinedDate?: string;
  qrseatlock?: boolean; // Individual dashboard lock switch
  photoEditLocked?: boolean; // Photo edit/update/delete lock (default: true for members)
  assignedCabins?: string[]; // For Admins: List of Cabin IDs they manage
  upiId?: string; // For Admins: UPI ID for payments
  photoUrl?: string; // Passport-size photo (direct URL or compressed base64)
  drivePhotoId?: string; // Google Drive File ID
  drivePhotoUrl?: string; // Direct Google Drive Web Link
  photoUpdatedAt?: string;
  expiryDate?: string;
  assignedSeat?: string;
  cabinId?: string;
  shift?: string;
  timeSlot?: string;
  targetSeatId?: string;
  targetSeatNumber?: string;
  preferredActivationForm?: 'DIRECT_INSTANT' | 'FULL_FORM';
}

export interface AdminConfig {
  id: string;
  userId: string;
  name: string;
  phone: string;
  role: Role;
  assignedCabins: string[];
  upiId: string;
  status: 'ACTIVE' | 'INACTIVE';
  removedAt?: string;
  joinedAt: string;
}

export interface Seat {
  id: string;
  cabinId: string;
  seatNumber: string;
  type: SeatType;
  status: SeatStatus;
  currentUserId?: string; // Permanent Owner
  seattemporaryuserid?: string; // Current Temporary occupant of a permanent seat
  tempUserName?: string; // Display name for temp occupant
  tempExpiry?: string;   
  price: number;
  temporarytimestamp?: string; // Tracks exactly when a seat was occupied for daily 11pm limit
  isLocked?: boolean; // Seat lock state (एडमिन द्वारा लॉक की गई सीट)
  lockedReason?: string; // Reason why seat is locked
  lockedBy?: string; // Name/ID of admin who locked
  lockedAt?: string; // Timestamp when locked
}

export type BookingType = 'NEW' | 'SWAP' | 'FUTURE' | 'RENEWAL' | 'TEMPORARY';

export type PaymentMode = 'CASH' | 'ONLINE' | 'SPLIT';

export interface FeeInstallmentItem {
  id: string;
  installmentNumber: number;
  amount: number;
  dueDate: string; // YYYY-MM-DD - कब तक देंगे (देय तिथि)
  paid: boolean;
  paidDate?: string;
  date?: string;
  paidAmount?: number;
  paymentMode?: PaymentMode;
  cashAmount?: number;
  onlineAmount?: number;
  receiptNo?: string;
  transactionRef?: string;
  notes?: string;
  recordedBy?: string;
  recordedByName?: string;
}

export interface Booking {
  id: string;
  userId: string;
  seatId: string;
  startDate: string;
  endDate: string;
  seatNumber?: string;
  shift?: string;
  timeSlot?: string;
  cabinId?: string;
  
  // Financials
  receiptNo?: string;
  receiptBookName?: string;
  receiptBookId?: string; 
  amount: number;
  durationMonths?: number;
  
  // Fee Installments Tracking (किश्त सुविधा)
  hasInstallments?: boolean; // Toggle switch: whether fee has installment plan
  totalFeeAmount?: number; // Total agreed plan fee (e.g. ₹1000)
  paidAmount?: number; // Total collected so far (e.g. ₹500 - कितने जमा हैं)
  dueAmount?: number; // Remaining balance to collect (e.g. ₹500 - कितने लेने हैं)
  nextDueDate?: string; // Next installment due date (YYYY-MM-DD - कब तक देंगे)
  installmentStatus?: 'PAID_IN_FULL' | 'PENDING_DUE' | 'OVERDUE';
  installmentNotes?: string; // Promise or note (e.g. "Will pay remaining on 15th")
  installments?: FeeInstallmentItem[];
  
  // Detailed Payment Tracking
  paymentMode?: PaymentMode;
  cashAmount?: number;
  onlineAmount?: number;
  onlineTime?: string; 
  paymentName?: string;
  transactionTime?: string;
  upiReference?: string;

  // Status
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'MOVED' | 'COMING_SOON' | 'CANCELLED';
  recieptstatus?: 'active' | 'cancel' | string;
  receiptstatus?: 'active' | 'cancel' | string;
  bookingType: BookingType;
  approvedBy?: string;
  timestamp: string;

  // Cancellation & Refund Tracking
  cancellationReason?: string;
  cancelledAt?: string;
  cancellationDate?: string;
  cancelledBy?: string;
  cancelledByName?: string;
  refundAmount?: number;
  refundPaymentMode?: PaymentMode;
  cancellationNotes?: string;
  cancellationSeatAction?: 'SEAT_RETAINED_FOR_FUTURE' | 'SEAT_VACATED' | 'NO_SEAT';
  cancellationSeatNumber?: string;
  cancellationFutureReceiptNo?: string;
  cancellationStatusUpdate?: string;

  // Restoration Tracking
  restoredAt?: string;
  restoredBy?: string;
  restoredByName?: string;
  restorationNotes?: string;

  // USER SPECIFIED COLUMNS
  recieptremark?: string;
  receiptRemark?: string;
  memberstypetp?: 'PERMANENT' | 'TEMPORARY';
  temporarytimestamp?: string; // Tracks exactly when a seat was occupied for daily 11pm limit
  shiftType?: string;
  slotTime?: string;
  slotName?: string;
}

export interface PricingTier {
  id: 'permanentvalue' | 'temporaryvalue';
  m3: number;
  m6: number;
  m12: number;
  offersDetail: string;
}

export interface AppSettings {
  id: string; 
  app_name: string;
  owner_upi_id: string;
  currency_symbol: string;
  owner_contact_phone: string;
  system_version: string;
  maintenance_mode: boolean;
  developer_contact_number: string;
  developer_name: string;
  developer_email: string;
  developer_instragramid: string;
  Sharelink: string;
  shareapp: string;
  CircuitStodiolink: string;
  onlinekeygem: string; 
  membersystemstatus: boolean;
  smartDataDefragmentation?: boolean;
  frontpgeds?: string;
  screenViewDp?: 'FULL' | '400' | '500' | '600';

  // Pricing Matrix from Master
  temporarypricet: number;
  permanentpricep: number;
  
  // Sheet5 Integrated Tiers
  pricingTiers: {
      permanent: PricingTier;
      temporary: PricingTier;
  };

  extensionTempRate: number;
  extensionPermRate: number;

  // Extended Library Operating Hours & Facility Shifts
  operatingHours?: {
    openingTime: string;
    closingTime: string;
    is24x7: boolean;
    noticeText?: string;
  };
  shiftPresets?: {
    id: string;
    name: string;
    timeRange: string;
    defaultSlot: string;
    active: boolean;
  }[];

  // Automated WhatsApp & SMS Notification Templates
  notificationTemplates?: {
    renewalReminder: string;
    welcomeMsg: string;
    paymentReceiptMsg: string;
    maintenanceAlert: string;
  };

  // Enterprise Security & Guard Presets
  securityConfig?: {
    sessionTimeoutMinutes: number;
    autoBackupHours: number;
    requirePhotoAdmission: boolean;
    enableEmergencyLockdown?: boolean;
  };

  // High-Speed Library Wi-Fi & Hotspot Configuration
  wifiConfig?: {
    ssid: string;
    password: string;
    securityType: 'WPA' | 'WEP' | 'nopass' | 'WPA2' | 'WPA3' | string;
    hidden: boolean;
    ipOrGateway?: string;
    speedBandwidth?: string;
    notes?: string;
    lastUpdated?: string;
  };

  // Google Drive & Student Photos Storage Config
  googleDriveConfig?: {
    folderId?: string; // Google Drive Folder ID for Student Photos
    folderName?: string; // Default: 'SUPER100_STUDENT_PHOTOS'
    autoUploadToDrive?: boolean; // Automatically sync photos to Drive
    lastTestedAt?: string;
  };

  // Daily Routine & Task Management
  dailyTaskConfig?: {
    enabled?: boolean;
    autoResetDaily?: boolean;
    autoAssignDailyTasks?: boolean;
    notifyOnPendingTasks?: boolean;
    tasks?: {
      id: string;
      title: string;
      category: string;
      targetTime: string;
    }[];
  };

  // Sheet3 Governance
  gov: {
    loginjoinpagelock: boolean;
    adminRegistryGuardpagelock: boolean;
    adminManualSeatpagelock: boolean;
    messangerpagelock: boolean;
    registrypagelock: boolean;
    extensionRequestPageLock: boolean;
    membershipEditPageLock: boolean;
    flexlock: boolean;
    memberPhotoEditLock?: boolean; // Global photo edit lock across members
    smartDataDefragmentation?: boolean;
    Apikeyone: string;
    Apikeysecond: string;
    ApikeyThird: string;
    AutomaticExpirymembers: boolean;
    bannerimg: string;
  };
}

export interface LogFieldDiff {
  field: string;
  fieldLabel: string;
  oldValue: any;
  newValue: any;
}

export interface Log {
  id: string;
  action: string;
  details: string;
  Discriptionoflogsinfulldetails?: string;
  olddetails?: string;
  newupdatedetails?: string;
  deletedBooking?: string;
  userId: string; 
  userIdname?: string; 
  timestamp: string;
  // Enhanced Forensic Audit Fields (Only saving changed fields & before-after values)
  module?: 'MEMBERS' | 'SEATS' | 'BOOKINGS' | 'FINANCE' | 'MAINTENANCE' | 'SETTINGS' | 'SYSTEM' | string;
  entityType?: 'USER' | 'SEAT' | 'BOOKING' | 'SETTINGS' | 'BROADCAST' | 'ISSUE' | string;
  entityId?: string;
  targetName?: string;
  changedFields?: LogFieldDiff[];
  diffSummary?: string;
  severity?: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';
  changesCount?: number;
}

export interface ReceiptBook {
  id: string;
  name: string; 
  status: 'OPEN' | 'CLOSED';
  type?: 'NORMAL' | 'EXTENSION';
  financialYear?: string;
  serialStart?: number;
  serialEnd?: number;
  currentSerial?: number;
  openedDate: string;
  closedDate?: string;
  openedBy: string;
}

export interface Notification {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string; 
  message: string;
  timestamp: string;
  isRead: boolean;
}

export interface SupportMessage {
  id: string;
  userId: string;
  userName: string;
  message: string;
  timestamp: string;
  isAdmin: boolean;
}

export interface PmSeatHistory {
    id: string;
    seatid: string;
    permanentmemberid: string;
    temporarymemberid: string;
    timestamp: string;
    temporarytimestampend: string; 
    status: 'ACTIVE' | 'VACATED';
    vacatedAt?: string;
    vacatedById?: string;
    vacateReason?: 'TIMEOUT' | 'SELF' | 'OWNER_ACTION' | 'ADMIN_ACTION' | 'RECLAIMED';
}

export interface Broadcast {
  id: string;
  title: string;
  message: string;
  targetRoles: Role[];
  senderId: string;
  senderName: string;
  timestamp: string;
  isPinned: boolean;
  expiryDate?: string;
  type: 'ANNOUNCEMENT' | 'ALERT' | 'UPDATE' | 'OFFER' | 'WIFI';
  wifiName?: string;
  wifiPassword?: string;
}

export interface ExtensionRequest {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  currentEndDate: string;
  extendedDays: number;
  newEndDate: string;
  amount: number;
  extensionType: 'TEMPORARY' | 'PERMANENT';
  memberstypetp?: 'PERMANENT' | 'TEMPORARY';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  timestamp: string;
  approvedBy?: string;
  approvedAt?: string;
  receiptNo?: string;
  receiptBookId?: string;
  receiptBookName?: string;
  paymentMode?: 'CASH' | 'ONLINE';
  paymentName?: string;
  transactionTime?: string;
  upiReference?: string;
}

export interface SeatHistory {
  id: string;
  seatId: string;
  seatNumber?: string;
  userId: string;
  userName: string;
  action: 'ASSIGNED' | 'MANUAL_ASSIGNED' | 'CHANGED' | 'VACATED' | 'MANUAL_VACATED' | 'EXPIRED' | 'SWAPPED' | 'RETAINED_FOR_FUTURE' | 'TECHNICAL_ERROR' | string;
  actionBy: string; // userId of who performed the action
  actionByName: string;
  timestamp: string;
  startDate?: string;
  endDate?: string;
  userType: 'PERMANENT' | 'TEMPORARY';
  previousSeatId?: string; // For swaps
  notes?: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: Role;
  senderAvatar?: string;
  message: string;
  timestamp: string;
  isBroadcast?: boolean;
  expiryDate?: string;
  replyTo?: {
    id: string;
    senderName: string;
    message: string;
  };
  reactions?: Record<string, string[]>; // { emoji: [userId1, userId2] }
  mediaUrl?: string;
  mediaType?: 'IMAGE' | 'DOCUMENT' | 'AUDIO' | 'NOTICE';
  mediaName?: string;
  isPinned?: boolean;
  priority?: 'NORMAL' | 'URGENT' | 'OFFICIAL';
  editedAt?: string;
}

export interface ChatRoom {
  id: string;
  name: string;
  description?: string;
  type: 'GLOBAL' | 'PRIVATE' | 'ADMIN_ONLY' | 'ANNOUNCEMENT' | 'STUDY_GROUP' | 'HELPDESK';
  participants: string[];
  lastMessage?: string;
  lastTimestamp?: string;
  unreadCount?: number;
  icon?: string;
  pinnedMessageId?: string;
  createdBy?: string;
  createdAt?: string;
}

export type SeatIssueCategory = 'LIGHT' | 'BOARD' | 'SEAT' | 'AC' | 'WIFI' | 'CLEANING' | 'OTHER' | string;

export type SyncWorkCategory = 
  | 'SEAT_CHANGE' 
  | 'NEW_MEMBER' 
  | 'SEAT_VACANT' 
  | 'SEAT_GENERATE' 
  | 'PAYMENT_RECEIPT' 
  | 'SEAT_REPAIR' 
  | 'MEMBERSHIP_EXTENSION' 
  | 'GOVERNANCE_SETTINGS' 
  | 'BROADCAST_MESSAGE' 
  | 'SYSTEM_LOG' 
  | 'GENERAL';

export interface SyncQueueItem {
  id: string;
  action: 'SYNC_RECORD' | 'DELETE_RECORD' | 'BATCH_SYNC' | 'UPLOAD_STUDENT_PHOTO' | 'DELETE_STUDENT_PHOTO';
  payload: any;
  timestamp: string;
  retryCount: number;
  status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  workCategory?: SyncWorkCategory;
  title?: string;
  hindiTitle?: string;
  description?: string;
  targetEntity?: string;
  sheetName?: string;
  actorName?: string;
  details?: Record<string, any>;
  completedAt?: string;
}

export interface SeatShiftRequest {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  currentSeatId?: string;
  currentSeatNumber?: string;
  currentCabinId?: string;
  targetSeatId: string;
  targetSeatNumber: string;
  targetCabinId: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  timestamp: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface SeatIssue {
  id: string;
  seatId: string;
  seatNumber: string;
  cabinId: string;
  issueText: string;
  description?: string;
  category?: SeatIssueCategory | string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' | string;
  reportedBy: string; // userId
  reportedByName: string;
  reportedByManagerName?: string;
  reportedAt: string; // ISO timestamp
  createdAt?: string;
  status: 'PENDING_APPROVAL' | 'OPEN' | 'RESOLVED' | 'REJECTED';
  approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  resolvedBy?: string;
  resolvedByName?: string;
  resolvedByManagerName?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  occupantName?: string;
  occupantPhone?: string;
  occupantType?: string;
}

export interface FlexibleBooking {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  seatId: string;
  passType?: 'FLOATING' | 'DEDICATED';
  studyZone?: string;
  shiftType?: 'FULL_DAY' | 'MORNING' | 'EVENING' | 'NIGHT';
  selectedDates: string[]; // Array of ISO date strings (YYYY-MM-DD)
  totalDays: number;
  pricePerDay: number;
  totalAmount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';
  paymentMode?: PaymentMode;
  transactionId?: string;
  onlineTime?: string;
  receiptNo?: string;
  receiptBookId?: string;
  receiptBookName?: string;
  timestamp: string;
  approvedBy?: string;
  approvedAt?: string;
  whatsappDispatched?: boolean;
}

export type FetchSpeedMode = 'TURBO' | 'FAST' | 'BALANCED' | 'SAVER' | 'MANUAL';

export interface FetchSpeedConfig {
  mode: FetchSpeedMode;
  intervalSec: number;
  timeoutMs: number;
  autoDefragment: boolean;
  dataIntegrityProtection: boolean;
  fastInMemoryCache: boolean;
}

export interface FetchMetrics {
  timestamp: string;
  durationMs: number;
  status: 'SUCCESS' | 'ERROR' | 'OFFLINE' | 'TIMEOUT';
  message: string;
  totalRecords: number;
  dataSizeKB: number;
  counts: {
    users: number;
    seats: number;
    bookings: number;
    installments: number;
    issues: number;
    history: number;
    receipts: number;
    flexibleBookings: number;
  };
}

export interface DeleteMemberSummary {
  success: boolean;
  member: {
    id: string;
    name: string;
    phone: string;
    role: string;
  };
  vacatedSeats: string[];
  deletedBookingsCount: number;
  deletedReceipts: string[];
  deletedInstallmentsCount: number;
  deletedSeatHistoryCount: number;
  deletedRequestsCount?: number;
  deletedDrivePhoto?: boolean;
  timestamp: string;
  performedBy: string;
  sheetsUpdated: string[];
}

export interface GoogleSheetSeatAuditItem {
  seatId: string;
  seatNumber: string;
  cabinId?: string;
  occupantUserId: string;
  occupantName: string;
  occupantPhone?: string;
  issueType: 'TECHNICAL_ERROR' | 'EXPIRED' | 'PROTECTED';
  bookingId?: string;
  receiptNo?: string;
  membershipPlan?: string;
  startDate?: string;
  endDate?: string;
  spreadsheetStatus?: string;
  details: string;
}

export interface GoogleSheetSeatAuditSummary {
  connected: boolean;
  spreadsheetId: string;
  scriptUrl: string;
  lastSyncedIST: string;
  totalSeatsScanned: number;
  technicalErrorCount: number;
  expiredCount: number;
  protectedCount: number;
  candidates: GoogleSheetSeatAuditItem[];
  clearedCount?: number;
  message: string;
}
