import { Booking, User, Seat } from '../../types';
import { formatCleanSeatNumber } from './seatHelper';
import { getBookingPaidAmount, getBookingTotalFee, getBookingDueAmount, getBookingInstallmentBreakdown } from './bookingHelper';
import { formatRawINR } from './currencyHelper';
import { safeHtml2Jpg } from './pdfExportHelper';
import { printHtmlDocumentDirect, buildFormalPrintDocument } from './directPrintHelper';
import { formatIST } from '../../UI';


export interface FeeInstallmentPdfFilterOptions {
  dateRange: 'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'CUSTOM';
  customStartDate?: string;
  customEndDate?: string;
  managerFilter: string; // 'ALL' or user ID or name
  cabinFilter: string; // 'ALL' or cabinId
  statusFilter: 'ALL' | 'DUE_ONLY' | 'OVERDUE_ONLY' | 'PAID_FULL';
  libraryName?: string;
}

export interface FeeInstallmentSummary {
  totalRecords: number;
  totalCourseFee: number;
  totalCollected: number;
  totalRemainingDue: number;
  overdueCount: number;
  overdueAmount: number;
  clearedCount: number;
}

/**
 * Filter bookings based on report options
 */
export function filterBookingsForReport(
  bookings: Booking[],
  users: User[],
  seats: Seat[],
  options: FeeInstallmentPdfFilterOptions
): { filtered: Booking[]; summary: FeeInstallmentSummary } {
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  // Calculate boundary dates
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];

  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = weekAgo.toISOString().split('T')[0];

  const monthAgo = new Date(now);
  monthAgo.setDate(monthAgo.getDate() - 30);
  const monthAgoStr = monthAgo.toISOString().split('T')[0];

  // Base list of installment bookings
  const baseList = bookings.filter(b => {
    if (b.status === 'CANCELLED' || b.status === 'REJECTED') return false;
    return Boolean(
      b.hasInstallments || 
      (b.dueAmount !== undefined && b.dueAmount > 0) || 
      (Array.isArray(b.installments) && b.installments.length > 0) ||
      (b.totalFeeAmount && b.totalFeeAmount > (b.paidAmount || b.amount || 0))
    );
  });

  const filtered = baseList.filter(b => {
    const user = users.find(u => u.id === b.userId);
    const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
    const totalFee = Number(b.totalFeeAmount || b.amount || 0);
    const paid = Number(b.paidAmount !== undefined ? b.paidAmount : b.amount || 0);
    const due = Number(b.dueAmount !== undefined ? b.dueAmount : Math.max(0, totalFee - paid));
    const isOverdue = due > 0 && b.nextDueDate && b.nextDueDate < todayStr;

    // Status filter
    if (options.statusFilter === 'DUE_ONLY' && due <= 0) return false;
    if (options.statusFilter === 'OVERDUE_ONLY' && !isOverdue) return false;
    if (options.statusFilter === 'PAID_FULL' && due > 0) return false;

    // Manager filter
    if (options.managerFilter !== 'ALL') {
      const bAdmin = b.approvedBy || '';
      const uParent = user?.parentId || '';
      const uParentName = user?.parentIdname || '';
      const matches = 
        bAdmin === options.managerFilter ||
        uParent === options.managerFilter ||
        uParentName.toLowerCase() === options.managerFilter.toLowerCase() ||
        (Array.isArray(b.installments) && b.installments.some(inst => inst.recordedBy === options.managerFilter || inst.recordedByName?.toLowerCase() === options.managerFilter.toLowerCase()));
      if (!matches) return false;
    }

    // Cabin filter
    if (options.cabinFilter !== 'ALL') {
      const seatCabin = seat?.cabinId ? String(seat.cabinId).toUpperCase() : '';
      const targetCabin = options.cabinFilter.toUpperCase();
      if (!seatCabin.includes(targetCabin) && seatCabin !== targetCabin) return false;
    }

    // Date filter: compare against booking startDate or latest installment date or nextDueDate
    const primaryDate = b.startDate ? b.startDate.split('T')[0] : '';
    if (options.dateRange === 'TODAY') {
      const hasTodayActivity = primaryDate === todayStr || 
        (Array.isArray(b.installments) && b.installments.some(inst => (inst.paidDate || '').startsWith(todayStr)));
      if (!hasTodayActivity) return false;
    } else if (options.dateRange === 'YESTERDAY') {
      const hasYesterdayActivity = primaryDate === yesterdayStr || 
        (Array.isArray(b.installments) && b.installments.some(inst => (inst.paidDate || '').startsWith(yesterdayStr)));
      if (!hasYesterdayActivity) return false;
    } else if (options.dateRange === 'WEEK') {
      const inWeek = (primaryDate && primaryDate >= weekAgoStr) || 
        (Array.isArray(b.installments) && b.installments.some(inst => (inst.paidDate || '').slice(0, 10) >= weekAgoStr));
      if (!inWeek) return false;
    } else if (options.dateRange === 'MONTH') {
      const inMonth = (primaryDate && primaryDate >= monthAgoStr) || 
        (Array.isArray(b.installments) && b.installments.some(inst => (inst.paidDate || '').slice(0, 10) >= monthAgoStr));
      if (!inMonth) return false;
    } else if (options.dateRange === 'CUSTOM') {
      if (options.customStartDate) {
        const afterStart = (primaryDate && primaryDate >= options.customStartDate) || 
          (Array.isArray(b.installments) && b.installments.some(inst => (inst.paidDate || '').slice(0, 10) >= options.customStartDate!));
        if (!afterStart) return false;
      }
      if (options.customEndDate) {
        const beforeEnd = (primaryDate && primaryDate <= options.customEndDate) || 
          (Array.isArray(b.installments) && b.installments.some(inst => (inst.paidDate || '').slice(0, 10) <= options.customEndDate!));
        if (!beforeEnd) return false;
      }
    }

    return true;
  });

  // Calculate summary metrics
  let totalCourseFee = 0;
  let totalCollected = 0;
  let totalRemainingDue = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  let clearedCount = 0;

  filtered.forEach(b => {
    const totalFee = getBookingTotalFee(b);
    const paid = getBookingPaidAmount(b);
    const due = getBookingDueAmount(b);
    const isOverdue = due > 0 && b.nextDueDate && b.nextDueDate < todayStr;

    totalCourseFee += totalFee;
    totalCollected += paid;
    totalRemainingDue += due;

    if (due === 0) {
      clearedCount++;
    } else if (isOverdue) {
      overdueCount++;
      overdueAmount += due;
    }
  });

  return {
    filtered,
    summary: {
      totalRecords: filtered.length,
      totalCourseFee,
      totalCollected,
      totalRemainingDue,
      overdueCount,
      overdueAmount,
      clearedCount
    }
  };
}

/**
 * Directly prints a crisp executive A4 Fee Installments & Dues Dossier without generating a PDF
 */
export function printFeeInstallmentsReport(
  bookings: Booking[],
  users: User[],
  seats: Seat[],
  options: FeeInstallmentPdfFilterOptions
): boolean {
  const { filtered, summary } = filterBookingsForReport(bookings, users, seats, options);
  const todayStr = new Date().toISOString().split('T')[0];

  const esc = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  let managerDisplay = 'ALL MANAGERS';
  if (options.managerFilter !== 'ALL') {
    const mgrUser = users.find(u => u.id === options.managerFilter);
    managerDisplay = (mgrUser?.name || options.managerFilter).toUpperCase();
  }

  const filterDesc = [
    `Date: ${options.dateRange}${options.dateRange === 'CUSTOM' ? ` (${options.customStartDate || ''} - ${options.customEndDate || ''})` : ''}`,
    `Manager: ${managerDisplay}`,
    options.cabinFilter !== 'ALL' ? `Cabin: ${options.cabinFilter}` : '',
    `Status: ${options.statusFilter}`
  ].filter(Boolean).join(' • ');

  const rowsHtml = filtered.map((b, idx) => {
    const user = users.find(u => u.id === b.userId);
    const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
    const totalFee = getBookingTotalFee(b);
    const paid = getBookingPaidAmount(b);
    const due = getBookingDueAmount(b);
    const breakdown = getBookingInstallmentBreakdown(b);
    const isOverdue = due > 0 && b.nextDueDate && b.nextDueDate < todayStr;

    let mgrName = 'Admin';
    if (b.approvedBy) {
      mgrName = users.find(usr => usr.id === b.approvedBy)?.name || b.approvedBy;
    } else if (user?.parentIdname) {
      mgrName = user.parentIdname;
    } else if (user?.parentId) {
      mgrName = users.find(usr => usr.id === user.parentId)?.name || 'Admin';
    }

    const seatDisplay = seat
      ? `#${formatCleanSeatNumber(seat.seatNumber, seats)} (${seat.cabinId || 'Gen'})`
      : (b.seatNumber || 'General');
    const statusText = due === 0 ? 'CLEARED' : isOverdue ? 'OVERDUE' : 'PENDING';
    const statusClass = due === 0 ? 'tag-ok' : isOverdue ? 'tag-bad' : 'tag-warn';
    const dueDateDisplay = due === 0 ? 'CLEARED' : (b.nextDueDate ? formatIST(b.nextDueDate, { dateOnly: true }) : 'Not Set');

    return `
      <tr>
        <td class="c num">${idx + 1}</td>
        <td class="c num"><strong>#${esc(b.receiptNo || b.id.slice(-6).toUpperCase())}</strong></td>
        <td><strong>${esc(user?.name || 'Member')}</strong><div class="sub">${esc(user?.phone || 'No Phone')}</div></td>
        <td class="c">${esc(seatDisplay)}</td>
        <td class="r num">₹${formatRawINR(totalFee)}</td>
        <td class="r num ok"><strong>₹${formatRawINR(paid)}</strong>${breakdown.isMulti ? `<div class="sub">${esc(breakdown.expression)}</div>` : ''}</td>
        <td class="r num ${due > 0 ? 'bad' : ''}"><strong>₹${formatRawINR(due)}</strong></td>
        <td class="c num">${esc(dueDateDisplay)}</td>
        <td class="c">${esc(mgrName)}</td>
        <td class="c"><span class="tag ${statusClass}">${statusText}</span></td>
      </tr>
    `;
  }).join('');

  const bodyHtml = `
    <div class="s100-kpi-grid">
      <div class="s100-kpi">
        <div class="s100-kpi-label">Total Accounts / कुल खाते</div>
        <div class="s100-kpi-value">${summary.totalRecords}</div>
      </div>
      <div class="s100-kpi">
        <div class="s100-kpi-label">Total Course Fee / कुल फीस</div>
        <div class="s100-kpi-value">₹${formatRawINR(summary.totalCourseFee)}</div>
      </div>
      <div class="s100-kpi s100-kpi-ok">
        <div class="s100-kpi-label">Collected / अब तक जमा</div>
        <div class="s100-kpi-value">₹${formatRawINR(summary.totalCollected)}</div>
      </div>
      <div class="s100-kpi s100-kpi-bad">
        <div class="s100-kpi-label">Pending Due / शेष बकाया</div>
        <div class="s100-kpi-value">₹${formatRawINR(summary.totalRemainingDue)}</div>
      </div>
    </div>

    <table class="s100-table">
      <thead>
        <tr>
          <th class="c">#</th>
          <th>Receipt</th>
          <th>Member &amp; Phone</th>
          <th class="c">Seat / Cabin</th>
          <th class="r">Total Fee</th>
          <th class="r">Paid (Kist)</th>
          <th class="r">Due Amt</th>
          <th class="c">Due Date</th>
          <th class="c">Manager</th>
          <th class="c">Status</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr>
          <td colspan="4">TOTALS (${summary.totalRecords} Installment Accounts)</td>
          <td class="r num">₹${formatRawINR(summary.totalCourseFee)}</td>
          <td class="r num ok">₹${formatRawINR(summary.totalCollected)}</td>
          <td class="r num bad">₹${formatRawINR(summary.totalRemainingDue)}</td>
          <td class="c">${summary.overdueCount} Overdue</td>
          <td colspan="2" class="c">Verified Ledger</td>
        </tr>
      </tfoot>
    </table>
  `;

  const html = buildFormalPrintDocument({
    title: `${options.libraryName || 'SUPER 100 LIBRARY'} — Fee Installments Report`,
    format: 'A4_LANDSCAPE',
    letterhead: {
      libraryName: options.libraryName || 'SUPER 100 SMART LIBRARY',
      tagline: 'Fee Installments & Pending Dues Register',
      documentTitle: 'Fee Installments & Dues Statement',
      documentSubtitle: filterDesc,
      metaRight: [
        `Generated: ${formatIST(new Date())} IST`,
        `Cleared: ${summary.clearedCount} · Overdue: ${summary.overdueCount}`
      ],
      footerLeft: `${options.libraryName || 'Super 100 Smart Library'} · Official Fee Installments Ledger`,
      footerRight: 'Direct Print Statement · IST Verified',
      showSignature: true
    },
    bodyHtml
  });

  return printHtmlDocumentDirect(html, 'A4_LANDSCAPE');
}

/**
 * Generates and downloads a High-Resolution Sci-Fi JPG Snapshot of the Fee Installments Dossier
 */
export async function generateFeeInstallmentsJpg(element: HTMLElement, filename?: string): Promise<void> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  await safeHtml2Jpg(element, {
    filename: filename || `Fee_Installment_Dossier_${timestamp}.jpg`,
    scale: 3,
    quality: 0.98,
    backgroundColor: '#0b0f19'
  });
}
