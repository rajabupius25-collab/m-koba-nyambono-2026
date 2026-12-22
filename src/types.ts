export type MonthKey = 'm8' | 'm9' | 'm10' | 'm11' | 'm12' | 'm1' | 'm2' | 'm3' | 'm4';

export type PaymentType = 'mchango' | 'rejesho' | 'mkopo' | 'faini';

export type PaymentMethod = 'M-Pesa' | 'Airtel Money' | 'Yas/Mixx' | 'Benki' | 'Fedha Taslimu';

export type RequestStatus = 'Inasubiri' | 'Inashughulikiwa' | 'Imetatuliwa' | 'Imekataliwa';

export interface Member {
  id: string;
  name: string;
  kingilio: number;
  months: Record<MonthKey, number>;
  chukuliwa: number;
  rejeshwa: number;
  faini: number;
  pin: string;
  passport: string;
  isLeader: boolean;
  phone?: string;
  email?: string;
}

export interface MemberStats {
  totalContrib: number;
  loanDebt: number;
  arrears: number;
  fines: number;
  totalDebt: number;
}

export interface TransactionRecord {
  id: number;
  memberId: string;
  memberName: string;
  label: string;
  amount: number;
  method: string;
  ref: string;
  notes: string;
  dateText: string;
  by: string;
  type: PaymentType;
  month?: MonthKey;
  senderPhone?: string;
  groupName?: string;
  txDateTime?: string;
  txKey?: string;
  smsHash?: string;
}

export type AnnouncementCategory = 'Taarifa' | 'Kikao' | 'Malipo' | 'Dharura';

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorName: string;
  dateText: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface PublicFeedItem {
  id: number;
  cloudId?: string;
  text: string;
}

export interface MemberRequest {
  id: number;
  memberId: string;
  memberName: string;
  date: string;
  category: string;
  amount: number;
  ref: string;
  message: string;
  status: RequestStatus;
  reply: string;
  handledBy: string;
}

export interface MeetingMinute {
  id: number;
  cloudId?: string;
  title: string;
  date: string;
  body: string;
}

export interface CalendarEvent {
  id: number;
  cloudId?: string;
  title: string;
  date: string;
  note: string;
}

export interface AuditLogItem {
  id: number;
  time: string;
  actor: string;
  action: string;
}

export interface AppState {
  members: Member[];
  leaderPins: Record<string, string>;
  transactions: TransactionRecord[];
  publicFeed: PublicFeedItem[];
  announcements: Announcement[];
  requests: MemberRequest[];
  minutes: MeetingMinute[];
  calendar: CalendarEvent[];
  auditLog: AuditLogItem[];
  constitution: string;
  logo: string;
}

export interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface PrintableDocument {
  title: string;
  waText?: string;
  kind: 'tx-receipt' | 'member-summary' | 'monthly-report';
  tx?: TransactionRecord;
  member?: Member;
  reportMonth?: 'all' | MonthKey;
}
