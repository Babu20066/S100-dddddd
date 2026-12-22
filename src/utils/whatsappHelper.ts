import { Booking, User, Seat, AppSettings } from '../../types';
import { formatIST } from '../../UI';

/**
 * Super 100 Intelligent Library - WhatsApp Hinglish Dispatch Generator
 * Generates ultra-professional, friendly, comprehensive Hinglish WhatsApp messages
 * with complete receipt breakdown, seat allotment, shift timings, guidelines, and login credentials.
 */

export interface ReceiptDispatchParams {
  booking: Booking;
  user: User;
  seat?: Seat | null;
  appSettings?: AppSettings | null;
  approverName?: string;
}

export function generateReceiptHinglishWhatsApp(params: ReceiptDispatchParams): string {
  const { booking, user, seat, appSettings, approverName } = params;
  
  const libraryName = (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const studentName = (user.name || 'Member').trim();
  const receiptNo = booking.receiptNo ? `#${booking.receiptNo}` : `#${booking.id.slice(-6).toUpperCase()}`;
  
  // Dates
  const startDateStr = formatIST(booking.startDate, { dateOnly: true });
  const endDateStr = formatIST(booking.endDate, { dateOnly: true });
  
  // Seat & Cabin
  const seatNum = seat?.seatNumber || (booking.seatId && booking.seatId !== 'EXTENSION' ? booking.seatId : 'Roaming / Flexi');
  const cabinName = seat?.cabinId ? `Cabin ${seat.cabinId}` : 'General Hall';
  
  // Shift / Slot
  let shiftInfo = 'Full Day (24x7)';
  if (booking.slotTime || booking.shiftType) {
    shiftInfo = `${booking.shiftType || ''} (${booking.slotTime || ''})`.trim();
  } else if (booking.bookingType === 'TEMPORARY') {
    shiftInfo = 'Flexible / Temporary Slot';
  }
  
  // Pricing Breakdown & Discount Calculation
  const isTemp = booking.memberstypetp === 'TEMPORARY' || booking.bookingType === 'TEMPORARY';
  const standardMonthlyRate = seat?.price || (isTemp ? (appSettings?.temporarypricet || 400) : (appSettings?.permanentpricep || 400));
  
  let months = booking.durationMonths || 1;
  if (!booking.durationMonths) {
    const s = new Date(booking.startDate).getTime();
    const e = new Date(booking.endDate).getTime();
    const days = Math.ceil(Math.abs(e - s) / (1000 * 60 * 60 * 24));
    months = days > 5 ? Math.max(1, Math.round(days / 30)) : 1;
  }
  
  let grossAmount = standardMonthlyRate * months;
  if (grossAmount < booking.amount) {
    grossAmount = booking.amount;
  }
  const paidAmount = booking.amount;
  const discountAmount = Math.max(0, grossAmount - paidAmount);
  
  // Installment Details (if applicable)
  const hasInstallmentPlan = Boolean(booking.hasInstallments || (booking.dueAmount !== undefined && booking.dueAmount > 0) || (booking.installments && booking.installments.length > 0));
  const totalAgreedFee = booking.totalFeeAmount || booking.amount;
  const totalPaidSoFar = booking.paidAmount !== undefined ? booking.paidAmount : booking.amount;
  const balanceDue = Number(booking.dueAmount || 0);
  const nextDueDateStr = booking.nextDueDate ? formatIST(booking.nextDueDate, { dateOnly: true }) : '';
  
  // Payment Details
  const paymentMode = booking.paymentMode || 'CASH';
  let paymentDetails = `• *Payment Mode (भुगतान माध्यम):* ${paymentMode}`;
  if (paymentMode === 'SPLIT') {
    paymentDetails += ` (Cash: ₹${booking.cashAmount || 0} + Online: ₹${booking.onlineAmount || 0})`;
  }
  if (booking.upiReference) {
    paymentDetails += `\n• *UPI Ref / Txn ID:* ${booking.upiReference}`;
  }
  if (booking.paymentName) {
    paymentDetails += `\n• *Payer Name:* ${booking.paymentName}`;
  }

  // App / Portal Link
  const portalLink = appSettings?.Sharelink || appSettings?.shareapp || window.location.origin;
  const helpdeskPhone = appSettings?.owner_contact_phone || '9876543210';
  const helpdeskEmail = appSettings?.developer_email || 'support@super100.com';
  
  const isCancelled = booking.status === 'CANCELLED';

  if (isCancelled) {
    try {
      const custom = getStoredWhatsAppTemplates();
      if (custom && custom.cancellationReceipt) {
        return compileWhatsAppTemplate(custom.cancellationReceipt, {
          libraryName,
          name: studentName,
          phone: user.phone,
          receiptNo,
          seatNumber: seatNum,
          cabin: cabinName,
          cancellationDate: booking.cancelledAt ? formatIST(booking.cancelledAt) : formatIST(new Date().toISOString()),
          reason: booking.cancellationReason || 'Left Library / पुस्तकालय छोड़ दिया',
          refundAmount: booking.refundAmount ? `₹${booking.refundAmount} (${booking.refundPaymentMode || 'CASH'})` : '₹0 (No Refund)',
          approverName: booking.cancelledByName || approverName || 'Management Desk',
          helpline: helpdeskPhone,
          portalLink
        });
      }
    } catch (e) {}

    return `
🛑 *${libraryName} - MEMBERSHIP CANCELLATION DOSSIER / निरस्तीकरण रसीद* 📋
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *${studentName} ji*,
Aapka library membership account cancel/terminate kar diya gaya hai. Cancellation ka aadhikarik vivaran niche diya gaya hai:

📄 *CANCELLATION DETAILS / निरस्तीकरण विवरण:*
• *Receipt No (रसीद सं.):* ${receiptNo}
• *Student Name:* *${studentName}*
• *Mobile No:* +91 ${user.phone}
• *Seat / Cabin:* Seat ${seatNum} (${cabinName})
• *Cancellation Date:* ${booking.cancelledAt ? formatIST(booking.cancelledAt) : formatIST(new Date().toISOString())}
• *Reason (कारण):* ${booking.cancellationReason || 'Left Library / पुस्तकालय छोड़ दिया'}
• *Refund Amount (रिफंड राशि):* ${booking.refundAmount ? `₹${booking.refundAmount} (${booking.refundPaymentMode || 'CASH'})` : '₹0 (No Refund)'}
• *Authorized By:* ${booking.cancelledByName || approverName || 'Management Desk'}

📞 *Support Desk:* +91 ${helpdeskPhone}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim();
  }

  // Active Receipt - Check stored custom template first
  try {
    const custom = getStoredWhatsAppTemplates();
    if (custom && custom.officialReceipt) {
      return compileWhatsAppTemplate(custom.officialReceipt, {
        libraryName,
        name: studentName,
        studentName,
        phone: user.phone,
        username: user.username || user.phone,
        pin: user.pin || '••••',
        receiptNo,
        seatNumber: seatNum,
        cabin: cabinName,
        shift: shiftInfo,
        startDate: startDateStr,
        endDate: endDateStr,
        plan: booking.id.startsWith('b-ext-') ? 'Membership Extension (विस्तार)' : (booking.bookingType || 'Standard Monthly'),
        standardMonthlyRate: String(standardMonthlyRate),
        grossAmount: String(grossAmount),
        discountAmount: discountAmount > 0 ? String(discountAmount) : '0',
        amount: String(paidAmount),
        totalFee: String(totalAgreedFee),
        paidTillDate: String(totalPaidSoFar),
        dueAmount: String(balanceDue),
        nextDueDate: nextDueDateStr || 'NIL',
        paymentMode,
        paymentDetails,
        portalLink,
        helpline: helpdeskPhone,
        approverName: approverName || 'Management Desk'
      });
    }
  } catch (e) {}

  return `
🏛️ *${libraryName}* 📚
✨ *OFFICIAL DIGITAL RECEIPT / आधिकारिक डिजिटल रसीद* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *${studentName} ji*,
Aapki library fee ka bhugtan safaltapoorvak receive ho gaya hai. Aapki official digital fee receipt aur seat allotment ki full details niche di gayi hain:

📋 *1. RECEIPT & STUDENT DETAILS (रसीद एवं छात्र विवरण):*
• *Receipt Serial (रसीद सं.):* *${receiptNo}*
• *Student Name (छात्र का नाम):* *${studentName}*
• *Registered Mobile No:* +91 ${user.phone}
• *Student ID / Username:* @${user.username || user.phone}
• *Membership Plan:* ${booking.id.startsWith('b-ext-') ? 'Membership Extension (विस्तार)' : (booking.bookingType || 'Standard Monthly')} (${months} Month(s))

🪑 *2. SEAT & TIMING ALLOCATION (सीट एवं शिफ्ट विवरण):*
• *Allocated Seat No (सीट सं.):* *Seat ${seatNum}*
• *Cabin / Zone:* *${cabinName}*
• *Shift / Time Slot:* *${shiftInfo}*

📅 *3. VALIDITY HORIZON (मेम्बरशिप वैधता अवधि):*
• *Start Date (प्रारंभ तिथि):* ${startDateStr}
• *Valid Till (समाप्ति तिथि):* *${endDateStr}*

💰 *4. FEE & PAYMENT BREAKDOWN (शुल्क एवं छूट विवरण):*
• *Standard Monthly Rate:* ₹${standardMonthlyRate} / Month
• *Gross Subtotal (मानक कुल शुल्क):* ₹${grossAmount}
${discountAmount > 0 ? `• *Special Offer Discount (विशेष छूट):* *-₹${discountAmount}* ✅\n` : ''}• *THIS RECEIPT AMOUNT (जमा की गई राशि):* *₹${paidAmount}*
${paymentDetails}
${hasInstallmentPlan ? `
📊 *FEE INSTALLMENT & BALANCE (किश्त एवं बकाया स्थिति):*
• *Total Plan Fee (कुल तय शुल्क):* ₹${totalAgreedFee}
• *Total Paid Till Date (कुल जमा राशि):* ₹${totalPaidSoFar}
• *Remaining Due (शेष बकाया किश्त):* *₹${balanceDue}* ${balanceDue > 0 ? '⚠️ [PENDING]' : '✅ [CLEARED]'}
${balanceDue > 0 && nextDueDateStr ? `• *Next Installment Due Date (किश्त अंतिम तिथि):* *${nextDueDateStr}*\n` : ''}${booking.installmentNotes ? `• *Note:* ${booking.installmentNotes}\n` : ''}` : `• *Balance Due (बकाया राशि):* *₹0 (NIL)* [PAID IN FULL]\n`}

🔐 *5. DIGITAL ACCESS & STUDENT LOGIN (ऑनलाइन पोर्टल लॉगिन):*
• *Portal Link:* ${portalLink}
• *Login ID:* *${user.phone}*
• *Access PIN:* *${user.pin || '••••'}*
_(Is link par click karke aap apna digital ID card, seat status aur active receipts anytime download kar sakte hain.)_

📜 *6. IMPORTANT LIBRARY GUIDELINES (जरूरी नियम):*
1. Library me hamesha shanti (pin-drop silence) banaye rakhein.
2. Apni allotted seat (${seatNum}) par hi adhyayan karein.
3. Entry aur exit ke samay apna digital ID card show karein.
4. Library property aur high-speed Wi-Fi ka uchit upyog karein.

📞 *Helpdesk & Inquiries / सहायता संपर्क:*
• Helpline Phone: +91 ${helpdeskPhone}
• Support Email: ${helpdeskEmail}
• Authorized Signatory: *${approverName || 'Management Desk'}*

_Thank you for choosing ${libraryName}! Aapke ujjwal bhavishya aur safalta ki hardik shubhkamnayein!_ 🎯📖
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim();
}

export interface ExpiryDispatchParams {
  booking?: Booking;
  user?: User;
  seat?: Seat | null;
  appSettings?: AppSettings | null;
  memberName?: string;
  username?: string;
  pin?: string;
  phone?: string;
  appName?: string;
  expiryDate?: string;
  seatLabel?: string;
  planName?: string;
  amount?: number;
  shareLink?: string;
}

export function generateExpiryHinglishWhatsApp(params: ExpiryDispatchParams): string {
  const libraryName = (params.appName || params.appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const studentName = (params.memberName || params.user?.name || 'Member').trim();
  const endDateStr = params.expiryDate ? formatIST(params.expiryDate, { dateOnly: true }) : (params.booking?.endDate ? formatIST(params.booking.endDate, { dateOnly: true }) : 'N/A');
  const seatNum = params.seatLabel || params.seat?.seatNumber || (params.booking?.seatId && params.booking.seatId !== 'EXTENSION' ? params.booking.seatId : 'Assigned Seat');
  
  const now = new Date();
  const rawEndDate = params.expiryDate || params.booking?.endDate;
  const end = rawEndDate ? new Date(rawEndDate) : now;
  const isAlreadyExpired = end < now;
  const diffDays = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  
  const portalLink = params.shareLink || params.appSettings?.Sharelink || params.appSettings?.shareapp || window.location.origin;
  const helpdeskPhone = params.appSettings?.owner_contact_phone || '9876543210';
  const statusText = isAlreadyExpired ? '🔴 EXPIRED (नवीनीकरण अपेक्षित)' : '🟡 RENEWAL DUE';

  // Check custom template first
  try {
    const custom = getStoredWhatsAppTemplates();
    if (custom && custom.expiryAlert) {
      return compileWhatsAppTemplate(custom.expiryAlert, {
        libraryName,
        name: studentName,
        phone: params.phone || params.user?.phone || '',
        seatNumber: seatNum,
        expiryDate: endDateStr,
        daysLeft: isAlreadyExpired ? '0' : String(Math.max(0, diffDays)),
        status: statusText,
        portalLink,
        helpline: helpdeskPhone
      });
    }
  } catch (e) {}

  return `
⚠️ *${libraryName} - MEMBERSHIP ${isAlreadyExpired ? 'EXPIRY ALERT' : 'RENEWAL REMINDER'} / नवीनीकरण सूचना* ⚠️
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *${studentName} ji*,

Aapki library membership ki validity *${endDateStr}* ko ${isAlreadyExpired ? 'khatam ho chuki hai' : 'samapt hone wali hai'}.

📋 *CURRENT ALLOCATION DETAILS:*
• *Student Name:* *${studentName}*
• *Mobile No:* +91 ${params.phone || params.user?.phone || ''}
• *Current Seat:* *${seatNum}*
• *Validity End Date:* *${endDateStr}*
• *Current Status:* ${statusText}

Aapki padhai me koi badha na aaye aur aapki favorite seat kisi anya student ko re-allocate na ho, iske liye kripya samay par apna membership plan renew karwa lein.

🔗 *ONLINE RENEWAL / PORTAL LINK:*
${portalLink}

📞 *Management Desk Contact:* +91 ${helpdeskPhone}

_Super 100 Library me aapka swagat hamesha bana rahe._ 📚
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim();
}

export interface IDCardDispatchParams {
  user?: User;
  seat?: Seat | null;
  activeBooking?: Booking | null;
  appSettings?: AppSettings | null;
  memberName?: string;
  username?: string;
  pin?: string;
  phone?: string;
  appName?: string;
  seatLabel?: string;
  planName?: string;
  validTill?: string;
  shareLink?: string;
}

export function generateIDCardHinglishWhatsApp(params: IDCardDispatchParams): string {
  const libraryName = (params.appName || params.appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const studentName = (params.memberName || params.user?.name || 'Member').trim();
  const seatNum = params.seatLabel || params.seat?.seatNumber || (params.activeBooking?.seatId && params.activeBooking.seatId !== 'EXTENSION' ? params.activeBooking.seatId : 'Roaming / Flexi');
  
  const rawValid = params.validTill || params.activeBooking?.endDate;
  const validUntilStr = rawValid ? formatIST(rawValid, { dateOnly: true }) : 'Active Enrollment';
  const portalLink = params.shareLink || params.appSettings?.Sharelink || params.appSettings?.shareapp || window.location.origin;
  const helpdeskPhone = params.appSettings?.owner_contact_phone || '9876543210';
  const phone = params.phone || params.user?.phone || '';
  const pin = params.pin || params.user?.pin || '••••';
  const username = params.username || params.user?.username || phone;

  try {
    const custom = getStoredWhatsAppTemplates();
    if (custom && custom.idCard) {
      return compileWhatsAppTemplate(custom.idCard, {
        libraryName,
        name: studentName,
        username,
        phone,
        seatNumber: seatNum,
        endDate: validUntilStr,
        pin,
        portalLink,
        helpline: helpdeskPhone
      });
    }
  } catch (e) {}

  return `
🪪 *${libraryName} - OFFICIAL DIGITAL ID PASS / डिजिटल पहचान पत्र* 🌟
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *${studentName} ji*,
Aapka verified digital member identity pass successfully generate ho gaya hai.

👤 *MEMBER PROFILE (पहचान विवरण):*
• *Student Name:* *${studentName}*
• *Member ID / Roll:* #${username}
• *Mobile:* +91 ${phone}
• *Allotted Seat:* *${seatNum}*
• *Membership Valid Till:* *${validUntilStr}*
• *Security Status:* ✅ Authorized Verified Member

🔑 *ONLINE ACCESS & CREDENTIALS:*
• *Portal URL:* ${portalLink}
• *Login ID:* *${phone}*
• *Access PIN:* *${pin}*

📌 *NOTE:*
Kripya is message aur ID pass ko apne phone me surakshit rakhein. Library entry gate par verification hetu digital pass prastut karein.

📞 *Helpdesk Contact:* +91 ${helpdeskPhone}

_Wishing you peaceful and focused learning!_ 📖✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim();
}

export const generateMemberPassHinglishWhatsApp = generateIDCardHinglishWhatsApp;

export function openWhatsAppDirect(phone: string | number | undefined, message: string) {
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  const finalPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;
  const encoded = encodeURIComponent(message);
  window.open(`https://wa.me/${finalPhone}?text=${encoded}`, '_blank');
}

export const openWhatsAppMessage = openWhatsAppDirect;

// ==========================================
// DYNAMIC & CUSTOMIZABLE WHATSAPP TEMPLATES
// ==========================================

export interface WhatsAppCustomTemplates {
  // 1. Admission & Onboarding
  activation: string;
  registrationApproved: string;
  idCard: string;

  // 2. Billing, Receipts & Installments
  officialReceipt: string;
  feeInstallmentReceipt: string;
  installmentReminder: string;
  renewal: string;
  extensionApproved: string;
  cancellationReceipt: string;

  // 3. Operational, Vacancy & Notices
  expiryAlert: string;
  vacancyAuditReport: string;
  dailyTaskFollowup: string;
  seatShiftNotice: string;
  seatVacateNotice: string;
  memberRegistry: string;
}

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppCustomTemplates = {
  activation: `
🏛️ *{libraryName}* 📚
✨ *OFFICIAL MEMBERSHIP ACTIVATION & RECEIPT* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapki library membership safaltapoorvak activate kar di gayi hai. Aapki raseed aur seat details niche di gayi hain:

📋 *TRANSACTION & SEAT ALLOCATION:*
• *Receipt No:* *{receiptNo}*
• *Student Name:* *{name}*
• *Allotted Seat:* *Seat {seatNumber}* ({cabin})
• *Membership Plan:* *{plan}*
• *Start Date:* {startDate}
• *Valid Till:* *{endDate}*
• *Amount Paid:* *₹{amount}* ({paymentMode})

🔐 *LOGIN & DIGITAL CREDENTIALS:*
• *Portal URL:* {portalLink}
• *Login ID:* *{phone}*
• *Security PIN:* *{pin}*

📌 *LIBRARY RULES:*
1. Library me pin-drop silence banaye rakhein.
2. Apni allotted seat par hi padhai karein.
3. Entry ke samay digital pass show karein.

📞 *Support Desk:* +91 {helpline}
• *Approved By:* {approverName}

_Aapke ujjwal bhavishya ki hardik shubhkamnayein!_ 🎯📖
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  registrationApproved: `
🎉 *{libraryName}* 📚
✨ *ONLINE ADMISSION APPROVED / प्रवेश स्वीकृत* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Badhai ho! Aapka online registration request safaltapoorvak approve kar diya gaya hai.

👤 *ADMISSION PROFILE:*
• *Student Name:* *{name}*
• *Registered Mobile:* +91 {phone}
• *User ID:* @{username}
• *Allotted Seat:* *Seat {seatNumber}* ({cabin})
• *Shift / Time:* {shift}

🔐 *ONLINE STUDENT PORTAL ACCESS:*
• *Portal URL:* {portalLink}
• *Login Phone:* *{phone}*
• *Access PIN:* *{pin}*

Kripya portal par login karke apna digital ID card prapt karein.

📞 *Library Desk:* +91 {helpline}
• *Authorized By:* {approverName}

_Welcome to {libraryName} family! Shandar padhai karein._ 🎯📖
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  idCard: `
🪪 *{libraryName} - OFFICIAL DIGITAL ID PASS / डिजिटल पहचान पत्र* 🌟
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapka verified digital member identity pass successfully generate ho gaya hai.

👤 *MEMBER PROFILE:*
• *Student Name:* *{name}*
• *Member ID:* #{username}
• *Mobile:* +91 {phone}
• *Allotted Seat:* *Seat {seatNumber}*
• *Valid Till:* *{endDate}*
• *Status:* ✅ Verified Active Member

🔑 *LOGIN ACCESS:*
• *Portal URL:* {portalLink}
• *Login ID:* *{phone}*
• *PIN:* *{pin}*

📞 *Helpdesk Contact:* +91 {helpline}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  officialReceipt: `
🏛️ *{libraryName}* 📚
✨ *OFFICIAL DIGITAL FEE RECEIPT / आधिकारिक शुल्क रसीद* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapki library fee ka bhugtan safaltapoorvak receive ho gaya hai. Vivaran nimn prakar hai:

📋 *1. RECEIPT & STUDENT DETAILS:*
• *Receipt No:* *{receiptNo}*
• *Student Name:* *{name}*
• *Registered Mobile:* +91 {phone}
• *Student ID:* @{username}
• *Membership Plan:* {plan}

🪑 *2. SEAT & TIMING ALLOCATION:*
• *Allocated Seat:* *Seat {seatNumber}* ({cabin})
• *Shift / Slot:* {shift}
• *Validity Horizon:* {startDate} se *{endDate}* tak

💰 *3. FEE & PAYMENT SUMMARY:*
• *Total Paid:* *₹{amount}* [PAID IN FULL]
• *Payment Mode:* {paymentMode}
• *Balance Due:* ₹0 (NIL)

🔐 *4. DIGITAL PORTAL ACCESS:*
• *Portal Link:* {portalLink}
• *Login ID:* *{phone}* | *PIN:* *{pin}*

📞 *Helpdesk & Authorized Desk:*
• Helpline Phone: +91 {helpline}
• Authorized Desk: *{approverName}*

_Thank you for choosing {libraryName}! Shandar padhai karein._ 🎯📖
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  renewal: `
🚀 *{libraryName}* 📚
✨ *MEMBERSHIP RENEWAL CONFIRMATION / नवीनीकरण रसीद* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapka membership plan safaltapoorvak renew ho gaya hai!

📋 *RENEWAL DETAILS:*
• *Receipt No:* *{receiptNo}*
• *Student Name:* *{name}*
• *Seat No:* *Seat {seatNumber}*
• *Renewed Plan:* *{plan}*
• *Amount Paid:* *₹{amount}* ({paymentMode})
• *Extended Till:* *{endDate}*

🔐 *ONLINE ACCESS:*
• *Portal URL:* {portalLink}
• *Login ID:* *{phone}*
• *PIN:* *{pin}*

📞 *Management Desk:* +91 {helpline}
• *Renewed By:* {approverName}

_Padhai nirantar jaari rakhein aur safalta haasil karein!_ 🎯
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  extensionApproved: `
⚡ *{libraryName}* 📚
✨ *MEMBERSHIP EXTENSION APPROVED / विस्तार स्वीकृत* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapka membership extension anurodh approve kar diya gaya hai.

📋 *EXTENSION CONFIRMATION:*
• *Student Name:* *{name}*
• *Seat No:* *Seat {seatNumber}*
• *Approved Plan:* *{plan}*
• *Amount Paid:* *₹{amount}*
• *Extended Till:* *{endDate}*
• *Receipt Serial:* *{receiptNo}*

🔗 *STUDENT PORTAL:*
{portalLink}

📞 *Helpdesk:* +91 {helpline}
• *Approved By:* {approverName}

_Aapki seat surakshit hai. Nirantar adhyayan karte rahein._ 🎯📖
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  cancellationReceipt: `
🛑 *{libraryName} - MEMBERSHIP CANCELLATION DOSSIER / निरस्तीकरण रसीद* 📋
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapka library membership account cancel/terminate kar diya gaya hai. Cancellation ka aadhikarik vivaran niche diya gaya hai:

📄 *CANCELLATION DETAILS:*
• *Receipt No:* *{receiptNo}*
• *Student Name:* *{name}*
• *Mobile No:* +91 {phone}
• *Seat / Cabin:* Seat {seatNumber} ({cabin})
• *Cancellation Date:* {cancellationDate}
• *Reason (कारण):* {reason}
• *Refund Amount:* {refundAmount}
• *Authorized By:* {approverName}

📞 *Support Desk:* +91 {helpline}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  expiryAlert: `
⚠️ *{libraryName} - MEMBERSHIP EXPIRY ALERT / नवीनीकरण सूचना* ⚠️
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,

Aapki library membership ki validity *{expiryDate}* ko samapt hone wali hai.

📋 *CURRENT ALLOCATION DETAILS:*
• *Student Name:* *{name}*
• *Registered Mobile:* +91 {phone}
• *Current Seat:* *Seat {seatNumber}*
• *Validity End Date:* *{expiryDate}*
• *Current Status:* *{status}*

Kripya samay par apna plan renew karwa lein taki aapki seat kisi anya student ko allot na ho aur padhai uninterrupted rahe.

🔗 *RENEW ONLINE:*
{portalLink}

📞 *Management Helpline:* +91 {helpline}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  seatShiftNotice: `
🔄 *{libraryName}* 📚
✨ *SEAT / SHIFT ALLOCATION CHANGE / सीट परिवर्तन सूचना* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapki adhyayan seat / shift safaltapoorvak update kar di gayi hai:

🪑 *SEAT UPDATE DETAILS:*
• *Student Name:* *{name}*
• *Previous Seat (पूर्व सीट):* *Seat {oldSeat}*
• *NEW ALLOCATED SEAT (नई सीट):* *Seat {seatNumber}*
• *Cabin / Zone:* *{cabin}*
• *Effective Shift:* {shift}
• *Updated Date:* {effectiveDate}

Kripya kal se apni nayi seat ({seatNumber}) par hi baithein aur shanti banaye rakhein.

🔗 *VERIFY ON PORTAL:*
{portalLink}

📞 *Desk Coordinator:* +91 {helpline}
• *Processed By:* {approverName}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  seatVacateNotice: `
🚪 *{libraryName}* 📚
✨ *SEAT VACATE & EXIT CLEARANCE / सीट वेकेशन रसीद* ✨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,
Aapke dwara seat vacate karne ka anurodh safaltapoorvak complete ho gaya hai:

📋 *VACATE CLEARANCE RECORD:*
• *Student Name:* *{name}*
• *Vacated Seat No:* *Seat {seatNumber}* ({cabin})
• *Vacate Date:* {vacateDate}
• *Reason:* {reason}
• *Security Deposit Status:* {depositRefund}
• *Library Dues:* NIL (All Clear ✅)

{libraryName} me aapka samay aashapoorvak laabhdayak raha hoga. Aapke aage ke career aur safalta ke liye hamari dheron shubhkamnayein!

📞 *Helpdesk Contact:* +91 {helpline}
• *Authorized By:* {approverName}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  memberRegistry: `
📢 *{libraryName} - OFFICIAL NOTIFICATION / छात्र सूचना* 📖
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Namaste *{name} ji*,

{customMessage}

👤 *STUDENT REGISTRY RECORD:*
• *Member Name:* *{name}*
• *Roll / ID:* #{username}
• *Registered Seat:* *Seat {seatNumber}*
• *Status:* *{status}*
• *Membership Expiry:* *{expiryDate}*

🔗 *STUDENT PORTAL:*
{portalLink}

📞 *Library Desk:* +91 {helpline}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  feeInstallmentReceipt: `
🏛️ *{libraryName}*
🧾 *किश्त भुगतान रसीद (FEE INSTALLMENT RECEIPT)*
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
नमस्ते *{name}* जी,
आपकी किश्त राशि *₹{amount}* सफलतापूर्वक प्राप्त हुई।

📋 *सीट व रसीद विवरण:*
• *रसीद सं.:* *{receiptNo}*
• *आवंटित सीट:* *Seat {seatNumber}* ({cabin})
• *भुगतान माध्यम:* {paymentMode}

📊 *खाता व किश्त विवरण (Installment Ledger):*
• *कुल तय शुल्क:* ₹{totalFee}
• *अब तक कुल जमा:* *₹{paidTillDate}* ({installmentBreakdown})
• *शेष बकाया:* *₹{dueAmount}*
• *अगली देय तिथि:* *{nextDueDate}*

धन्यवाद!
- *{libraryName}* | 📞 +91 {helpline}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  installmentReminder: `
📢 *{libraryName} - किश्त भुगतान रिमाइंडर (DUES NOTICE)*
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
नमस्ते *{name}* जी,
आपकी सदस्यता (Seat *{seatNumber}*) की अगली शुल्क किश्त देय है।

💰 *बकाया विवरण:*
• *कुल तय शुल्क:* ₹{totalFee}
• *जमा राशि:* ₹{paidTillDate} ({installmentBreakdown})
• *शेष बकाया राशि:* *₹{dueAmount}*
• *देय तिथि (Due Date):* *{nextDueDate}*

कृपया नियत तिथि से पहले किश्त जमा कर रसीद प्राप्त करें।
🔗 पोर्टल: {portalLink} | 📞 +91 {helpline}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  vacancyAuditReport: `
📌 *{libraryName} - वेकेंसी व नवीनीकरण सूचना (VACANCY AUDIT)*
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
नमस्ते *{name}* जी 🙏,

आपकी *{plan}* सदस्यता (Seat *{seatNumber}* • {cabin}) दिनांक *{expiryDate}* ({daysLeft}) को समाप्त हो रही है / हो चुकी है।

कृपया अपनी सीट सुरक्षित रखने हेतु शीघ्र नवीनीकरण कराएं या रिप्लाई कर सूचित करें।

📞 *संपर्क:* +91 {helpline}
- *{libraryName}*
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim(),

  dailyTaskFollowup: `
⚡ *{libraryName} - दैनिक सदस्यता फॉलो-अप*
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
नमस्ते *{name}* जी,
सीट *#{seatNumber}* पर आपकी सदस्यता अवधि *{expiryDate}* को पूर्ण हो रही है।

निरंतर अध्ययन हेतु समय पर रिन्यूअल कराएं। किसी भी सहायता हेतु संपर्क करें: +91 {helpline}
🔗 {portalLink}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`.trim()
};

export const WHATSAPP_TEMPLATES_STORAGE_KEY = 's100_custom_whatsapp_templates_v1';
export const WHATSAPP_USER_TEMPLATES_PREFIX = 's100_custom_whatsapp_templates_user_v1_';
export const EVENT_WHATSAPP_TEMPLATES_UPDATED = 's100-whatsapp-templates-updated';

function resolveActiveUserIdForWa(explicitUserId?: string): string | null {
  if (explicitUserId && String(explicitUserId).trim()) return String(explicitUserId).trim();
  try {
    const uid = localStorage.getItem('SUPER100_USER_ID');
    return uid && uid.trim() ? uid.trim() : null;
  } catch {
    return null;
  }
}

export function getStoredWhatsAppTemplates(userId?: string): WhatsAppCustomTemplates {
  try {
    const uid = resolveActiveUserIdForWa(userId);
    const userRaw = uid ? localStorage.getItem(`${WHATSAPP_USER_TEMPLATES_PREFIX}${uid}`) : null;
    const globalRaw = localStorage.getItem(WHATSAPP_TEMPLATES_STORAGE_KEY);
    const merged: WhatsAppCustomTemplates = { ...DEFAULT_WHATSAPP_TEMPLATES };

    if (globalRaw) {
      Object.assign(merged, JSON.parse(globalRaw));
    }
    if (userRaw) {
      Object.assign(merged, JSON.parse(userRaw));
    }
    return merged;
  } catch (e) {
    console.error('Failed to load custom whatsapp templates', e);
  }
  return { ...DEFAULT_WHATSAPP_TEMPLATES };
}

export function saveStoredWhatsAppTemplates(
  templates: Partial<WhatsAppCustomTemplates>,
  userId?: string,
  alsoSaveGlobal: boolean = true
): WhatsAppCustomTemplates {
  const uid = resolveActiveUserIdForWa(userId);
  const current = getStoredWhatsAppTemplates(uid || undefined);
  const updated: WhatsAppCustomTemplates = {
    ...current,
    ...templates
  };
  try {
    if (uid) {
      localStorage.setItem(`${WHATSAPP_USER_TEMPLATES_PREFIX}${uid}`, JSON.stringify(updated));
    }
    if (alsoSaveGlobal || !uid) {
      localStorage.setItem(WHATSAPP_TEMPLATES_STORAGE_KEY, JSON.stringify(updated));
    }
    window.dispatchEvent(new CustomEvent(EVENT_WHATSAPP_TEMPLATES_UPDATED, { detail: { userId: uid || 'global', templates: updated } }));
  } catch (e) {
    console.error('Failed to save custom whatsapp templates', e);
  }
  return updated;
}

export function resetStoredWhatsAppTemplates(userId?: string, resetGlobal: boolean = true): WhatsAppCustomTemplates {
  try {
    const uid = resolveActiveUserIdForWa(userId);
    if (uid) {
      localStorage.removeItem(`${WHATSAPP_USER_TEMPLATES_PREFIX}${uid}`);
    }
    if (resetGlobal) {
      localStorage.removeItem(WHATSAPP_TEMPLATES_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(EVENT_WHATSAPP_TEMPLATES_UPDATED, { detail: { userId: uid || 'global', templates: { ...DEFAULT_WHATSAPP_TEMPLATES } } }));
  } catch (e) {}
  return { ...DEFAULT_WHATSAPP_TEMPLATES };
}

export function compileWhatsAppTemplate(template: string, vars: Record<string, string | number | undefined | null>): string {
  if (!template) return '';
  let compiled = template;
  Object.entries(vars).forEach(([key, val]) => {
    const regex = new RegExp(`\\{${key}\\}`, 'g');
    compiled = compiled.replace(regex, val !== undefined && val !== null ? String(val) : '');
  });
  return compiled.trim();
}

export function generateRegistrationApprovedHinglishWhatsApp(params: {
  user: User;
  seat?: Seat | null;
  appSettings?: AppSettings | null;
  approverName?: string;
  shiftInfo?: string;
}): string {
  const { user, seat, appSettings, approverName, shiftInfo } = params;
  const libraryName = (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const studentName = (user.name || 'Member').trim();
  const seatNum = seat?.seatNumber || (user as any).seatNumber ? String((user as any).seatNumber) : 'Assigned Seat';
  const cabinName = seat?.cabinId ? `Cabin ${seat.cabinId}` : 'General Hall';
  const portalLink = appSettings?.Sharelink || appSettings?.shareapp || window.location.origin;
  const helpdeskPhone = appSettings?.owner_contact_phone || '9876543210';
  const shift = shiftInfo || ((user as any).slot ? String((user as any).slot) : 'Full Day');

  const custom = getStoredWhatsAppTemplates();
  const template = custom?.registrationApproved || DEFAULT_WHATSAPP_TEMPLATES.registrationApproved;

  return compileWhatsAppTemplate(template, {
    libraryName,
    name: studentName,
    phone: user.phone || '',
    username: user.username || user.phone || '',
    pin: user.pin || '••••',
    seatNumber: seatNum,
    cabin: cabinName,
    shift,
    portalLink,
    helpline: helpdeskPhone,
    approverName: approverName || 'Management Desk'
  });
}

export function generateExtensionApprovedHinglishWhatsApp(params: {
  user: User;
  booking: Booking;
  seat?: Seat | null;
  appSettings?: AppSettings | null;
  approverName?: string;
}): string {
  const { user, booking, seat, appSettings, approverName } = params;
  const libraryName = (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const studentName = (user.name || 'Member').trim();
  const seatNum = seat?.seatNumber || (booking.seatId && booking.seatId !== 'EXTENSION' ? booking.seatId : 'Assigned Seat');
  const portalLink = appSettings?.Sharelink || appSettings?.shareapp || window.location.origin;
  const helpdeskPhone = appSettings?.owner_contact_phone || '9876543210';
  const receiptNo = booking.receiptNo ? `#${booking.receiptNo}` : `#${booking.id.slice(-6).toUpperCase()}`;
  const endDateStr = formatIST(booking.endDate, { dateOnly: true });

  const custom = getStoredWhatsAppTemplates();
  const template = custom?.extensionApproved || DEFAULT_WHATSAPP_TEMPLATES.extensionApproved;

  return compileWhatsAppTemplate(template, {
    libraryName,
    name: studentName,
    phone: user.phone || '',
    seatNumber: seatNum,
    plan: booking.bookingType || 'Membership Extension (विस्तार)',
    amount: String(booking.amount ?? (booking as any).paidAmount ?? (booking as any).finalAmount ?? 0),
    endDate: endDateStr,
    newEndDate: endDateStr,
    receiptNo,
    portalLink,
    helpline: helpdeskPhone,
    approverName: approverName || 'Management Desk'
  });
}

export function generateSeatShiftHinglishWhatsApp(params: {
  user: User;
  oldSeat: string | number;
  newSeat: string | number;
  cabin?: string;
  shift?: string;
  appSettings?: AppSettings | null;
  approverName?: string;
}): string {
  const { user, oldSeat, newSeat, cabin, shift, appSettings, approverName } = params;
  const libraryName = (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const studentName = (user.name || 'Member').trim();
  const portalLink = appSettings?.Sharelink || appSettings?.shareapp || window.location.origin;
  const helpdeskPhone = appSettings?.owner_contact_phone || '9876543210';

  const custom = getStoredWhatsAppTemplates();
  const template = custom?.seatShiftNotice || DEFAULT_WHATSAPP_TEMPLATES.seatShiftNotice;

  return compileWhatsAppTemplate(template, {
    libraryName,
    name: studentName,
    phone: user.phone || '',
    oldSeat: String(oldSeat),
    seatNumber: String(newSeat),
    cabin: cabin || 'General Hall',
    shift: shift || 'Current Shift',
    effectiveDate: formatIST(new Date().toISOString(), { dateOnly: true }),
    portalLink,
    helpline: helpdeskPhone,
    approverName: approverName || 'Management Desk'
  });
}

export function generateSeatVacateHinglishWhatsApp(params: {
  user: User;
  seatNumber: string | number;
  cabin?: string;
  reason?: string;
  depositRefund?: string;
  appSettings?: AppSettings | null;
  approverName?: string;
}): string {
  const { user, seatNumber, cabin, reason, depositRefund, appSettings, approverName } = params;
  const libraryName = (appSettings?.app_name || 'SUPER 100 LIBRARY').toUpperCase();
  const studentName = (user.name || 'Member').trim();
  const portalLink = appSettings?.Sharelink || appSettings?.shareapp || window.location.origin;
  const helpdeskPhone = appSettings?.owner_contact_phone || '9876543210';

  const custom = getStoredWhatsAppTemplates();
  const template = custom?.seatVacateNotice || DEFAULT_WHATSAPP_TEMPLATES.seatVacateNotice;

  return compileWhatsAppTemplate(template, {
    libraryName,
    name: studentName,
    phone: user.phone || '',
    seatNumber: String(seatNumber),
    cabin: cabin || 'General Hall',
    vacateDate: formatIST(new Date().toISOString(), { dateOnly: true }),
    reason: reason || 'Course Completed / Relocation',
    depositRefund: depositRefund || 'Refunded / Cleared',
    portalLink,
    helpline: helpdeskPhone,
    approverName: approverName || 'Management Desk'
  });
}

