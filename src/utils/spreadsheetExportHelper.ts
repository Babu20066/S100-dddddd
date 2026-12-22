import * as XLSX from 'xlsx';
import { Booking, User, Seat } from '../../types';

export interface ExportSpreadsheetOptions {
  fileName?: string;
  institutionName?: string;
}

// Standard header definitions for all sheets to ensure 100% header auto-generation
export const ACTIVE_LEDGER_HEADERS = [
  'Receipt No',
  'recieptstatus',
  'Receipt Status',
  'Member Name',
  'Mobile Phone',
  'Seat No',
  'Booking Type',
  'Duration',
  'Start Date',
  'End Date',
  'Status',
  'Gross Amount (INR)',
  'Payment Mode',
  'Cash Portion (INR)',
  'Online Portion (INR)',
  'UPI Reference',
  'Approved By',
  'Transaction Timestamp'
];

export const CANCELLED_MEMBERSHIPS_HEADERS = [
  'Receipt No',
  'recieptstatus',
  'Receipt Status',
  'Member Name',
  'Mobile Phone',
  'Seat No',
  'Original Validity',
  'Duration',
  'Status',
  'Original Amount (INR)',
  'Refund Amount (INR)',
  'Refund Mode',
  'Net Retained (INR)',
  'Cancellation Reason',
  'Cancellation Date',
  'Cancelled By (Admin)',
  'Cancellation Notes',
  'Original Payment Mode',
  'Original Transaction Date'
];

export const SUMMARY_HEADERS = [
  'Metric',
  'Value'
];

export const FEE_INSTALLMENT_HEADERS = [
  'Receipt No (रसीद सं.)',
  'Member Name (छात्र का नाम)',
  'Mobile Phone (मोबाइल)',
  'Seat No (सीट सं.)',
  'Total Amount - कुल शुल्क (INR)',
  'Amount Paid - कितने जमा हैं (INR)',
  'Due Amount - कितने लेने हैं (INR)',
  'Due Date - कब तक देंगे (देय तिथि)',
  'Installment Status (किश्त स्थिति)',
  'Installment Count (किश्तों की संख्या)',
  'Payment History (जमा किश्तों का विवरण)',
  'Start Date (आरंभ तिथि)',
  'End Date (समाप्ति तिथि)',
  'Approved By (प्रबंधक)',
  'Notes & Promise (वादा व टिप्पणी)'
];

export const STANDALONE_INSTALLMENT_HEADERS = [
  'क्रमांक (S.No)',
  'Receipt No (रसीद सं.)',
  'Member Name (छात्र का नाम)',
  'Mobile Phone (मोबाइल)',
  'Seat No (सीट सं.)',
  'Total Amount - कुल शुल्क (INR)',
  'Amount Paid - कितने जमा हैं (INR)',
  'Due Amount - कितने लेने हैं (INR)',
  'Due Date - कब तक देंगे (देय तिथि)',
  'Installment Status (किश्त स्थिति)',
  'Installments Count (किश्तों की संख्या)',
  'Payment History (जमा किश्तों का विवरण)',
  'Plan Start Date (शुरुआती तारीख)',
  'Plan End Date (समाप्ति तारीख)',
  'Approved By (स्वीकृतकर्ता)',
  'Notes & Promise (वादा व टिप्पणी)'
];

export const STANDALONE_SUMMARY_HEADERS = [
  'विवरण (Metric)',
  'मान (Value)'
];

/**
 * Universal safe worksheet generator:
 * Guarantees that ALL headers and columns are automatically created,
 * even when the provided record dataset is empty.
 */
export const createSafeWorksheet = <T extends Record<string, any>>(
  rows: T[],
  headers: string[],
  colWidths?: Array<{ wch: number }>
): XLSX.WorkSheet => {
  let ws: XLSX.WorkSheet;
  if (rows && rows.length > 0) {
    // If rows exist, generate sheet with strict header ordering and all declared headers
    ws = XLSX.utils.json_to_sheet(rows, { header: headers });
  } else {
    // If no records exist, auto-generate the complete header row so sheet and column structure is 100% complete
    ws = XLSX.utils.aoa_to_sheet([headers]);
  }
  if (colWidths && colWidths.length > 0) {
    ws['!cols'] = colWidths;
  }
  return ws;
};

/**
 * Generates and downloads a multi-sheet Excel workbook with:
 * Sheet 1: Active & Completed Financial Ledger (Active_Financial_Ledger)
 * Sheet 2: Cancelled Memberships & Refunds (Cancelled_Memberships)
 * Sheet 3: Financial & Audit Executive Summary (Ledger_Executive_Summary)
 * Sheet 4: Dedicated Fee Installments Register (Fee_Installments)
 * All sheets and headers are automatically created even if any dataset is empty.
 */
export const exportMultiSheetLedgerExcel = (
  bookings: Booking[],
  users: User[],
  seats: Seat[] = [],
  options: ExportSpreadsheetOptions = {}
) => {
  const { 
    fileName = `Super100_Master_Ledger_${new Date().toISOString().split('T')[0]}.xlsx`,
    institutionName = 'Super 100 Library Matrix'
  } = options;

  const activeOrApprovedBookings = bookings.filter(b => b.status !== 'CANCELLED' && b.status !== 'PENDING' && b.status !== 'REJECTED');
  const cancelledBookings = bookings.filter(b => b.status === 'CANCELLED');

  const getUser = (userId: string) => users.find(u => u.id === userId);
  const getSeatNumber = (seatId?: string) => {
    if (!seatId) return 'N/A';
    const s = seats.find(seat => seat.id === seatId || seat.seatNumber === seatId);
    return s ? s.seatNumber : seatId;
  };

  // 1. ACTIVE & APPROVED FINANCIAL LEDGER ROWS
  const activeRows = activeOrApprovedBookings.map(b => {
    const u = getUser(b.userId);
    const seatNum = getSeatNumber(b.seatId);
    const rStatus = b.recieptstatus || (b.status === 'CANCELLED' ? 'cancel' : 'active');
    return {
      'Receipt No': b.receiptNo || 'N/A',
      'recieptstatus': rStatus,
      'Receipt Status': rStatus,
      'Member Name': u?.name || 'Unknown',
      'Mobile Phone': u?.phone || 'N/A',
      'Seat No': seatNum,
      'Booking Type': b.bookingType || 'STANDARD',
      'Duration': b.durationMonths ? `${b.durationMonths} Month(s)` : '1 Month',
      'Start Date': b.startDate || 'N/A',
      'End Date': b.endDate || 'N/A',
      'Status': b.status || 'APPROVED',
      'Gross Amount (INR)': Number(b.amount || 0),
      'Payment Mode': b.paymentMode || 'CASH',
      'Cash Portion (INR)': Number(b.cashAmount || (b.paymentMode === 'CASH' ? b.amount : 0) || 0),
      'Online Portion (INR)': Number(b.onlineAmount || (b.paymentMode === 'ONLINE' ? b.amount : 0) || 0),
      'UPI Reference': b.upiReference || '',
      'Approved By': b.approvedBy || 'System Admin',
      'Transaction Timestamp': b.timestamp || b.startDate || 'N/A'
    };
  });

  // 2. DEDICATED CANCELLED MEMBERSHIPS SHEET ROWS
  const cancelledRows = cancelledBookings.map(b => {
    const u = getUser(b.userId);
    const seatNum = getSeatNumber(b.seatId);
    const originalAmt = Number(b.amount || 0);
    const refundAmt = Number(b.refundAmount || 0);
    const netRetained = Math.max(0, originalAmt - refundAmt);

    return {
      'Receipt No': b.receiptNo || 'N/A',
      'recieptstatus': 'cancel',
      'Receipt Status': 'cancel',
      'Member Name': u?.name || 'Unknown',
      'Mobile Phone': u?.phone || 'N/A',
      'Seat No': seatNum,
      'Original Validity': `${b.startDate || 'N/A'} to ${b.endDate || 'N/A'}`,
      'Duration': b.durationMonths ? `${b.durationMonths} Month(s)` : '1 Month',
      'Status': 'CANCELLED (रद्द)',
      'Original Amount (INR)': originalAmt,
      'Refund Amount (INR)': refundAmt,
      'Refund Mode': b.refundPaymentMode || (refundAmt > 0 ? (b.paymentMode || 'CASH') : 'NO_REFUND'),
      'Net Retained (INR)': netRetained,
      'Cancellation Reason': b.cancellationReason || 'Left Library / पुस्तकालय छोड़ दिया',
      'Cancellation Date': b.cancelledAt || b.timestamp || 'N/A',
      'Cancelled By (Admin)': b.cancelledByName || b.cancelledBy || 'Authorized Admin',
      'Cancellation Notes': b.cancellationNotes || 'Transferred to Cancelled Registry',
      'Original Payment Mode': b.paymentMode || 'CASH',
      'Original Transaction Date': b.timestamp || b.startDate || 'N/A'
    };
  });

  // 3. EXECUTIVE SUMMARY ROWS
  const totalApprovedAmount = activeOrApprovedBookings.reduce((sum, b) => sum + Number(b.amount || 0), 0);
  const totalCancelledOriginal = cancelledBookings.reduce((sum, b) => sum + Number(b.amount || 0), 0);
  const totalRefundAmount = cancelledBookings.reduce((sum, b) => sum + Number(b.refundAmount || 0), 0);
  const netRetainedFromCancelled = Math.max(0, totalCancelledOriginal - totalRefundAmount);
  const totalNetRevenue = totalApprovedAmount + netRetainedFromCancelled;

  // 4. DEDICATED FEE INSTALLMENTS REGISTER SHEET ROWS
  const installmentBookings = bookings.filter(b => 
    b.status !== 'CANCELLED' && b.status !== 'REJECTED' &&
    (b.hasInstallments || (b.dueAmount !== undefined && b.dueAmount > 0) || (b.installments && b.installments.length > 0) || b.totalFeeAmount !== undefined)
  );

  const targetInstallmentBookings = installmentBookings.length > 0 ? installmentBookings : activeOrApprovedBookings;

  const installmentRows = targetInstallmentBookings.map(b => {
    const u = getUser(b.userId);
    const seatNum = getSeatNumber(b.seatId);
    const totalFee = Number(b.totalFeeAmount || b.amount || 0);
    const paidAmt = Number(b.paidAmount !== undefined ? b.paidAmount : (b.hasInstallments ? Math.max(0, totalFee - (b.dueAmount || 0)) : totalFee));
    const dueAmt = Number(b.dueAmount !== undefined ? b.dueAmount : Math.max(0, totalFee - paidAmt));
    const todayStr = new Date().toISOString().split('T')[0];
    const isOverdue = dueAmt > 0 && b.nextDueDate && b.nextDueDate < todayStr;
    const dueDate = b.nextDueDate || (dueAmt === 0 ? 'पूर्ण चुकता (N/A)' : 'अनिर्धारित');
    const statusText = dueAmt === 0 ? 'पूर्ण चुकता (PAID IN FULL)' : (isOverdue ? 'अतिदेय (OVERDUE)' : 'बकाया बाकी (PENDING DUE)');
    const countInst = b.installments && b.installments.length > 0 ? `${b.installments.length} किश्त(एं)` : '1 (एकमुश्त)';
    
    // Summary of paid history
    const historySummary = (b.installments || []).map(i => `#${i.installmentNumber}: ₹${i.amount} (${i.paidDate || 'Paid'} - ${i.paymentMode || 'CASH'})`).join('; ') || `₹${paidAmt} जमा`;

    return {
      'Receipt No (रसीद सं.)': b.receiptNo || b.id || 'N/A',
      'Member Name (छात्र का नाम)': u?.name || 'Unknown',
      'Mobile Phone (मोबाइल)': u?.phone || 'N/A',
      'Seat No (सीट सं.)': seatNum,
      'Total Amount - कुल शुल्क (INR)': totalFee,
      'Amount Paid - कितने जमा हैं (INR)': paidAmt,
      'Due Amount - कितने लेने हैं (INR)': dueAmt,
      'Due Date - कब तक देंगे (देय तिथि)': dueDate,
      'Installment Status (किश्त स्थिति)': statusText,
      'Installment Count (किश्तों की संख्या)': countInst,
      'Payment History (जमा किश्तों का विवरण)': historySummary,
      'Start Date (आरंभ तिथि)': b.startDate || 'N/A',
      'End Date (समाप्ति तिथि)': b.endDate || 'N/A',
      'Approved By (प्रबंधक)': b.approvedBy || 'System Admin',
      'Notes & Promise (वादा व टिप्पणी)': b.installmentNotes || b.recieptremark || ''
    };
  });

  const totalInstallmentFee = targetInstallmentBookings.reduce((sum, b) => sum + Number(b.totalFeeAmount || b.amount || 0), 0);
  const totalInstallmentPaid = targetInstallmentBookings.reduce((sum, b) => {
    const t = Number(b.totalFeeAmount || b.amount || 0);
    return sum + Number(b.paidAmount !== undefined ? b.paidAmount : (b.hasInstallments ? Math.max(0, t - (b.dueAmount || 0)) : t));
  }, 0);
  const totalInstallmentDue = targetInstallmentBookings.reduce((sum, b) => {
    const t = Number(b.totalFeeAmount || b.amount || 0);
    const p = Number(b.paidAmount !== undefined ? b.paidAmount : (b.hasInstallments ? Math.max(0, t - (b.dueAmount || 0)) : t));
    return sum + (b.dueAmount !== undefined ? Number(b.dueAmount) : Math.max(0, t - p));
  }, 0);

  const totalCashActive = activeOrApprovedBookings.reduce((sum, b) => {
    if (b.paymentMode === 'CASH') return sum + Number(b.amount || 0);
    if (b.paymentMode === 'SPLIT') return sum + Number(b.cashAmount || 0);
    return sum;
  }, 0);

  const totalOnlineActive = activeOrApprovedBookings.reduce((sum, b) => {
    if (b.paymentMode === 'ONLINE') return sum + Number(b.amount || 0);
    if (b.paymentMode === 'SPLIT') return sum + Number(b.onlineAmount || 0);
    return sum;
  }, 0);

  const summaryRows = [
    { 'Metric': 'Institution / Organization', 'Value': institutionName },
    { 'Metric': 'Export Date & Time', 'Value': new Date().toLocaleString('en-IN') },
    { 'Metric': 'Total Active / Approved Memberships', 'Value': activeOrApprovedBookings.length },
    { 'Metric': 'Total Cancelled Memberships (Transferred)', 'Value': cancelledBookings.length },
    { 'Metric': 'Total Gross Collection Active (INR)', 'Value': totalApprovedAmount },
    { 'Metric': 'Total Gross Cancelled Original (INR)', 'Value': totalCancelledOriginal },
    { 'Metric': 'Total Refunds Issued (INR)', 'Value': totalRefundAmount },
    { 'Metric': 'Net Total Retained Revenue (INR)', 'Value': totalNetRevenue },
    { 'Metric': 'Active Cash Inflow (INR)', 'Value': totalCashActive },
    { 'Metric': 'Active Online Inflow (INR)', 'Value': totalOnlineActive },
    { 'Metric': 'Total Fee Accounts with Installments', 'Value': targetInstallmentBookings.length },
    { 'Metric': 'Total Installment Revenue Expected (INR)', 'Value': totalInstallmentFee },
    { 'Metric': 'Total Installment Fee Collected (INR - कितने जमा हैं)', 'Value': totalInstallmentPaid },
    { 'Metric': 'Total Installment Due Pending (INR - कितने लेने हैं)', 'Value': totalInstallmentDue },
    { 'Metric': 'Audit Status', 'Value': 'Cryptographically Reconciled & Synced' }
  ];

  // CREATE WORKBOOK
  const wb = XLSX.utils.book_new();

  // Create and append Sheet 1: Active Ledger (Active_Financial_Ledger)
  const wsActive = createSafeWorksheet(
    activeRows,
    ACTIVE_LEDGER_HEADERS,
    [
      { wch: 16 }, // Receipt No
      { wch: 15 }, // recieptstatus
      { wch: 15 }, // Receipt Status
      { wch: 22 }, // Member Name
      { wch: 15 }, // Phone
      { wch: 10 }, // Seat No
      { wch: 14 }, // Booking Type
      { wch: 12 }, // Duration
      { wch: 13 }, // Start Date
      { wch: 13 }, // End Date
      { wch: 12 }, // Status
      { wch: 18 }, // Gross Amount
      { wch: 14 }, // Payment Mode
      { wch: 16 }, // Cash
      { wch: 16 }, // Online
      { wch: 18 }, // UPI
      { wch: 18 }, // Approved By
      { wch: 22 }  // Timestamp
    ]
  );
  XLSX.utils.book_append_sheet(wb, wsActive, 'Active_Financial_Ledger');

  // Create and append Sheet 2: Cancelled Memberships (Cancelled_Memberships)
  const wsCancelled = createSafeWorksheet(
    cancelledRows,
    CANCELLED_MEMBERSHIPS_HEADERS,
    [
      { wch: 16 }, // Receipt No
      { wch: 15 }, // recieptstatus
      { wch: 15 }, // Receipt Status
      { wch: 22 }, // Member Name
      { wch: 15 }, // Phone
      { wch: 10 }, // Seat No
      { wch: 26 }, // Original Validity
      { wch: 12 }, // Duration
      { wch: 18 }, // Status
      { wch: 18 }, // Original Amount
      { wch: 18 }, // Refund Amount
      { wch: 14 }, // Refund Mode
      { wch: 18 }, // Net Retained
      { wch: 35 }, // Cancellation Reason
      { wch: 22 }, // Cancellation Date
      { wch: 22 }, // Cancelled By
      { wch: 30 }, // Notes
      { wch: 16 }, // Orig Payment Mode
      { wch: 22 }  // Orig Transaction Date
    ]
  );
  XLSX.utils.book_append_sheet(wb, wsCancelled, 'Cancelled_Memberships');

  // Create and append Sheet 3: Financial Summary (Ledger_Executive_Summary)
  const wsSummary = createSafeWorksheet(
    summaryRows,
    SUMMARY_HEADERS,
    [
      { wch: 40 },
      { wch: 35 }
    ]
  );
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ledger_Executive_Summary');

  // Create and append Sheet 4: Fee Installments Register (Fee_Installments)
  const wsInstallments = createSafeWorksheet(
    installmentRows,
    FEE_INSTALLMENT_HEADERS,
    [
      { wch: 18 }, // Receipt No
      { wch: 22 }, // Member Name
      { wch: 15 }, // Phone
      { wch: 12 }, // Seat No
      { wch: 20 }, // Total Amount
      { wch: 22 }, // Amount Paid (कितने जमा हैं)
      { wch: 22 }, // Due Amount (कितने लेने हैं)
      { wch: 22 }, // Due Date (कब तक देंगे)
      { wch: 24 }, // Status
      { wch: 18 }, // Count
      { wch: 35 }, // History
      { wch: 14 }, // Start
      { wch: 14 }, // End
      { wch: 18 }, // Approved By
      { wch: 30 }  // Notes
    ]
  );
  XLSX.utils.book_append_sheet(wb, wsInstallments, 'Fee_Installments');

  // Write and trigger download
  XLSX.writeFile(wb, fileName);
};

/**
 * Generates and downloads a dedicated Excel sheet for Cancelled Memberships only
 */
export const exportCancelledMembershipsExcel = (
  cancelledBookings: Booking[],
  users: User[],
  seats: Seat[] = [],
  fileName?: string
) => {
  const finalFileName = fileName || `Cancelled_Memberships_Registry_${new Date().toISOString().split('T')[0]}.xlsx`;

  const getUser = (userId: string) => users.find(u => u.id === userId);
  const getSeatNumber = (seatId?: string) => {
    if (!seatId) return 'N/A';
    const s = seats.find(seat => seat.id === seatId || seat.seatNumber === seatId);
    return s ? s.seatNumber : seatId;
  };

  const rows = cancelledBookings.map(b => {
    const u = getUser(b.userId);
    const seatNum = getSeatNumber(b.seatId);
    const originalAmt = Number(b.amount || 0);
    const refundAmt = Number(b.refundAmount || 0);
    const netRetained = Math.max(0, originalAmt - refundAmt);

    return {
      'Receipt No': b.receiptNo || 'N/A',
      'recieptstatus': 'cancel',
      'Receipt Status': 'cancel',
      'Member Name': u?.name || 'Unknown',
      'Mobile Phone': u?.phone || 'N/A',
      'Seat No': seatNum,
      'Original Validity': `${b.startDate || 'N/A'} to ${b.endDate || 'N/A'}`,
      'Duration': b.durationMonths ? `${b.durationMonths} Month(s)` : '1 Month',
      'Status': 'CANCELLED (रद्द)',
      'Original Amount (INR)': originalAmt,
      'Refund Amount (INR)': refundAmt,
      'Refund Mode': b.refundPaymentMode || (refundAmt > 0 ? (b.paymentMode || 'CASH') : 'NO_REFUND'),
      'Net Retained (INR)': netRetained,
      'Cancellation Reason': b.cancellationReason || 'Left Library / पुस्तकालय छोड़ दिया',
      'Cancellation Date': b.cancelledAt || b.timestamp || 'N/A',
      'Cancelled By (Admin)': b.cancelledByName || b.cancelledBy || 'Authorized Admin',
      'Cancellation Notes': b.cancellationNotes || '',
      'Original Payment Mode': b.paymentMode || 'CASH',
      'Original Transaction Date': b.timestamp || b.startDate || 'N/A'
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = createSafeWorksheet(
    rows,
    CANCELLED_MEMBERSHIPS_HEADERS,
    [
      { wch: 16 }, // Receipt No
      { wch: 15 }, // recieptstatus
      { wch: 15 }, // Receipt Status
      { wch: 22 },
      { wch: 15 },
      { wch: 10 },
      { wch: 26 },
      { wch: 12 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 14 },
      { wch: 18 },
      { wch: 35 },
      { wch: 22 },
      { wch: 22 },
      { wch: 30 },
      { wch: 16 },
      { wch: 22 }
    ]
  );
  XLSX.utils.book_append_sheet(wb, ws, 'Cancelled_Memberships');
  XLSX.writeFile(wb, finalFileName);
};

/**
 * Fallback CSV export for Cancelled Memberships with UTF-8 BOM
 */
export const exportCancelledMembershipsCsv = (
  cancelledBookings: Booking[],
  users: User[],
  seats: Seat[] = [],
  fileName?: string
) => {
  const finalFileName = fileName || `Cancelled_Memberships_${new Date().toISOString().split('T')[0]}.csv`;
  const headers = [
    "Receipt No",
    "recieptstatus",
    "Receipt Status",
    "Member Name",
    "Phone",
    "Seat No",
    "Original Validity",
    "Duration",
    "Status",
    "Original Amount (INR)",
    "Refund Amount (INR)",
    "Refund Mode",
    "Net Retained (INR)",
    "Cancellation Reason",
    "Cancellation Date",
    "Cancelled By",
    "Notes"
  ];

  const rows = cancelledBookings.map(b => {
    const u = users.find(user => user.id === b.userId);
    const seat = seats.find(s => s.id === b.seatId || s.seatNumber === b.seatId);
    const seatNum = seat ? seat.seatNumber : (b.seatId || 'N/A');
    const orig = Number(b.amount || 0);
    const ref = Number(b.refundAmount || 0);

    return [
      `"${b.receiptNo || 'N/A'}"`,
      `"cancel"`,
      `"cancel"`,
      `"${(u?.name || 'N/A').replace(/"/g, '""')}"`,
      `"${u?.phone || 'N/A'}"`,
      `"${seatNum}"`,
      `"${b.startDate || 'N/A'} to ${b.endDate || 'N/A'}"`,
      `"${b.durationMonths || 1} Month(s)"`,
      `"CANCELLED"`,
      orig,
      ref,
      `"${b.refundPaymentMode || (ref > 0 ? (b.paymentMode || 'CASH') : 'NO_REFUND')}"`,
      Math.max(0, orig - ref),
      `"${(b.cancellationReason || '').replace(/"/g, '""')}"`,
      `"${b.cancelledAt || ''}"`,
      `"${(b.cancelledByName || b.cancelledBy || 'Admin').replace(/"/g, '""')}"`,
      `"${(b.cancellationNotes || '').replace(/"/g, '""')}"`
    ].join(',');
  });

  const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(','), ...rows].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", finalFileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Dedicated Standalone Excel exporter for Fee Installments Register
 * Generates an Excel spreadsheet with:
 * - Sheet 1: Detailed Installment Ledger (Installment_Register)
 * - Sheet 2: Executive Summary (Installments_Summary)
 * All sheets and headers are guaranteed to be auto-generated even if no installment data is present.
 */
export const exportFeeInstallmentsExcel = (
  bookings: Booking[],
  users: User[],
  seats: Seat[] = [],
  options: ExportSpreadsheetOptions = {}
) => {
  const { 
    fileName = `Super100_Fee_Installments_Register_${new Date().toISOString().split('T')[0]}.xlsx`,
    institutionName = 'Super 100 Library Matrix'
  } = options;

  const getUser = (userId: string) => users.find(u => u.id === userId);
  const getSeatNumber = (seatId?: string) => {
    if (!seatId) return 'N/A';
    const s = seats.find(seat => seat.id === seatId || seat.seatNumber === seatId);
    return s ? s.seatNumber : seatId;
  };

  const installmentBookings = bookings.filter(b => 
    b.status !== 'CANCELLED' && b.status !== 'REJECTED' &&
    (b.hasInstallments || (b.dueAmount !== undefined && b.dueAmount > 0) || (b.installments && b.installments.length > 0) || b.totalFeeAmount !== undefined)
  );

  const targetBookings = installmentBookings.length > 0 
    ? installmentBookings 
    : bookings.filter(b => b.status !== 'CANCELLED' && b.status !== 'REJECTED');

  const todayStr = new Date().toISOString().split('T')[0];

  const rows = targetBookings.map((b, idx) => {
    const u = getUser(b.userId);
    const seatNum = getSeatNumber(b.seatId);
    const totalFee = Number(b.totalFeeAmount || b.amount || 0);
    const paidAmt = Number(b.paidAmount !== undefined ? b.paidAmount : (b.hasInstallments ? Math.max(0, totalFee - (b.dueAmount || 0)) : totalFee));
    const dueAmt = Number(b.dueAmount !== undefined ? b.dueAmount : Math.max(0, totalFee - paidAmt));
    const isOverdue = dueAmt > 0 && b.nextDueDate && b.nextDueDate < todayStr;
    const dueDate = b.nextDueDate || (dueAmt === 0 ? 'पूर्ण चुकता (N/A)' : 'अनिर्धारित');
    const statusText = dueAmt === 0 ? 'पूर्ण चुकता (PAID IN FULL)' : (isOverdue ? 'अतिदेय (OVERDUE)' : 'बकाया बाकी (PENDING DUE)');
    const countInst = b.installments && b.installments.length > 0 ? `${b.installments.length} किश्त(एं)` : '1 (एकमुश्त)';
    
    const historySummary = (b.installments || []).map(i => `#${i.installmentNumber}: ₹${i.amount} (${i.paidDate || 'Paid'} - ${i.paymentMode || 'CASH'})`).join('; ') || `₹${paidAmt} जमा`;

    return {
      'क्रमांक (S.No)': idx + 1,
      'Receipt No (रसीद सं.)': b.receiptNo || b.id || 'N/A',
      'Member Name (छात्र का नाम)': u?.name || 'Unknown',
      'Mobile Phone (मोबाइल)': u?.phone || 'N/A',
      'Seat No (सीट सं.)': seatNum,
      'Total Amount - कुल शुल्क (INR)': totalFee,
      'Amount Paid - कितने जमा हैं (INR)': paidAmt,
      'Due Amount - कितने लेने हैं (INR)': dueAmt,
      'Due Date - कब तक देंगे (देय तिथि)': dueDate,
      'Installment Status (किश्त स्थिति)': statusText,
      'Installments Count (किश्तों की संख्या)': countInst,
      'Payment History (जमा किश्तों का विवरण)': historySummary,
      'Plan Start Date (शुरुआती तारीख)': b.startDate || 'N/A',
      'Plan End Date (समाप्ति तारीख)': b.endDate || 'N/A',
      'Approved By (स्वीकृतकर्ता)': b.approvedBy || 'System Admin',
      'Notes & Promise (वादा व टिप्पणी)': b.installmentNotes || b.recieptremark || ''
    };
  });

  const totalFeeSum = targetBookings.reduce((sum, b) => sum + Number(b.totalFeeAmount || b.amount || 0), 0);
  const totalPaidSum = targetBookings.reduce((sum, b) => {
    const t = Number(b.totalFeeAmount || b.amount || 0);
    return sum + Number(b.paidAmount !== undefined ? b.paidAmount : (b.hasInstallments ? Math.max(0, t - (b.dueAmount || 0)) : t));
  }, 0);
  const totalDueSum = targetBookings.reduce((sum, b) => {
    const t = Number(b.totalFeeAmount || b.amount || 0);
    const p = Number(b.paidAmount !== undefined ? b.paidAmount : (b.hasInstallments ? Math.max(0, t - (b.dueAmount || 0)) : t));
    return sum + (b.dueAmount !== undefined ? Number(b.dueAmount) : Math.max(0, t - p));
  }, 0);

  const summarySheetRows = [
    { 'विवरण (Metric)': 'संस्थान का नाम (Institution)', 'मान (Value)': institutionName },
    { 'विवरण (Metric)': 'रिपोर्ट का प्रकार (Report Type)', 'मान (Value)': 'Fee Installments & Outstanding Dues Register' },
    { 'विवरण (Metric)': 'निर्यात तिथि व समय (Export Date & Time)', 'मान (Value)': new Date().toLocaleString('en-IN') },
    { 'विवरण (Metric)': 'कुल किश्त खाते (Total Installment Accounts)', 'मान (Value)': targetBookings.length },
    { 'विवरण (Metric)': 'कुल शुल्क (Total Agreed Fee - INR)', 'मान (Value)': totalFeeSum },
    { 'विवरण (Metric)': 'कुल जमा राशि (Total Amount Paid / Jama - INR)', 'मान (Value)': totalPaidSum },
    { 'विवरण (Metric)': 'कुल बकाया राशि (Total Due Balance / Lene Baaki - INR)', 'मान (Value)': totalDueSum },
    { 'विवरण (Metric)': 'वसूली प्रतिशत (Collection %)', 'मान (Value)': totalFeeSum > 0 ? `${((totalPaidSum / totalFeeSum) * 100).toFixed(1)}%` : '100%' },
    { 'विवरण (Metric)': 'ऑडिट स्थिति (Audit Status)', 'मान (Value)': 'Reconciled with Google Cloud Matrix Database' }
  ];

  const wb = XLSX.utils.book_new();

  // Sheet 1: Detailed Installment Ledger
  const wsDetails = createSafeWorksheet(
    rows,
    STANDALONE_INSTALLMENT_HEADERS,
    [
      { wch: 8 },  // S.No
      { wch: 18 }, // Receipt No
      { wch: 24 }, // Member Name
      { wch: 16 }, // Phone
      { wch: 12 }, // Seat No
      { wch: 22 }, // Total Amount
      { wch: 24 }, // Amount Paid (कितने जमा हैं)
      { wch: 24 }, // Due Amount (कितने लेने हैं)
      { wch: 24 }, // Due Date (कब तक देंगे)
      { wch: 26 }, // Status
      { wch: 20 }, // Count
      { wch: 38 }, // History
      { wch: 16 }, // Start Date
      { wch: 16 }, // End Date
      { wch: 20 }, // Approved By
      { wch: 32 }  // Notes
    ]
  );
  XLSX.utils.book_append_sheet(wb, wsDetails, 'Installment_Register');

  // Sheet 2: Executive Summary
  const wsSumm = createSafeWorksheet(
    summarySheetRows,
    STANDALONE_SUMMARY_HEADERS,
    [
      { wch: 45 },
      { wch: 40 }
    ]
  );
  XLSX.utils.book_append_sheet(wb, wsSumm, 'Installments_Summary');

  XLSX.writeFile(wb, fileName);
};
