import { Log, LogFieldDiff } from '../../types';

// Friendly labels for common system fields
export const FIELD_LABEL_MAP: Record<string, string> = {
  name: 'Full Name',
  phone: 'Mobile / Phone Number',
  pin: 'Security PIN',
  password: 'Login Password',
  role: 'Access Role',
  status: 'Account / System Status',
  parentId: 'Sponsor / Parent ID',
  parentIdname: 'Sponsor / Reference Name',
  assignedCabins: 'Assigned Cabins',
  qrseatlock: 'QR Seat Lock',
  
  // Booking Fields
  amount: 'Total Fee Amount (₹)',
  totalFeeAmount: 'Total Course/Plan Fee (₹)',
  paidAmount: 'Paid Fee Amount (₹)',
  dueAmount: 'Pending Due Amount (₹)',
  slotTime: 'Slot Time',
  shiftType: 'Shift Type',
  memberstypetp: 'Membership Type (Permanent/Temporary)',
  bookingType: 'Booking Category',
  startDate: 'Membership Start Date',
  endDate: 'Membership End Date',
  seatId: 'Seat Identifier',
  seatNumber: 'Seat Number',
  cabinId: 'Cabin / Sector',
  receiptNo: 'Official Receipt #',
  receiptstatus: 'Receipt Status',
  paymentMode: 'Payment Mode',
  cashAmount: 'Cash Payment (₹)',
  onlineAmount: 'Online UPI/Bank (₹)',
  hasInstallments: 'Installment Plan Active',
  installmentStatus: 'Installment Clear Status',
  nextDueDate: 'Next Due Date',
  installmentNotes: 'Installment Notes',
  discount: 'Applied Discount (₹)',
  
  // Member Personal Profile
  fatherName: "Father's Name",
  address: 'Residential Address',
  aadhar: 'Aadhar Number',
  gender: 'Gender',
  bloodGroup: 'Blood Group',
  emergencyContact: 'Emergency Contact',
  examTarget: 'Target Exam / Goal',
  
  // Seat & Hardware
  isLocked: 'Seat Lock Status',
  assignedTo: 'Assigned Member ID',
  tempAssignedTo: 'Temp Occupant ID',
  tempExpiry: 'Temporary Expiry Cutoff',
  floor: 'Floor / Level',
  
  // System Settings
  libraryName: 'Library / Center Name',
  libraryAddress: 'Center Address',
  supportPhone: 'Support Hotline',
  monthlyFee: 'Standard Monthly Fee (₹)',
  allowFlexible: 'Flexible Bookings Allowed',
  qrAttendanceEnabled: 'QR Attendance Scanner Active'
};

export const getFieldLabel = (field: string): string => {
  if (FIELD_LABEL_MAP[field]) return FIELD_LABEL_MAP[field];
  
  // Convert camelCase or snake_case or lowercase to Title Case
  return field
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, str => str.toUpperCase())
    .trim();
};

export const formatValueForDisplay = (field: string, val: any): string => {
  if (val === null || val === undefined || val === '') {
    return 'None / Empty (खाली)';
  }

  const fLower = field.toLowerCase();

  // Passwords / PINs
  if (fLower === 'password' || fLower === 'pin') {
    return '••••••••';
  }

  // Boolean
  if (typeof val === 'boolean') {
    return val ? 'YES (सक्रिय/लागू)' : 'NO (निष्क्रिय)';
  }

  // Amounts
  if (
    typeof val === 'number' &&
    (fLower.includes('amount') || fLower.includes('fee') || fLower.includes('discount'))
  ) {
    return `₹${val.toLocaleString('en-IN')}`;
  }

  // Arrays
  if (Array.isArray(val)) {
    if (val.length === 0) return '[] (Empty List)';
    return val.map(item => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', ');
  }

  // Objects
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }

  // Dates
  if (typeof val === 'string' && (fLower.includes('date') || fLower.includes('timestamp'))) {
    if (val.includes('T') || val.match(/^\d{4}-\d{2}-\d{2}/)) {
      try {
        const d = new Date(val);
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          });
        }
      } catch {}
    }
  }

  return String(val);
};

// Safe JSON parser
export const safeParseJson = (str: any): any => {
  if (!str) return null;
  if (typeof str === 'object') return str;
  if (typeof str !== 'string') return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
};

/**
 * Intelligent Field-by-Field Diff Extractor
 * Strictly extracts ONLY changed, updated, or deleted fields.
 * Discards identical/unmodified values.
 */
export function computeObjectDiff(
  oldData: any,
  newData: any,
  options?: { ignoreKeys?: string[] }
): {
  changedFields: LogFieldDiff[];
  oldCleanDiff: Record<string, any>;
  newCleanDiff: Record<string, any>;
  diffSummary: string;
  changesCount: number;
} {
  const oldObj = safeParseJson(oldData) || (typeof oldData === 'object' && oldData !== null ? oldData : {});
  const newObj = safeParseJson(newData) || (typeof newData === 'object' && newData !== null ? newData : {});

  const ignoreSet = new Set(options?.ignoreKeys || [
    'updatedAt',
    'timestamp',
    'lastSync',
    'clientTimestamp',
    '__v'
  ]);

  const allKeys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
  const changedFields: LogFieldDiff[] = [];
  const oldCleanDiff: Record<string, any> = {};
  const newCleanDiff: Record<string, any> = {};

  for (const key of allKeys) {
    if (ignoreSet.has(key)) continue;

    const oldVal = oldObj[key];
    const newVal = newObj[key];

    // Check if both are strictly equal
    if (oldVal === newVal) continue;

    // Check serialized JSON equality for objects/arrays
    const oldSerialized = JSON.stringify(oldVal === undefined ? null : oldVal);
    const newSerialized = JSON.stringify(newVal === undefined ? null : newVal);
    if (oldSerialized === newSerialized) continue;

    const fieldLabel = getFieldLabel(key);
    changedFields.push({
      field: key,
      fieldLabel,
      oldValue: oldVal !== undefined ? oldVal : null,
      newValue: newVal !== undefined ? newVal : null
    });

    if (oldVal !== undefined) oldCleanDiff[key] = oldVal;
    if (newVal !== undefined) newCleanDiff[key] = newVal;
  }

  // Construct human-readable summary
  let diffSummary = '';
  if (changedFields.length === 0) {
    diffSummary = 'No functional differences detected';
  } else if (changedFields.length <= 3) {
    diffSummary = changedFields
      .map(
        c =>
          `${c.fieldLabel}: "${formatValueForDisplay(c.field, c.oldValue)}" ➔ "${formatValueForDisplay(c.field, c.newValue)}"`
      )
      .join(' • ');
  } else {
    const top3 = changedFields
      .slice(0, 3)
      .map(c => c.fieldLabel)
      .join(', ');
    diffSummary = `${changedFields.length} fields modified (${top3} +${changedFields.length - 3} more)`;
  }

  return {
    changedFields,
    oldCleanDiff,
    newCleanDiff,
    diffSummary,
    changesCount: changedFields.length
  };
}

/**
 * Extracts before-after diff from an existing or newly captured log
 */
export function extractAuditDiffFromLog(log: Log): {
  hasDiff: boolean;
  isDeleted: boolean;
  isCreated: boolean;
  changedFields: LogFieldDiff[];
  oldDiff: Record<string, any>;
  newDiff: Record<string, any>;
  summaryText: string;
} {
  // If log already has structured changedFields
  if (Array.isArray(log.changedFields) && log.changedFields.length > 0) {
    const oldDiff: Record<string, any> = {};
    const newDiff: Record<string, any> = {};
    log.changedFields.forEach(cf => {
      oldDiff[cf.field] = cf.oldValue;
      newDiff[cf.field] = cf.newValue;
    });

    return {
      hasDiff: true,
      isDeleted: log.action.toUpperCase().includes('DELETE') || log.action.toUpperCase().includes('PURGE'),
      isCreated: log.action.toUpperCase().includes('CREATE') || log.action.toUpperCase().includes('REGISTER'),
      changedFields: log.changedFields,
      oldDiff,
      newDiff,
      summaryText: log.diffSummary || `${log.changedFields.length} changed field(s)`
    };
  }

  // Check if this is a DELETE / PURGE record
  const isDeleted = Boolean(
    log.deletedBooking ||
    log.action.toUpperCase().includes('DELETE') ||
    log.action.toUpperCase().includes('PURGE')
  );

  if (isDeleted) {
    const delObj = safeParseJson(log.deletedBooking || log.olddetails) || {};
    const changedFields: LogFieldDiff[] = [];

    // Prioritized key fields for deleted entities
    const priorityKeys = [
      'id', 'name', 'userName', 'phone', 'userPhone', 'seatNumber', 'cabinId',
      'amount', 'totalFeeAmount', 'receiptNo', 'status', 'memberstypetp', 'startDate', 'endDate'
    ];

    priorityKeys.forEach(k => {
      if (delObj[k] !== undefined && delObj[k] !== null && delObj[k] !== '') {
        changedFields.push({
          field: k,
          fieldLabel: getFieldLabel(k),
          oldValue: delObj[k],
          newValue: 'DELETED / PURGED'
        });
      }
    });

    if (changedFields.length === 0 && Object.keys(delObj).length > 0) {
      Object.entries(delObj).slice(0, 8).forEach(([k, v]) => {
        changedFields.push({
          field: k,
          fieldLabel: getFieldLabel(k),
          oldValue: v,
          newValue: 'DELETED'
        });
      });
    }

    return {
      hasDiff: true,
      isDeleted: true,
      isCreated: false,
      changedFields,
      oldDiff: delObj,
      newDiff: { status: 'DELETED' },
      summaryText: `Record Purged: ${changedFields.map(f => `${f.fieldLabel}: ${f.oldValue}`).slice(0, 3).join(', ')}`
    };
  }

  // Dynamic diff computation from olddetails and newupdatedetails
  if (log.olddetails || log.newupdatedetails) {
    const diff = computeObjectDiff(log.olddetails, log.newupdatedetails);
    const isCreated = Boolean(!log.olddetails && log.newupdatedetails);

    return {
      hasDiff: diff.changedFields.length > 0,
      isDeleted: false,
      isCreated,
      changedFields: diff.changedFields,
      oldDiff: diff.oldCleanDiff,
      newDiff: diff.newCleanDiff,
      summaryText: diff.diffSummary
    };
  }

  return {
    hasDiff: false,
    isDeleted: false,
    isCreated: false,
    changedFields: [],
    oldDiff: {},
    newDiff: {},
    summaryText: log.details || 'Standard administrative action'
  };
}
