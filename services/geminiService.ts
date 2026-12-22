import {
  Role,
  AppSettings,
  User,
  Seat,
  Booking,
  SeatStatus,
  SeatHistory,
  PmSeatHistory,
  Log,
  ExtensionRequest,
  SeatShiftRequest,
  ReceiptBook,
  FlexibleBooking,
} from '../types';
import { MockDb } from './mockDb';
import { convertGoogleDriveUrlToDirect } from '../src/utils/studentPhotoHelper';
import {
  getBookingPaidAmount,
  getBookingTotalFee,
  getBookingDueAmount,
  getBookingInstallmentBreakdown,
  getBookingCashCollected,
  getBookingOnlineCollected,
} from '../src/utils/bookingHelper';
import { formatCleanSeatNumber } from '../src/utils/seatHelper';

export interface VacatedSeatIn10Days {
  seatId: string;
  seatNumber: string;
  cabinId: string;
  vacatedDate: string; // YYYY-MM-DD
  vacatedTimestamp: string;
  daysAgo: number; // 0 = today, 1 = yesterday, etc.
  reason: string;
  occupantId: string;
  occupantName: string;
  occupantPhone: string;
  occupantPhotoUrl?: string;
  occupantRole: string;
  memberType: 'PERMANENT' | 'TEMPORARY' | 'FLEXIBLE';
  currentSeatStatus: string;
  isCurrentlyVacant: boolean;
  receiptNo?: string;
  membershipEndDate?: string;
}

export interface ProperVacantSeat {
  seatId: string;
  seatNumber: string;
  cabinId: string;
  type: string;
  price: number;
  amenities: string[];
  isLocked: boolean;
  wasRecentlyVacated: boolean;
  lastOccupantName?: string;
}

export interface TemporaryMemberDetail {
  userId: string;
  name: string;
  phone: string;
  photoUrl?: string;
  role: string;
  seatNumber?: string;
  cabinId?: string;
  passType: 'TEMPORARY_SEAT' | 'FLEXIBLE_DAY_PASS';
  startDate?: string;
  endDate?: string;
  status: string;
  amount?: number;
  receiptNo?: string;
}

export interface GoogleSheetsOverviewItem {
  sheetNumber: number;
  sheetName: string;
  hindiName: string;
  totalRecords: number;
  status: 'ACTIVE' | 'SYNCED';
  description: string;
}

export interface MemberWithPhoto {
  id: string;
  name: string;
  phone: string;
  photoUrl: string;
  seatNumber?: string;
  cabinId?: string;
  role: string;
  status: string;
}

export interface WorkspaceMetricsSnapshot {
  totalSeats: number;
  occupiedSeats: number;
  vacantSeats: number;
  occupancyRate: number;
  cabinStats: { cabinId: string; total: number; occupied: number; vacant: number; vacantSeatNumbers: string[] }[];
  totalUsers: number;
  activeUsers: number;
  expiredUsers: number;
  expiringIn3Days: { name: string; phone: string; seatNumber?: string; expiryDate: string; daysLeft: number }[];

  vacatedSeatsIn10Days: VacatedSeatIn10Days[];
  vacatedCount10Days: number;
  properVacantSeats: ProperVacantSeat[];
  properVacantCount: number;
  temporaryMembers: TemporaryMemberDetail[];
  temporaryMembersCount: number;
  sheetsOverview: GoogleSheetsOverviewItem[];
  membersWithPhotosCount: number;
  membersWithPhotos: MemberWithPhoto[];

  todayRevenue: number;
  monthRevenue: number;
  totalRevenue: number;
  cashRevenue: number;
  onlineRevenue: number;
  upiRevenue: number;
  pendingDuesCount: number;

  // Extended management analytics
  installmentBookingsCount: number;
  totalPendingDueAmount: number;
  cancelledBookingsCount: number;
  totalRefundsIssued: number;
  pendingRequestsCount: number;

  appName: string;
  ownerUpiId: string;
  shareLink: string;
}

interface HydratedDatasets {
  users: User[];
  seats: Seat[];
  bookings: Booking[];
  settings: AppSettings;
  seatHistory: SeatHistory[];
  pmSeatHistory: PmSeatHistory[];
  receiptBooks: ReceiptBook[];
  feeInstallments: any[];
  flexibleBookings: FlexibleBooking[];
  logs: Log[];
  extensionRequests: ExtensionRequest[];
  seatShiftRequests: SeatShiftRequest[];
  broadcasts: any[];
}

const getHydratedDatasets = (context: any = {}): HydratedDatasets => {
  return {
    users: Array.isArray(context.users) ? context.users : MockDb.getUsers(),
    seats: Array.isArray(context.seats) ? context.seats : MockDb.getSeats(),
    bookings: Array.isArray(context.bookings) ? context.bookings : MockDb.getBookings(),
    settings: context.settings || MockDb.getSettings(),
    seatHistory: Array.isArray(context.seatHistory) ? context.seatHistory : MockDb.getSeatHistory(),
    pmSeatHistory: Array.isArray(context.pmSeatHistory) ? context.pmSeatHistory : MockDb.getPmSeatHistory(),
    receiptBooks: Array.isArray(context.receiptBooks) ? context.receiptBooks : MockDb.getReceiptBooks(),
    feeInstallments: Array.isArray(context.feeInstallments) ? context.feeInstallments : MockDb.getInstallments(),
    flexibleBookings: Array.isArray(context.flexibleBookings) ? context.flexibleBookings : MockDb.getFlexibleBookings(),
    logs: Array.isArray(context.logs) ? context.logs : MockDb.getLogs(),
    extensionRequests: Array.isArray(context.extensionRequests) ? context.extensionRequests : MockDb.getExtensionRequests(),
    seatShiftRequests: Array.isArray(context.seatShiftRequests) ? context.seatShiftRequests : MockDb.getSeatShiftRequests(),
    broadcasts: Array.isArray(context.broadcasts) ? context.broadcasts : MockDb.getBroadcasts(),
  };
};

const isBookingCancelled = (b?: Booking | null): boolean => {
  if (!b) return false;
  return (
    b.status === 'CANCELLED' ||
    String(b.recieptstatus || '').toLowerCase() === 'cancel' ||
    String(b.receiptstatus || '').toLowerCase() === 'cancel'
  );
};

/**
 * Pre-aggregates the entire live database into a high-density, accurate metrics snapshot
 * covering all Google Sheets data nodes, student photos, installments, cancellations, and issues.
 */
export const calculateWorkspaceMetrics = (context: any): WorkspaceMetricsSnapshot => {
  const {
    users,
    seats,
    bookings,
    settings,
    seatHistory,
    pmSeatHistory,
    receiptBooks,
    feeInstallments,
    flexibleBookings,
    extensionRequests,
    seatShiftRequests,
  } = getHydratedDatasets(context);

  const totalSeats = seats.length;
  const occupiedSeats = seats.filter(
    (s) =>
      s.status === SeatStatus.BOOKED ||
      s.status === SeatStatus.TEMPORARY_BOOKED ||
      s.status === SeatStatus.FLEXIBLE_BOOKED
  ).length;
  const vacantSeats = seats.filter((s) => s.status === SeatStatus.ACTIVE && !s.currentUserId).length;
  const occupancyRate = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

  // 1. Cabins breakdown
  const cabinMap = new Map<string, { total: number; occupied: number; vacant: number; vacantSeatNumbers: string[] }>();
  seats.forEach((s) => {
    const cId = s.cabinId || 'General';
    if (!cabinMap.has(cId)) {
      cabinMap.set(cId, { total: 0, occupied: 0, vacant: 0, vacantSeatNumbers: [] });
    }
    const c = cabinMap.get(cId)!;
    c.total += 1;
    if (s.status === SeatStatus.ACTIVE && !s.currentUserId) {
      c.vacant += 1;
      c.vacantSeatNumbers.push(s.seatNumber);
    } else {
      c.occupied += 1;
    }
  });

  const cabinStats = Array.from(cabinMap.entries()).map(([cabinId, stats]) => ({
    cabinId,
    ...stats,
  }));

  // 2. Members with photos
  const membersWithPhotos: MemberWithPhoto[] = [];
  users.forEach((u) => {
    const photo = u.photoUrl || u.drivePhotoUrl;
    if (photo && photo.trim().length > 5) {
      membersWithPhotos.push({
        id: u.id,
        name: u.name,
        phone: u.phone,
        photoUrl: convertGoogleDriveUrlToDirect(photo),
        seatNumber: u.assignedSeat,
        cabinId: u.cabinId,
        role: u.role,
        status: u.status,
      });
    }
  });

  // 3. 10-DAY VACATED SEATS INTELLIGENCE
  const now = new Date();
  const tenDaysAgo = new Date();
  tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);
  tenDaysAgo.setHours(0, 0, 0, 0);

  const vacatedMap = new Map<string, VacatedSeatIn10Days>();

  seatHistory.forEach((item) => {
    if (!item || !item.timestamp) return;
    const action = String(item.action || '').toUpperCase();
    const isVacateAction =
      action.includes('VACAT') ||
      action.includes('EXPIR') ||
      action.includes('SWAP') ||
      action.includes('CANCEL') ||
      action.includes('TECHNICAL_ERROR');
    if (!isVacateAction) return;

    const recordDate = new Date(item.timestamp);
    if (isNaN(recordDate.getTime())) return;
    if (recordDate >= tenDaysAgo && recordDate <= now) {
      const diffDays = Math.max(0, Math.floor((now.getTime() - recordDate.getTime()) / (1000 * 60 * 60 * 24)));
      const user = users.find((u) => u.id === item.userId || u.name === item.userName);
      const seat = seats.find((s) => s.id === item.seatId || s.seatNumber === item.seatNumber);
      const seatNum = seat?.seatNumber || item.seatNumber || 'N/A';
      const cabinId = seat?.cabinId || (user as any)?.cabinId || 'General';

      const rawPhoto = user?.photoUrl || user?.drivePhotoUrl || '';
      const photoUrl = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : undefined;
      const isCurrentlyVacant = seat ? seat.status === SeatStatus.ACTIVE && !seat.currentUserId : true;

      const key = `${seatNum}_${item.userId}_${String(item.timestamp).split('T')[0]}`;
      if (!vacatedMap.has(key)) {
        vacatedMap.set(key, {
          seatId: seat?.id || item.seatId,
          seatNumber: seatNum,
          cabinId,
          vacatedDate: String(item.timestamp).split('T')[0],
          vacatedTimestamp: item.timestamp,
          daysAgo: diffDays,
          reason: item.action || 'VACATED',
          occupantId: user?.id || item.userId,
          occupantName: user?.name || item.userName || 'Member',
          occupantPhone: user?.phone || 'N/A',
          occupantPhotoUrl: photoUrl,
          occupantRole: user?.role || Role.USER,
          memberType: item.userType || (user?.role === Role.USER ? 'PERMANENT' : 'TEMPORARY'),
          currentSeatStatus: seat?.status || SeatStatus.ACTIVE,
          isCurrentlyVacant,
          receiptNo: item.notes?.match(/#(\d+)/)?.[1],
          membershipEndDate: item.endDate,
        });
      }
    }
  });

  bookings.forEach((b) => {
    if (!b) return;
    const isExpOrCancel =
      b.status === 'EXPIRED' ||
      isBookingCancelled(b) ||
      (b.endDate && new Date(b.endDate) < now && new Date(b.endDate) >= tenDaysAgo);
    if (!isExpOrCancel) return;

    const endDateObj = b.endDate ? new Date(b.endDate) : b.timestamp ? new Date(b.timestamp) : null;
    if (!endDateObj || isNaN(endDateObj.getTime())) return;

    if (endDateObj >= tenDaysAgo && endDateObj <= now) {
      const diffDays = Math.max(0, Math.floor((now.getTime() - endDateObj.getTime()) / (1000 * 60 * 60 * 24)));
      const user = users.find((u) => u.id === b.userId);
      const seat = seats.find((s) => s.id === b.seatId || s.seatNumber === b.seatNumber);
      const seatNum = seat?.seatNumber || b.seatNumber || 'N/A';
      const cabinId = seat?.cabinId || b.cabinId || (user as any)?.cabinId || 'General';

      const rawPhoto = user?.photoUrl || user?.drivePhotoUrl || '';
      const photoUrl = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : undefined;
      const isCurrentlyVacant = seat ? seat.status === SeatStatus.ACTIVE && !seat.currentUserId : true;

      const key = `${seatNum}_${b.userId}_${b.endDate || b.timestamp}`;
      if (!vacatedMap.has(key)) {
        vacatedMap.set(key, {
          seatId: seat?.id || b.seatId,
          seatNumber: seatNum,
          cabinId,
          vacatedDate: String(b.endDate || b.timestamp).split('T')[0],
          vacatedTimestamp: b.endDate || b.timestamp,
          daysAgo: diffDays,
          reason: isBookingCancelled(b) ? 'CANCELLED / REFUNDED' : 'MEMBERSHIP_EXPIRED',
          occupantId: user?.id || b.userId,
          occupantName: user?.name || 'Member',
          occupantPhone: user?.phone || 'N/A',
          occupantPhotoUrl: photoUrl,
          occupantRole: user?.role || Role.USER,
          memberType: b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY' ? 'TEMPORARY' : 'PERMANENT',
          currentSeatStatus: seat?.status || SeatStatus.ACTIVE,
          isCurrentlyVacant,
          receiptNo: b.receiptNo,
          membershipEndDate: b.endDate,
        });
      }
    }
  });

  pmSeatHistory.forEach((pm) => {
    if (!pm || !pm.timestamp) return;
    const vacateDateStr = pm.vacatedAt || pm.temporarytimestampend || pm.timestamp;
    const vDate = new Date(vacateDateStr);
    if (isNaN(vDate.getTime())) return;

    if (vDate >= tenDaysAgo && vDate <= now) {
      const diffDays = Math.max(0, Math.floor((now.getTime() - vDate.getTime()) / (1000 * 60 * 60 * 24)));
      const tempUser = users.find((u) => u.id === pm.temporarymemberid);
      const seat = seats.find((s) => s.id === pm.seatid);
      const seatNum = seat?.seatNumber || 'N/A';
      const cabinId = seat?.cabinId || 'General';

      const rawPhoto = tempUser?.photoUrl || tempUser?.drivePhotoUrl || '';
      const photoUrl = rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : undefined;
      const isCurrentlyVacant = seat ? seat.status === SeatStatus.ACTIVE && !seat.currentUserId : true;

      const key = `${seatNum}_${pm.temporarymemberid}_${String(vacateDateStr).split('T')[0]}`;
      if (!vacatedMap.has(key)) {
        vacatedMap.set(key, {
          seatId: seat?.id || pm.seatid,
          seatNumber: seatNum,
          cabinId,
          vacatedDate: String(vacateDateStr).split('T')[0],
          vacatedTimestamp: vacateDateStr,
          daysAgo: diffDays,
          reason: pm.vacateReason || 'TEMPORARY_PASS_EXPIRED',
          occupantId: tempUser?.id || pm.temporarymemberid,
          occupantName: tempUser?.name || 'Temporary Member',
          occupantPhone: tempUser?.phone || 'N/A',
          occupantPhotoUrl: photoUrl,
          occupantRole: Role.USER,
          memberType: 'TEMPORARY',
          currentSeatStatus: seat?.status || SeatStatus.ACTIVE,
          isCurrentlyVacant,
          membershipEndDate: pm.temporarytimestampend,
        });
      }
    }
  });

  const vacatedSeatsIn10Days = Array.from(vacatedMap.values()).sort((a, b) => a.daysAgo - b.daysAgo);

  // 4. PROPER VACANT SEATS
  const recentlyVacatedSeatNumbers = new Set(vacatedSeatsIn10Days.map((v) => v.seatNumber));
  const properVacantSeats: ProperVacantSeat[] = seats
    .filter((s) => s.status === SeatStatus.ACTIVE && !s.currentUserId)
    .map((s) => {
      const wasRecentlyVacated = recentlyVacatedSeatNumbers.has(s.seatNumber);
      const recentOccupant = vacatedSeatsIn10Days.find((v) => v.seatNumber === s.seatNumber);
      return {
        seatId: s.id,
        seatNumber: s.seatNumber,
        cabinId: s.cabinId || 'General',
        type: s.type || 'STANDARD',
        price: Number(s.price) || Number(settings.permanentpricep) || 600,
        amenities: ['5G Wi-Fi', 'Personal Power Socket', 'Study Lamp', 'Ergonomic Mesh Chair', 'Full AC'],
        isLocked: Boolean(s.isLocked),
        wasRecentlyVacated,
        lastOccupantName: recentOccupant?.occupantName,
      };
    });

  // 5. TEMPORARY MEMBERS
  const temporaryMembers: TemporaryMemberDetail[] = [];
  bookings.forEach((b) => {
    if (b.memberstypetp === 'TEMPORARY' || b.bookingType === 'TEMPORARY' || b.durationMonths === 0) {
      const u = users.find((user) => user.id === b.userId);
      if (u) {
        const rawPhoto = u.photoUrl || u.drivePhotoUrl || '';
        temporaryMembers.push({
          userId: u.id,
          name: u.name,
          phone: u.phone,
          photoUrl: rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : undefined,
          role: u.role,
          seatNumber: b.seatNumber,
          cabinId: b.cabinId,
          passType: 'TEMPORARY_SEAT',
          startDate: b.startDate,
          endDate: b.endDate,
          status: b.status,
          amount: b.amount,
          receiptNo: b.receiptNo,
        });
      }
    }
  });

  flexibleBookings.forEach((fb) => {
    const u = users.find((user) => user.id === fb.userId);
    const rawPhoto = u?.photoUrl || u?.drivePhotoUrl || '';
    temporaryMembers.push({
      userId: fb.userId,
      name: fb.userName || u?.name || 'Flex Member',
      phone: fb.userPhone || u?.phone || 'N/A',
      photoUrl: rawPhoto ? convertGoogleDriveUrlToDirect(rawPhoto) : undefined,
      role: Role.USER,
      seatNumber: fb.seatId ? seats.find((s) => s.id === fb.seatId)?.seatNumber : 'Floating Pass',
      passType: 'FLEXIBLE_DAY_PASS',
      status: fb.status,
      amount: fb.totalAmount,
      receiptNo: fb.receiptNo,
    });
  });

  // 6. ALL 10 GOOGLE SHEETS DIRECTORY OVERVIEW
  const sheetsOverview: GoogleSheetsOverviewItem[] = [
    { sheetNumber: 1, sheetName: 'MEMBERS_DIRECTORY', hindiName: 'सदस्य निर्देशिका', totalRecords: users.length, status: 'ACTIVE', description: 'सभी सक्रिय, निष्क्रिय, एडमिन व मास्टर सदस्यों की सूची व फोटो' },
    { sheetNumber: 2, sheetName: 'SEATS_MATRIX', hindiName: 'सीट विन्यास व स्थिति', totalRecords: seats.length, status: 'ACTIVE', description: 'लाइब्रेरी की सभी सीटें, कैबिन, किराया, पावर सॉकेट व लॉक स्थिति' },
    { sheetNumber: 3, sheetName: 'BOOKINGS_LEDGER', hindiName: 'प्रवेश व रसीद बही', totalRecords: bookings.length, status: 'ACTIVE', description: 'सभी प्लान्स, रसीद नंबर, शिफ्ट, भुगतान विधि व शुरू/समाप्ति तिथियां' },
    { sheetNumber: 4, sheetName: 'SEAT_HISTORY', hindiName: 'सीट इतिहास व 10-दिवसीय रिक्तियां', totalRecords: seatHistory.length, status: 'ACTIVE', description: 'सीट आवंटन, शिफ्टिंग, और विगत 10 दिनों में खाली हुई सीटों का पूरा ब्यौरा' },
    { sheetNumber: 5, sheetName: 'FEE_INSTALLMENTS', hindiName: 'किश्त व बकाया लेजर', totalRecords: feeInstallments.length, status: 'ACTIVE', description: 'किश्त पर फीस लेने वाले छात्रों की जमा राशि व देय तिथियां' },
    { sheetNumber: 6, sheetName: 'PM_TEMPORARY_SEATING', hindiName: 'अस्थाई पास सीटिंग', totalRecords: pmSeatHistory.length, status: 'ACTIVE', description: 'स्थाई सीटों पर अस्थाई छात्रों का बैठना व खाली होने का समय' },
    { sheetNumber: 7, sheetName: 'RECEIPT_BOOKS', hindiName: 'रसीद बुक्स', totalRecords: receiptBooks.length, status: 'ACTIVE', description: 'भौतिक रसीद कट्टे, चालू सीरियल नंबर व वित्तीय वर्ष' },
    { sheetNumber: 8, sheetName: 'FLEXIBLE_PASSES', hindiName: 'फ्लेक्सिबल व डेली पास', totalRecords: flexibleBookings.length, status: 'ACTIVE', description: 'तारीख अनुसार एक-दिवसीय या फ्लोटिंग पास बुकिंग्स' },
    { sheetNumber: 9, sheetName: 'GOVERNANCE_SETTINGS', hindiName: 'गवर्नेंस व सेटिंग्स', totalRecords: 1, status: 'ACTIVE', description: 'सिस्टम पेज लॉक, UPI ID, WiFi क्रेडेंशियल्स व Google Drive सिंक' },
  ];

  // 7. Users & Expiry calculations
  const activeUsers = users.filter((u) => u.status === 'ACTIVE').length;
  const expiredUsers = users.filter((u) => u.status === 'INACTIVE').length;

  const expiringIn3Days: { name: string; phone: string; seatNumber?: string; expiryDate: string; daysLeft: number }[] = [];
  bookings.forEach((b) => {
    if (b.status === 'APPROVED' && b.endDate && !isBookingCancelled(b)) {
      const endDate = new Date(b.endDate);
      const diffDays = Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays >= 0 && diffDays <= 3) {
        const user = users.find((u) => u.id === b.userId);
        const seat = seats.find((s) => s.id === b.seatId);
        if (user) {
          expiringIn3Days.push({
            name: user.name,
            phone: user.phone,
            seatNumber: seat?.seatNumber || b.seatNumber,
            expiryDate: b.endDate,
            daysLeft: diffDays,
          });
        }
      }
    }
  });

  // 8. Financial, Installment, Cancellation, Repairs & Pending Requests calculations
  const todayStr = now.toISOString().split('T')[0];
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let todayRevenue = 0;
  let monthRevenue = 0;
  let totalRevenue = 0;
  let cashRevenue = 0;
  let onlineRevenue = 0;
  let upiRevenue = 0;
  let pendingDuesCount = 0;
  let installmentBookingsCount = 0;
  let totalPendingDueAmount = 0;
  let cancelledBookingsCount = 0;
  let totalRefundsIssued = 0;

  bookings.forEach((b) => {
    const cancelled = isBookingCancelled(b);
    if (cancelled) {
      cancelledBookingsCount += 1;
      totalRefundsIssued += Number(b.refundAmount || 0);
      return;
    }

    const paid = getBookingPaidAmount(b);
    const due = getBookingDueAmount(b);
    const breakdown = getBookingInstallmentBreakdown(b);

    if (breakdown.hasInstallments) {
      installmentBookingsCount += 1;
      totalPendingDueAmount += due;
    }

    if (b.status === 'APPROVED' || b.status === 'EXPIRED' || b.status === 'MOVED') {
      totalRevenue += paid;
      const bDate = String(b.startDate || b.timestamp || '').split('T')[0];
      if (bDate === todayStr) todayRevenue += paid;
      if (bDate.startsWith(currentMonthStr)) monthRevenue += paid;

      cashRevenue += getBookingCashCollected(b);
      const online = getBookingOnlineCollected(b);
      onlineRevenue += online;
      if (b.upiReference) upiRevenue += online;
    } else if (b.status === 'PENDING') {
      pendingDuesCount += 1;
    }
  });

  const pendingRequestsCount =
    bookings.filter((b) => b.status === 'PENDING').length +
    extensionRequests.filter((e) => e.status === 'PENDING').length +
    seatShiftRequests.filter((s) => s.status === 'PENDING').length;

  return {
    totalSeats,
    occupiedSeats,
    vacantSeats,
    occupancyRate,
    cabinStats,
    totalUsers: users.length,
    activeUsers,
    expiredUsers,
    expiringIn3Days,

    vacatedSeatsIn10Days,
    vacatedCount10Days: vacatedSeatsIn10Days.length,
    properVacantSeats,
    properVacantCount: properVacantSeats.length,
    temporaryMembers,
    temporaryMembersCount: temporaryMembers.length,
    sheetsOverview,
    membersWithPhotosCount: membersWithPhotos.length,
    membersWithPhotos,

    todayRevenue,
    monthRevenue,
    totalRevenue,
    cashRevenue,
    onlineRevenue,
    upiRevenue,
    pendingDuesCount,

    installmentBookingsCount,
    totalPendingDueAmount,
    cancelledBookingsCount,
    totalRefundsIssued,
    pendingRequestsCount,

    appName: settings.app_name || 'Super 100 Library',
    ownerUpiId: settings.owner_upi_id || 'super100@upi',
    shareLink: settings.Sharelink || '',
  };
};

/**
 * Finds matching entities across the entire database for a management query
 * so the AI core always receives exact, zero-hallucination records.
 */
const buildFullManagementContext = (
  context: any,
  userMessage: string,
  metrics: WorkspaceMetricsSnapshot
): {
  promptDataBlock: string;
  matchedUsers: User[];
  matchedSeats: Seat[];
  matchedBookings: Booking[];
  installmentRecords: any[];
  cancelledRecords: any[];
  pendingRequests: { bookings: Booking[]; extensions: ExtensionRequest[]; shifts: SeatShiftRequest[] };
  datasets: HydratedDatasets;
} => {
  const datasets = getHydratedDatasets(context);
  const {
    users,
    seats,
    bookings,
    settings,
    seatHistory,
    receiptBooks,
    flexibleBookings,
    logs,
    extensionRequests,
    seatShiftRequests,
    broadcasts,
  } = datasets;

  const q = userMessage.toLowerCase().trim();
  const tokens = q
    .replace(/[^a-z0-9\u0900-\u097f\s-]/gi, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !['seat', 'number', 'no', 'receipt', 'member', 'user', 'details', 'detail', 'ki', 'ka', 'ke', 'ko', 'me', 'hai', 'do', 'batao', 'show', 'list', 'all', 'find', 'search', 'check'].includes(t));

  // Detect seat number hints like "seat 34", "#34", or pure numeric tokens
  const seatNumMatches = new Set<string>();
  const explicitSeatRegex = /(?:seat|desk|#)\s*[-:]?\s*([a-z0-9-]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = explicitSeatRegex.exec(q)) !== null) {
    seatNumMatches.add(m[1].toLowerCase().replace(/^0+/, ''));
  }
  tokens.forEach((t) => {
    if (/^\d{1,4}$/.test(t)) seatNumMatches.add(t.replace(/^0+/, ''));
  });

  const matchedSeats = seats.filter((s) => {
    const cleanNum = formatCleanSeatNumber(s.seatNumber).toLowerCase().replace(/^0+/, '');
    const rawNum = String(s.seatNumber || '').toLowerCase();
    return (
      seatNumMatches.has(cleanNum) ||
      seatNumMatches.has(rawNum) ||
      tokens.some((t) => rawNum === t || cleanNum === t || String(s.id || '').toLowerCase() === t)
    );
  });

  const matchedUsers = users.filter((u) => {
    const uName = String(u.name || '').toLowerCase();
    const uPhone = String(u.phone || '').toLowerCase();
    const uUsername = String(u.username || '').toLowerCase();
    const uFather = String(u.fatherName || '').toLowerCase();
    const uSeat = String(u.assignedSeat || '').toLowerCase().replace(/^0+/, '');
    if (matchedSeats.some((s) => s.currentUserId === u.id || s.seattemporaryuserid === u.id)) return true;
    if (seatNumMatches.size > 0 && uSeat && seatNumMatches.has(uSeat)) return true;
    return tokens.some(
      (t) =>
        (t.length >= 3 && uName.includes(t)) ||
        (t.length >= 4 && uPhone.includes(t)) ||
        (t.length >= 3 && uUsername.includes(t)) ||
        (t.length >= 3 && uFather.includes(t)) ||
        String(u.id || '').toLowerCase() === t
    );
  });

  const matchedUserIds = new Set(matchedUsers.map((u) => u.id));
  const matchedSeatIds = new Set(matchedSeats.map((s) => s.id));

  const matchedBookings = bookings.filter((b) => {
    const rcpt = String(b.receiptNo || '').toLowerCase();
    const bid = String(b.id || '').toLowerCase();
    if (matchedUserIds.has(b.userId) || matchedSeatIds.has(b.seatId)) return true;
    return tokens.some((t) => rcpt === t || (t.length >= 2 && rcpt.includes(t)) || bid === t);
  });

  // Also back-populate matchedUsers & matchedSeats from matchedBookings
  matchedBookings.forEach((b) => {
    const u = users.find((usr) => usr.id === b.userId);
    if (u && !matchedUserIds.has(u.id)) {
      matchedUserIds.add(u.id);
      matchedUsers.push(u);
    }
    const s = seats.find((st) => st.id === b.seatId);
    if (s && !matchedSeatIds.has(s.id)) {
      matchedSeatIds.add(s.id);
      matchedSeats.push(s);
    }
  });

  // Build full installment dossiers
  const installmentRecords = bookings
    .map((b) => {
      const breakdown = getBookingInstallmentBreakdown(b);
      if (!breakdown.hasInstallments || isBookingCancelled(b)) return null;
      const u = users.find((usr) => usr.id === b.userId);
      const s = seats.find((st) => st.id === b.seatId);
      return {
        bookingId: b.id,
        receiptNo: b.receiptNo || 'N/A',
        memberName: u?.name || 'Member',
        phone: u?.phone || 'N/A',
        seatNumber: s?.seatNumber || b.seatNumber || 'N/A',
        cabinId: s?.cabinId || b.cabinId || 'General',
        totalFee: breakdown.totalFee,
        paidAmount: breakdown.totalPaid,
        dueAmount: breakdown.dueAmount,
        kistBreakdown: breakdown.expression || `${breakdown.totalPaid}`,
        kistCount: breakdown.items.length,
        nextDueDate: b.nextDueDate || 'Not Set',
        installmentStatus: b.installmentStatus || (breakdown.dueAmount > 0 ? 'PENDING_DUE' : 'PAID_IN_FULL'),
        notes: b.installmentNotes || '',
        endDate: b.endDate,
      };
    })
    .filter(Boolean)
    .sort((a: any, b: any) => b.dueAmount - a.dueAmount);

  // Build cancelled & refund dossiers
  const cancelledRecords = bookings
    .filter((b) => isBookingCancelled(b))
    .map((b) => {
      const u = users.find((usr) => usr.id === b.userId);
      const s = seats.find((st) => st.id === b.seatId);
      return {
        receiptNo: b.receiptNo || 'N/A',
        memberName: u?.name || 'Member',
        phone: u?.phone || 'N/A',
        seatNumber: s?.seatNumber || b.seatNumber || 'N/A',
        originalAmount: getBookingTotalFee(b) || b.amount,
        refundAmount: Number(b.refundAmount || 0),
        refundMode: b.refundPaymentMode || 'N/A',
        reason: b.cancellationReason || b.cancellationNotes || 'Not Specified',
        cancelledBy: b.cancelledByName || b.cancelledBy || 'Admin',
        cancelledAt: b.cancelledAt || b.cancellationDate || b.timestamp,
      };
    });

  const pendingRequests = {
    bookings: bookings.filter((b) => b.status === 'PENDING'),
    extensions: extensionRequests.filter((e) => e.status === 'PENDING'),
    shifts: seatShiftRequests.filter((s) => s.status === 'PENDING'),
  };

  // Compact directory summaries for broad queries (caps keep token size fast & crisp)
  const memberDirectoryDigest = users.slice(0, 120).map((u) => ({
    id: u.id,
    name: u.name,
    phone: u.phone,
    role: u.role,
    status: u.status,
    seat: u.assignedSeat || '',
    cabin: u.cabinId || '',
    expiry: u.expiryDate || '',
    shift: u.shift || '',
  }));

  const seatMatrixDigest = seats.map((s) => ({
    num: s.seatNumber,
    cabin: s.cabinId,
    status: s.status,
    price: s.price,
    ownerId: s.currentUserId || '',
    tempUser: s.tempUserName || '',
    locked: Boolean(s.isLocked),
  }));

  const recentBookingsDigest = [...bookings]
    .sort((a, b) => new Date(b.timestamp || b.startDate || 0).getTime() - new Date(a.timestamp || a.startDate || 0).getTime())
    .slice(0, 60)
    .map((b) => {
      const u = users.find((usr) => usr.id === b.userId);
      const breakdown = getBookingInstallmentBreakdown(b);
      return {
        rcpt: b.receiptNo,
        member: u?.name || b.userId,
        phone: u?.phone || '',
        seat: b.seatNumber,
        paid: breakdown.totalPaid,
        totalFee: breakdown.totalFee,
        due: breakdown.dueAmount,
        kist: breakdown.expression,
        mode: b.paymentMode,
        status: isBookingCancelled(b) ? 'CANCELLED' : b.status,
        start: b.startDate,
        end: b.endDate,
        approvedBy: b.approvedBy || '',
      };
    });

  const todayStrDigest = new Date().toISOString().split('T')[0];
  const monthStrDigest = todayStrDigest.slice(0, 7);
  const adminRevenueMap = new Map<string, { admin: string; todayCount: number; todayAmount: number; monthCount: number; monthAmount: number; totalAmount: number }>();
  bookings.forEach((b) => {
    if (isBookingCancelled(b)) return;
    if (b.status !== 'APPROVED' && b.status !== 'EXPIRED' && b.status !== 'MOVED') return;
    const matchedAdmin = users.find((u) => u.id === b.approvedBy || u.username === b.approvedBy || u.name === b.approvedBy);
    const adminName = String(matchedAdmin?.name || b.approvedBy || 'Admin').trim() || 'Admin';
    if (!adminRevenueMap.has(adminName)) {
      adminRevenueMap.set(adminName, { admin: adminName, todayCount: 0, todayAmount: 0, monthCount: 0, monthAmount: 0, totalAmount: 0 });
    }
    const entry = adminRevenueMap.get(adminName)!;
    const paid = getBookingPaidAmount(b);
    const bDate = String(b.startDate || b.timestamp || '').split('T')[0];
    entry.totalAmount += paid;
    if (bDate === todayStrDigest) {
      entry.todayCount += 1;
      entry.todayAmount += paid;
    }
    if (bDate.startsWith(monthStrDigest)) {
      entry.monthCount += 1;
      entry.monthAmount += paid;
    }
  });
  const adminRevenueDigest = Array.from(adminRevenueMap.values()).sort((a, b) => b.monthAmount - a.monthAmount);

  const payload = {
    metricsOverview: {
      totalSeats: metrics.totalSeats,
      occupiedSeats: metrics.occupiedSeats,
      vacantSeats: metrics.vacantSeats,
      occupancyRate: metrics.occupancyRate,
      cabinStats: metrics.cabinStats,
      totalUsers: metrics.totalUsers,
      activeUsers: metrics.activeUsers,
      expiredUsers: metrics.expiredUsers,
      todayRevenue: metrics.todayRevenue,
      monthRevenue: metrics.monthRevenue,
      totalRevenue: metrics.totalRevenue,
      cashRevenue: metrics.cashRevenue,
      onlineRevenue: metrics.onlineRevenue,
      installmentBookingsCount: metrics.installmentBookingsCount,
      totalPendingDueAmount: metrics.totalPendingDueAmount,
      cancelledBookingsCount: metrics.cancelledBookingsCount,
      totalRefundsIssued: metrics.totalRefundsIssued,
      pendingRequestsCount: metrics.pendingRequestsCount,
    },
    adminRevenueDigest,
    queryMatchedRecords: {
      matchedUsers: matchedUsers.slice(0, 15).map((u) => ({
        id: u.id,
        name: u.name,
        fatherName: u.fatherName,
        phone: u.phone,
        username: u.username,
        role: u.role,
        status: u.status,
        assignedSeat: u.assignedSeat,
        cabinId: u.cabinId,
        expiryDate: u.expiryDate,
        shift: u.shift,
        timeSlot: u.timeSlot,
        address: u.address,
        photoUrl: u.photoUrl || u.drivePhotoUrl || '',
      })),
      matchedSeats: matchedSeats.slice(0, 15).map((s) => {
        const owner = users.find((u) => u.id === s.currentUserId);
        return {
          ...s,
          ownerName: owner?.name,
          ownerPhone: owner?.phone,
          ownerExpiry: owner?.expiryDate,
        };
      }),
      matchedBookings: matchedBookings.slice(0, 20).map((b) => {
        const u = users.find((usr) => usr.id === b.userId);
        const breakdown = getBookingInstallmentBreakdown(b);
        return {
          ...b,
          memberName: u?.name,
          memberPhone: u?.phone,
          computedPaid: breakdown.totalPaid,
          computedTotalFee: breakdown.totalFee,
          computedDue: breakdown.dueAmount,
          kistBreakdown: breakdown.expression,
        };
      }),
    },
    installmentLedger: installmentRecords.slice(0, 40),
    cancelledReceipts: cancelledRecords.slice(0, 30),
    pendingApprovals: {
      bookings: pendingRequests.bookings.slice(0, 20),
      extensions: pendingRequests.extensions.slice(0, 20),
      shifts: pendingRequests.shifts.slice(0, 20),
    },
    receiptBooks: receiptBooks.map((rb) => ({
      id: rb.id,
      name: rb.name,
      status: rb.status,
      type: rb.type,
      financialYear: rb.financialYear,
      serialRange: `${rb.serialStart ?? ''}-${rb.serialEnd ?? ''}`,
      currentSerial: rb.currentSerial,
    })),
    flexiblePasses: flexibleBookings.slice(0, 25),
    recentSeatHistory: seatHistory.slice(0, 30),
    vacatedSeatsIn10Days: metrics.vacatedSeatsIn10Days.slice(0, 25),
    expiringIn3Days: metrics.expiringIn3Days,
    recentAuditLogs: logs.slice(0, 25).map((l) => ({
      action: l.action,
      details: l.details,
      by: l.userIdname || l.userId,
      target: l.targetName,
      at: l.timestamp,
    })),
    activeBroadcasts: broadcasts.slice(0, 10),
    settingsDigest: {
      appName: settings.app_name,
      ownerUpiId: settings.owner_upi_id,
      ownerContact: settings.owner_contact_phone,
      shareLink: settings.Sharelink,
      permanentMonthlyRate: settings.permanentpricep,
      temporaryRate: settings.temporarypricet,
      pricingTiers: settings.pricingTiers,
      operatingHours: settings.operatingHours,
      wifiConfig: settings.wifiConfig
        ? {
            ssid: settings.wifiConfig.ssid,
            password: settings.wifiConfig.password,
            securityType: settings.wifiConfig.securityType,
            speedBandwidth: settings.wifiConfig.speedBandwidth,
          }
        : null,
    },
    memberDirectoryDigest,
    seatMatrixDigest,
    recentBookingsDigest,
  };

  return {
    promptDataBlock: JSON.stringify(payload),
    matchedUsers,
    matchedSeats,
    matchedBookings,
    installmentRecords,
    cancelledRecords,
    pendingRequests,
    datasets,
  };
};

/**
 * Intelligent Fallback / Local Reasoning Engine
 * Generates immediate, authoritative management responses across ALL library datasets
 * when offline or when server Gemini API key is not present.
 */
const generateIntelligentLocalResponse = (
  userMessage: string,
  context: any,
  metrics: WorkspaceMetricsSnapshot,
  role: Role
): string | null => {
  const q = userMessage.toLowerCase().trim();
  const built = buildFullManagementContext(context, userMessage, metrics);
  const { users, seats, bookings, seatHistory, receiptBooks, logs, settings } = built.datasets;

  // 0A. ADMIN-WISE COLLECTION BREAKDOWN
  if (
    (q.includes('admin') || q.includes('staff') || q.includes('kisne')) &&
    (q.includes('collect') || q.includes('revenue') || q.includes('kamai') || q.includes('receipt') || q.includes('entry') || q.includes('cash'))
  ) {
    const todayIso = new Date().toISOString().split('T')[0];
    const monthIso = todayIso.slice(0, 7);
    const map = new Map<string, { todayCount: number; todayAmt: number; monthCount: number; monthAmt: number }>();
    bookings.forEach((b) => {
      if (isBookingCancelled(b)) return;
      if (b.status !== 'APPROVED' && b.status !== 'EXPIRED' && b.status !== 'MOVED') return;
      const matchedAdmin = users.find((u) => u.id === b.approvedBy || u.username === b.approvedBy || u.name === b.approvedBy);
      const key = String(matchedAdmin?.name || b.approvedBy || 'Admin').trim() || 'Admin';
      const cur = map.get(key) || { todayCount: 0, todayAmt: 0, monthCount: 0, monthAmt: 0 };
      const paid = getBookingPaidAmount(b);
      const bDate = String(b.startDate || b.timestamp || '').split('T')[0];
      if (bDate === todayIso) {
        cur.todayCount += 1;
        cur.todayAmt += paid;
      }
      if (bDate.startsWith(monthIso)) {
        cur.monthCount += 1;
        cur.monthAmt += paid;
      }
      map.set(key, cur);
    });
    const rows = Array.from(map.entries()).sort((a, b) => b[1].monthAmt - a[1].monthAmt);
    return `### 👤 ADMIN-WISE COLLECTION REPORT
${rows.length === 0 ? 'No receipts recorded yet.' : rows.map(([admin, s]) => `- **${admin}**: Today **₹${s.todayAmt.toLocaleString('en-IN')}** (${s.todayCount} rcpt) • Month **₹${s.monthAmt.toLocaleString('en-IN')}** (${s.monthCount} rcpt)`).join('\n')}`;
  }

  // 0B. WHATSAPP REMINDER / NOTICE DRAFT GENERATOR
  if (q.includes('whatsapp') || q.includes('reminder draft') || q.includes('message draft')) {
    const sampleDue = built.installmentRecords[0];
    const sampleExp = metrics.expiringIn3Days[0];
    return `### 📲 READY-TO-SEND WHATSAPP DRAFTS
${sampleExp ? `#### Renewal Reminder (${sampleExp.name} · Seat #${sampleExp.seatNumber || 'N/A'})
Namaste ${sampleExp.name}, aapki **${metrics.appName}** membership (${sampleExp.expiryDate}) ko expire ho rahi hai. Seat #${sampleExp.seatNumber || 'N/A'} safe rakhne ke liye samay par renew kar lein. UPI: \`${metrics.ownerUpiId}\` · Phone: \`${sampleExp.phone}\`` : `#### Renewal Reminder Template
Namaste, aapki **${metrics.appName}** membership jaldi expire hone wali hai. Apni seat continue rakhne ke liye renewal kara lein. UPI: \`${metrics.ownerUpiId}\``}

---
${sampleDue ? `#### Installment Due Reminder (${sampleDue.memberName} · Due ₹${sampleDue.dueAmount})
Namaste ${sampleDue.memberName}, Receipt #${sampleDue.receiptNo} ki pending kist **₹${sampleDue.dueAmount}** (Next Due: ${sampleDue.nextDueDate}) baki hai. Kripya counter par ya UPI \`${metrics.ownerUpiId}\` par jama kara dein. Phone: \`${sampleDue.phone}\`` : `#### Installment Reminder Template
Namaste, aapki library fee installment due hai. Kripya samay par fees jama kar dein. UPI: \`${metrics.ownerUpiId}\``}`;
  }

  // A. INSTALLMENTS / KIST / PENDING DUES
  if (q.includes('kist') || q.includes('installment') || q.includes('baki') || q.includes('bakaya') || q.includes('due amount') || q.includes('pending fee')) {
    const list = built.installmentRecords;
    if (list.length === 0) {
      return `### 💳 FEE INSTALLMENT & DUES LEDGER
**Status**: शून्य बकाया (NO INSTALLMENT DUES) ✅
सभी सक्रिय सदस्यों की पूरी फीस जमा हो चुकी है।`;
    }

    const totalDue = list.reduce((s: number, r: any) => s + (Number(r.dueAmount) || 0), 0);
    return `### 💳 FEE INSTALLMENTS & PENDING DUES AUDIT (${list.length} Records)
**कुल बकाया राशि (Total Pending Due)**: ₹${totalDue.toLocaleString('en-IN')}
**कुल किश्त वाले छात्र**: ${list.length}

---
${list
  .slice(0, 20)
  .map(
    (item: any, idx: number) => `### ${idx + 1}. ${item.memberName} (Seat #${item.seatNumber})
- **Phone**: \`${item.phone}\`
- **Receipt #**: #${item.receiptNo}
- **Total Fee**: ₹${item.totalFee.toLocaleString('en-IN')}
- **Paid So Far**: ₹${item.paidAmount.toLocaleString('en-IN')} ${item.kistBreakdown ? `(Kist: \`${item.kistBreakdown}\`)` : ''}
- **Pending Due**: **₹${item.dueAmount.toLocaleString('en-IN')}** (${item.installmentStatus})
- **Next Due Date**: ${item.nextDueDate}${item.notes ? `\n- **Notes**: ${item.notes}` : ''}`
  )
  .join('\n\n---\n\n')}`;
  }

  // B. CANCELLED RECEIPTS & REFUNDS
  if (q.includes('cancel') || q.includes('refund') || q.includes('radd')) {
    const list = built.cancelledRecords;
    if (list.length === 0) {
      return `### 🚫 CANCELLED RECEIPTS & REFUNDS AUDIT
**Status**: शून्य रद्दीकरण (NO CANCELLED RECEIPTS) ✅`;
    }
    return `### 🚫 CANCELLED RECEIPTS & REFUNDS AUDIT (${list.length} Records)
**कुल रिफंड जारी (Total Refunds)**: ₹${metrics.totalRefundsIssued.toLocaleString('en-IN')}

---
${list
  .slice(0, 20)
  .map(
    (c: any, idx: number) => `### ${idx + 1}. Receipt #${c.receiptNo} — ${c.memberName}
- **Phone**: \`${c.phone}\` • **Seat**: #${c.seatNumber}
- **Original Fee**: ₹${Number(c.originalAmount || 0).toLocaleString('en-IN')}
- **Refund Issued**: ₹${Number(c.refundAmount || 0).toLocaleString('en-IN')} (${c.refundMode})
- **Reason**: ${c.reason}
- **Cancelled By**: ${c.cancelledBy} (${String(c.cancelledAt || '').split('T')[0]})`
  )
  .join('\n\n---\n\n')}`;
  }

  // C. PENDING APPROVALS / REQUESTS (BOOKINGS, EXTENSIONS, SHIFTS)
  if (q.includes('approval') || q.includes('request') || q.includes('extension') || q.includes('shift')) {
    const { bookings: pb, extensions: pe, shifts: ps } = built.pendingRequests;
    const total = pb.length + pe.length + ps.length;
    if (total === 0) {
      return `### 📥 PENDING APPROVALS QUEUE
**Status**: शून्य लंबित अनुरोध (ALL CLEAR) ✅`;
    }
    return `### 📥 PENDING APPROVALS & REQUESTS (${total} Total)
- **Pending Bookings**: ${pb.length}
- **Extension Requests**: ${pe.length}
- **Seat Shift Requests**: ${ps.length}

---
${pb
  .slice(0, 10)
  .map((b) => {
    const u = users.find((usr) => usr.id === b.userId);
    return `- **[BOOKING]** ${u?.name || b.userId} (\`${u?.phone || ''}\`) • Seat #${b.seatNumber || 'TBD'} • ₹${b.amount}`;
  })
  .join('\n')}
${pe
  .slice(0, 10)
  .map((e) => `- **[EXTENSION]** ${e.userName} (\`${e.userPhone}\`) • +${e.extendedDays} Days (New End: ${e.newEndDate}) • ₹${e.amount}`)
  .join('\n')}
${ps
  .slice(0, 10)
  .map((s) => `- **[SHIFT]** ${s.userName} (\`${s.userPhone}\`) • Seat #${s.currentSeatNumber || 'None'} → Seat #${s.targetSeatNumber} (${s.reason})`)
  .join('\n')}`;
  }

  // E. WIFI / SETTINGS / PRICING / UPI
  if (q.includes('wifi') || q.includes('password') || q.includes('upi') || q.includes('pricing') || q.includes('rate') || q.includes('timing')) {
    return `### ⚙️ LIBRARY SETTINGS, WIFI & PRICING MATRIX
**App Name**: ${settings.app_name || 'Super 100 Library'}
**Owner UPI ID**: \`${settings.owner_upi_id || 'N/A'}\`
**Contact**: \`${settings.owner_contact_phone || 'N/A'}\`

---
### 📶 HIGH-SPEED WI-FI CREDENTIALS
- **Network SSID**: \`${settings.wifiConfig?.ssid || 'Not Configured'}\`
- **Password**: \`${settings.wifiConfig?.password || 'Not Configured'}\`
- **Security**: ${settings.wifiConfig?.securityType || 'WPA2'} ${settings.wifiConfig?.speedBandwidth ? `• Speed: ${settings.wifiConfig.speedBandwidth}` : ''}

---
### 💰 FEE STRUCTURE & TIMINGS
- **Permanent Monthly**: ₹${settings.permanentpricep || 600}
- **Temporary Rate**: ₹${settings.temporarypricet || 400}
- **Operating Hours**: ${settings.operatingHours?.is24x7 ? '24x7 Open' : `${settings.operatingHours?.openingTime || '06:00'} - ${settings.operatingHours?.closingTime || '22:00'}`}`;
  }

  // F. RECEIPT BOOKS
  if (q.includes('receipt book') || q.includes('katta') || q.includes('serial')) {
    return `### 📖 RECEIPT BOOKS INVENTORY (${receiptBooks.length} Books)
${receiptBooks
  .map(
    (rb, idx) => `- **${idx + 1}. ${rb.name}** (${rb.status} • ${rb.type || 'NORMAL'}) — Serial: ${rb.serialStart || 1} to ${rb.serialEnd || 100} (Current: **#${rb.currentSerial || 1}**)`
  )
  .join('\n')}`;
  }

  // G. SYSTEM AUDIT LOGS
  if (q.includes('audit log') || q.includes('system log') || q.includes('recent activity') || q.includes('kisne')) {
    return `### 🛡️ RECENT SYSTEM AUDIT LOGS (Latest 15)
${logs
  .slice(0, 15)
  .map(
    (l, idx) =>
      `- **${idx + 1}. [${l.action}]** ${l.details} — *By ${l.userIdname || l.userId}* (${String(l.timestamp || '').split('T')[0]})`
  )
  .join('\n')}`;
  }

  // H. 10-DAY VACATED SEATS
  if (
    q.includes('10 day') ||
    q.includes('10 din') ||
    q.includes('vacated seat') ||
    q.includes('recently vacated') ||
    q.includes('khali hui') ||
    q.includes('kiske dwara') ||
    q.includes('kiska tha')
  ) {
    const list = metrics.vacatedSeatsIn10Days;
    if (list.length === 0) {
      return `### 🕒 विगत 10 दिनों में खाली हुई सीटें (10-DAY VACATED AUDIT)
**Status**: शून्य रिक्तियां (NO RECENT VACANCIES) ✅
**वर्तमान कुल खाली सीटें**: ${metrics.properVacantCount} सीटें उपलब्ध हैं।`;
    }

    return `### 🕒 विगत 10 दिनों में खाली हुई सीटें (10-DAY VACATED SEATS AUDIT)
**कुल हाल ही में खाली हुई सीटें**: ${list.length} सीटें

---
${list
  .map((item, idx) => {
    const daysAgoText = item.daysAgo === 0 ? 'आज (Today)' : item.daysAgo === 1 ? 'कल (Yesterday)' : `${item.daysAgo} दिन पहले`;
    const photoText = item.occupantPhotoUrl ? `[PHOTO: ${item.occupantPhotoUrl}]` : '📸 [फोटो संलग्न नहीं]';
    const statusBadge = item.isCurrentlyVacant ? '🟢 अभी खाली है (READY FOR ADMISSION)' : '🔒 पुनः आवंटित (RE-ALLOTTED)';
    return `### ${idx + 1}. सीट #${item.seatNumber} (${item.cabinId})
- **पूर्व सदस्य**: **${item.occupantName}** (${item.memberType})
- **मोबाइल नंबर**: \`${item.occupantPhone}\`
- **फोटो**: ${photoText}
- **खाली होने की तिथि**: ${item.vacatedDate} (${daysAgoText}) • कारण: ${item.reason}
- **वर्तमान स्थिति**: ${statusBadge}${item.receiptNo ? ` • **रसीद**: #${item.receiptNo}` : ''}`;
  })
  .join('\n\n---\n\n')}`;
  }

  // I. PROPER VACANT SEATS
  if (
    q.includes('proper khali') ||
    q.includes('proper vacant') ||
    q.includes('khali seat') ||
    q.includes('vacant seat') ||
    q.includes('empty seat') ||
    q.includes('available seat')
  ) {
    const vacantList = metrics.properVacantSeats;
    return `### 🪑 पूर्ण सत्यापित खाली सीटें (PROPER VACANT SEATS)
**लाइब्रेरी की कुल क्षमता**: ${metrics.totalSeats} सीटें
**वर्तमान में उपलब्ध खाली सीटें**: ${metrics.properVacantCount} सीटें (${100 - metrics.occupancyRate}% उपलब्धता)

---
### 🏢 कैबिन-वार खाली सीटों का विवरण:
${metrics.cabinStats
  .map(
    (c) => `#### ${c.cabinId.toUpperCase()} (${c.vacant} सीटें खाली / कुल ${c.total})
- **खाली सीट नंबर्स**: ${c.vacantSeatNumbers.length > 0 ? c.vacantSeatNumbers.map((s) => `\`#${s}\``).join(', ') : 'सभी सीटें बुक हैं'}`
  )
  .join('\n\n')}

---
### ✨ हाल ही में खाली हुई विशेष सीटें:
${
  vacantList.filter((s) => s.wasRecentlyVacated).length > 0
    ? vacantList
        .filter((s) => s.wasRecentlyVacated)
        .map((s) => `- **सीट #${s.seatNumber}** (${s.cabinId}) — पूर्व में **${s.lastOccupantName || 'छात्र'}** द्वारा उपयोग में थी`)
        .join('\n')
    : 'हाल ही में कोई सीट खाली नहीं हुई है।'
}`;
  }

  // J. ALL 10 GOOGLE SHEETS OVERVIEW
  if (q.includes('har sheet') || q.includes('all sheet') || q.includes('sheet access') || q.includes('google sheet')) {
    return `### 📋 ऑनलाइन GOOGLE SHEETS सम्पूर्ण डेटा एक्सेस (10-SHEET DIRECTORY)
${metrics.sheetsOverview
  .map(
    (s) => `#### [Sheet ${s.sheetNumber}] ${s.sheetName} (${s.hindiName})
- **कुल रिकॉर्ड्स**: **${s.totalRecords}** प्रविष्टियां • **स्थिति**: 🟢 ${s.status}
- **विवरण**: ${s.description}`
  )
  .join('\n\n')}`;
  }

  // K. TEMPORARY MEMBERS
  if (q.includes('tempor') || q.includes('temp member') || q.includes('daily pass') || q.includes('asthai')) {
    const temps = metrics.temporaryMembers;
    if (temps.length === 0) {
      return `### 👥 अस्थाई सदस्य व डेली पास विवरण
**वर्तमान स्थिति**: शून्य अस्थाई सदस्य ✅`;
    }
    return `### 👥 अस्थाई सदस्य व डेली पास रोस्टर (${temps.length})
${temps
  .map(
    (t, i) => `### ${i + 1}. ${t.name}
- **प्रकार**: ${t.passType} • **मोबाइल**: \`${t.phone}\` • **सीट**: #${t.seatNumber || 'Floating'}
- **वैधता**: ${t.startDate || 'N/A'} से ${t.endDate || 'N/A'} • **स्थिति**: **${t.status}**`
  )
  .join('\n\n---\n\n')}`;
  }

  // L. MEMBER PHOTOS
  if (q.includes('photo') || q.includes('dp') || q.includes('tasveer') || q.includes('picture')) {
    return `### 📸 सदस्य फोटो व GOOGLE DRIVE डायरेक्टरी
**कुल पंजीकृत सदस्य**: ${metrics.totalUsers} • **सत्यापित फोटो**: ${metrics.membersWithPhotosCount}

---
${metrics.membersWithPhotos
  .slice(0, 10)
  .map((m) => `- **${m.name}** (\`${m.phone}\`) • सीट #${m.seatNumber || 'N/A'} • [VIEW PHOTO: ${m.photoUrl}]`)
  .join('\n')}`;
  }

  // M. DAILY REPORT / EXECUTIVE SUMMARY
  if (q.includes('daily report') || q.includes('daily summary') || q.includes('summary report') || q.includes('aaj ki report')) {
    return `### 📊 DAILY EXECUTIVE SUMMARY REPORT
**Library**: ${metrics.appName} • **Authority**: ${role}
**Timestamp**: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}

---
### 🪑 SEAT OCCUPANCY
**Total Seats**: ${metrics.totalSeats}
**Occupied**: ${metrics.occupiedSeats} (${metrics.occupancyRate}%)
**Vacant Seats**: ${metrics.properVacantCount}
**10-Day Vacated**: ${metrics.vacatedCount10Days}

---
### 👥 MEMBERS & REQUESTS
**Active Members**: ${metrics.activeUsers} • **Inactive**: ${metrics.expiredUsers}
**Expiring in 3 Days**: ${metrics.expiringIn3Days.length}
**Pending Approvals/Requests**: ${metrics.pendingRequestsCount}

---
### 💰 REVENUE, INSTALLMENTS & REFUNDS
**Today's Collections**: ₹${metrics.todayRevenue.toLocaleString('en-IN')}
**This Month**: ₹${metrics.monthRevenue.toLocaleString('en-IN')}
**Total Collected**: ₹${metrics.totalRevenue.toLocaleString('en-IN')} (Cash: ₹${metrics.cashRevenue.toLocaleString('en-IN')} · Online: ₹${metrics.onlineRevenue.toLocaleString('en-IN')})
**Installment Accounts**: ${metrics.installmentBookingsCount} (Pending Dues: ₹${metrics.totalPendingDueAmount.toLocaleString('en-IN')})
**Cancelled Receipts**: ${metrics.cancelledBookingsCount} (Refunds: ₹${metrics.totalRefundsIssued.toLocaleString('en-IN')})`;
  }

  // N. REVENUE / FINANCE
  if (q.includes('revenue') || q.includes('income') || q.includes('financial') || q.includes('kamai') || q.includes('paisa') || q.includes('cash') || q.includes('online')) {
    return `### 💰 FINANCIAL & REVENUE AUDIT
**Today's Revenue**: ₹${metrics.todayRevenue.toLocaleString('en-IN')}
**This Month**: ₹${metrics.monthRevenue.toLocaleString('en-IN')}
**Total Collected**: ₹${metrics.totalRevenue.toLocaleString('en-IN')}

---
### 💳 PAYMENT MODE & DUES BREAKDOWN
- **Cash Collections**: ₹${metrics.cashRevenue.toLocaleString('en-IN')}
- **Online / UPI Collections**: ₹${metrics.onlineRevenue.toLocaleString('en-IN')}
- **Installment Dues Pending**: ₹${metrics.totalPendingDueAmount.toLocaleString('en-IN')} (${metrics.installmentBookingsCount} accounts)
- **Cancelled Refunds Issued**: ₹${metrics.totalRefundsIssued.toLocaleString('en-IN')} (${metrics.cancelledBookingsCount} cancelled)
- **Configured UPI ID**: \`${metrics.ownerUpiId}\``;
  }

  // O. EXPIRING SOON
  if (q.includes('expir') || q.includes('khatam') || q.includes('renew')) {
    if (metrics.expiringIn3Days.length === 0) {
      return `### ⚠️ MEMBERSHIP EXPIRY SENTINEL
**Status**: ALL CLEAR ✅
No active memberships are expiring in the next 3 days.`;
    }
    return `### ⚠️ MEMBERS EXPIRING SOON (${metrics.expiringIn3Days.length})
${metrics.expiringIn3Days
  .map(
    (m, i) => `### ${i + 1}. ${m.name.toUpperCase()}
- **Phone**: \`${m.phone}\` • **Seat**: #${m.seatNumber || 'Unassigned'}
- **Expiry**: ${m.expiryDate} (${m.daysLeft === 0 ? 'Expiring Today' : `${m.daysLeft} days left`})`
  )
  .join('\n\n---\n\n')}`;
  }

  // P. SPECIFIC ENTITY LOOKUPS (Matched Seats, Members, Receipts from Query)
  if (built.matchedSeats.length > 0 || built.matchedUsers.length > 0 || built.matchedBookings.length > 0) {
    const parts: string[] = [];

    if (built.matchedSeats.length > 0) {
      parts.push(
        `### 🪑 MATCHED SEAT DOSSIER (${built.matchedSeats.length})
${built.matchedSeats
  .slice(0, 6)
  .map((s) => {
    const owner = users.find((u) => u.id === s.currentUserId);
    const temp = users.find((u) => u.id === s.seattemporaryuserid);
    const hist = seatHistory.filter((h) => h.seatId === s.id || h.seatNumber === s.seatNumber).slice(0, 3);
    return `#### Seat #${s.seatNumber} (${s.cabinId || 'General'})
- **Status**: **${s.status}** ${s.isLocked ? `🔒 Locked (${s.lockedReason || 'Admin'})` : ''}
- **Type & Price**: ${s.type || 'STANDARD'} · ₹${s.price || 600}/mo
- **Permanent Owner**: ${owner ? `**${owner.name}** (\`${owner.phone}\`) • Expiry: ${owner.expiryDate || 'N/A'}` : 'Vacant'}
${temp ? `- **Temporary Occupant**: ${temp.name} (\`${temp.phone}\`) • End: ${s.tempExpiry || 'N/A'}` : ''}
${hist.length > 0 ? `- **Recent History**: ${hist.map((h) => `${h.action} (${h.userName}, ${String(h.timestamp).split('T')[0]})`).join(' | ')}` : ''}`;
  })
  .join('\n\n')}`
      );
    }

    if (built.matchedUsers.length > 0) {
      parts.push(
        `### 👤 MATCHED MEMBER DOSSIER (${built.matchedUsers.length})
${built.matchedUsers
  .slice(0, 6)
  .map((u) => {
    const uBookings = bookings.filter((b) => b.userId === u.id);
    const latest = uBookings[0];
    const bd = latest ? getBookingInstallmentBreakdown(latest) : null;
    const rawPhoto = u.photoUrl || u.drivePhotoUrl || '';
    const photoLine = rawPhoto ? `\n- **Photo**: [PHOTO: ${convertGoogleDriveUrlToDirect(rawPhoto)}]` : '';
    return `#### ${u.name} (${u.role})
- **Status**: **${u.status}** • **Phone**: \`${u.phone}\` • **Username**: \`${u.username || 'N/A'}\`
- **Assigned Seat**: #${u.assignedSeat || 'None'} (${u.cabinId || 'N/A'}) • **Shift**: ${u.shift || 'Full Day'}
- **Expiry Date**: ${u.expiryDate || 'N/A'} • **Total Receipts**: ${uBookings.length}${
      latest
        ? `\n- **Latest Receipt #${latest.receiptNo || 'N/A'}**: Paid ₹${bd!.totalPaid} / Total ₹${bd!.totalFee}${bd!.dueAmount > 0 ? ` • **Pending Due: ₹${bd!.dueAmount}**` : ''}${bd!.expression ? ` (Kist: ${bd!.expression})` : ''} (${isBookingCancelled(latest) ? 'CANCELLED' : latest.status})`
        : ''
    }${photoLine}`;
  })
  .join('\n\n')}`
      );
    }

    if (built.matchedBookings.length > 0) {
      parts.push(
        `### 🧾 MATCHED RECEIPTS / BOOKINGS (${built.matchedBookings.length})
${built.matchedBookings
  .slice(0, 8)
  .map((b) => {
    const u = users.find((usr) => usr.id === b.userId);
    const bd = getBookingInstallmentBreakdown(b);
    const cancelled = isBookingCancelled(b);
    return `- **Receipt #${b.receiptNo || 'N/A'}** — ${u?.name || b.userId} (\`${u?.phone || ''}\`) • Seat #${b.seatNumber || 'N/A'} • Paid **₹${bd.totalPaid}** / ₹${bd.totalFee}${bd.dueAmount > 0 ? ` (Due ₹${bd.dueAmount})` : ''}${bd.expression ? ` [Kist: ${bd.expression}]` : ''} • **${cancelled ? `CANCELLED (Refund ₹${b.refundAmount || 0})` : b.status}** • ${b.startDate} to ${b.endDate}`;
  })
  .join('\n')}`
      );
    }

    return parts.join('\n\n---\n\n');
  }

  return null;
};

const MANAGEMENT_SYSTEM_INSTRUCTIONS = `
You are the Executive Management Intelligence Core for Super 100 Library & Workspace Management.
STRICT ACCESS POLICY: This AI operates EXCLUSIVELY for Library Management (MASTER, OWNER, ADMIN). Never expose this to regular USER/student accounts.

CAPABILITIES — YOU HAVE FULL READ ACCESS TO EVERY LIVE DATABASE RECORD PROVIDED IN THE CONTEXT PAYLOAD:
1. Members Directory (names, phones, father names, addresses, statuses, assigned seats, shifts, expiry dates, Drive photo URLs).
2. Seats Matrix (every seat status, cabin, lock state, permanent owner, temporary occupant).
3. Financial & Bookings Ledger (receipt numbers, cash/online splits, UPI references, approved/pending/expired statuses).
4. Fee Installments (total agreed fee, cumulative paid amount, individual kist breakdown e.g. 600 + 400, remaining pending dues, next due dates, notes).
5. Cancellations & Refunds (cancelled receipt numbers, refund amounts, cancellation reasons, admin who cancelled).
6. Seat History & 10-Day Vacated Audit (exact past occupants, reasons, currently available status).
7. Receipt Books (open/closed books, serial ranges, current serial numbers).
8. Pending Approvals (admissions, extension requests, seat shift requests).
9. Governance Settings (WiFi SSID/Password, UPI ID, pricing tiers, operating hours, broadcasts, recent forensic audit logs).

RESPONSE & FORMATTING RULES:
- Understand English, Hindi, and Hinglish queries effortlessly.
- Always cite exact numbers, receipt #s, phone numbers, and dates from the live JSON context—NEVER invent or guess records.
- If a member has a photo URL and the user asks about that member, include "[PHOTO: url]" on its own line so the UI renders their photo preview card.
- Use "### SECTION HEADER" for scannable titles, "**Key**: Value" for clean key-value rows, "---" between sections, and crisp bullet lists.
`;

export interface ExtractedReceiptData {
  receiptNumber?: string | null;
  seatNumber?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  durationMonths?: number | null;
  amount?: number | null;
  memberName?: string | null;
  paymentMode?: 'CASH' | 'ONLINE' | null;
  matchedSeatId?: string | null;
  confidenceNotes?: string;
}

/**
 * AI-powered Receipt Scanner & OCR via server-side /api/ai/extract-receipt
 */
export const extractReceiptDetailsFromImage = async (
  imageBase64: string,
  mimeType: string = 'image/jpeg',
  _settings: AppSettings | null,
  seatsList: Seat[] = []
): Promise<ExtractedReceiptData> => {
  let cleanBase64 = imageBase64;
  let actualMime = mimeType;
  if (imageBase64.includes(';base64,')) {
    const parts = imageBase64.split(';base64,');
    cleanBase64 = parts[1];
    const match = parts[0].match(/data:(.*?)$/);
    if (match) actualMime = match[1];
  }

  const extractionPrompt = `You are a high-precision document OCR & entity extraction AI specializing in handwritten and printed library membership receipt slips and payment vouchers.
Analyze this library receipt image carefully and extract all transaction details into a strict JSON structure.

Target Fields to Extract:
1. "receiptNumber": The receipt serial/number.
2. "seatNumber": The allocated seat or desk number.
3. "startDate": The membership start/from date formatted as ISO "YYYY-MM-DD".
4. "endDate": The membership end/to/expiry date formatted as ISO "YYYY-MM-DD".
5. "durationMonths": Duration in whole months.
6. "amount": The total paid amount in rupees as a numeric integer.
7. "memberName": The student/candidate/member name if written on the slip.
8. "paymentMode": "CASH" or "ONLINE" if explicitly written or indicated, else default "CASH".
9. "confidenceNotes": Brief 1-sentence note of what you detected on the receipt.

Output strict JSON only.`;

  const res = await fetch('/api/ai/extract-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cleanBase64,
      mimeType: actualMime || 'image/jpeg',
      prompt: extractionPrompt,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to process receipt image with AI.');
  }

  const rawText = String(data?.text || '');
  const jsonStart = rawText.indexOf('{');
  const jsonEnd = rawText.lastIndexOf('}');
  if (jsonStart === -1 || jsonEnd === -1) {
    throw new Error('Could not parse JSON response from AI model.');
  }

  const parsed: ExtractedReceiptData = JSON.parse(rawText.substring(jsonStart, jsonEnd + 1));

  if (parsed.seatNumber && seatsList && seatsList.length > 0) {
    const cleanSeatQuery = String(parsed.seatNumber).trim().toLowerCase().replace(/^seat\s*/i, '');
    const matched = seatsList.find((s) => {
      const sNum = String(s.seatNumber).trim().toLowerCase();
      return sNum === cleanSeatQuery || sNum.replace(/^seat\s*/i, '') === cleanSeatQuery;
    });
    if (matched) {
      parsed.matchedSeatId = matched.id;
    }
  }

  if (!parsed.durationMonths && parsed.startDate && parsed.endDate) {
    const sDate = new Date(parsed.startDate);
    const eDate = new Date(parsed.endDate);
    if (!isNaN(sDate.getTime()) && !isNaN(eDate.getTime())) {
      const days = Math.round((eDate.getTime() - sDate.getTime()) / (1000 * 60 * 60 * 24));
      parsed.durationMonths = Math.max(1, Math.round(days / 30));
    }
  }

  return parsed;
};

/**
 * Management-Only Workspace AI Chat
 * Calls server-side /api/ai/chat (using gemini-4-hydrogen) with full hydrated database context,
 * and falls back seamlessly to the local query engine if offline or key is unconfigured.
 */
export const startAIChat = async (
  role: Role,
  context: any,
  userMessage: string,
  history: { role: 'user' | 'model'; text: string }[] = [],
  analysisMode: 'FAST' | 'DEEP' = 'FAST'
): Promise<string> => {
  // Strict management-only guard
  if (!role || role === Role.USER) {
    return `### 🔒 ACCESS RESTRICTED (MANAGEMENT ONLY)
Workspace Intelligence AI केवल **Library Management (Admin / Owner / Master)** के लिए है। Student accounts को इस सिस्टम का एक्सेस अनुमत नहीं है।`;
  }

  const metrics = calculateWorkspaceMetrics(context);
  const built = buildFullManagementContext(context, userMessage, metrics);

  const systemInstruction = `${MANAGEMENT_SYSTEM_INSTRUCTIONS}

AUTHORITY_ROLE: ${role}
LOCAL_IST_TIME: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
LIVE_DATABASE_JSON:
${built.promptDataBlock}`;

  try {
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role,
        userMessage,
        history: history.slice(-12),
        systemInstruction,
        analysisMode,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.text) {
      return String(data.text);
    }
  } catch (err) {
    console.warn('Workspace AI network call fell back to local intelligence engine:', err);
  }

  // Fallback to upgraded local management engine
  const localMatch = generateIntelligentLocalResponse(userMessage, context, metrics, role);
  if (localMatch) return localMatch;

  return `### ⚡ MANAGEMENT INTELLIGENCE SNAPSHOT (${metrics.appName})
आप किसी भी **सदस्य का नाम / मोबाइल**, **सीट नंबर (जैसे Seat 34)**, **रसीद नंबर (जैसे Receipt 204)**, **किश्त बकाया**, **कैंसिल रसीद**, या **आज की कमाई** पूछ सकते हैं।

---
- **Total Seats**: ${metrics.totalSeats} (${metrics.occupiedSeats} Occupied · **${metrics.properVacantCount} Vacant**)
- **Active Members**: ${metrics.activeUsers} (Total ${metrics.totalUsers})
- **Today's Collection**: ₹${metrics.todayRevenue.toLocaleString('en-IN')} (Month: ₹${metrics.monthRevenue.toLocaleString('en-IN')})
- **Installment Dues**: ₹${metrics.totalPendingDueAmount.toLocaleString('en-IN')} (${metrics.installmentBookingsCount} accounts)
- **Cancelled / Refunds**: ${metrics.cancelledBookingsCount} receipts (₹${metrics.totalRefundsIssued.toLocaleString('en-IN')})
- **Pending Requests**: ${metrics.pendingRequestsCount}`;
};
