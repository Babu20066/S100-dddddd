import { Html5Qrcode } from 'html5-qrcode';
import { User, Seat, Booking } from '../../types';

/**
 * Safe accessor for Html5Qrcode class
 */
export const getHtml5QrcodeClass = (): typeof Html5Qrcode => {
  if (typeof Html5Qrcode !== 'undefined') {
    return Html5Qrcode;
  }
  if (typeof window !== 'undefined' && (window as any).Html5Qrcode) {
    return (window as any).Html5Qrcode;
  }
  return Html5Qrcode;
};

/**
 * Standardize phone number by extracting only the last 10 digits
 */
export const extractCleanPhoneDigits = (raw: string | number | undefined | null): string => {
  if (!raw) return '';
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
};

/**
 * Extract tokens and clean text from raw QR code or input string
 */
export interface ParsedScannedData {
  raw: string;
  cleaned: string;
  extractedId: string;
  extractedPhone: string;
  prefixType: 'MEMBER' | 'SEAT' | 'RECEIPT' | 'AUTH' | 'UNKNOWN';
}

export const parseScannedText = (rawText: string): ParsedScannedData => {
  const raw = String(rawText || '').trim();
  let cleaned = raw;
  let extractedId = raw;
  let extractedPhone = '';
  let prefixType: 'MEMBER' | 'SEAT' | 'RECEIPT' | 'AUTH' | 'UNKNOWN' = 'UNKNOWN';

  // 1. JSON QR Check (e.g. {"id": "...", "phone": "..."})
  if ((raw.startsWith('{') && raw.endsWith('}')) || (raw.startsWith('[') && raw.endsWith(']'))) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        if (parsed.id || parsed.userId || parsed.memberId) {
          extractedId = String(parsed.id || parsed.userId || parsed.memberId).trim();
          prefixType = 'MEMBER';
        }
        if (parsed.phone || parsed.phoneNumber || parsed.mobile) {
          extractedPhone = extractCleanPhoneDigits(parsed.phone || parsed.phoneNumber || parsed.mobile);
        }
        if (parsed.seatId || parsed.seatNumber) {
          extractedId = String(parsed.seatId || parsed.seatNumber).trim();
          prefixType = 'SEAT';
        }
        if (parsed.receiptNo || parsed.receiptId || parsed.bookingId) {
          extractedId = String(parsed.receiptNo || parsed.receiptId || parsed.bookingId).trim();
          prefixType = 'RECEIPT';
        }
      }
    } catch {}
  }

  // 2. URL parsing (e.g. https://domain.com/?phone=9876543210 or ?id=MEM-101)
  if (raw.includes('http://') || raw.includes('https://') || raw.includes('?')) {
    try {
      const urlStr = raw.startsWith('http') ? raw : `https://dummy.com/${raw}`;
      const url = new URL(urlStr);
      const urlId = url.searchParams.get('id') || url.searchParams.get('userId') || url.searchParams.get('memberId');
      const urlPhone = url.searchParams.get('phone') || url.searchParams.get('mobile');
      const urlSeat = url.searchParams.get('seat') || url.searchParams.get('seatId') || url.searchParams.get('seatNumber');
      const urlReceipt = url.searchParams.get('receipt') || url.searchParams.get('receiptNo');

      if (urlId) {
        extractedId = urlId.trim();
        prefixType = 'MEMBER';
      }
      if (urlPhone) {
        extractedPhone = extractCleanPhoneDigits(urlPhone);
      }
      if (urlSeat) {
        extractedId = urlSeat.trim();
        prefixType = 'SEAT';
      }
      if (urlReceipt) {
        extractedId = urlReceipt.trim();
        prefixType = 'RECEIPT';
      }
    } catch {}
  }

  // 3. Known Prefix protocols
  const memberMatch = raw.match(/S100-MEMBER-(.+)/i);
  if (memberMatch) {
    prefixType = 'MEMBER';
    extractedId = memberMatch[1].trim();
    cleaned = memberMatch[1].trim();
  }

  const authMatch = raw.match(/S100-AUTH-([^-]+)(?:-(.+))?/i);
  if (authMatch) {
    prefixType = 'AUTH';
    extractedId = authMatch[1].trim();
    cleaned = authMatch[1].trim();
  }

  const seatMatch = raw.match(/S100-SEAT-(.+)/i);
  if (seatMatch) {
    prefixType = 'SEAT';
    extractedId = seatMatch[1].trim();
    cleaned = seatMatch[1].trim();
  }

  const receiptMatch = raw.match(/S100-RECEIPT-(.+)/i);
  if (receiptMatch) {
    prefixType = 'RECEIPT';
    extractedId = receiptMatch[1].trim();
    cleaned = receiptMatch[1].trim();
  }

  // 4. Extract phone digits if string contains standard 10-digit number
  const phoneDigits = extractCleanPhoneDigits(cleaned);
  if (phoneDigits.length === 10) {
    extractedPhone = phoneDigits;
  }

  return {
    raw,
    cleaned,
    extractedId,
    extractedPhone,
    prefixType
  };
};

/**
 * Universal Member Resolution by ID or Phone Number or Name or Receipt
 */
export const findMemberByIdOrPhone = (
  queryText: string,
  users: User[],
  bookings: Booking[] = []
): User | null => {
  if (!queryText || !users || users.length === 0) return null;

  const parsed = parseScannedText(queryText);
  const targetId = parsed.extractedId.toLowerCase();
  const targetCleaned = parsed.cleaned.toLowerCase();
  const targetPhone = parsed.extractedPhone || extractCleanPhoneDigits(queryText);

  // 1. Direct ID match
  let found = users.find(u => 
    (u.id && u.id.toLowerCase() === targetId) ||
    (u.id && u.id.toLowerCase() === targetCleaned)
  );
  if (found) return found;

  // 2. Phone match (Exact or 10 digits match)
  if (targetPhone && targetPhone.length >= 7) {
    found = users.find(u => {
      const uPhone = extractCleanPhoneDigits(u.phone);
      return uPhone.length >= 7 && (uPhone === targetPhone || uPhone.endsWith(targetPhone) || targetPhone.endsWith(uPhone));
    });
    if (found) return found;
  }

  // 3. Username / Email match
  found = users.find(u => 
    (u.username && u.username.toLowerCase() === targetCleaned) ||
    (u.email && u.email.toLowerCase() === targetCleaned)
  );
  if (found) return found;

  // 4. Name match (exact or close)
  found = users.find(u => 
    u.name && u.name.trim().toLowerCase() === targetCleaned
  );
  if (found) return found;

  // 5. Check if the scanned string matches a Booking / Receipt number, then return that booking's user
  if (bookings && bookings.length > 0) {
    const booking = bookings.find(b => 
      (b.receiptNo && String(b.receiptNo).toLowerCase() === targetId) ||
      (b.receiptNo && String(b.receiptNo).toLowerCase() === targetCleaned) ||
      (b.id && b.id.toLowerCase() === targetId) ||
      (b.id && b.id.toLowerCase() === targetCleaned)
    );
    if (booking) {
      found = users.find(u => u.id === booking.userId);
      if (found) return found;
    }
  }

  // 6. Partial Name or ID match (fallback for fuzzy scanning)
  found = users.find(u => 
    (u.id && u.id.toLowerCase().includes(targetCleaned)) ||
    (u.name && u.name.toLowerCase().includes(targetCleaned) && targetCleaned.length >= 3)
  );

  return found || null;
};

/**
 * Universal Seat Resolution by Seat ID, Seat Number, or Occupant Phone/Member ID
 */
export const findSeatByIdOrNumber = (
  queryText: string,
  seats: Seat[],
  users: User[] = []
): Seat | null => {
  if (!queryText || !seats || seats.length === 0) return null;

  const parsed = parseScannedText(queryText);
  const targetId = parsed.extractedId.toLowerCase();
  const targetCleaned = parsed.cleaned.toLowerCase();

  // 1. Direct Seat ID match
  let found = seats.find(s => 
    (s.id && s.id.toLowerCase() === targetId) ||
    (s.id && s.id.toLowerCase() === targetCleaned)
  );
  if (found) return found;

  // 2. Direct Seat Number match (e.g. "1", "01", "A-1", "Seat-5")
  found = seats.find(s => {
    const sNum = String(s.seatNumber || '').toLowerCase().trim();
    const cleanSeatNum = sNum.replace(/^seat[-\s_]*/i, '');
    const cleanQuery = targetCleaned.replace(/^seat[-\s_]*/i, '');
    return sNum === targetCleaned || cleanSeatNum === cleanQuery || (parseInt(sNum, 10) === parseInt(targetCleaned, 10) && !isNaN(parseInt(targetCleaned, 10)));
  });
  if (found) return found;

  // 3. Match by Occupant (if user scanned a Member ID or Phone number, find that Member's Seat)
  const member = findMemberByIdOrPhone(queryText, users);
  if (member) {
    found = seats.find(s => 
      s.currentUserId === member.id || 
      s.seattemporaryuserid === member.id
    );
    if (found) return found;
  }

  return null;
};

/**
 * Universal Receipt / Booking Resolution by Receipt Number, Booking ID, or Member ID/Phone
 */
export const findReceiptByQuery = (
  queryText: string,
  bookings: Booking[],
  users: User[] = []
): Booking | null => {
  if (!queryText || !bookings || bookings.length === 0) return null;

  const parsed = parseScannedText(queryText);
  const targetId = parsed.extractedId.toLowerCase();
  const targetCleaned = parsed.cleaned.toLowerCase();

  // 1. Match by receiptNo
  let found = bookings.find(b => 
    (b.receiptNo && String(b.receiptNo).toLowerCase() === targetId) ||
    (b.receiptNo && String(b.receiptNo).toLowerCase() === targetCleaned)
  );
  if (found) return found;

  // 2. Match by booking ID
  found = bookings.find(b => 
    (b.id && b.id.toLowerCase() === targetId) ||
    (b.id && b.id.toLowerCase() === targetCleaned)
  );
  if (found) return found;

  // 3. Match by Member (if Member ID or Phone number is scanned, get their most recent / active booking)
  const member = findMemberByIdOrPhone(queryText, users, bookings);
  if (member) {
    const memberBookings = bookings.filter(b => b.userId === member.id);
    if (memberBookings.length > 0) {
      // Sort by end date descending (latest first)
      memberBookings.sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime());
      return memberBookings[0];
    }
  }

  return null;
};

/**
 * Helper to launch camera with robust fallbacks
 */
export const startHtml5Camera = async (
  scannerInstance: Html5Qrcode,
  onDecoded: (decodedText: string) => void,
  customConfig?: any
): Promise<void> => {
  const qrboxFunction = (viewfinderWidth: number, viewfinderHeight: number) => {
    const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
    const boxSize = Math.max(Math.floor(minEdge * 0.75), 200);
    return { width: boxSize, height: boxSize };
  };

  const config = {
    fps: 25,
    qrbox: qrboxFunction,
    aspectRatio: 1.0,
    ...customConfig
  };

  // Try environment (back camera) first
  try {
    await scannerInstance.start(
      { facingMode: "environment" },
      config,
      onDecoded,
      () => {} // pass frame quietly
    );
    return;
  } catch (envError) {
    console.warn("Back camera direct start failed, attempting device enumeration fallback...", envError);
  }

  // Fallback: enumerate cameras
  try {
    const devices = await Html5Qrcode.getCameras();
    if (devices && devices.length > 0) {
      // Pick the last device (typically back camera on mobile) or first device
      const selectedId = devices[devices.length - 1].id;
      await scannerInstance.start(
        selectedId,
        config,
        onDecoded,
        () => {}
      );
      return;
    }
  } catch (deviceError) {
    console.warn("Camera enumeration failed, attempting user-facing camera fallback...", deviceError);
  }

  // Final fallback: user camera
  await scannerInstance.start(
    { facingMode: "user" },
    config,
    onDecoded,
    () => {}
  );
};

export interface ParsedWifiDetails {
  ssid: string;
  password: string;
  securityType: 'WPA' | 'WEP' | 'nopass' | 'WPA2' | 'WPA3' | string;
  hidden: boolean;
  isValidWifi: boolean;
  rawText: string;
}

/**
 * Universal WiFi QR Code String Decoder
 * Compliant with MEBKM / ZXing WiFi QR standard:
 * WIFI:T:WPA;S:MyNetwork;P:MyPassword;H:false;;
 */
export const parseWifiQrString = (rawInput: string): ParsedWifiDetails => {
  const raw = String(rawInput || '').trim();
  const result: ParsedWifiDetails = {
    ssid: '',
    password: '',
    securityType: 'WPA2',
    hidden: false,
    isValidWifi: false,
    rawText: raw
  };

  if (!raw) return result;

  // 1. Standard WIFI: format (WIFI:S:MySSID;T:WPA;P:MyPass;H:false;;)
  if (/^WIFI:/i.test(raw)) {
    result.isValidWifi = true;
    
    // Unescape helper for special characters like \; \: \\ in QR WiFi specs
    const unescapeWifi = (str: string) => {
      return str.replace(/\\([\\;:,"])/g, '$1');
    };

    // Extract fields
    const sMatch = raw.match(/(?:^|;)S:((?:\\;|[^;])*)/i);
    if (sMatch && sMatch[1]) {
      result.ssid = unescapeWifi(sMatch[1].trim());
    }

    const pMatch = raw.match(/(?:^|;)P:((?:\\;|[^;])*)/i);
    if (pMatch && pMatch[1]) {
      result.password = unescapeWifi(pMatch[1].trim());
    }

    const tMatch = raw.match(/(?:^|;)T:((?:\\;|[^;])*)/i);
    if (tMatch && tMatch[1]) {
      const type = tMatch[1].trim().toUpperCase();
      if (type === 'NOPASS') result.securityType = 'nopass';
      else if (type === 'WEP') result.securityType = 'WEP';
      else if (type === 'WPA3') result.securityType = 'WPA3';
      else result.securityType = 'WPA2';
    }

    const hMatch = raw.match(/(?:^|;)H:(true|false)/i);
    if (hMatch && hMatch[1]) {
      result.hidden = hMatch[1].toLowerCase() === 'true';
    }

    return result;
  }

  // 2. JSON Format Check: {"ssid": "...", "password": "...", "security": "..."}
  if ((raw.startsWith('{') && raw.endsWith('}')) || (raw.startsWith('[') && raw.endsWith(']'))) {
    try {
      const obj = JSON.parse(raw);
      if (obj && (obj.ssid || obj.wifi || obj.networkName || obj.SSID)) {
        result.isValidWifi = true;
        result.ssid = String(obj.ssid || obj.wifi || obj.networkName || obj.SSID || '').trim();
        result.password = String(obj.password || obj.pass || obj.pwd || obj.key || '').trim();
        result.securityType = obj.type || obj.security || 'WPA2';
        result.hidden = Boolean(obj.hidden);
        return result;
      }
    } catch {}
  }

  // 3. Router Sticker / Key-Value lines (e.g. "SSID: Net123 \n Password: Pass")
  const lines = raw.split(/\r?\n|;/);
  for (const line of lines) {
    const l = line.trim();
    if (!l) continue;
    const ssidMatch = l.match(/(?:SSID|Network|Wi-?Fi\s*Name)[\s:=]+([^\n;]+)/i);
    if (ssidMatch && ssidMatch[1]) {
      result.ssid = ssidMatch[1].trim();
      result.isValidWifi = true;
    }
    const passMatch = l.match(/(?:Password|Key|Passphrase|PWD|WPA\s*Key)[\s:=]+([^\n;]+)/i);
    if (passMatch && passMatch[1]) {
      result.password = passMatch[1].trim();
      result.isValidWifi = true;
    }
  }

  return result;
};

/**
 * Universal WiFi QR Code String Generator
 * Produces standard: WIFI:T:WPA;S:SSID;P:PASSWORD;H:false;;
 */
export const generateWifiQrString = (config: {
  ssid: string;
  password: string;
  securityType?: string;
  hidden?: boolean;
}): string => {
  const { ssid, password, securityType = 'WPA2', hidden = false } = config;
  const escapeWifi = (str: string) => {
    return (str || '').replace(/([\\;:,"])/g, '\\$1');
  };

  const encType = securityType === 'nopass' || !password ? 'nopass' : securityType === 'WEP' ? 'WEP' : 'WPA';
  const hiddenPart = hidden ? 'H:true;' : '';
  const passPart = encType === 'nopass' ? '' : `P:${escapeWifi(password)};`;

  return `WIFI:T:${encType};S:${escapeWifi(ssid)};${passPart}${hiddenPart};`;
};

