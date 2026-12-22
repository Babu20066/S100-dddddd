import * as XLSX from 'xlsx';

export interface AuditExcelRecord {
  seatNumber: string;
  cabinName: string;
  memberType: 'PERMANENT' | 'TEMPORARY';
  memberName: string;
  memberPhone: string;
  expiryDateStr: string;
  daysAgoText: string;
  urgencyStatus: string;
  amount?: number;
  paymentMode?: string;
  shiftType?: string;
  action?: string;
  passTypeDetail?: string;
  expiryTimeFormatted?: string;
  isGuestOnPermanent?: boolean;
  hostMemberName?: string;
}

export interface AuditExcelVacantSeat {
  seatNumber: string;
  cabinName: string;
  status: string;
  isRecentlyExpired: boolean;
}

export interface ExportAuditExcelParams {
  institutionName: string;
  scopeTitle: string;
  daysFilter: number;
  sequenceLabel: string;
  records: AuditExcelRecord[];
  vacantSeats: AuditExcelVacantSeat[];
  metrics: {
    totalVacant: number;
    totalExpired: number;
    totalPermanent: number;
    totalTemporary: number;
  };
}

export function exportVacancyAndExpiryAuditExcel(params: ExportAuditExcelParams): void {
  const {
    institutionName,
    scopeTitle,
    daysFilter,
    sequenceLabel,
    records,
    vacantSeats,
    metrics
  } = params;

  const now = new Date();
  const dateStamp = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStamp = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  const wb = XLSX.utils.book_new();

  // ==========================================
  // SHEET 1: EXECUTIVE AUDIT SUMMARY
  // ==========================================
  const summaryRows = [
    ['INSTITUTION / LIBRARY', institutionName.toUpperCase()],
    ['REPORT TITLE', 'DAILY VACANCY & EXPIRY AUDIT REPORT (PERMANENT & TEMPORARY MEMBERS)'],
    ['AUDIT SCOPE', scopeTitle],
    ['SORT SEQUENCE', sequenceLabel],
    ['LOOKBACK WINDOW', `Last ${daysFilter} Days`],
    ['GENERATED ON', `${dateStamp} at ${timeStamp}`],
    [],
    ['KEY PERFORMANCE INDICATORS (KPI)', 'COUNT', 'REMARKS'],
    ['Total Vacant Seats Available', metrics.totalVacant, 'Immediately ready for new student admission'],
    ['Total Expired / Expiring Members', metrics.totalExpired, 'Candidates needing renewal or seat follow-up'],
    ['  - Permanent Members (स्थाई सदस्य)', metrics.totalPermanent, 'Monthly / Term regular seat memberships'],
    ['  - Temporary Members (अस्थाई सदस्य)', metrics.totalTemporary, 'Daily / Hourly / Short-term passes with expiry'],
    [],
    ['AUDIT DIRECTIVES'],
    ['1. Prioritize contact for members listed in the Expired Members sheet.'],
    ['2. Check temporary members whose passes expired today or recently.'],
    ['3. Issue valid digital receipts upon renewal and update seat statuses.']
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 38 }, { wch: 25 }, { wch: 45 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Audit_Summary');

  // ==========================================
  // SHEET 2: EXPIRED & EXPIRING MEMBERS
  // ==========================================
  const membersHeaders = [
    'S.No.',
    'Seat Number',
    'Cabin / Sector',
    'Member Type',
    'Pass / Membership Specification',
    'Member Name',
    'Contact Number',
    'Expiry / Vacated Date',
    'Session Cutoff / Time',
    'Days Status',
    'Urgency Level',
    'Fee (₹)',
    'Payment Mode',
    'Shift / Slot',
    'Occupancy Nature',
    'Audit Remark'
  ];

  const memberRows = records.map((rec, idx) => [
    idx + 1,
    `Seat ${rec.seatNumber}`,
    rec.cabinName,
    rec.memberType === 'TEMPORARY' ? 'TEMPORARY (अस्थाई)' : 'PERMANENT (स्थाई)',
    rec.passTypeDetail || (rec.memberType === 'TEMPORARY' ? 'Temporary Pass' : 'Monthly Membership'),
    rec.memberName,
    rec.memberPhone,
    rec.expiryDateStr,
    rec.expiryTimeFormatted || '11:00 PM Cutoff',
    rec.daysAgoText,
    rec.urgencyStatus,
    rec.amount !== undefined ? rec.amount : '-',
    rec.paymentMode || 'CASH',
    rec.shiftType || 'Standard',
    rec.isGuestOnPermanent ? `Guest on #${rec.seatNumber} (Perm: ${rec.hostMemberName || 'Active Member'})` : 'Dedicated Member Seat',
    rec.action || 'Follow-up for Renewal'
  ]);

  const wsMembers = XLSX.utils.aoa_to_sheet([membersHeaders, ...memberRows]);
  wsMembers['!cols'] = [
    { wch: 8 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 30 },
    { wch: 28 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 32 },
    { wch: 25 }
  ];
  XLSX.utils.book_append_sheet(wb, wsMembers, 'Expired_Members_Directory');

  // ==========================================
  // SHEET 3: VACANT SEATS MATRIX
  // ==========================================
  const vacantHeaders = [
    'S.No.',
    'Seat Number',
    'Cabin / Sector',
    'Allotment Readiness',
    'Vacancy Classification'
  ];

  const vacantRows = vacantSeats.map((s, idx) => [
    idx + 1,
    `Seat ${s.seatNumber}`,
    s.cabinName,
    'READY FOR ADMISSION',
    s.isRecentlyExpired ? 'Recently Vacated (⚡ Follow-up Done)' : 'Standard Vacant'
  ]);

  const wsVacant = XLSX.utils.aoa_to_sheet([vacantHeaders, ...vacantRows]);
  wsVacant['!cols'] = [
    { wch: 8 },
    { wch: 16 },
    { wch: 20 },
    { wch: 26 },
    { wch: 34 }
  ];
  XLSX.utils.book_append_sheet(wb, wsVacant, 'Vacant_Seats_Matrix');

  // Generate and trigger download
  const cleanScope = scopeTitle.replace(/[^a-zA-Z0-9]/g, '_');
  const fileDate = now.toISOString().split('T')[0];
  const fileName = `Daily_Vacancy_Expiry_Audit_${cleanScope}_${fileDate}.xlsx`;

  XLSX.writeFile(wb, fileName);
}
