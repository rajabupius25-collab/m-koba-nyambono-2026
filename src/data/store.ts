import { sanitizeImportedState } from '../lib/security';
import type { AppState, Member, MemberStats, MonthKey } from '../types';

export const STORAGE_KEY = 'mkoba_nyambono_2026_2027_clean';
export const CHAIRPERSON_ID = 'MK-028';

export const MONTHS: MonthKey[] = ['m8', 'm9', 'm10', 'm11', 'm12', 'm1', 'm2', 'm3', 'm4'];

export const MONTH_SHORT: Record<MonthKey, string> = {
  m8: 'M8 Ago',
  m9: 'M9 Sep',
  m10: 'M10 Okt',
  m11: 'M11 Nov',
  m12: 'M12 Des',
  m1: 'M1 Jan',
  m2: 'M2 Feb',
  m3: 'M3 Mar',
  m4: 'M4 Apr',
};

export const MONTH_LABEL: Record<MonthKey, string> = {
  m8: 'Mwezi 8 (Ago)',
  m9: 'Mwezi 9 (Sep)',
  m10: 'Mwezi 10 (Okt)',
  m11: 'Mwezi 11 (Nov)',
  m12: 'Mwezi 12 (Des)',
  m1: 'Mwezi 1 (Jan)',
  m2: 'Mwezi 2 (Feb)',
  m3: 'Mwezi 3 (Mar)',
  m4: 'Mwezi 4 (Apr)',
};

export const DEFAULT_LEADER_PINS: Record<string, string> = {
  'MK-002': '2026',
  'MK-004': '2026',
  'MK-025': '2026',
  'MK-028': '2026',
};

interface MemberOpts extends Partial<Record<MonthKey, number>> {
  chuk?: number;
  rej?: number;
  leader?: boolean;
}

function makeMember(num: number, name: string, opts: MemberOpts): Member {
  return {
    id: 'MK-' + String(num).padStart(3, '0'),
    name,
    kingilio: 10000,
    months: {
      m8: opts.m8 || 0,
      m9: opts.m9 || 0,
      m10: opts.m10 || 0,
      m11: opts.m11 || 0,
      m12: opts.m12 || 0,
      m1: opts.m1 || 0,
      m2: opts.m2 || 0,
      m3: opts.m3 || 0,
      m4: opts.m4 || 0,
    },
    chukuliwa: opts.chuk !== undefined ? opts.chuk : 10000,
    rejeshwa: opts.rej || 0,
    faini: 0,
    pin: '1234',
    passport: '',
    isLeader: Boolean(opts.leader),
  };
}

// Totals: M8=310,000(31), M9=58,000(29), M10=52,000(26), M11=32,000(17),
// M12=18,000(9), M1=7,000(4), M2=4,000(2), M3=2,000(1), M4=0(0) => 483,000 TSh
export const INITIAL_MEMBERS: Member[] = [
  makeMember(1, 'BARAKA JAMES', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, chuk: 10000, rej: 0 }),
  makeMember(2, 'BONIPHACE BENJAMINI', { m8: 10000, m9: 2000, m10: 2000, m11: 1000, chuk: 10000, rej: 0, leader: true }),
  makeMember(3, 'BULENGA MASATU', { m8: 10000, m9: 2000, chuk: 10000, rej: 0 }),
  makeMember(4, 'BWIRE NYANDAJI', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0, leader: true }),
  makeMember(5, 'DAVID CHARLES', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, chuk: 10000, rej: 0 }),
  makeMember(6, 'CHILEMEJI BIGAMBO', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, chuk: 10000, rej: 0 }),
  makeMember(7, 'CHISUMO MASANGA', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, chuk: 10000, rej: 0 }),
  makeMember(8, 'DEBORA KADOGO', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0 }),
  makeMember(9, 'DAUDI MGANGA (MAGAFU BAGEA)', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0 }),
  makeMember(10, 'EMMANUEL SABASTIANI', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, m1: 2000, chuk: 10000, rej: 0 }),
  makeMember(11, 'FEDSON MAGAMBO', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0 }),
  makeMember(12, 'FREDY MANJI', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 10000 }),
  makeMember(13, 'JESCA ROBERT', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, m1: 2000, m2: 2000, m3: 2000, chuk: 10000, rej: 10000 }),
  makeMember(14, 'JONAS JULIUS', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0 }),
  makeMember(15, 'JULIANA MAUNA', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0 }),
  makeMember(16, 'LEAH MANJI (CHAUSIKU)', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, chuk: 10000, rej: 0 }),
  makeMember(17, 'MAGEE MALIMA (CHARLES)', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, chuk: 0, rej: 0 }),
  makeMember(18, 'MAKWEBA MAKWEBA (ZUHURA)', { m8: 10000, m9: 2000, chuk: 10000, rej: 0 }),
  makeMember(19, 'MANYAMA JUMANNE', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, chuk: 10000, rej: 0 }),
  makeMember(20, 'MANYONYI JEREMIAH', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, chuk: 10000, rej: 10000 }),
  makeMember(21, 'MASATU MASATU', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0 }),
  makeMember(22, 'MWASHUM HAJI (CHYANJIRA)', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, chuk: 10000, rej: 10000 }),
  makeMember(23, 'MWASITI RUBI', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, m1: 2000, m2: 2000, chuk: 10000, rej: 0 }),
  makeMember(24, 'MWENDWA SINDANI', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, chuk: 10000, rej: 0 }),
  makeMember(25, 'NYAMAGANYI MATOTI', { m8: 10000, m9: 2000, m10: 2000, chuk: 10000, rej: 0, leader: true }),
  makeMember(26, 'NYARUBWA KASALA', { m8: 10000, chuk: 10000, rej: 0 }),
  makeMember(27, 'PAUL MANYAMA', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, chuk: 10000, rej: 0 }),
  makeMember(28, 'RAJABU PIUSI', { m8: 10000, m9: 2000, chuk: 10000, rej: 0, leader: true }),
  makeMember(29, 'REBECCA JOSHUA', { m8: 10000, chuk: 10000, rej: 0 }),
  makeMember(30, 'RIZIKI LILAKO (FADHILI)', { m8: 10000, m9: 2000, m10: 2000, m11: 2000, m12: 2000, m1: 1000, chuk: 10000, rej: 10000 }),
  makeMember(31, 'SHUKRAN SHEM', { m8: 10000, m9: 2000, m10: 2000, m11: 1000, chuk: 10000, rej: 0 }),
];

export const DEFAULT_STATE: AppState = {
  members: INITIAL_MEMBERS,
  leaderPins: { ...DEFAULT_LEADER_PINS },
  transactions: [],
  publicFeed: [
    { id: 1, text: 'MK-013 (JESCA ROBERT) — Amelipa Mchango wa Mwezi 3 · 19 Des 2026' },
    { id: 2, text: 'MK-012 (FREDY MANJI) — Amefanya Rejesho la Mkopo · 19 Des 2026' },
  ],
  announcements: [
    {
      id: 'welcome-2026',
      title: 'Karibu Mzunguko wa M-KOBA 2026/2027',
      body: 'Wanachama wote mnakumbushwa kufuatilia taarifa zote za viongozi, michango ya kila mwezi, na ratiba ya vikao moja kwa moja hapa. Kila tangazo jipya litakufikia mara moja linapochapishwa.',
      category: 'Taarifa',
      pinned: true,
      authorName: 'Rajabu Piusi (Mwenyekiti)',
      dateText: '19 Des 2026',
      createdAtMs: 1797667200000,
    },
  ],
  requests: [],
  minutes: [
    {
      id: 1,
      title: 'Kikao cha Uzinduzi wa M-KOBA 2026/2027',
      date: '2026-08-15',
      body: 'Kikundi kilipitisha viwango vya michango kwa mzunguko 2026/2027: Mwezi 8 ni TSh 10,000 na Miezi 9–4 ni TSh 2,000 kila mwezi.',
    },
  ],
  calendar: [
    {
      id: 1,
      title: 'Kikao cha Kawaida cha Mwisho wa Mwaka',
      date: '2026-12-28',
      note: 'Ukaguzi wa michango na marejesho',
    },
  ],
  auditLog: [
    {
      id: 1,
      time: '19 Des 2026',
      actor: 'Mfumo',
      action: 'Uanzishaji wa wanachama 31 (MK-001 hadi MK-031) kwa mzunguko wa 2026/2027.',
    },
  ],
  constitution:
    '1. Kila mwanachama atalipa kingilio TSh 10,000 na mchango wa mwezi kwa wakati.\n2. Mwezi 8 (Ago): TSh 10,000; Miezi 9–4 (Sep–Apr): TSh 2,000 kila mwezi.\n3. Mkopo wa M-KOBA unarejeshwa kwa muda uliopangwa na kikundi.\n4. Mwenendo wa malipo unaonyeshwa bila kufichua kiasi wala deni la mwanachama mwingine.',
  logo: '',
};

export function createFreshState(): AppState {
  return JSON.parse(JSON.stringify(DEFAULT_STATE)) as AppState;
}

export function loadState(): AppState {
  const fresh = createFreshState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeImportedState(parsed, fresh);
    return sanitized || fresh;
  } catch {
    return fresh;
  }
}

export function persistState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function calcMemberStats(m: Member): MemberStats {
  const totalContrib = MONTHS.reduce((sum, key) => sum + Number(m.months[key] || 0), 0);
  const loanDebt = Math.max(0, Number(m.chukuliwa || 0) - Number(m.rejeshwa || 0));
  const paid9to12 = (['m9', 'm10', 'm11', 'm12'] as MonthKey[]).reduce(
    (sum, key) => sum + Number(m.months[key] || 0),
    0
  );
  const arrears = Math.max(0, 8000 - paid9to12);
  const fines = Number(m.faini || 0);
  return {
    totalContrib,
    loanDebt,
    arrears,
    fines,
    totalDebt: loanDebt + arrears + fines,
  };
}

export function fmtTSh(amount: number): string {
  return 'TSh ' + Number(amount || 0).toLocaleString('en-US');
}

export function fmtNum(amount: number): string {
  return Number(amount || 0).toLocaleString('en-US');
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0] || '')
    .join('')
    .toUpperCase();
}

export function shortDateSw(): string {
  const d = new Date();
  const ms = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d.getDate()} ${ms[d.getMonth()]} ${d.getFullYear()}`;
}

export const APP_PUBLIC_URL =
  'https://ais-pre-p376flaio6dkwjjcgbtzuv-780128221094.europe-west2.run.app';

export function getAppLink(): string {
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (
      origin.startsWith('https://') &&
      !origin.includes('localhost') &&
      !origin.includes('ais-dev-')
    ) {
      return origin;
    }
  }
  return APP_PUBLIC_URL;
}

export function formatSmsNumber(phone: string): string {
  const digits = phone.replace(/[\s\-()]/g, '').trim();
  if (!digits) return '';
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('0') && digits.length === 10) {
    return '+255' + digits.slice(1);
  }
  if (digits.startsWith('255') && digits.length === 12) {
    return '+' + digits;
  }
  return digits;
}

export function buildSmsLink(phone: string, text: string): string {
  // Keep '+' and digits unencoded so mobile SMS apps reliably populate the recipient field
  const num = formatSmsNumber(phone).replace(/[^+0-9]/g, '');
  return `sms:${num}?body=${encodeURIComponent(text)}`;
}

export function buildMailtoLink(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppLink(text: string): string {
  return 'https://wa.me/?text=' + encodeURIComponent(text);
}

export function downloadTextFile(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getMonthTarget(month: MonthKey): number {
  return month === 'm8' ? 10000 : 2000;
}

export function getMonthlyTotals(members: Member[]) {
  const countAll = members.length;
  return MONTHS.map((key) => ({
    key,
    label: MONTH_SHORT[key],
    fullLabel: MONTH_LABEL[key],
    total: members.reduce((sum, m) => sum + Number(m.months[key] || 0), 0),
    count: members.filter((m) => Number(m.months[key] || 0) > 0).length,
    target: key === 'm8' ? 10000 * countAll : 2000 * countAll,
  }));
}

export function generateNextMemberId(members: Member[]): string {
  const maxNum = members.reduce((max, m) => {
    const match = /^MK-(\d+)$/.exec(m.id);
    const n = match ? Number(match[1]) : 0;
    return n > max ? n : max;
  }, 0);
  return 'MK-' + String(maxNum + 1).padStart(3, '0');
}

export function getCurrentCycleMonth(date: Date = new Date()): MonthKey {
  const m = date.getMonth(); // 0=Jan..11=Dec
  if (m === 7) return 'm8';
  if (m === 8) return 'm9';
  if (m === 9) return 'm10';
  if (m === 10) return 'm11';
  if (m === 11) return 'm12';
  if (m === 0) return 'm1';
  if (m === 1) return 'm2';
  if (m === 2) return 'm3';
  return 'm4';
}

export interface OverdueMonthDetail {
  key: MonthKey;
  label: string;
  target: number;
  paid: number;
  owed: number;
}

export interface OverdueSummary {
  upToMonth: MonthKey;
  unpaidMonths: OverdueMonthDetail[];
  totalOwed: number;
  reminderMessage: string;
}

export function getOverdueSummary(
  member: Member,
  upToMonth: MonthKey = getCurrentCycleMonth()
): OverdueSummary {
  const cutoffIdx = MONTHS.indexOf(upToMonth);
  const activeMonths = cutoffIdx >= 0 ? MONTHS.slice(0, cutoffIdx + 1) : MONTHS;

  const unpaidMonths: OverdueMonthDetail[] = [];
  let totalOwed = 0;

  activeMonths.forEach((key) => {
    const target = getMonthTarget(key);
    const paid = Number(member.months[key] || 0);
    if (paid < target) {
      const owed = target - paid;
      totalOwed += owed;
      unpaidMonths.push({
        key,
        label: MONTH_LABEL[key],
        target,
        paid,
        owed,
      });
    }
  });

  const monthNames = unpaidMonths.map((u) =>
    u.paid > 0 ? `${u.label} (baki ${fmtTSh(u.owed)})` : `${u.label} (${fmtTSh(u.owed)})`
  );

  const appLink = getAppLink();

  const reminderMessage =
    unpaidMonths.length > 0
      ? `Habari ${member.name} (${member.id}),\n\nHiki ni kikumbusho cha kirafiki kutoka uongozi wa M-KOBA Nyambono (NYASECO) 2026/2027.\n\nUmepitisha muda wa mchango kwa miezi ifuatayo:\n• ${monthNames.join('\n• ')}\n\nJumla ya kiasi unachotakiwa kulipa sasa: ${fmtTSh(totalOwed)}.\n\nTafadhali wasilisha mchango wako mapema ili kuendelea na mwenendo mzuri wa kikundi.\n\nFungua akaunti yako moja kwa moja:\n${appLink}\n\nAsante sana!`
      : `Habari ${member.name} (${member.id}), hongera kwa kukamilisha michango yako yote hadi ${MONTH_LABEL[upToMonth]}.\n\nFungua mfumo:\n${appLink}`;

  return {
    upToMonth,
    unpaidMonths,
    totalOwed,
    reminderMessage,
  };
}

export function buildAnnouncementNotificationText(
  title: string,
  category: string,
  body: string
): string {
  return `M-KOBA NYAMBONO (NYASECO) | ${category}\n\n${title}\n\n${body}\n\nBofya hapa kuingia kwenye mfumo moja kwa moja:\n${getAppLink()}`;
}
