import type {
  Announcement,
  AnnouncementCategory,
  AppState,
  AuditLogItem,
  CalendarEvent,
  MeetingMinute,
  Member,
  MemberRequest,
  MonthKey,
  PaymentType,
  PublicFeedItem,
  RequestStatus,
  TransactionRecord,
} from '../types';

const MONTHS: MonthKey[] = ['m8', 'm9', 'm10', 'm11', 'm12', 'm1', 'm2', 'm3', 'm4'];
const VALID_CATEGORIES = new Set<AnnouncementCategory>(['Taarifa', 'Kikao', 'Malipo', 'Dharura']);
const VALID_PAYMENT_TYPES = new Set<PaymentType>(['mchango', 'rejesho', 'mkopo', 'faini']);
const VALID_REQUEST_STATUSES = new Set<RequestStatus>([
  'Inasubiri',
  'Inashughulikiwa',
  'Imetatuliwa',
  'Imekataliwa',
]);
const ALLOWED_IMAGE_DATA_URI =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_LOCAL_ASSET = /^\/assets\/[a-zA-Z0-9_./-]+$/;
const MEMBER_ID_PATTERN = /^MK-[0-9]{3}$/;
const PIN_PATTERN = /^[0-9]{4,8}$/;
const DATE_ISO_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?[0-9]{9,15}$/;
const MAX_MONEY_AMOUNT = 100_000_000;
const MAX_IMAGE_DATA_URI_LENGTH = 900_000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60_000;
const LOCKOUT_STORAGE_PREFIX = 'mkoba_auth_lock_';

export const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;

export function isValidPinFormat(pin: string): boolean {
  return PIN_PATTERN.test(pin.trim());
}

export function sanitizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return '';
  return PHONE_PATTERN.test(cleaned) ? cleaned : '';
}

export function isValidPhoneFormat(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return true; // optional field
  return PHONE_PATTERN.test(cleaned);
}

export function sanitizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\r\n]/g, '').trim().toLowerCase().slice(0, 160);
  if (!cleaned) return '';
  return EMAIL_PATTERN.test(cleaned) ? cleaned : '';
}

export function isValidEmailFormat(email: string): boolean {
  const cleaned = email.trim();
  if (!cleaned) return true; // optional field
  return EMAIL_PATTERN.test(cleaned) && cleaned.length <= 160;
}

export function sanitizeImageSrc(src: unknown): string {
  if (typeof src !== 'string') return '';
  const trimmed = src.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_DATA_URI_LENGTH) return '';
  if (ALLOWED_IMAGE_DATA_URI.test(trimmed)) return trimmed;
  if (ALLOWED_LOCAL_ASSET.test(trimmed) && !trimmed.includes('..')) return trimmed;
  return '';
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\s]+/, '');
  const needsFormulaGuard =
    /^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(trimmedStart);
  const safe = needsFormulaGuard ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function clampMoney(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Math.round(num), MAX_MONEY_AMOUNT);
}

function cleanString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function cleanIdNumber(val: unknown, fallback: number): number {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function sanitizeMember(raw: unknown, fallback: Member): Member {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const rawId = cleanString(obj.id, 12);
  const id = MEMBER_ID_PATTERN.test(rawId) ? rawId : fallback.id;
  const rawMonths =
    obj.months && typeof obj.months === 'object' ? (obj.months as Record<string, unknown>) : {};
  const months = {} as Record<MonthKey, number>;
  MONTHS.forEach((k) => {
    months[k] = clampMoney(rawMonths[k]);
  });
  const rawPin = cleanString(String(obj.pin ?? ''), 8);
  const pin = PIN_PATTERN.test(rawPin) ? rawPin : fallback.pin;
  const phone = sanitizePhone(obj.phone);
  const email = sanitizeEmail(obj.email);

  return {
    id,
    name: cleanString(obj.name, 120, fallback.name) || fallback.name,
    kingilio: clampMoney(obj.kingilio ?? fallback.kingilio),
    months,
    chukuliwa: clampMoney(obj.chukuliwa),
    rejeshwa: clampMoney(obj.rejeshwa),
    faini: clampMoney(obj.faini),
    pin,
    passport: sanitizeImageSrc(obj.passport),
    isLeader: typeof obj.isLeader === 'boolean' ? obj.isLeader : fallback.isLeader,
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
  };
}

function sanitizeAnnouncement(raw: unknown): Announcement | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = cleanString(obj.id, 128);
  const title = cleanString(obj.title, 160);
  const body = cleanString(obj.body, 2000);
  if (!id || !title || !body) return null;
  const cat = cleanString(obj.category, 20) as AnnouncementCategory;
  return {
    id,
    title,
    body,
    category: VALID_CATEGORIES.has(cat) ? cat : 'Taarifa',
    pinned: Boolean(obj.pinned),
    authorName: cleanString(obj.authorName, 120, 'Viongozi') || 'Viongozi',
    dateText: cleanString(obj.dateText, 40),
    createdAtMs: Number.isFinite(Number(obj.createdAtMs)) ? Number(obj.createdAtMs) : undefined,
    updatedAtMs: Number.isFinite(Number(obj.updatedAtMs)) ? Number(obj.updatedAtMs) : undefined,
  };
}

function sanitizeTransaction(raw: unknown, index: number): TransactionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const memberId = cleanString(obj.memberId, 12);
  if (!MEMBER_ID_PATTERN.test(memberId)) return null;
  const type = cleanString(obj.type, 16) as PaymentType;
  const month = cleanString(obj.month, 4) as MonthKey;
  const senderPhone = sanitizePhone(obj.senderPhone);
  const groupName = cleanString(obj.groupName, 80);
  const txDateTime = cleanString(obj.txDateTime, 40);
  const rawTxKey = cleanString(obj.txKey, 100);
  const txKey = /^ev_[a-zA-Z0-9_]{8,96}$/.test(rawTxKey) ? rawTxKey : '';
  const rawSmsHash = cleanString(obj.smsHash, 32);
  const smsHash = /^sms_[a-f0-9]{16,24}$/.test(rawSmsHash) ? rawSmsHash : '';
  return {
    id: cleanIdNumber(obj.id, Date.now() + index),
    memberId,
    memberName: cleanString(obj.memberName, 120),
    label: cleanString(obj.label, 120),
    amount: clampMoney(obj.amount),
    method: cleanString(obj.method, 40, 'M-Pesa'),
    ref: cleanString(obj.ref, 80, '—'),
    notes: cleanString(obj.notes, 300),
    dateText: cleanString(obj.dateText, 40),
    by: cleanString(obj.by, 120, 'Kiongozi'),
    type: VALID_PAYMENT_TYPES.has(type) ? type : 'mchango',
    month: MONTHS.includes(month) ? month : undefined,
    ...(senderPhone ? { senderPhone } : {}),
    ...(groupName ? { groupName } : {}),
    ...(txDateTime ? { txDateTime } : {}),
    ...(txKey ? { txKey } : {}),
    ...(smsHash ? { smsHash } : {}),
  };
}

function sanitizeRequest(raw: unknown, index: number): MemberRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const memberId = cleanString(obj.memberId, 12);
  const message = cleanString(obj.message, 1000);
  if (!MEMBER_ID_PATTERN.test(memberId) || !message) return null;
  const status = cleanString(obj.status, 24) as RequestStatus;
  return {
    id: cleanIdNumber(obj.id, Date.now() + index),
    memberId,
    memberName: cleanString(obj.memberName, 120),
    date: cleanString(obj.date, 40),
    category: cleanString(obj.category, 60, 'Nyingine'),
    amount: clampMoney(obj.amount),
    ref: cleanString(obj.ref, 80),
    message,
    status: VALID_REQUEST_STATUSES.has(status) ? status : 'Inasubiri',
    reply: cleanString(obj.reply, 1000),
    handledBy: cleanString(obj.handledBy, 120),
  };
}

function sanitizePublicFeedItem(raw: unknown, index: number): PublicFeedItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const text = cleanString(obj.text, 300);
  if (!text) return null;
  const cloudId = cleanString(obj.cloudId, 128);
  return {
    id: cleanIdNumber(obj.id, Date.now() + index),
    ...(cloudId ? { cloudId } : {}),
    text,
  };
}

function sanitizeMinute(raw: unknown, index: number): MeetingMinute | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = cleanString(obj.title, 160);
  const body = cleanString(obj.body, 4000);
  const date = cleanString(obj.date, 20);
  if (!title || !body) return null;
  const cloudId = cleanString(obj.cloudId, 128);
  return {
    id: cleanIdNumber(obj.id, Date.now() + index),
    ...(cloudId ? { cloudId } : {}),
    title,
    date: DATE_ISO_PATTERN.test(date) ? date : '2026-08-15',
    body,
  };
}

function sanitizeCalendarEvent(raw: unknown, index: number): CalendarEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = cleanString(obj.title, 160);
  const date = cleanString(obj.date, 20);
  if (!title) return null;
  const cloudId = cleanString(obj.cloudId, 128);
  return {
    id: cleanIdNumber(obj.id, Date.now() + index),
    ...(cloudId ? { cloudId } : {}),
    title,
    date: DATE_ISO_PATTERN.test(date) ? date : '2026-12-28',
    note: cleanString(obj.note, 500),
  };
}

function sanitizeAuditItem(raw: unknown, index: number): AuditLogItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const action = cleanString(obj.action, 400);
  if (!action) return null;
  return {
    id: cleanIdNumber(obj.id, Date.now() + index),
    time: cleanString(obj.time, 80),
    actor: cleanString(obj.actor, 120, 'Mfumo'),
    action,
  };
}

export function sanitizeImportedState(raw: unknown, fallback: AppState): AppState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.members) || obj.members.length < 1 || obj.members.length > 500) {
    return null;
  }

  const fallbackById = new Map<string, Member>(fallback.members.map((m) => [m.id, m]));
  const seenIds = new Set<string>();
  const members: Member[] = [];

  (obj.members as unknown[]).forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const rec = entry as Record<string, unknown>;
    const rawId = cleanString(rec.id, 12);
    const id = MEMBER_ID_PATTERN.test(rawId)
      ? rawId
      : `MK-${String(idx + 1).padStart(3, '0')}`;
    if (seenIds.has(id)) return;
    seenIds.add(id);

    const baseMember: Member = fallbackById.get(id) || {
      id,
      name: `MWANACHAMA ${id}`,
      kingilio: 10000,
      months: {
        m8: 0,
        m9: 0,
        m10: 0,
        m11: 0,
        m12: 0,
        m1: 0,
        m2: 0,
        m3: 0,
        m4: 0,
      },
      chukuliwa: 0,
      rejeshwa: 0,
      faini: 0,
      pin: '1234',
      passport: '',
      isLeader: false,
    };

    members.push(sanitizeMember(entry, baseMember));
  });

  if (members.length === 0) return null;

  const leaderPins: Record<string, string> = {};
  const rawLeaderPins =
    obj.leaderPins && typeof obj.leaderPins === 'object'
      ? (obj.leaderPins as Record<string, unknown>)
      : {};
  members
    .filter((m) => m.isLeader)
    .forEach((leader) => {
      const candidate = cleanString(String(rawLeaderPins[leader.id] ?? ''), 8);
      leaderPins[leader.id] = PIN_PATTERN.test(candidate)
        ? candidate
        : fallback.leaderPins[leader.id] || '2026';
    });

  const transactions = Array.isArray(obj.transactions)
    ? obj.transactions
        .slice(0, 500)
        .map((t, i) => sanitizeTransaction(t, i))
        .filter((x): x is TransactionRecord => x !== null)
    : [];

  const publicFeed = Array.isArray(obj.publicFeed)
    ? obj.publicFeed
        .slice(0, 60)
        .map((f, i) => sanitizePublicFeedItem(f, i))
        .filter((x): x is PublicFeedItem => x !== null)
    : fallback.publicFeed;

  const announcements = Array.isArray(obj.announcements)
    ? obj.announcements
        .slice(0, 60)
        .map((a) => sanitizeAnnouncement(a))
        .filter((x): x is Announcement => x !== null)
    : fallback.announcements;

  const requests = Array.isArray(obj.requests)
    ? obj.requests
        .slice(0, 300)
        .map((r, i) => sanitizeRequest(r, i))
        .filter((x): x is MemberRequest => x !== null)
    : [];

  const minutes = Array.isArray(obj.minutes)
    ? obj.minutes
        .slice(0, 100)
        .map((m, i) => sanitizeMinute(m, i))
        .filter((x): x is MeetingMinute => x !== null)
    : fallback.minutes;

  const calendar = Array.isArray(obj.calendar)
    ? obj.calendar
        .slice(0, 100)
        .map((c, i) => sanitizeCalendarEvent(c, i))
        .filter((x): x is CalendarEvent => x !== null)
    : fallback.calendar;

  const auditLog = Array.isArray(obj.auditLog)
    ? obj.auditLog
        .slice(0, 100)
        .map((a, i) => sanitizeAuditItem(a, i))
        .filter((x): x is AuditLogItem => x !== null)
    : fallback.auditLog;

  const constitution = cleanString(obj.constitution, 8000, fallback.constitution) || fallback.constitution;

  return {
    members,
    leaderPins,
    transactions,
    publicFeed,
    announcements,
    requests,
    minutes,
    calendar,
    auditLog,
    constitution,
    logo: sanitizeImageSrc(obj.logo),
  };
}

// ==================== PIN ATTEMPT THROTTLING ====================
interface LockState {
  attempts: number;
  lockUntil: number;
}

function getLockState(scope: 'member' | 'leader'): LockState {
  try {
    const raw = sessionStorage.getItem(`${LOCKOUT_STORAGE_PREFIX}${scope}`);
    if (!raw) return { attempts: 0, lockUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LockState>;
    return {
      attempts: Number.isFinite(Number(parsed.attempts)) ? Number(parsed.attempts) : 0,
      lockUntil: Number.isFinite(Number(parsed.lockUntil)) ? Number(parsed.lockUntil) : 0,
    };
  } catch {
    return { attempts: 0, lockUntil: 0 };
  }
}

function saveLockState(scope: 'member' | 'leader', state: LockState): void {
  try {
    sessionStorage.setItem(`${LOCKOUT_STORAGE_PREFIX}${scope}`, JSON.stringify(state));
  } catch {
    // ignore storage failures
  }
}

export function getLockoutRemainingSec(scope: 'member' | 'leader'): number {
  const { lockUntil } = getLockState(scope);
  const remaining = lockUntil - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export function recordFailedLoginAttempt(scope: 'member' | 'leader'): {
  lockedSeconds: number;
  attemptsLeft: number;
} {
  const current = getLockState(scope);
  if (current.lockUntil > Date.now()) {
    return {
      lockedSeconds: Math.ceil((current.lockUntil - Date.now()) / 1000),
      attemptsLeft: 0,
    };
  }
  const attempts = current.attempts + 1;
  if (attempts >= MAX_FAILED_ATTEMPTS) {
    saveLockState(scope, { attempts: 0, lockUntil: Date.now() + LOCKOUT_DURATION_MS });
    return { lockedSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000), attemptsLeft: 0 };
  }
  saveLockState(scope, { attempts, lockUntil: 0 });
  return { lockedSeconds: 0, attemptsLeft: MAX_FAILED_ATTEMPTS - attempts };
}

export function clearFailedLoginAttempts(scope: 'member' | 'leader'): void {
  try {
    sessionStorage.removeItem(`${LOCKOUT_STORAGE_PREFIX}${scope}`);
  } catch {
    // ignore
  }
}

/**
 * Safely asks supported browsers (Chrome / Android / Google Password Manager)
 * to save or update the user's PIN without storing plaintext passwords in app storage.
 */
export async function offerSaveCredentialToBrowser(
  id: string,
  name: string,
  password: string
): Promise<void> {
  try {
    const win = window as Window & {
      PasswordCredential?: new (data: {
        id: string;
        name: string;
        password: string;
      }) => Credential;
    };
    if (win.PasswordCredential && navigator.credentials?.store) {
      const cred = new win.PasswordCredential({ id, name, password });
      await navigator.credentials.store(cred);
    }
  } catch {
    // Ignore when unsupported, declined, or blocked by browser context
  }
}

