import type { Member, MonthKey, PaymentMethod, PaymentType, TransactionRecord } from '../types';

export interface ParsedPaymentSms {
  method: PaymentMethod;
  paymentType: PaymentType;
  detectedMonth: MonthKey | null;
  amount: number | null;
  ref: string;
  txDate: string;
  txTime: string;
  dateText: string;
  senderPhone: string;
  senderName: string;
  groupName: string;
  matchedMemberId: string | null;
  smsHash: string;
  txKey: string;
  confidence: 'high' | 'partial' | 'low';
}

export interface DuplicateMatch {
  matchedTx: TransactionRecord;
  reason: 'ref' | 'sms' | 'event';
}

const PLACEHOLDER_REFS = new Set(['', '-', '—', '--', 'NA', 'N/A', 'NONE', 'NULL', '0', '00']);

const CYCLE_MONTH_MAP: Record<number, MonthKey> = {
  8: 'm8',
  9: 'm9',
  10: 'm10',
  11: 'm11',
  12: 'm12',
  1: 'm1',
  2: 'm2',
  3: 'm3',
  4: 'm4',
};

/**
 * Strips whitespace, dashes, and punctuation and uppercases a reference code
 * so "sj 823-k9l" and "SJ823K9L" are always detected as the same transaction.
 */
export function normalizeRefCode(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || PLACEHOLDER_REFS.has(raw.trim().toUpperCase())) {
    return '';
  }
  return cleaned;
}

/**
 * Normalizes a pasted SMS message (lowercase, collapsed whitespace, stripped punctuation)
 * so re-pasting the same message with extra spaces or line breaks produces the same hash.
 */
export function normalizeSmsText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^a-z0-9]/g, '')
    .trim()
    .slice(0, 1200);
}

/**
 * Pure synchronous deterministic fingerprint (two independent 32-bit FNV-1a lanes + length)
 * kept compact so we can store the hash without storing full raw SMS text.
 */
export function computeSmsFingerprint(raw: string): string {
  const normalized = normalizeSmsText(raw);
  if (normalized.length < 12) return '';

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < normalized.length; i += 1) {
    const c = normalized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i + 1) * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const lenHex = normalized.length.toString(16).padStart(4, '0');
  return `sms_${p1}${p2}${lenHex}`;
}

export function isValidSmsHash(val: unknown): val is string {
  return typeof val === 'string' && /^sms_[a-f0-9]{16,24}$/.test(val);
}

function lastNineDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : '';
}

function normalizeDateTimeKey(dateText: string): string {
  if (!dateText) return '';
  return dateText
    .toLowerCase()
    .replace(/\b(?:at|saa|tarehe|on)\b/g, ' ')
    .replace(/[^0-9a-z]/g, '')
    .trim();
}

/**
 * Builds a deterministic composite key for transactions without a Ref code
 * (such as Vodacom M-Koba group contribution messages):
 * identity (phone last 9 digits OR normalized name/memberId) + amount + exact date/time.
 */
export function buildTransactionEventKey(params: {
  senderPhone?: string;
  senderName?: string;
  memberId?: string;
  amount?: number | null;
  dateText?: string;
}): string {
  const amountNum = Number(params.amount || 0);
  const dtKey = normalizeDateTimeKey(params.dateText || '');
  // Require both amount and a full date+time (at least 8 chars, e.g. 21122026 + time or full date)
  if (!Number.isFinite(amountNum) || amountNum <= 0 || dtKey.length < 8) {
    return '';
  }
  const phoneKey = lastNineDigits(params.senderPhone || '');
  const idKey =
    phoneKey ||
    (params.senderName || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 24) ||
    (params.memberId || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!idKey) return '';
  return `ev_${idKey}_${Math.round(amountNum)}_${dtKey}`.slice(0, 96);
}

export function isValidTxKey(val: unknown): val is string {
  return typeof val === 'string' && /^ev_[a-zA-Z0-9_]{8,96}$/.test(val);
}

/**
 * Detects whether a transaction Ref code, SMS message fingerprint, OR composite
 * M-Koba event key (phone/name + amount + date/time) has already been recorded.
 */
export function findDuplicateTransaction(
  transactions: TransactionRecord[],
  candidate: {
    ref?: string;
    smsHash?: string;
    txKey?: string;
    senderPhone?: string;
    memberId?: string;
    amount?: number | null;
    dateText?: string;
  },
  excludeTxId?: number
): DuplicateMatch | null {
  const normRef = normalizeRefCode(candidate.ref);
  const hash = isValidSmsHash(candidate.smsHash) ? candidate.smsHash : '';
  const eventKey =
    isValidTxKey(candidate.txKey)
      ? candidate.txKey
      : buildTransactionEventKey({
          senderPhone: candidate.senderPhone,
          memberId: candidate.memberId,
          amount: candidate.amount,
          dateText: candidate.dateText,
        });

  for (const tx of transactions) {
    if (excludeTxId !== undefined && tx.id === excludeTxId) continue;

    if (hash && tx.smsHash && tx.smsHash === hash) {
      return { matchedTx: tx, reason: 'sms' };
    }

    if (normRef) {
      const existingRef = normalizeRefCode(tx.ref);
      if (existingRef && existingRef === normRef) {
        return { matchedTx: tx, reason: 'ref' };
      }
    }

    if (eventKey) {
      const existingEventKey =
        (isValidTxKey(tx.txKey) ? tx.txKey : '') ||
        buildTransactionEventKey({
          senderPhone: tx.senderPhone,
          memberId: tx.memberId,
          amount: tx.amount,
          dateText: tx.txDateTime || tx.dateText,
        });
      if (existingEventKey && existingEventKey === eventKey) {
        return { matchedTx: tx, reason: 'event' };
      }
    }
  }

  return null;
}

function detectMethod(text: string): PaymentMethod {
  if (/\b(?:m-?pesa|m-?koba|vodacom)\b/i.test(text)) return 'M-Pesa';
  if (/\bairtel(?:\s+money)?\b/i.test(text)) return 'Airtel Money';
  if (/\b(?:mixx(?:\s+by\s+yas)?|tigo(?:\s+pesa)?|yas)\b/i.test(text)) return 'Yas/Mixx';
  if (/\b(?:crdb|nmb|nbc|kcb|stanbic|absa|exim|benki|simbanking)\b/i.test(text)) {
    return 'Benki';
  }
  return 'M-Pesa';
}

function detectPaymentType(text: string): PaymentType {
  const lower = text.toLowerCase();
  if (/(amerejesha|rejesho|kulipa mkopo|repaid|loan repayment)/i.test(lower)) {
    return 'rejesho';
  }
  if (/(amepokea mkopo|mkopo mpya|kuchukua mkopo|loan disbursed)/i.test(lower)) {
    return 'mkopo';
  }
  if (/(faini|ada ya|penalty|fine)/i.test(lower)) {
    return 'faini';
  }
  return 'mchango';
}

function parseMoneyNumber(raw: string): number | null {
  const cleaned = raw.replace(/[\s,]/g, '').replace(/\.(0{1,2})$/, '');
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

function extractAmount(text: string): number | null {
  // Strip balance/fee segments so we never accidentally extract "Salio jipya" or "Ada"
  const primarySegment = text.split(
    /\b(?:salio\s+jipya|new\s+(?:m-?pesa\s+)?balance|m-?pesa\s+balance|salio\s+lako|makato|ada\s+ni|fee\s+is|transaction\s+cost)\b/i
  )[0];

  // Matches Tsh10,000.00 | TSh 2,000 | TZS 5,000 | Sh.3,000.00 | Sh 3,000 | 15,000/=
  const currencyPatterns = [
    /(?:tshs?|tzs|shs?)\.?\s*([0-9][0-9,\s]*(?:\.[0-9]{1,2})?)/i,
    /([0-9][0-9,\s]*(?:\.[0-9]{1,2})?)\s*(?:tshs?|tzs|shs?|\/=)/i,
  ];

  for (const pattern of currencyPatterns) {
    const match = primarySegment.match(pattern);
    if (match?.[1]) {
      const amount = parseMoneyNumber(match[1]);
      if (amount && amount >= 100) return amount;
    }
  }

  for (const pattern of currencyPatterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const amount = parseMoneyNumber(match[1]);
      if (amount && amount >= 100) return amount;
    }
  }

  return null;
}

const EXCLUDED_REF_WORDS = new Set([
  'IMETHIBITISHWA',
  'CONFIRMED',
  'UMETUMA',
  'UMEPOKEA',
  'AMECHANGIA',
  'MPESA',
  'MKOBA',
  'AIRTEL',
  'MONEY',
  'TIGO',
  'PESA',
  'MIXX',
  'TANZANIA',
  'VODACOM',
  'SALIO',
  'TAREHE',
  'BALANCE',
  'RECEIVED',
  'SUCCESS',
  'NYASECO',
  'KIKUNDI',
]);

function extractRef(text: string): string {
  const trimmed = text.trim();

  // 1. Typical Vodacom M-Pesa leading transaction ID (e.g. "SLH4K9M2P1 Imethibitishwa...")
  const leadingMatch = trimmed.match(
    /^([A-Z0-9]{8,14})\b(?=\s+(?:imethibitishwa|confirmed|umetuma|umepokea|umelipa|on|tarehe|\.|,|-))/i
  );
  if (leadingMatch?.[1]) {
    const candidate = leadingMatch[1].toUpperCase();
    if (/[0-9]/.test(candidate) && !EXCLUDED_REF_WORDS.has(candidate)) {
      return candidate;
    }
  }

  // 2. Explicit labeled reference (Ref, Kumbukumbu, Txn ID, Receipt, Muamala)
  const labeledPatterns = [
    /(?:txn\.?\s*id|transaction\s*id|receipt(?:\s*no\.?)?|ref(?:\s*no\.?|erence)?|kumbukumbu(?:\s*na\.?)?|muamala(?:\s*na\.?)?|risiti(?:\s*na\.?)?|rrn)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-]{5,19})/i,
    /(?:imethibitishwa|confirmed)[.\s,:]+([A-Z0-9]{8,14})\b/i,
  ];

  for (const pattern of labeledPatterns) {
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      const candidate = match[1].replace(/[^A-Z0-9]/gi, '').toUpperCase();
      if (candidate.length >= 6 && /[0-9]/.test(candidate) && !EXCLUDED_REF_WORDS.has(candidate)) {
        return candidate;
      }
    }
  }

  // 3. Fallback: alphanumeric token of 8-12 chars containing both letters and digits
  const tokens = trimmed.match(/\b[A-Z0-9]{8,12}\b/gi) || [];
  for (const token of tokens) {
    const upper = token.toUpperCase();
    if (
      /[A-Z]/.test(upper) &&
      /[0-9]/.test(upper) &&
      !/^255\d+$/.test(upper) &&
      !EXCLUDED_REF_WORDS.has(upper)
    ) {
      return upper;
    }
  }

  return '';
}

function extractDateAndTime(text: string): {
  txDate: string;
  txTime: string;
  dateText: string;
  detectedMonth: MonthKey | null;
} {
  const dmyMatch = text.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  const isoMatch = text.match(/\b(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})\b/);
  const timeMatch = text.match(/(?:\bat\b|\bsaa\b|\s|^)(\d{1,2}:\d{2}(?:\s?[AP]M)?)\b/i);

  let txDate = '';
  let monthNum = 0;

  if (isoMatch) {
    const year = isoMatch[1];
    const m = Number(isoMatch[2]);
    const d = isoMatch[3].padStart(2, '0');
    txDate = `${d}/${String(m).padStart(2, '0')}/${year}`;
    monthNum = m;
  } else if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = Number(dmyMatch[2]);
    const rawYear = dmyMatch[3];
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    txDate = `${d}/${String(m).padStart(2, '0')}/${year}`;
    monthNum = m;
  }

  const txTime = timeMatch?.[1]?.trim() || '';
  const dateText = txDate && txTime ? `${txDate} ${txTime}` : txDate || txTime;
  const detectedMonth = CYCLE_MONTH_MAP[monthNum] || null;

  return { txDate, txTime, dateText, detectedMonth };
}

function extractPhone(text: string): string {
  // Prefer phone in parentheses e.g. "(255634723512)"
  const parenMatch = text.match(/\((\+?255[67]\d{8}|0[67]\d{8})\)/);
  if (parenMatch?.[1]) return parenMatch[1];
  const match = text.match(/(?:\+?255|0)[67]\d{8}\b/);
  return match ? match[0] : '';
}

function extractGroupName(text: string): string {
  const patterns = [
    /(?:kwenye\s+kikundi\s+cha|katika\s+kikundi\s+cha|kikundi\s+cha)\s+([A-Za-z0-9][A-Za-z0-9\s\-&/]{1,40}?)(?=\s+(?:tarehe|saa|at|on|kwa|na)\b|[.,]|$)/i,
    /(?:to\s+group|into\s+group)\s+([A-Za-z0-9][A-Za-z0-9\s\-&/]{1,40}?)(?=\s+(?:on|at|tarehe)\b|[.,]|$)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim().slice(0, 60);
  }
  return '';
}

function extractSenderName(text: string): string {
  const trimmed = text.trim();

  // 1. Vodacom M-Koba group SMS format: "SHUKRANI JOHN SHEMU(255634723512) amechangia ..."
  const mkobaMatch = trimmed.match(
    /^([A-Za-z][A-Za-z'’.\-\s]{2,60}?)\s*(?:\(\+?255\d{9}\)|\(0[67]\d{8}\)|\s+(?:amechangia|amerejesha|amelipa|amepokea|ametuma|contributed|repaid))/i
  );
  if (mkobaMatch?.[1]) {
    const candidate = mkobaMatch[1].trim();
    if (!EXCLUDED_REF_WORDS.has(candidate.toUpperCase())) {
      return candidate;
    }
  }

  // 2. Standard M-Pesa / Airtel / Mixx format: "kutoka kwa JOHN DOE" / "from MARY JUMA"
  const patterns = [
    /(?:kutoka\s+kwa|from)\s+([A-Z][A-Za-z'’.\-]+(?:\s+[A-Z][A-Za-z'’.\-]+){1,3})/i,
    /(?:imetumwa\s+na|by)\s+([A-Z][A-Za-z'’.\-]+(?:\s+[A-Z][A-Za-z'’.\-]+){1,3})/i,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      return match[1]
        .replace(/\b(?:tarehe|saa|simu|on|at|new|salio|kwa|m-pesa)\b.*/i, '')
        .trim();
    }
  }
  return '';
}

function matchMemberFromSms(
  members: Member[],
  senderPhone: string,
  senderName: string,
  fullText: string
): string | null {
  // 1. Highest precision: match phone number (last 9 digits)
  const phoneKey = lastNineDigits(senderPhone);
  if (phoneKey) {
    const byPhone = members.find((m) => m.phone && lastNineDigits(m.phone) === phoneKey);
    if (byPhone) return byPhone.id;
  }

  // 2. Match explicit sender name against member names (token overlap >= 2)
  const upperSender = senderName.toUpperCase().replace(/[^A-Z\s]/g, '').trim();
  const senderTokens = upperSender.split(/\s+/).filter((t) => t.length >= 3);
  if (senderTokens.length >= 2) {
    let bestId: string | null = null;
    let bestScore = 0;
    for (const m of members) {
      const memberTokens = m.name
        .toUpperCase()
        .replace(/[^A-Z\s]/g, '')
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      const overlap = senderTokens.filter((t) => memberTokens.includes(t)).length;
      if (overlap >= 2 && overlap > bestScore) {
        bestScore = overlap;
        bestId = m.id;
      }
    }
    if (bestId) return bestId;
  }

  // 3. Fallback: search full SMS text for MK-XXX id or full member name
  const upperText = fullText.toUpperCase();
  const idMatch = upperText.match(/\bMK-\d{3}\b/);
  if (idMatch) {
    const byId = members.find((m) => m.id === idMatch[0]);
    if (byId) return byId.id;
  }
  for (const m of members) {
    const tokens = m.name
      .toUpperCase()
      .replace(/[^A-Z\s]/g, '')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    if (tokens.length >= 2 && tokens.every((t) => upperText.includes(t))) {
      return m.id;
    }
  }

  return null;
}

/**
 * Parses a pasted Tanzanian mobile-money / M-Koba / bank confirmation SMS completely offline.
 */
export function parsePaymentSms(raw: string, members: Member[]): ParsedPaymentSms {
  const cleaned = raw.trim();
  const method = detectMethod(cleaned);
  const paymentType = detectPaymentType(cleaned);
  const amount = extractAmount(cleaned);
  const ref = extractRef(cleaned);
  const { txDate, txTime, dateText, detectedMonth } = extractDateAndTime(cleaned);
  const senderPhone = extractPhone(cleaned);
  const senderName = extractSenderName(cleaned);
  const groupName = extractGroupName(cleaned);
  const matchedMemberId = matchMemberFromSms(members, senderPhone, senderName, cleaned);
  const smsHash = computeSmsFingerprint(cleaned);
  const txKey = buildTransactionEventKey({
    senderPhone,
    senderName,
    memberId: matchedMemberId || undefined,
    amount,
    dateText,
  });

  let confidence: 'high' | 'partial' | 'low' = 'low';
  if (amount && (ref || (txDate && (senderPhone || senderName)))) {
    confidence = 'high';
  } else if (amount || ref || (senderPhone && senderName)) {
    confidence = 'partial';
  }

  return {
    method,
    paymentType,
    detectedMonth,
    amount,
    ref,
    txDate,
    txTime,
    dateText,
    senderPhone,
    senderName,
    groupName,
    matchedMemberId,
    smsHash,
    txKey,
    confidence,
  };
}
