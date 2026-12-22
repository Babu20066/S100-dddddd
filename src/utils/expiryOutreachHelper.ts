export type OutreachStatus =
  | 'PENDING'
  | 'WHATSAPP_SENT'
  | 'CALLED'
  | 'CALLED_PROMISED'
  | 'CALLED_RENEWING'
  | 'NOT_ANSWERING'
  | 'VACATING'
  | 'RENEWED';

export type OutreachTemplateId =
  | 'EXPIRY_POLITE'
  | 'EXPIRY_URGENT_HOLD'
  | 'RENEWAL_OFFER'
  | 'DUES_REMINDER';

export interface ExpiryOutreachRecord {
  bookingId: string;
  userId?: string;
  memberName?: string;
  phone?: string;
  seatLabel?: string;
  status: OutreachStatus;
  note: string;
  timestamp: string;
  msgCount: number;
  lastMsgAt?: string;
  lastTemplateId?: OutreachTemplateId;
  callCount: number;
  lastCallAt?: string;
  updatedBy?: string;
}

const STORAGE_KEY = 's100_expiry_outreach_logs_v1';
const LEGACY_STORAGE_KEY = 's100_daily_call_logs';
export const OUTREACH_UPDATED_EVENT = 'S100_EXPIRY_OUTREACH_UPDATED';

export function loadAllOutreachLogs(): Record<string, ExpiryOutreachRecord> {
  const result: Record<string, ExpiryOutreachRecord> = {};
  if (typeof window === 'undefined') return result;

  try {
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as Record<string, any>;
      Object.entries(legacyParsed || {}).forEach(([bookingId, entry]) => {
        if (!entry) return;
        const st = (entry.status || 'PENDING') as OutreachStatus;
        const isWa = st === 'WHATSAPP_SENT';
        const isCall = st === 'CALLED' || st === 'CALLED_PROMISED' || st === 'CALLED_RENEWING' || st === 'NOT_ANSWERING';
        result[bookingId] = {
          bookingId,
          status: st,
          note: String(entry.note || ''),
          timestamp: String(entry.timestamp || new Date().toISOString()),
          msgCount: isWa ? 1 : 0,
          lastMsgAt: isWa ? String(entry.timestamp || '') : undefined,
          callCount: isCall ? 1 : 0,
          lastCallAt: isCall ? String(entry.timestamp || '') : undefined
        };
      });
    }
  } catch {}

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, ExpiryOutreachRecord>;
      Object.entries(parsed || {}).forEach(([bookingId, entry]) => {
        if (entry) {
          result[bookingId] = {
            ...entry,
            bookingId,
            msgCount: Number(entry.msgCount || 0),
            callCount: Number(entry.callCount || 0)
          };
        }
      });
    }
  } catch {}

  return result;
}

function saveOutreachMap(map: Record<string, ExpiryOutreachRecord>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(OUTREACH_UPDATED_EVENT));
  } catch {}
}

export function recordOutreachMessage(params: {
  bookingId: string;
  userId?: string;
  memberName?: string;
  phone?: string;
  seatLabel?: string;
  templateId?: OutreachTemplateId;
  note?: string;
  updatedBy?: string;
}): Record<string, ExpiryOutreachRecord> {
  const map = loadAllOutreachLogs();
  const prev = map[params.bookingId];
  const nowIso = new Date().toISOString();

  map[params.bookingId] = {
    bookingId: params.bookingId,
    userId: params.userId || prev?.userId,
    memberName: params.memberName || prev?.memberName,
    phone: params.phone || prev?.phone,
    seatLabel: params.seatLabel || prev?.seatLabel,
    status: 'WHATSAPP_SENT',
    note: params.note || prev?.note || 'WhatsApp reminder dispatched',
    timestamp: nowIso,
    msgCount: Number(prev?.msgCount || 0) + 1,
    lastMsgAt: nowIso,
    lastTemplateId: params.templateId || prev?.lastTemplateId,
    callCount: Number(prev?.callCount || 0),
    lastCallAt: prev?.lastCallAt,
    updatedBy: params.updatedBy || prev?.updatedBy
  };

  saveOutreachMap(map);
  return map;
}

export function recordOutreachCall(params: {
  bookingId: string;
  status?: OutreachStatus;
  userId?: string;
  memberName?: string;
  phone?: string;
  seatLabel?: string;
  note?: string;
  updatedBy?: string;
}): Record<string, ExpiryOutreachRecord> {
  const map = loadAllOutreachLogs();
  const prev = map[params.bookingId];
  const nowIso = new Date().toISOString();
  const nextStatus = params.status || 'CALLED';
  const isCallStatus = nextStatus === 'CALLED' || nextStatus === 'CALLED_PROMISED' || nextStatus === 'CALLED_RENEWING' || nextStatus === 'NOT_ANSWERING';

  map[params.bookingId] = {
    bookingId: params.bookingId,
    userId: params.userId || prev?.userId,
    memberName: params.memberName || prev?.memberName,
    phone: params.phone || prev?.phone,
    seatLabel: params.seatLabel || prev?.seatLabel,
    status: nextStatus,
    note: params.note !== undefined ? params.note : (prev?.note || ''),
    timestamp: nowIso,
    msgCount: Number(prev?.msgCount || 0),
    lastMsgAt: prev?.lastMsgAt,
    lastTemplateId: prev?.lastTemplateId,
    callCount: Number(prev?.callCount || 0) + (isCallStatus ? 1 : 0),
    lastCallAt: isCallStatus ? nowIso : prev?.lastCallAt,
    updatedBy: params.updatedBy || prev?.updatedBy
  };

  saveOutreachMap(map);
  return map;
}

export function resetOutreachRecord(bookingId: string): Record<string, ExpiryOutreachRecord> {
  const map = loadAllOutreachLogs();
  delete map[bookingId];
  saveOutreachMap(map);
  return map;
}

export function resolveAppPortalLink(appSettings?: { Sharelink?: string; shareapp?: string } | null): string {
  const configured = String(appSettings?.Sharelink || appSettings?.shareapp || '').trim();
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

export function formatExpiryOutreachMessage(params: {
  templateId: OutreachTemplateId;
  memberName: string;
  seatLabel: string;
  endDateStr: string;
  isExpiredToday: boolean;
  appName: string;
  upiId?: string;
  dueAmount?: number;
  planAmount?: number;
  appLink?: string;
  phone?: string;
  membershipType?: string;
  receiptNo?: string;
}): string {
  const {
    templateId,
    memberName,
    seatLabel,
    endDateStr,
    isExpiredToday,
    appName,
    upiId = 'super100@upi',
    dueAmount = 0,
    planAmount = 0,
    appLink,
    phone,
    membershipType,
    receiptNo
  } = params;

  const resolvedAppLink = String(appLink || '').trim() || resolveAppPortalLink();
  const detailLines = [
    `👤 *सदस्य:* ${memberName}`,
    phone ? `📱 *मोबाइल:* +91 ${String(phone).replace(/\D/g, '').slice(-10)}` : '',
    `🪑 *सीट:* ${seatLabel}`,
    membershipType ? `🏷️ *प्रकार:* ${membershipType}` : '',
    `📅 *समाप्ति तिथि:* ${endDateStr}`,
    receiptNo ? `🧾 *रसीद नं.:* #${receiptNo}` : '',
    planAmount > 0 ? `💰 *प्लान शुल्क:* ₹${planAmount.toLocaleString()}` : '',
    dueAmount > 0 ? `⚠️ *बकाया राशि:* ₹${dueAmount.toLocaleString()}` : ''
  ].filter(Boolean).join('\n');

  const appLinkFooter = resolvedAppLink
    ? `\n\n🔗 *App / Online Portal Link:*\n${resolvedAppLink}`
    : '';

  switch (templateId) {
    case 'EXPIRY_URGENT_HOLD':
      return `नमस्ते *${memberName} जी*,\n\n*${appName} — आवश्यक सीट सूचना:*\nआपकी सीट *[${seatLabel}]* की वैधता दिनांक *${endDateStr}* को समाप्त हो चुकी है।\n\n📋 *सदस्यता विवरण:*\n${detailLines}\n\nसीट प्रतीक्षा सूची (Waiting List) में अन्य छात्रों की मांग अधिक है। अपनी यही सीट सुरक्षित रखने के लिए कृपया आज ही काउंटर या UPI द्वारा नवीनीकरण (Renew) कन्फर्म करें।\n\n💳 *UPI ID:* ${upiId}${appLinkFooter}\n\nनवीनीकरण न होने पर सीट अन्य सदस्य को आवंटित की जा सकती है।\nधन्यवाद!`;

    case 'RENEWAL_OFFER':
      return `नमस्ते *${memberName} जी*,\n\n*${appName} — रिन्यूअल विशेष सूचना:*\nआपकी सीट *[${seatLabel}]* का प्लान (*${endDateStr}*) ${isExpiredToday ? 'आज समाप्त हो रहा है' : 'समाप्त हो चुका है'}।\n\n📋 *सदस्यता विवरण:*\n${detailLines}\n\nसीट कंटिन्यूटी बनाए रखने व आसान नवीनीकरण के लिए आज ही अपना प्लान Renew करें${planAmount > 0 ? ` (अनुमानित शुल्क: ₹${planAmount.toLocaleString()})` : ''}।\n\n💳 *UPI भुगतान:* ${upiId}${appLinkFooter}\n\nभुगतान के बाद स्क्रीनशॉट इसी नंबर पर भेजें। धन्यवाद!`;

    case 'DUES_REMINDER':
      return `नमस्ते *${memberName} जी*,\n\n*${appName} — फीस किश्त एवं रिन्यूअल सूचना:*\nआपकी सीट *[${seatLabel}]*${dueAmount > 0 ? ` पर शेष किश्त राशि *₹${dueAmount.toLocaleString()}* बकाया है` : ` का प्लान (*${endDateStr}*) अपडेट हेतु लंबित है`}।\n\n📋 *सदस्यता विवरण:*\n${detailLines}\n\nकृपया सुविधा अनुसार UPI (${upiId}) पर भुगतान कर अपनी रसीद प्राप्त करें।${appLinkFooter}\n\nधन्यवाद!`;

    case 'EXPIRY_POLITE':
    default:
      return isExpiredToday
        ? `नमस्ते *${memberName} जी*,\n\n*${appName}* से विनम्र सूचना:\nआपकी अध्ययन सीट *[${seatLabel}]* का प्लान आज (*${endDateStr}*) समाप्त हो रहा है।\n\n📋 *सदस्यता विवरण:*\n${detailLines}\n\nअनवरत अध्ययन एवं अपनी सीट सुरक्षित रखने हेतु कृपया आज ही नवीनीकरण (Renew) करवा लें।\n\n💳 *UPI ID:* ${upiId}${appLinkFooter}\n\nसहयोग हेतु धन्यवाद!`
        : `नमस्ते *${memberName} जी*,\n\n*${appName}* से विनम्र सूचना:\nआपकी अध्ययन सीट *[${seatLabel}]* का सब्सक्रिप्शन दिनांक *${endDateStr}* को समाप्त हो चुका है।\n\n📋 *सदस्यता विवरण:*\n${detailLines}\n\nअपनी सीट बनाए रखने हेतु कृपया शीघ्र काउंटर पर संपर्क करें या ऑनलाइन ऐप/UPI द्वारा रिन्यूअल करवाएं।\n\n💳 *UPI ID:* ${upiId}${appLinkFooter}\n\nधन्यवाद!`;
  }
}
