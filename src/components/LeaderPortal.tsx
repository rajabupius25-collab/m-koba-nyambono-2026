import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardPaste,
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Pencil,
  Phone,
  PlusCircle,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { tx, useLanguage } from '../lib/i18n';
import { LanguageToggle } from './LanguageToggle';
import type { PolicyTab } from './PoliciesModal';
import {
  buildAnnouncementNotificationText,
  buildSmsLink,
  buildWhatsAppLink,
  calcMemberStats,
  CHAIRPERSON_ID,
  downloadTextFile,
  fmtNum,
  fmtTSh,
  getAppLink,
  getCurrentCycleMonth,
  getInitials,
  getOverdueSummary,
  MONTH_LABEL,
  MONTHS,
} from '../data/store';
import {
  sendEmailViaServer,
  type ServerEmailStatus,
} from '../lib/emailService';
import { sendEmailViaGmail } from '../lib/firebase';
import {
  buildTransactionEventKey,
  computeSmsFingerprint,
  findDuplicateTransaction,
  normalizeRefCode,
  parsePaymentSms,
  type ParsedPaymentSms,
} from '../lib/paymentSmsParser';
import {
  escapeCsvCell,
  offerSaveCredentialToBrowser,
  sanitizeImageSrc,
  sanitizeImportedState,
} from '../lib/security';
import {
  buildMonthlyContributorsWhatsAppText,
  downloadMonthlyContributorsExcel,
} from '../lib/excelExport';
import type {
  Announcement,
  AnnouncementCategory,
  AppState,
  Member,
  MemberRequest,
  MonthKey,
  PaymentMethod,
  PaymentType,
  PrintableDocument,
  PublicFeedItem,
  RequestStatus,
  TransactionRecord,
} from '../types';
import {
  AnnouncementsBoard,
  type AnnouncementUpdatePayload,
} from './AnnouncementsBoard';
import { ContributionsChart } from './ContributionsChart';
import { EmblemLogo, LogoWatermark } from './EmblemLogo';
import {
  AddMemberModal,
  EditMemberModal,
  EditTransactionModal,
  type NewMemberPayload,
  type TransactionUpdatePayload,
} from './LeaderEditModals';
import { PasswordInput } from './PasswordInput';

type LeaderTab =
  | 'dashibodi'
  | 'taarifa'
  | 'wanachama'
  | 'malipo'
  | 'maombi'
  | 'utawala'
  | 'ripoti'
  | 'usalama';

interface EmailJob {
  to: string;
  recipientName: string;
  subject: string;
  body: string;
}

interface PendingEmailBatch {
  heading: string;
  description: string;
  jobs: EmailJob[];
}

interface LeaderPortalProps {
  leader: Member;
  state: AppState;
  cloudUser: User | null;
  gmailConnected: boolean;
  gmailConnecting: boolean;
  serverEmailStatus: ServerEmailStatus;
  onConnectCloud: () => void;
  onConnectGmail: (preferCurrentEmail?: boolean) => Promise<boolean>;
  onGmailAuthLost: () => void;
  onDisconnectCloud: () => void;
  onLogout: () => void;
  onOpenDoc: (doc: PrintableDocument) => void;
  onOpenPolicy: (tab: PolicyTab) => void;
  onPublishAnnouncement: (payload: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    pinned: boolean;
  }) => Promise<void>;
  onUpdateAnnouncement: (
    announcement: Announcement,
    updates: AnnouncementUpdatePayload
  ) => Promise<void>;
  onToggleAnnouncementPin: (announcement: Announcement) => Promise<void>;
  onDeleteAnnouncement: (announcement: Announcement) => Promise<void>;
  onRecordPayment: (payload: {
    memberId: string;
    type: PaymentType;
    month: MonthKey;
    amount: number;
    method: PaymentMethod;
    ref: string;
    notes: string;
    senderPhone?: string;
    groupName?: string;
    txDateTime?: string;
    txKey?: string;
    smsHash?: string;
  }) => boolean;
  onUpdateMember: (updated: Member) => void;
  onAddMember: (payload: NewMemberPayload) => boolean;
  onRemoveMember: (memberId: string) => void;
  onPromoteLeader: (memberId: string, leaderPin: string) => boolean;
  onDemoteLeader: (memberId: string) => void;
  onUpdateTransaction: (txId: number, updates: TransactionUpdatePayload) => void;
  onDeleteTransaction: (txId: number) => void;
  onDeleteFeedEntry: (item: PublicFeedItem) => Promise<void>;
  onUpdateRequest: (requestId: number, status: RequestStatus, reply: string) => void;
  onAddMinute: (title: string, date: string, body: string) => void;
  onDeleteMinute: (id: number, cloudId?: string) => void;
  onAddCalendar: (title: string, date: string, note: string) => void;
  onDeleteCalendar: (id: number, cloudId?: string) => void;
  onSaveConstitution: (text: string) => void;
  onChangeLeaderPin: (oldPin: string, newPin: string) => boolean;
  onResetMemberPin: (targetId: string) => void;
  onImportJson: (imported: AppState) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const NAV_ITEMS: { id: LeaderTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashibodi', label: 'Dashibodi', icon: LayoutDashboard },
  { id: 'taarifa', label: 'Taarifa & Matangazo', icon: Bell },
  { id: 'wanachama', label: 'Wanachama', icon: Users },
  { id: 'malipo', label: 'Rekodi Malipo', icon: PlusCircle },
  { id: 'maombi', label: 'Maombi', icon: MessageSquare },
  { id: 'utawala', label: 'Vikao & Katiba', icon: BookOpen },
  { id: 'ripoti', label: 'Ripoti & Backup', icon: FileSpreadsheet },
  { id: 'usalama', label: 'Usalama & Audit', icon: History },
];

function getStatusTextClass(status: RequestStatus): string {
  switch (status) {
    case 'Imetatuliwa':
      return 'text-emerald-700';
    case 'Imekataliwa':
      return 'text-rose-700';
    case 'Inashughulikiwa':
      return 'text-sky-700';
    default:
      return 'text-amber-700';
  }
}

interface RequestRowProps {
  request: MemberRequest;
  member?: Member;
  onSave: (id: number, status: RequestStatus, reply: string) => void;
  onSendEmail: (batch: PendingEmailBatch) => void;
}

function RequestRow({ request, member, onSave, onSendEmail }: RequestRowProps) {
  const [reply, setReply] = useState(request.reply || '');
  const [status, setStatus] = useState<RequestStatus>(request.status);

  useEffect(() => {
    setReply(request.reply || '');
    setStatus(request.status);
  }, [request.id, request.reply, request.status]);

  const waMsg = `JIBU LA OMBI - M-KOBA NYAMBONO (2026/2027)\nMwanachama: ${request.memberName} (${request.memberId})\nOmbi: ${request.category}\nHali: ${status}\nJibu: ${reply || 'Inashughulikiwa na viongozi.'}\n\nFungua mfumo:\n${getAppLink()}`;

  return (
    <div className="py-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy-900">
          <span className="font-mono text-xs text-slate-500 mr-2">{request.memberId}</span>
          {request.memberName}
          <span className="text-xs font-normal text-slate-500 ml-2">
            · {request.category} · {request.date}
          </span>
        </p>
        <span className={`text-xs font-semibold ${getStatusTextClass(request.status)}`}>
          {request.status}
        </span>
      </div>

      <p className="text-xs text-slate-700 leading-relaxed">
        {request.message}
        {request.amount > 0 ? ` · ${fmtTSh(request.amount)}` : ''}
        {request.ref ? ` · Ref: ${request.ref}` : ''}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Andika jibu la kiongozi..."
          className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-navy-900/20"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as RequestStatus)}
          className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          <option value="Inasubiri">Inasubiri</option>
          <option value="Inashughulikiwa">Inashughulikiwa</option>
          <option value="Imetatuliwa">Imetatuliwa</option>
          <option value="Imekataliwa">Imekataliwa</option>
        </select>
        <button
          type="button"
          onClick={() => onSave(request.id, status, reply.trim())}
          className="h-9 px-3.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
        >
          Hifadhi
        </button>
        {member?.phone && (
          <a
            href={buildSmsLink(member.phone, waMsg)}
            className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-navy-900 hover:text-white text-navy-900 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors"
          >
            <Phone className="w-3 h-3" />
            SMS
          </a>
        )}
        {member?.email && (
          <button
            type="button"
            onClick={() =>
              onSendEmail({
                heading: `Tuma Jibu la Ombi kwa ${member.name}`,
                description:
                  'Jibu hili litatumwa moja kwa moja kupitia Gmail pamoja na link ya kufungua mfumo.',
                jobs: [
                  {
                    to: member.email!,
                    recipientName: `${member.name} (${member.id})`,
                    subject: `Jibu la Ombi - ${request.category} (${request.memberId})`,
                    body: waMsg,
                  },
                ],
              })
            }
            className="h-9 px-3 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors"
          >
            <Mail className="w-3 h-3" />
            Email
          </button>
        )}
        <a
          href={buildWhatsAppLink(waMsg)}
          target="_blank"
          rel="noopener noreferrer"
          className="h-9 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors"
        >
          <Share2 className="w-3 h-3" />
          WhatsApp
        </a>
      </div>
    </div>
  );
}

export function LeaderPortal({
  leader,
  state,
  cloudUser,
  gmailConnected,
  gmailConnecting,
  serverEmailStatus,
  onConnectCloud,
  onConnectGmail,
  onGmailAuthLost,
  onDisconnectCloud,
  onLogout,
  onOpenDoc,
  onOpenPolicy,
  onPublishAnnouncement,
  onUpdateAnnouncement,
  onToggleAnnouncementPin,
  onDeleteAnnouncement,
  onRecordPayment,
  onUpdateMember,
  onAddMember,
  onRemoveMember,
  onPromoteLeader,
  onDemoteLeader,
  onUpdateTransaction,
  onDeleteTransaction,
  onDeleteFeedEntry,
  onUpdateRequest,
  onAddMinute,
  onDeleteMinute,
  onAddCalendar,
  onDeleteCalendar,
  onSaveConstitution,
  onChangeLeaderPin,
  onResetMemberPin,
  onImportJson,
  onToast,
}: LeaderPortalProps) {
  const { lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<LeaderTab>('dashibodi');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Announcement broadcast form state
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('Taarifa');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);
  const [annSubmitting, setAnnSubmitting] = useState(false);

  // Payment form state
  const [payMemberId, setPayMemberId] = useState(state.members[0]?.id || 'MK-001');
  const [payType, setPayType] = useState<PaymentType>('mchango');
  const [payMonth, setPayMonth] = useState<MonthKey>(() => getCurrentCycleMonth());
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('M-Pesa');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payPhone, setPayPhone] = useState('');
  const [payGroup, setPayGroup] = useState('');
  const [payDateTime, setPayDateTime] = useState('');
  const [smsText, setSmsText] = useState('');
  const [parsedSms, setParsedSms] = useState<ParsedPaymentSms | null>(null);
  const [activeSmsHash, setActiveSmsHash] = useState('');
  const [activeTxKey, setActiveTxKey] = useState('');

  // Member table search & sort
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'id' | 'name' | 'contrib' | 'debt'>('id');

  // Edit, Add & Delete confirm state
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [confirmRemoveMemberId, setConfirmRemoveMemberId] = useState<string | null>(null);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<number | null>(null);
  const [confirmDeleteFeedId, setConfirmDeleteFeedId] = useState<number | null>(null);
  const [excelDownloading, setExcelDownloading] = useState(false);

  // Automatic overdue contribution reminder state
  const [reminderMonth, setReminderMonth] = useState<MonthKey>(() => getCurrentCycleMonth());
  const [sendingGroupReminder, setSendingGroupReminder] = useState(false);

  // Direct Gmail sending confirmation modal state
  const [pendingEmailBatch, setPendingEmailBatch] = useState<PendingEmailBatch | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [emailProgress, setEmailProgress] = useState<{ sent: number; total: number } | null>(null);

  // Leader election & term management state
  const [promoteTargetId, setPromoteTargetId] = useState('');
  const [promoteLeaderPin, setPromoteLeaderPin] = useState('2026');
  const [confirmDemoteLeaderId, setConfirmDemoteLeaderId] = useState<string | null>(null);

  // Reports
  const [reportMonth, setReportMonth] = useState<'all' | MonthKey>(() => getCurrentCycleMonth());

  // Governance forms
  const todayIso = new Date().toISOString().slice(0, 10);
  const [minuteTitle, setMinuteTitle] = useState('');
  const [minuteDate, setMinuteDate] = useState(todayIso);
  const [minuteBody, setMinuteBody] = useState('');

  const [calTitle, setCalTitle] = useState('');
  const [calDate, setCalDate] = useState(todayIso);
  const [calNote, setCalNote] = useState('');

  const [constitutionDraft, setConstitutionDraft] = useState(state.constitution);

  useEffect(() => {
    setConstitutionDraft(state.constitution);
  }, [state.constitution]);

  // Security forms
  const [lOldPin, setLOldPin] = useState('');
  const [lNewPin, setLNewPin] = useState('');
  const [lConfirmPin, setLConfirmPin] = useState('');
  const [resetTargetId, setResetTargetId] = useState(state.members[0]?.id || 'MK-001');

  useEffect(() => {
    if (!state.members.some((m) => m.id === payMemberId)) {
      setPayMemberId(state.members[0]?.id || '');
    }
    if (!state.members.some((m) => m.id === resetTargetId)) {
      setResetTargetId(state.members[0]?.id || '');
    }
    if (promoteTargetId && !state.members.some((m) => m.id === promoteTargetId && !m.isLeader)) {
      setPromoteTargetId('');
    }
  }, [state.members, payMemberId, resetTargetId, promoteTargetId]);

  useEffect(() => {
    if (!pendingEmailBatch || emailSending) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingEmailBatch(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingEmailBatch, emailSending]);

  const importInputRef = useRef<HTMLInputElement>(null);

  // Aggregate KPIs
  let totalContribAll = 0;
  let totalLoansTaken = 0;
  let totalLoansRepaid = 0;
  let totalFinesAll = 0;
  let totalDebtAll = 0;

  state.members.forEach((m) => {
    const st = calcMemberStats(m);
    totalContribAll += st.totalContrib;
    totalLoansTaken += Number(m.chukuliwa || 0);
    totalLoansRepaid += Number(m.rejeshwa || 0);
    totalFinesAll += st.fines;
    totalDebtAll += st.totalDebt;
  });

  const cashOnHand = totalContribAll + totalLoansRepaid + totalFinesAll - totalLoansTaken;
  const pendingCount = state.requests.filter(
    (r) => r.status === 'Inasubiri' || r.status === 'Inashughulikiwa'
  ).length;

  const leaders = state.members.filter((m) => m.isLeader);
  const nonLeaders = state.members.filter((m) => !m.isLeader);
  const isChairperson = leader.id === CHAIRPERSON_ID;

  const overdueEntries = state.members
    .map((m) => ({ member: m, summary: getOverdueSummary(m, reminderMonth) }))
    .filter((entry) => entry.summary.totalOwed > 0);
  const overdueTotalAmount = overdueEntries.reduce((sum, e) => sum + e.summary.totalOwed, 0);
  const membersWithEmail = state.members.filter((m) => Boolean(m.email));
  const overdueWithEmail = overdueEntries.filter((e) => Boolean(e.member.email));

  const navItems = NAV_ITEMS.map((item) =>
    item.id === 'wanachama'
      ? { ...item, label: `Wanachama (${state.members.length})` }
      : item
  );

  const filteredMembers = [...state.members]
    .filter((m) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const sta = calcMemberStats(a);
      const stb = calcMemberStats(b);
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'contrib') return stb.totalContrib - sta.totalContrib;
      if (sortBy === 'debt') return stb.totalDebt - sta.totalDebt;
      return a.id.localeCompare(b.id);
    });

  const handleAnnouncementSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim() || annSubmitting) return;
    setAnnSubmitting(true);
    try {
      await onPublishAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        category: annCategory,
        pinned: annPinned,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
    } catch {
      onToast('Imeshindikana kutuma taarifa. Tafadhali jaribu tena.', 'error');
    } finally {
      setAnnSubmitting(false);
    }
  };

  const computedActiveTxKey =
    activeTxKey ||
    buildTransactionEventKey({
      senderPhone: payPhone,
      memberId: payMemberId,
      amount: Number(payAmount || 0),
      dateText: payDateTime,
    });

  const activeDuplicate = findDuplicateTransaction(state.transactions, {
    ref: payRef,
    smsHash: activeSmsHash || (smsText.trim() ? computeSmsFingerprint(smsText) : ''),
    txKey: computedActiveTxKey,
    senderPhone: payPhone,
    memberId: payMemberId,
    amount: Number(payAmount || 0),
    dateText: payDateTime,
  });

  const handleParseSmsText = (rawText: string, notify = false) => {
    setSmsText(rawText);
    const trimmed = rawText.trim();
    if (!trimmed) {
      setParsedSms(null);
      setActiveSmsHash('');
      setActiveTxKey('');
      return;
    }

    const parsed = parsePaymentSms(trimmed, state.members);
    setParsedSms(parsed);
    setActiveSmsHash(parsed.smsHash);
    setActiveTxKey(parsed.txKey);

    const dup = findDuplicateTransaction(state.transactions, {
      ref: parsed.ref,
      smsHash: parsed.smsHash,
      txKey: parsed.txKey,
      senderPhone: parsed.senderPhone,
      memberId: parsed.matchedMemberId || undefined,
      amount: parsed.amount,
      dateText: parsed.dateText,
    });

    // Always fill fields so the leader can inspect every value from the SMS
    setPayMethod(parsed.method);
    setPayType(parsed.paymentType);
    if (parsed.detectedMonth) setPayMonth(parsed.detectedMonth);
    if (parsed.amount) setPayAmount(String(parsed.amount));
    setPayRef(parsed.ref || '');
    setPayPhone(parsed.senderPhone || '');
    setPayGroup(parsed.groupName || '');
    setPayDateTime(parsed.dateText || '');
    if (parsed.matchedMemberId) setPayMemberId(parsed.matchedMemberId);

    const noteParts: string[] = [];
    if (parsed.senderName) noteParts.push(`Kutoka: ${parsed.senderName}`);
    if (parsed.senderPhone) noteParts.push(parsed.senderPhone);
    if (parsed.groupName) noteParts.push(`Kikundi: ${parsed.groupName}`);
    if (parsed.dateText) noteParts.push(`Tarehe: ${parsed.dateText}`);
    if (noteParts.length > 0) {
      setPayNotes(noteParts.join(' · ').slice(0, 220));
    }

    if (dup) {
      if (notify) {
        onToast(
          `MUAMALA UMEKATALIWA: Tayari uliingizwa kwa ${dup.matchedTx.memberName} (${dup.matchedTx.dateText}).`,
          'error'
        );
      }
      return;
    }

    if (notify) {
      if (parsed.confidence === 'high') {
        onToast('Taarifa zote za SMS zimejibeba kwenye fomu. Hakiki kisha bonyeza "Tuma na Hifadhi".');
      } else if (parsed.confidence === 'partial') {
        onToast('Sehemu ya taarifa imesomwa. Hakiki vipengele vilivyobaki kisha hifadhi.', 'info');
      } else {
        onToast('Imeshindikana kutambua taarifa za kutosha. Hakikisha umebandika SMS kamili.', 'info');
      }
    }
  };

  const handleClearSms = () => {
    setSmsText('');
    setParsedSms(null);
    setActiveSmsHash('');
    setActiveTxKey('');
    setPayPhone('');
    setPayGroup('');
    setPayDateTime('');
    setPayAmount('');
    setPayRef('');
    setPayNotes('');
  };

  const handlePaymentSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(payAmount);
    if (!payMemberId || numericAmount <= 0) return;

    if (activeDuplicate) {
      const existing = activeDuplicate.matchedTx;
      onToast(
        `MUAMALA UMEKATALIWA: ${
          activeDuplicate.reason === 'sms'
            ? 'Meseji hii tayari ilishaingizwa'
            : activeDuplicate.reason === 'event'
              ? 'Muamala huu (simu/kiasi/tarehe & muda) tayari ulishaingizwa'
              : `Msimbo (${payRef.trim()}) tayari ulishaingizwa`
        } kwa ${existing.memberName} (${existing.dateText}).`,
        'error'
      );
      return;
    }

    const saved = onRecordPayment({
      memberId: payMemberId,
      type: payType,
      month: payMonth,
      amount: numericAmount,
      method: payMethod,
      ref: payRef.trim() || '—',
      notes: payNotes.trim(),
      senderPhone: payPhone.trim() || undefined,
      groupName: payGroup.trim() || undefined,
      txDateTime: payDateTime.trim() || undefined,
      txKey: computedActiveTxKey || undefined,
      smsHash: activeSmsHash || undefined,
    });

    if (saved) {
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      setPayPhone('');
      setPayGroup('');
      setPayDateTime('');
      setSmsText('');
      setParsedSms(null);
      setActiveSmsHash('');
      setActiveTxKey('');
    }
  };

  const protectedTxCount = state.transactions.filter(
    (t) => Boolean(normalizeRefCode(t.ref)) || Boolean(t.smsHash) || Boolean(t.txKey)
  ).length;

  const handleExportJson = () => {
    downloadTextFile(
      JSON.stringify(state, null, 2),
      'mkoba_nyambono_2026_backup.json',
      'application/json'
    );
    onToast('Backup ya JSON imepakuliwa.');
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      onToast('Faili la backup ni kubwa mno (upeo 2MB).', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed: unknown = JSON.parse(String(ev.target?.result || ''));
        const sanitized = sanitizeImportedState(parsed, state);
        if (!sanitized) {
          throw new Error('Invalid format');
        }
        onImportJson(sanitized);
        setConstitutionDraft(sanitized.constitution || state.constitution);
      } catch {
        onToast('Faili la backup si sahihi au halijathibitishwa.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadCsv = () => {
    if (reportMonth === 'all') {
      const header = [
        'MemberID,Jina,M8,M9,M10,M11,M12,M1,M2,M3,M4,Jumla_Michango,Chukuliwa,Rejeshwa,Malimbikizo,Faini,Jumla_Deni',
      ];
      const lines = state.members.map((m) => {
        const st = calcMemberStats(m);
        return [
          escapeCsvCell(m.id),
          escapeCsvCell(m.name),
          ...MONTHS.map((k) => m.months[k] || 0),
          st.totalContrib,
          m.chukuliwa,
          m.rejeshwa,
          st.arrears,
          st.fines,
          st.totalDebt,
        ].join(',');
      });
      downloadTextFile(
        header.concat(lines).join('\n'),
        'mkoba_nyambono_ripoti_kamili_2026.csv',
        'text/csv'
      );
    } else {
      const header = [`MemberID,Jina,${MONTH_LABEL[reportMonth]},Jumla_Deni`];
      const lines = state.members.map((m) =>
        [
          escapeCsvCell(m.id),
          escapeCsvCell(m.name),
          m.months[reportMonth] || 0,
          calcMemberStats(m).totalDebt,
        ].join(',')
      );
      downloadTextFile(
        header.concat(lines).join('\n'),
        `mkoba_nyambono_${reportMonth}_2026.csv`,
        'text/csv'
      );
    }
    onToast('Ripoti ya CSV imepakuliwa!');
  };

  const handleDownloadExcel = async () => {
    if (excelDownloading) return;
    setExcelDownloading(true);
    try {
      await downloadMonthlyContributorsExcel(state.members, reportMonth);
      onToast(
        reportMonth === 'all'
          ? 'Excel ya ripoti kamili imepakuliwa!'
          : `Excel ya waliochanga ${MONTH_LABEL[reportMonth]} imepakuliwa!`
      );
    } catch {
      onToast('Imeshindikana kutengeneza faili la Excel.', 'error');
    } finally {
      setExcelDownloading(false);
    }
  };

  const handlePrintReport = () => {
    const title =
      reportMonth === 'all'
        ? 'Ripoti Kamili ya M-KOBA (2026/2027)'
        : `Ripoti ya ${MONTH_LABEL[reportMonth]} (2026/2027)`;
    onOpenDoc({
      title,
      kind: 'monthly-report',
      reportMonth,
    });
  };

  const openMemberReceipt = (member: Member) => {
    const st = calcMemberStats(member);
    const waText = `M-KOBA Nyambono (2026/2027)\nMwanachama: ${member.name} (${member.id})\nJumla Michango: ${fmtTSh(st.totalContrib)}\nDeni la Mkopo: ${fmtTSh(st.loanDebt)}\nMalimbikizo: ${fmtTSh(st.arrears)}\nAda/Faini: ${fmtTSh(st.fines)}\nJumla Deni: ${fmtTSh(st.totalDebt)}`;
    onOpenDoc({
      title: `Muhtasari wa Akaunti — ${member.id}`,
      kind: 'member-summary',
      member,
      waText,
    });
  };

  const handleMinuteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!minuteTitle.trim() || !minuteBody.trim()) return;
    onAddMinute(minuteTitle.trim(), minuteDate, minuteBody.trim());
    setMinuteTitle('');
    setMinuteDate(todayIso);
    setMinuteBody('');
  };

  const handleCalendarSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim()) return;
    onAddCalendar(calTitle.trim(), calDate, calNote.trim());
    setCalTitle('');
    setCalDate(todayIso);
    setCalNote('');
  };

  const handleConstitutionSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveConstitution(constitutionDraft.trim());
  };

  const handleLeaderPinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (lNewPin.trim().length < 4) {
      onToast('PIN mpya iwe na tarakimu 4 hadi 8.', 'error');
      return;
    }
    if (lNewPin.trim() !== lConfirmPin.trim()) {
      onToast('PIN mpya hazifanani.', 'error');
      return;
    }
    const ok = onChangeLeaderPin(lOldPin.trim(), lNewPin.trim());
    if (ok) {
      void offerSaveCredentialToBrowser(
        `KIONGOZI-${leader.id}`,
        `${leader.name} (Kiongozi)`,
        lNewPin.trim()
      );
      setLOldPin('');
      setLNewPin('');
      setLConfirmPin('');
    }
  };

  const handleResetPinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isChairperson) return;
    onResetMemberPin(resetTargetId);
  };

  const handleSendGroupReminder = async () => {
    if (sendingGroupReminder || overdueEntries.length === 0) return;
    setSendingGroupReminder(true);
    try {
      await onPublishAnnouncement({
        title: `Kikumbusho cha Michango hadi ${MONTH_LABEL[reminderMonth]}`,
        category: 'Malipo',
        pinned: true,
        body: `Habari wanachama wote wa M-KOBA Nyambono (NYASECO),\n\nMfumo umeonyesha kuwa kuna wanachama ${overdueEntries.length} ambao bado hawajakamilisha michango yao ya mwezi hadi ${MONTH_LABEL[reminderMonth]}.\n\nKwa kuzingatia faragha, majina na madeni binafsi hayajawekwa hadharani hapa. Tafadhali ingia kwenye akaunti yako binafsi kuona kikumbusho chako, miezi uliyopitisha, na kiasi kamili unachotakiwa kulipa.\n\nAsanteni kwa ushirikiano wenu!`,
      });
    } catch {
      onToast('Imeshindikana kutuma kikumbusho. Tafadhali jaribu tena.', 'error');
    } finally {
      setSendingGroupReminder(false);
    }
  };

  const useServerEmail = serverEmailStatus.configured;
  const serverProviderLabel =
    serverEmailStatus.provider === 'resend'
      ? 'Resend'
      : serverEmailStatus.provider === 'brevo'
        ? 'Brevo'
        : 'Server';

  const openEmailConfirmation = async (batch: PendingEmailBatch) => {
    if (batch.jobs.length === 0) {
      onToast('Hakuna mwanachama mwenye barua pepe (Email) iliyohifadhiwa bado.', 'info');
      return;
    }
    if (useServerEmail) {
      if (!cloudUser) {
        onToast(
          'Ingia kwa "Email na Password" ya kiongozi au unganisha Google kwanza ili kutuma barua pepe kupitia server.',
          'info'
        );
        return;
      }
      setPendingEmailBatch(batch);
      return;
    }
    if (gmailConnecting) {
      onToast('Inaunganisha Gmail, subiri kidogo...', 'info');
      return;
    }
    if (!gmailConnected) {
      try {
        const ok = await onConnectGmail(Boolean(cloudUser));
        if (!ok) return;
      } catch {
        onToast('Imeshindikana kuunganisha Gmail. Tafadhali jaribu tena.', 'error');
        return;
      }
    }
    setPendingEmailBatch(batch);
  };

  const handleConfirmSendEmails = async () => {
    if (!pendingEmailBatch || emailSending) return;
    const jobs = pendingEmailBatch.jobs;
    setEmailSending(true);
    setEmailProgress({ sent: 0, total: jobs.length });
    let sentCount = 0;
    let failedCount = 0;
    let authLost = false;
    let scopeMissing = false;
    let apiDisabled = false;
    let rateLimited = false;
    let serverErrorMsg = '';

    for (const job of jobs) {
      try {
        if (useServerEmail) {
          await sendEmailViaServer({
            to: job.to,
            subject: job.subject,
            body: job.body,
          });
        } else {
          await sendEmailViaGmail({
            to: job.to,
            subject: job.subject,
            body: job.body,
          });
        }
        sentCount += 1;
        setEmailProgress({ sent: sentCount, total: jobs.length });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (useServerEmail) {
          if (msg === 'SERVER_AUTH_REQUIRED' || msg === 'AUTH_REQUIRED' || msg === 'INVALID_TOKEN') {
            serverErrorMsg = 'Tafadhali ingia tena kwa akaunti ya email ya kiongozi ili kutuma ujumbe.';
            break;
          }
          if (msg === 'EMAIL_NOT_VERIFIED') {
            serverErrorMsg = 'Thibitisha barua pepe yako kupitia link iliyotumwa kwenye inbox yako kwanza.';
            break;
          }
          if (msg === 'SENDER_NOT_AUTHORIZED') {
            serverErrorMsg =
              'Email hii haina ruhusa ya kutuma ujumbe kupitia server. Wasiliana na mwenyekiti.';
            break;
          }
          if (msg === 'RATE_LIMITED') {
            rateLimited = true;
            break;
          }
          failedCount += 1;
          continue;
        }
        if (msg === 'GMAIL_AUTH_REQUIRED') {
          authLost = true;
          onGmailAuthLost();
          break;
        }
        if (msg === 'GMAIL_SCOPE_MISSING') {
          scopeMissing = true;
          onGmailAuthLost();
          break;
        }
        if (msg === 'GMAIL_API_DISABLED') {
          apiDisabled = true;
          break;
        }
        if (msg === 'GMAIL_RATE_LIMIT') {
          rateLimited = true;
          break;
        }
        failedCount += 1;
      }
    }

    setEmailSending(false);
    setEmailProgress(null);
    setPendingEmailBatch(null);

    if (serverErrorMsg) {
      onToast(
        sentCount > 0 ? `Zimetumwa ${sentCount}. ${serverErrorMsg}` : serverErrorMsg,
        'error'
      );
      return;
    }

    if (apiDisabled) {
      onToast(
        'Huduma ya Gmail API haijawashwa kwenye mradi wa Google Cloud bado. Washa Gmail API kisha jaribu tena.',
        'error'
      );
      return;
    }

    if (rateLimited) {
      onToast(
        sentCount > 0
          ? `Zimetumwa ${sentCount}. Umefikia kikomo cha muda cha kutuma email, jaribu tena baadaye.`
          : 'Umefikia kikomo cha kutuma barua pepe kwa sasa. Jaribu tena baadaye.',
        'error'
      );
      return;
    }

    if (scopeMissing) {
      onToast(
        sentCount > 0
          ? `Zimetumwa ${sentCount}. Bonyeza "Washa Gmail" na uweke tiki kwenye ruhusa ya Gmail.`
          : 'Ruhusa ya kutuma Gmail haikutolewa. Bonyeza "Washa Gmail" na uweke tiki kwenye ruhusa ya Gmail.',
        'error'
      );
      return;
    }

    if (authLost) {
      onToast(
        sentCount > 0
          ? `Zimetumwa ${sentCount}. Tafadhali bonyeza "Washa Gmail" kutuma zilizobaki.`
          : 'Ruhusa ya Gmail imeisha muda. Bonyeza "Washa Gmail" kuunganisha tena.',
        'error'
      );
      return;
    }

    if (failedCount === 0) {
      onToast(
        useServerEmail
          ? `Barua pepe ${sentCount} zimetumwa moja kwa moja kupitia ${serverProviderLabel}!`
          : `Barua pepe ${sentCount} zimetumwa moja kwa moja kupitia Gmail!`
      );
    } else {
      onToast(
        `Zimetumwa ${sentCount} kati ya ${jobs.length}. ${failedCount} zimeshindikana.`,
        'error'
      );
    }
  };

  const handleQueueAnnouncementEmails = () => {
    if (!annTitle.trim() || !annBody.trim()) {
      onToast('Andika kichwa na ujumbe wa taarifa kwanza.', 'info');
      return;
    }
    const fullBody = buildAnnouncementNotificationText(
      annTitle.trim(),
      annCategory,
      annBody.trim()
    );
    const subject = `M-KOBA Nyambono (${annCategory}): ${annTitle.trim()}`;
    void openEmailConfirmation({
      heading: `Thibitisha Kutuma Taarifa kwa Email (${useServerEmail ? serverProviderLabel : 'Gmail'})`,
      description: `Taarifa hii itatumwa moja kwa moja pamoja na link ya kufungua mfumo kwa wanachama ${membersWithEmail.length} wenye barua pepe.`,
      jobs: membersWithEmail.map((m) => ({
        to: m.email!,
        recipientName: `${m.name} (${m.id})`,
        subject,
        body: fullBody,
      })),
    });
  };

  const handleQueueBulkOverdueEmails = () => {
    void openEmailConfirmation({
      heading: `Thibitisha Kutuma Vikumbusho kwa Email (${useServerEmail ? serverProviderLabel : 'Gmail'})`,
      description: `Kila mwanachama atapokea barua pepe yake binafsi yenye miezi aliyopitisha, kiasi kamili anachotakiwa kulipa, na link ya kufungua akaunti yake moja kwa moja.`,
      jobs: overdueWithEmail.map(({ member: m, summary }) => ({
        to: m.email!,
        recipientName: `${m.name} (${m.id})`,
        subject: `Kikumbusho cha Mchango - M-KOBA Nyambono (hadi ${MONTH_LABEL[reminderMonth]})`,
        body: summary.reminderMessage,
      })),
    });
  };

  const handlePromoteLeaderSubmit = (e: FormEvent) => {
    e.preventDefault();
    const targetId = promoteTargetId || nonLeaders[0]?.id || '';
    if (!targetId) return;
    const ok = onPromoteLeader(targetId, promoteLeaderPin);
    if (ok) {
      setPromoteTargetId('');
      setPromoteLeaderPin('2026');
    }
  };

  const localizedNavItems = navItems.map((item) => {
    switch (item.id) {
      case 'dashibodi':
        return { ...item, label: tx(lang, 'Dashibodi', 'Dashboard') };
      case 'taarifa':
        return { ...item, label: tx(lang, 'Taarifa & Matangazo', 'Announcements') };
      case 'wanachama':
        return { ...item, label: tx(lang, 'Wanachama', 'Members') };
      case 'malipo':
        return { ...item, label: tx(lang, 'Rekodi Malipo', 'Record Payment') };
      case 'maombi':
        return { ...item, label: tx(lang, 'Maombi', 'Requests') };
      case 'utawala':
        return { ...item, label: tx(lang, 'Vikao & Katiba', 'Meetings & Rules') };
      case 'ripoti':
        return { ...item, label: tx(lang, 'Ripoti & Backup', 'Reports & Backup') };
      case 'usalama':
        return { ...item, label: tx(lang, 'Usalama & Audit', 'Security & Audit') };
      default:
        return item;
    }
  });
  const currentTabLabel =
    localizedNavItems.find((item) => item.id === activeTab)?.label ||
    tx(lang, 'Dashibodi', 'Dashboard');

  const leaderPassport = sanitizeImageSrc(leader.passport);

  const cloudBanner = (
    <div
      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        cloudUser
          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
          : 'bg-gold-50 border-gold-500/40 text-navy-900'
      }`}
    >
      <div className="flex items-start gap-3">
        {cloudUser ? (
          <Cloud className="w-4 h-4 mt-0.5 text-emerald-700 shrink-0" />
        ) : (
          <CloudOff className="w-4 h-4 mt-0.5 text-gold-700 shrink-0" />
        )}
        <div className="text-xs leading-relaxed">
          {cloudUser ? (
            <>
              <p className="font-semibold">
                Usambazaji wa Moja kwa Moja Umeunganishwa ({cloudUser.email})
              </p>
              <p className="text-emerald-800/90 mt-0.5">
                Taarifa zote zinawafikia wanachama live.{' '}
                {useServerEmail
                  ? `Utumaji wa barua pepe kupitia server (${serverProviderLabel}) uko tayari bila kuwasha Gmail.`
                  : gmailConnected
                    ? 'Gmail iko tayari kutuma barua pepe moja kwa moja.'
                    : 'Bofya "Washa Gmail" (au weka RESEND/BREVO API key kwenye server ili utume bila kuwasha Gmail).'}
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold">
                {useServerEmail
                  ? `Huduma ya email ya server (${serverProviderLabel}) iko tayari`
                  : 'Unganisha Google Sync & Gmail kutuma taarifa live na kwa barua pepe'}
              </p>
              <p className="text-slate-700 mt-0.5">
                {useServerEmail
                  ? 'Ingia kwa Email & Password ya kiongozi au unganisha Google Sync ili kutuma matangazo live na barua pepe moja kwa moja bila kuwasha Gmail.'
                  : 'Unganisha akaunti ya Google ya kiongozi (`rajabupius25@gmail.com`) kusambaza matangazo live na kutuma barua pepe moja kwa moja kwa wanachama.'}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {cloudUser ? (
          <>
            {!useServerEmail && !gmailConnected && (
              <button
                type="button"
                disabled={gmailConnecting}
                onClick={() => void onConnectGmail(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {gmailConnecting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mail className="w-3.5 h-3.5" />
                )}
                {gmailConnecting ? 'Inaunganisha...' : 'Washa Gmail'}
              </button>
            )}
            <button
              type="button"
              disabled={gmailConnecting}
              onClick={onDisconnectCloud}
              className="px-3.5 py-2 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-50 disabled:opacity-50 text-emerald-800 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              Tenganisha
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={gmailConnecting}
            onClick={onConnectCloud}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {gmailConnecting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Cloud className="w-3.5 h-3.5" />
            )}
            {gmailConnecting ? 'Inaunganisha...' : 'Unganisha Google & Gmail'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f6f9]">
      {showAddMemberModal && (
        <AddMemberModal
          existingMembers={state.members}
          onAdd={onAddMember}
          onClose={() => setShowAddMemberModal(false)}
        />
      )}
      {editingMember && (
        <EditMemberModal
          member={editingMember}
          onSave={onUpdateMember}
          onClose={() => setEditingMember(null)}
        />
      )}
      {editingTx && (
        <EditTransactionModal
          tx={editingTx}
          onSave={onUpdateTransaction}
          onClose={() => setEditingTx(null)}
        />
      )}
      {pendingEmailBatch && (
        <div
          className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4 no-print"
          onClick={() => {
            if (!emailSending) setPendingEmailBatch(null);
          }}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <h3 className="font-display text-sm font-bold text-navy-900 truncate">
                  {pendingEmailBatch.heading}
                </h3>
              </div>
              <button
                type="button"
                disabled={emailSending}
                onClick={() => setPendingEmailBatch(null)}
                aria-label="Funga"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              <p className="text-slate-600 leading-relaxed">{pendingEmailBatch.description}</p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <p className="font-semibold text-navy-900">
                  Wapokeaji ({pendingEmailBatch.jobs.length}):
                </p>
                <ul className="space-y-1 max-h-28 overflow-y-auto font-mono text-[11px] text-slate-700">
                  {pendingEmailBatch.jobs.slice(0, 12).map((j) => (
                    <li key={`${j.to}-${j.recipientName}`} className="truncate">
                      • {j.recipientName} — {j.to}
                    </li>
                  ))}
                  {pendingEmailBatch.jobs.length > 12 && (
                    <li className="text-slate-500 italic">
                      ...na wengine {pendingEmailBatch.jobs.length - 12}
                    </li>
                  )}
                </ul>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-navy-900">Kichwa (Subject):</p>
                <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-800">
                  {pendingEmailBatch.jobs[0]?.subject}
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-navy-900">Mfano wa Ujumbe:</p>
                <pre className="rounded-lg border border-slate-200 bg-white p-3 text-[11px] text-slate-700 whitespace-pre-wrap font-sans leading-relaxed max-h-40 overflow-y-auto">
                  {pendingEmailBatch.jobs[0]?.body}
                </pre>
              </div>

              {emailProgress && (
                <div className="rounded-lg bg-gold-50 border border-gold-500/40 px-3 py-2 text-navy-900 font-semibold">
                  Inatuma kupitia Gmail... {emailProgress.sent} / {emailProgress.total}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={emailSending}
                onClick={() => setPendingEmailBatch(null)}
                className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50"
              >
                Ghairi
              </button>
              <button
                type="button"
                disabled={emailSending}
                onClick={() => void handleConfirmSendEmails()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold disabled:opacity-60"
              >
                <Mail className="w-3.5 h-3.5" />
                {emailSending
                  ? 'Inatuma...'
                  : `Thibitisha na Tuma (${pendingEmailBatch.jobs.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
      <input
        ref={importInputRef}
        type="file"
        accept="application/json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-navy-900 text-white shrink-0 sticky top-0 h-screen no-print">
        <div className="p-5 flex items-center gap-3 border-b border-white/10">
          <EmblemLogo logo={state.logo} className="w-10 h-10" />
          <div className="min-w-0">
            <p className="font-display font-bold text-sm truncate">M-KOBA Nyambono</p>
            <p className="text-[11px] text-gold-400 truncate">
              {tx(lang, 'Dashibodi ya Kiongozi', 'Leader Dashboard')}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {localizedNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/12 text-white font-semibold'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-gold-400' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'maombi' && pendingCount > 0 && (
                  <span className="font-mono text-[11px] text-gold-400 font-bold">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-full overflow-hidden border border-gold-500/70 bg-navy-800 flex items-center justify-center text-xs font-bold shrink-0">
              {leaderPassport ? (
                <img
                  src={leaderPassport}
                  alt={leader.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                getInitials(leader.name)
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{leader.name}</p>
              <p className="text-[11px] font-mono text-slate-400">
                {leader.id}
                {isChairperson ? ' · Mwenyekiti' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenPolicy('privacy')}
            className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 text-[11px] font-medium transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            {tx(lang, 'Sera & Masharti', 'Policies & Terms')}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-white/10 hover:bg-rose-600 text-xs font-semibold text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {tx(lang, 'Toka', 'Sign Out')}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-navy-950/60 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 h-full bg-navy-900 text-white flex flex-col p-4 gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <EmblemLogo logo={state.logo} className="w-9 h-9" />
                <span className="font-display font-bold text-sm">M-KOBA Kiongozi</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Funga menyu"
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {localizedNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-white/12 text-white font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${active ? 'text-gold-400' : 'text-slate-400'}`} />
                      {item.label}
                    </span>
                    {item.id === 'maombi' && pendingCount > 0 && (
                      <span className="font-mono text-[11px] text-gold-400 font-bold">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPolicy('privacy');
                }}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-slate-200 hover:bg-white/10 text-xs font-medium"
              >
                <FileText className="w-3.5 h-3.5" />
                {tx(lang, 'Sera & Masharti', 'Policies & Terms')}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                {tx(lang, 'Toka', 'Sign Out')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col relative">
        <div
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 lg:left-64 flex items-center justify-center z-0 overflow-hidden no-print"
        >
          <LogoWatermark
            logo={state.logo}
            className="w-80 h-80 sm:w-96 sm:h-96 opacity-[0.04]"
          />
        </div>
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Fungua menyu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">{tx(lang, 'Kiongozi', 'Leader')} / </span>
              <span className="font-display font-bold text-navy-900">{currentTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => setActiveTab('taarifa')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-navy-900 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              {tx(lang, 'Tuma Taarifa', 'Post Update')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('malipo')}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tx(lang, 'Rekodi Malipo', 'Record Payment')}</span>
            </button>
          </div>
        </header>

        <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in">
          {/* 1. DASHBOARD */}
          {activeTab === 'dashibodi' && (
            <>
              {cloudBanner}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <p className="text-xs text-slate-500 font-medium">Jumla ya Michango</p>
                  <p className="font-mono tabular-nums text-2xl font-bold text-navy-900 mt-2">
                    {fmtTSh(totalContribAll)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Miezi 8–4 · 2026/2027</p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <p className="text-xs text-slate-500 font-medium">Jumla ya Marejesho</p>
                  <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700 mt-2">
                    {fmtTSh(totalLoansRepaid)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                    Mikopo: {fmtTSh(totalLoansTaken)}
                  </p>
                </div>

                <div className="bg-navy-900 rounded-xl p-5 text-white">
                  <p className="text-xs text-gold-400 font-medium">Salio Lililopo</p>
                  <p className="font-mono tabular-nums text-2xl font-bold mt-2">
                    {fmtTSh(cashOnHand)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-300 mt-1">
                    Madeni: {fmtTSh(totalDebtAll)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('maombi')}
                  className="bg-amber-50 hover:bg-amber-100/80 rounded-xl border border-amber-200 p-5 text-left transition-colors"
                >
                  <p className="text-xs text-amber-800 font-medium">Maombi Yanayosubiri</p>
                  <p className="font-mono tabular-nums text-2xl font-bold text-amber-800 mt-2">
                    {pendingCount}
                  </p>
                  <p className="text-[11px] text-amber-700 mt-1">
                    Yanaonekana kwa viongozi {leaders.length}
                  </p>
                </button>
              </div>

              {overdueEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('taarifa')}
                  className="w-full text-left bg-gold-50 hover:bg-gold-100/80 border border-gold-500/45 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center shrink-0 mt-0.5">
                      <CalendarClock className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-slate-700">
                      <p className="font-bold text-navy-900">
                        Vikumbusho vya Michango: Wanachama {overdueEntries.length} bado
                        hawajakamilisha hadi {MONTH_LABEL[reminderMonth]}
                      </p>
                      <p className="text-slate-600 mt-0.5">
                        Jumla inayotakiwa:{' '}
                        <span className="font-mono tabular-nums font-bold text-navy-900">
                          {fmtTSh(overdueTotalAmount)}
                        </span>
                        . Bofya kuwakumbusha binafsi au kwa tangazo la jumla.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-navy-900 whitespace-nowrap shrink-0">
                    Fungua Vikumbusho
                  </span>
                </button>
              )}

              <ContributionsChart members={state.members} />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h3 className="font-display text-base font-bold text-navy-900">
                      Live Feed ya Hivi Karibuni
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('malipo')}
                      className="text-xs font-semibold text-navy-900 hover:underline"
                    >
                      Ongeza Malipo
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {state.publicFeed.slice(0, 8).map((item) => (
                      <div key={item.id} className="py-2.5 space-y-1.5 text-xs text-slate-700">
                        <div className="flex items-start justify-between gap-2">
                          <span className="leading-relaxed">{item.text}</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFeedId(item.id)}
                            title="Futa ujumbe huu"
                            aria-label="Futa ujumbe huu"
                            className="p-1 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {confirmDeleteFeedId === item.id && (
                          <div className="flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-900">
                            <span>Futa ujumbe huu?</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFeedId(null)}
                                className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 font-semibold"
                              >
                                Ghairi
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteFeedId(null);
                                  void onDeleteFeedEntry(item).catch(() => {
                                    onToast('Imeshindikana kufuta ujumbe. Jaribu tena.', 'error');
                                  });
                                }}
                                className="px-2 py-0.5 rounded bg-rose-700 text-white font-semibold"
                              >
                                Futa
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h3 className="font-display text-base font-bold text-navy-900">
                      Audit Log ya Hivi Karibuni
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('usalama')}
                      className="text-xs font-semibold text-navy-900 hover:underline"
                    >
                      Tazama Yote
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {state.auditLog.slice(0, 6).map((a) => (
                      <div key={a.id} className="py-2.5 text-xs space-y-0.5">
                        <p className="text-slate-800">
                          <strong className="text-navy-900">{a.actor}:</strong> {a.action}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400">{a.time}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* 2. LEADER ANNOUNCEMENTS BROADCAST */}
          {activeTab === 'taarifa' && (
            <div className="space-y-6">
              {cloudBanner}

              <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-navy-900">
                    Andika Taarifa / Tangazo kwa Wanachama Wote
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unapobonyeza tuma, kila mwanachama ({state.members.length}) ataiona taarifa
                    hii kwenye ukurasa wake na kwenye ukurasa mkuu.
                  </p>
                </div>

                <form onSubmit={handleAnnouncementSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kichwa cha Taarifa
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        value={annTitle}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        placeholder="Mf: Kikao cha Mwezi Disemba 2026"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Aina ya Taarifa
                      </label>
                      <select
                        value={annCategory}
                        onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium"
                      >
                        <option value="Taarifa">Taarifa</option>
                        <option value="Kikao">Kikao</option>
                        <option value="Malipo">Malipo</option>
                        <option value="Dharura">Dharura</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ujumbe Kamili
                    </label>
                    <textarea
                      rows={4}
                      required
                      maxLength={2000}
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      placeholder="Andika maelezo yote muhimu kwa wanachama..."
                      className="w-full p-3 rounded-lg border border-slate-300 bg-white text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={annPinned}
                        onChange={(e) => setAnnPinned(e.target.checked)}
                        className="rounded border-slate-300 text-navy-900 focus:ring-navy-900"
                      />
                      Bandika tangazo hili juu kabisa kwa wanachama wote
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={gmailConnecting}
                        onClick={handleQueueAnnouncementEmails}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        {gmailConnecting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Mail className="w-3.5 h-3.5" />
                        )}
                        {gmailConnecting
                          ? 'Inaunganisha...'
                          : `Tuma Email (${membersWithEmail.length})`}
                      </button>
                      <button
                        type="submit"
                        disabled={annSubmitting}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gold-500 hover:bg-gold-400 disabled:opacity-60 text-navy-950 text-xs font-bold transition-colors whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {annSubmitting ? 'Inatuma...' : 'Tuma kwa Wanachama Wote'}
                      </button>
                    </div>
                  </div>
                </form>
              </section>

              {/* Automatic Overdue Monthly Contribution Reminders */}
              <section className="bg-white rounded-2xl border border-gold-500/40 overflow-hidden">
                <div className="p-5 bg-gold-50/75 border-b border-gold-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center shrink-0 mt-0.5">
                      <CalendarClock className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-display text-base font-bold text-navy-900">
                        Vikumbusho vya Michango ya Mwezi
                      </h2>
                      <p className="text-xs text-slate-600">
                        Wanachama hawa wanaona kikumbusho binafsi moja kwa moja kwenye akaunti
                        zao. Tangazo la jumla halifichui jina wala kiasi cha deni la mtu.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={reminderMonth}
                      onChange={(e) => setReminderMonth(e.target.value as MonthKey)}
                      aria-label="Hadi mwezi"
                      className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-navy-900"
                    >
                      {MONTHS.map((k) => (
                        <option key={k} value={k}>
                          Hadi {MONTH_LABEL[k]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={overdueWithEmail.length === 0 || gmailConnecting}
                      onClick={handleQueueBulkOverdueEmails}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-navy-900 text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      {gmailConnecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Mail className="w-3.5 h-3.5" />
                      )}
                      {gmailConnecting
                        ? 'Inaunganisha...'
                        : `Tuma Email (${overdueWithEmail.length})`}
                    </button>
                    <button
                      type="button"
                      disabled={sendingGroupReminder || overdueEntries.length === 0}
                      onClick={() => void handleSendGroupReminder()}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      {sendingGroupReminder ? 'Inatuma...' : 'Tuma Kikumbusho (Taarifa)'}
                    </button>
                  </div>
                </div>

                {overdueEntries.length > 0 ? (
                  <>
                    <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600">
                        Wanachama ambao hawajakamilisha:{' '}
                        <strong className="font-mono text-navy-900">
                          {overdueEntries.length} / {state.members.length}
                        </strong>
                      </span>
                      <span className="text-slate-600">
                        Jumla inayotakiwa:{' '}
                        <strong className="font-mono tabular-nums text-navy-900">
                          {fmtTSh(overdueTotalAmount)}
                        </strong>
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                      {overdueEntries.map(({ member: m, summary }) => {
                        const subject = `Kikumbusho cha Mchango - M-KOBA Nyambono (hadi ${MONTH_LABEL[reminderMonth]})`;
                        return (
                          <div
                            key={m.id}
                            className="px-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-semibold text-navy-900">
                                <span className="font-mono text-[11px] text-slate-500 mr-1.5">
                                  {m.id}
                                </span>
                                {m.name}
                              </p>
                              <p className="text-[11px] text-slate-600 leading-relaxed">
                                Miezi:{' '}
                                {summary.unpaidMonths
                                  .map((u) => `${u.label} (${fmtTSh(u.owed)})`)
                                  .join(' · ')}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 pt-0.5">
                                {m.phone && (
                                  <span className="inline-flex items-center gap-1 font-mono">
                                    <Phone className="w-3 h-3" />
                                    {m.phone}
                                  </span>
                                )}
                                {m.email && (
                                  <span className="inline-flex items-center gap-1">
                                    <Mail className="w-3 h-3" />
                                    {m.email}
                                  </span>
                                )}
                                {!m.phone && !m.email && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingMember(m)}
                                    className="text-navy-900 underline underline-offset-2 font-medium"
                                  >
                                    + Weka simu / email
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <span className="font-mono tabular-nums font-bold text-rose-700 whitespace-nowrap mr-1">
                                {fmtTSh(summary.totalOwed)}
                              </span>
                              {m.phone ? (
                                <a
                                  href={buildSmsLink(m.phone, summary.reminderMessage)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-navy-900 hover:text-white text-navy-900 text-[11px] font-semibold transition-colors whitespace-nowrap"
                                >
                                  <Phone className="w-3 h-3" />
                                  SMS
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setEditingMember(m)}
                                  title="Ongeza namba ya simu kwanza"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-400 text-[11px] font-semibold whitespace-nowrap"
                                >
                                  <Phone className="w-3 h-3" />
                                  SMS
                                </button>
                              )}
                              {m.email ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void openEmailConfirmation({
                                      heading: `Tuma Kikumbusho kwa ${m.name}`,
                                      description:
                                        'Barua pepe hii itatumwa moja kwa moja kupitia Gmail pamoja na link ya kufungua mfumo.',
                                      jobs: [
                                        {
                                          to: m.email!,
                                          recipientName: `${m.name} (${m.id})`,
                                          subject,
                                          body: summary.reminderMessage,
                                        },
                                      ],
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                                >
                                  <Mail className="w-3 h-3" />
                                  Email
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setEditingMember(m)}
                                  title="Ongeza barua pepe kwanza"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-400 text-[11px] font-semibold whitespace-nowrap"
                                >
                                  <Mail className="w-3 h-3" />
                                  Email
                                </button>
                              )}
                              <a
                                href={buildWhatsAppLink(summary.reminderMessage)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                              >
                                <Share2 className="w-3 h-3" />
                                WhatsApp
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="py-8 px-5 text-center text-xs text-emerald-700 font-medium">
                    Hongera! Wanachama wote wamekamilisha michango yao hadi{' '}
                    {MONTH_LABEL[reminderMonth]}.
                  </p>
                )}
              </section>

              <AnnouncementsBoard
                announcements={state.announcements}
                canManage
                onEdit={onUpdateAnnouncement}
                onTogglePin={onToggleAnnouncementPin}
                onDelete={onDeleteAnnouncement}
              />
            </div>
          )}

          {/* 3. ALL MEMBERS LEDGER */}
          {activeTab === 'wanachama' && (
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-navy-900">
                    Wanachama Wote ({state.members.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mzunguko wa 2026/2027 · Malimbikizo yanahesabiwa hadi Mwezi 12
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:flex-none">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tafuta ID au jina..."
                      className="h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs w-full sm:w-52 focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                    />
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as 'id' | 'name' | 'contrib' | 'debt')
                    }
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                  >
                    <option value="id">Panga: ID</option>
                    <option value="name">Panga: Jina (A–Z)</option>
                    <option value="contrib">Panga: Michango (Juu)</option>
                    <option value="debt">Panga: Deni (Juu)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowAddMemberModal(true)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Ongeza Mwanachama
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-3 px-4 font-semibold">ID</th>
                      <th className="py-3 px-4 font-semibold">Jina</th>
                      <th className="py-3 px-4 font-semibold text-right">Michango</th>
                      <th className="py-3 px-4 font-semibold text-right">Mkopo</th>
                      <th className="py-3 px-4 font-semibold text-right">Rejeshwa</th>
                      <th className="py-3 px-4 font-semibold text-right">Malimb.</th>
                      <th className="py-3 px-4 font-semibold text-right">Faini</th>
                      <th className="py-3 px-4 font-bold text-right bg-rose-50/70 text-rose-700">
                        Deni Lote
                      </th>
                      <th className="py-3 px-4 font-semibold text-center">Vitendo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMembers.map((m) => {
                      const st = calcMemberStats(m);
                      const memberPhoto = sanitizeImageSrc(m.passport);
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                            {m.id}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-navy-900 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className="w-7 h-9 rounded-sm overflow-hidden border border-slate-200 bg-navy-900 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                                {memberPhoto ? (
                                  <img
                                    src={memberPhoto}
                                    alt={m.name}
                                    className="w-full h-full object-cover object-top"
                                  />
                                ) : (
                                  getInitials(m.name)
                                )}
                              </div>
                              <div className="min-w-0">
                                <span>
                                  {m.name}
                                  {m.isLeader && (
                                    <span className="ml-2 text-[10px] font-medium text-gold-700">
                                      · Kiongozi
                                    </span>
                                  )}
                                </span>
                                {(m.phone || m.email) && (
                                  <div className="flex flex-wrap items-center gap-x-2 text-[10px] font-normal text-slate-500 mt-0.5">
                                    {m.phone && <span className="font-mono">{m.phone}</span>}
                                    {m.email && <span>{m.email}</span>}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-right font-semibold text-emerald-700">
                            {fmtNum(st.totalContrib)}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                            {fmtNum(m.chukuliwa)}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-right text-emerald-700">
                            {fmtNum(m.rejeshwa)}
                          </td>
                          <td
                            className={`py-2.5 px-4 font-mono tabular-nums text-right ${
                              st.arrears > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'
                            }`}
                          >
                            {fmtNum(st.arrears)}
                          </td>
                          <td
                            className={`py-2.5 px-4 font-mono tabular-nums text-right ${
                              st.fines > 0 ? 'text-slate-900 font-semibold' : 'text-slate-400'
                            }`}
                          >
                            {fmtNum(st.fines)}
                          </td>
                          <td
                            className={`py-2.5 px-4 font-mono tabular-nums text-right font-bold bg-rose-50/50 whitespace-nowrap ${
                              st.totalDebt > 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {fmtTSh(st.totalDebt)}
                          </td>
                          <td className="py-2.5 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMember(m)}
                                title={`Hariri taarifa za ${m.name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gold-50 hover:bg-gold-500 hover:text-navy-950 text-gold-700 border border-gold-500/30 text-[11px] font-semibold transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                                Hariri
                              </button>
                              <button
                                type="button"
                                onClick={() => openMemberReceipt(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-navy-900 hover:text-white text-navy-900 text-[11px] font-semibold transition-colors"
                              >
                                <Receipt className="w-3 h-3" />
                                Risiti
                              </button>
                              {confirmRemoveMemberId === m.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveMemberId(null)}
                                    className="px-2 py-1 rounded-md bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold"
                                  >
                                    Ghairi
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmRemoveMemberId(null);
                                      onRemoveMember(m.id);
                                    }}
                                    className="px-2 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold"
                                  >
                                    Ndiyo, Ondoa
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={
                                    m.id === leader.id ||
                                    (m.isLeader && leaders.length <= 1) ||
                                    state.members.length <= 1
                                  }
                                  onClick={() => setConfirmRemoveMemberId(m.id)}
                                  title={
                                    m.id === leader.id
                                      ? 'Huwezi kujiondoa ukiwa umeingia'
                                      : `Ondoa ${m.name}`
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Ondoa
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredMembers.length === 0 && (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-400">
                          Hakuna mwanachama aliyepatikana kwa utafutaji huo.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 4. RECORD PAYMENT */}
          {activeTab === 'malipo' && (
            <div className="space-y-6">
              {/* Safe Offline SMS Auto-Fill & Duplicate Blocker */}
              <section className="bg-white rounded-xl border border-gold-500/45 p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center shrink-0 mt-0.5">
                      <ClipboardPaste className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold text-navy-900">
                        Bandika Ujumbe wa Muamala (M-Pesa / M-Koba)
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Kopi SMS rasmi iliyoingia kwenye simu ya kikundi na uibandike hapa. Mfumo
                        haugusi mtandao wa Vodacom; unajaza fomu moja kwa moja na{' '}
                        <strong className="text-navy-900">
                          hukataa muamala au meseji iliyokwisha ingizwa
                        </strong>
                        .
                      </p>
                    </div>
                  </div>
                  {smsText && (
                    <button
                      type="button"
                      onClick={handleClearSms}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shrink-0"
                    >
                      Futa Ujumbe
                    </button>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={smsText}
                  onChange={(e) => handleParseSmsText(e.target.value, false)}
                  placeholder="Mfano: SHUKRANI JOHN SHEMU(255634723512) amechangia Sh.3,000.00 kwenye kikundi cha NYASECO 2016 tarehe 21/12/2026 at 21:23"
                  className="w-full p-3 rounded-lg border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                    Ulinzi dhidi ya kurudia miamala: {protectedTxCount} miamala inalindwa kwa
                    Ref/Simu/Tarehe/SMS
                  </span>
                  <button
                    type="button"
                    disabled={!smsText.trim()}
                    onClick={() => handleParseSmsText(smsText, true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    Chambua Tena
                  </button>
                </div>

                {activeDuplicate && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-900"
                  >
                    <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">
                        MUAMALA HUU UMEKATALIWA — TAYARI UMESHAJAZWA!
                      </p>
                      <p className="text-rose-800 leading-relaxed">
                        {activeDuplicate.reason === 'sms'
                          ? 'Meseji hii ya muamala tayari ilishatumika na kuhifadhiwa kwenye mfumo:'
                          : activeDuplicate.reason === 'event'
                            ? 'Muamala huu (simu/kiasi/tarehe & muda uleule) tayari ulishaingizwa kwenye mfumo:'
                            : `Msimbo wa muamala (${activeDuplicate.matchedTx.ref}) tayari ulishatumika kwenye mfumo:`}{' '}
                        <strong>
                          {activeDuplicate.matchedTx.memberName} (
                          {activeDuplicate.matchedTx.memberId})
                        </strong>{' '}
                        ·{' '}
                        <span className="font-mono font-semibold">
                          {fmtTSh(activeDuplicate.matchedTx.amount)}
                        </span>{' '}
                        · {activeDuplicate.matchedTx.label} · {activeDuplicate.matchedTx.dateText}
                      </p>
                    </div>
                  </div>
                )}

                {!activeDuplicate && parsedSms && (
                  <div
                    className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs ${
                      parsedSms.confidence === 'high'
                        ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                        : 'border-gold-500/40 bg-gold-50 text-navy-900'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        parsedSms.confidence === 'high' ? 'text-emerald-700' : 'text-gold-700'
                      }`}
                    />
                    <div className="space-y-1">
                      <p className="font-semibold">
                        {parsedSms.confidence === 'high'
                          ? 'Taarifa zimechambuliwa na kujazwa kiotomatiki hapa chini (Muamala Mpya)'
                          : 'Sehemu ya taarifa imesomwa — tafadhali hakiki fomu hapa chini kabla ya kutuma'}
                      </p>
                      <p className="text-[11px] leading-relaxed">
                        {parsedSms.senderName && (
                          <>
                            Jina (SMS): <strong>{parsedSms.senderName}</strong> ·{' '}
                          </>
                        )}
                        {parsedSms.senderPhone && (
                          <>
                            Simu: <strong className="font-mono">{parsedSms.senderPhone}</strong> ·{' '}
                          </>
                        )}
                        Kiasi:{' '}
                        <strong className="font-mono">
                          {parsedSms.amount ? fmtTSh(parsedSms.amount) : 'Haijapatikana'}
                        </strong>
                        {parsedSms.groupName && (
                          <>
                            {' '}
                            · Kikundi: <strong>{parsedSms.groupName}</strong>
                          </>
                        )}
                        {parsedSms.dateText && <> · Tarehe: {parsedSms.dateText}</>}
                        {parsedSms.detectedMonth && (
                          <>
                            {' '}
                            · Mwezi: <strong>{MONTH_LABEL[parsedSms.detectedMonth]}</strong>
                          </>
                        )}
                        {parsedSms.ref && (
                          <>
                            {' '}
                            · Ref: <strong className="font-mono">{parsedSms.ref}</strong>
                          </>
                        )}
                      </p>
                      {!parsedSms.matchedMemberId && parsedSms.senderName && (
                        <p className="text-[11px] font-semibold text-amber-800">
                          Chagua mwanachama anayelingana na &ldquo;{parsedSms.senderName}&rdquo;
                          kwenye kisanduku cha Mwanachama hapa chini (namba ya simu itahifadhiwa
                          kwenye wasifu wake kwa utambuzi wa kiotomatiki wakati mwingine).
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </section>

              <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-navy-900">
                    Rekodi Malipo Mapya
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hakiki taarifa zilizojiweka kiotomatiki kutoka kwenye SMS, kisha bonyeza{' '}
                    <strong>Tuma na Hifadhi</strong>. Mwanachama ataongezewa mwezi husika na
                    kupokea risiti ya kupakua.
                  </p>
                </div>

                <form
                  onSubmit={handlePaymentSubmit}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mwanachama
                    </label>
                    <select
                      required
                      value={payMemberId}
                      onChange={(e) => setPayMemberId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      {state.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} — {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Namba ya Simu (SMS)
                    </label>
                    <input
                      type="text"
                      value={payPhone}
                      onChange={(e) => setPayPhone(e.target.value)}
                      placeholder="Mf: 255634723512"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Aina ya Malipo
                    </label>
                    <select
                      value={payType}
                      onChange={(e) => setPayType(e.target.value as PaymentType)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      <option value="mchango">Mchango wa Mwezi</option>
                      <option value="rejesho">Rejesho la Mkopo</option>
                      <option value="mkopo">Mkopo Mpya</option>
                      <option value="faini">Ada / Faini</option>
                    </select>
                  </div>

                  {payType === 'mchango' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mwezi Husika
                      </label>
                      <select
                        value={payMonth}
                        onChange={(e) => setPayMonth(e.target.value as MonthKey)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                      >
                        {MONTHS.map((k) => (
                          <option key={k} value={k}>
                            {MONTH_LABEL[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kiasi (TSh)
                    </label>
                    <input
                      type="number"
                      min="100"
                      step="100"
                      required
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="Mf: 3000"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono font-bold tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kikundi / Akaunti
                    </label>
                    <input
                      type="text"
                      value={payGroup}
                      onChange={(e) => setPayGroup(e.target.value)}
                      placeholder="Mf: NYASECO 2016"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tarehe &amp; Muda wa Muamala
                    </label>
                    <input
                      type="text"
                      value={payDateTime}
                      onChange={(e) => setPayDateTime(e.target.value)}
                      placeholder="Mf: 21/12/2026 21:23"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Njia ya Malipo
                    </label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      <option value="M-Pesa">M-Pesa</option>
                      <option value="Airtel Money">Airtel Money</option>
                      <option value="Yas/Mixx">Yas/Mixx</option>
                      <option value="Benki">Benki</option>
                      <option value="Fedha Taslimu">Fedha Taslimu</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Msimbo wa Muamala (Ref - Hiari)
                    </label>
                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="Mf: SJ823K9L (au acha wazi)"
                      className={`w-full h-10 px-3 rounded-lg border bg-white text-sm font-mono ${
                        activeDuplicate
                          ? 'border-rose-400 text-rose-800 focus:ring-rose-200'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Maelezo (Hiari)
                    </label>
                    <input
                      type="text"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="Maelezo mafupi..."
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={Boolean(activeDuplicate)}
                    className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-rose-700 disabled:opacity-75 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {activeDuplicate ? 'Imekataliwa (Tayari Upo)' : 'Tuma na Hifadhi'}
                  </button>
                </form>
              </section>

              <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-navy-900">
                    Miamala Iliyorekodiwa ({state.transactions.length})
                  </h3>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Kuzuia kurudia Ref/Simu/Tarehe/SMS kumewezeshwa
                  </span>
                </div>
                {state.transactions.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2.5 px-4 font-semibold">Tarehe</th>
                          <th className="py-2.5 px-4 font-semibold">Mwanachama</th>
                          <th className="py-2.5 px-4 font-semibold">Malipo</th>
                          <th className="py-2.5 px-4 font-semibold">Njia / Ref / Kikundi</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Kiasi</th>
                          <th className="py-2.5 px-4 font-semibold text-center">Vitendo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {state.transactions.map((tx) => {
                          const m = state.members.find((x) => x.id === tx.memberId);
                          return (
                            <tr key={tx.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                                {tx.txDateTime || tx.dateText}
                              </td>
                              <td className="py-2.5 px-4 font-semibold text-navy-900 whitespace-nowrap">
                                <div>
                                  {tx.memberId} · {tx.memberName}
                                </div>
                                {tx.senderPhone && (
                                  <div className="font-mono font-normal text-[10px] text-slate-500">
                                    {tx.senderPhone}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-slate-700">{tx.label}</td>
                              <td className="py-2.5 px-4 text-slate-500 font-mono text-[11px]">
                                <div>
                                  {tx.method}
                                  {tx.ref && tx.ref !== '—' ? ` · ${tx.ref}` : ''}
                                </div>
                                {tx.groupName && (
                                  <div className="font-sans text-[10px] text-slate-400">
                                    {tx.groupName}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums font-bold text-right text-emerald-700 whitespace-nowrap">
                                {fmtTSh(tx.amount)}
                              </td>
                              <td className="py-2.5 px-4 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingTx(tx)}
                                    title="Hariri muamala huu"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gold-50 hover:bg-gold-500 hover:text-navy-950 text-gold-700 border border-gold-500/30 text-[11px] font-semibold transition-colors"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Hariri
                                  </button>
                                  {m && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const st = calcMemberStats(m);
                                        onOpenDoc({
                                          title: 'Risiti Rasmi ya Muamala',
                                          kind: 'tx-receipt',
                                          tx,
                                          member: m,
                                          waText: `RISITI YA M-KOBA NYAMBONO (2026/2027)\nMwanachama: ${m.name} (${m.id})\nMalipo: ${tx.label}\nKiasi: ${fmtTSh(tx.amount)}\nNjia: ${tx.method} | Ref: ${tx.ref}\nTarehe: ${tx.dateText}\nBaki ya Deni Lote: ${fmtTSh(st.totalDebt)}`,
                                        });
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-navy-900 hover:text-white text-navy-900 text-[11px] font-semibold transition-colors"
                                    >
                                      Risiti
                                    </button>
                                  )}
                                  {confirmDeleteTxId === tx.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteTxId(null)}
                                        className="px-2 py-1 rounded-md bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold"
                                      >
                                        Ghairi
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setConfirmDeleteTxId(null);
                                          onDeleteTransaction(tx.id);
                                        }}
                                        className="px-2 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold"
                                      >
                                        Ndiyo, Futa
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTxId(tx.id)}
                                      title="Futa muamala huu"
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-rose-600 hover:bg-rose-50 text-[11px] font-semibold transition-colors"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Futa
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="py-10 text-center text-xs text-slate-400">
                    Hakuna miamala mipya iliyorekodiwa kwenye kikao hiki bado.
                  </p>
                )}
              </section>
            </div>
          )}

          {/* 5. REQUESTS QUEUE */}
          {activeTab === 'maombi' && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="font-display text-lg font-bold text-navy-900">
                    Maombi ya Wanachama (Viongozi Wote {leaders.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {pendingCount} yanasubiri kushughulikiwa · Jumla {state.requests.length}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {state.requests.length > 0 ? (
                  state.requests.map((req) => (
                    <RequestRow
                      key={req.id}
                      request={req}
                      member={state.members.find((m) => m.id === req.memberId)}
                      onSave={onUpdateRequest}
                      onSendEmail={(batch) => void openEmailConfirmation(batch)}
                    />
                  ))
                ) : (
                  <p className="py-12 text-center text-xs text-slate-400">
                    Hakuna maombi ya masahihisho kutoka kwa wanachama kwa sasa.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* 6. GOVERNANCE: MINUTES, CALENDAR, CONSTITUTION */}
          {activeTab === 'utawala' && (
            <div className="space-y-6">
              {cloudBanner}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                {/* Minutes */}
                <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-navy-900" />
                    <h2 className="font-display text-base font-bold text-navy-900">
                      Muhtasari wa Vikao
                    </h2>
                  </div>
                  <form onSubmit={handleMinuteSubmit} className="space-y-3">
                    <input
                      type="text"
                      required
                      value={minuteTitle}
                      onChange={(e) => setMinuteTitle(e.target.value)}
                      placeholder="Kichwa cha kikao"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <input
                      type="date"
                      required
                      value={minuteDate}
                      onChange={(e) => setMinuteDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                    />
                    <textarea
                      rows={3}
                      required
                      value={minuteBody}
                      onChange={(e) => setMinuteBody(e.target.value)}
                      placeholder="Andika muhtasari..."
                      className="w-full p-3 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="submit"
                      className="w-full h-9 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold transition-colors"
                    >
                      Chapisha Muhtasari
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto pt-1">
                    {state.minutes.map((min) => (
                      <div key={min.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-navy-900 truncate">{min.title}</p>
                          <p className="text-[11px] font-mono text-slate-500">{min.date}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteMinute(min.id, min.cloudId)}
                          aria-label={`Futa ${min.title}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Calendar */}
                <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-navy-900" />
                    <h2 className="font-display text-base font-bold text-navy-900">
                      Kalenda ya Vikao
                    </h2>
                  </div>
                  <form onSubmit={handleCalendarSubmit} className="space-y-3">
                    <input
                      type="text"
                      required
                      value={calTitle}
                      onChange={(e) => setCalTitle(e.target.value)}
                      placeholder="Tukio / Kikao"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <input
                      type="date"
                      required
                      value={calDate}
                      onChange={(e) => setCalDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={calNote}
                      onChange={(e) => setCalNote(e.target.value)}
                      placeholder="Mahali / Maelezo mafupi"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="submit"
                      className="w-full h-9 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                    >
                      Ongeza Kwenye Kalenda
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto pt-1">
                    {state.calendar.map((c) => (
                      <div key={c.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-navy-900 truncate">{c.title}</p>
                          <p className="text-[11px] font-mono text-slate-500">{c.date}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteCalendar(c.id, c.cloudId)}
                          aria-label={`Futa ${c.title}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Constitution */}
                <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-navy-900" />
                    <h2 className="font-display text-base font-bold text-navy-900">
                      Katiba &amp; Kanuni
                    </h2>
                  </div>
                  <form onSubmit={handleConstitutionSubmit} className="space-y-3">
                    <textarea
                      rows={10}
                      value={constitutionDraft}
                      onChange={(e) => setConstitutionDraft(e.target.value)}
                      className="w-full p-3 rounded-lg border border-slate-300 bg-white text-xs leading-relaxed"
                    />
                    <button
                      type="submit"
                      className="w-full h-9 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                    >
                      Hifadhi Katiba
                    </button>
                  </form>
                </section>
              </div>
            </div>
          )}

          {/* 7. REPORTS & BACKUP */}
          {activeTab === 'ripoti' && (() => {
            const monthContributors =
              reportMonth === 'all'
                ? []
                : state.members.filter((m) => Number(m.months[reportMonth] || 0) > 0);
            const monthUnpaidCount =
              reportMonth === 'all'
                ? 0
                : state.members.length - monthContributors.length;
            const monthTotalAmount =
              reportMonth === 'all'
                ? state.members.reduce((s, m) => s + calcMemberStats(m).totalContrib, 0)
                : monthContributors.reduce(
                    (s, m) => s + Number(m.months[reportMonth] || 0),
                    0
                  );
            const waContributorsLink = buildWhatsAppLink(
              buildMonthlyContributorsWhatsAppText(state.members, reportMonth)
            );

            return (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-navy-900">
                        Pakua Excel ya Waliochanga Mwisho wa Mwezi
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Chagua mwezi kupata faili rasmi la Excel (.xlsx) lenye orodha ya
                        waliochanga, ambao hawajachanga, na jumla ya michango tayari kwa
                        kusambaza.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Chagua Mwezi / Kipindi
                        </label>
                        <select
                          value={reportMonth}
                          onChange={(e) => setReportMonth(e.target.value as 'all' | MonthKey)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium"
                        >
                          {MONTHS.map((k) => (
                            <option key={k} value={k}>
                              {MONTH_LABEL[k]}
                            </option>
                          ))}
                          <option value="all">Ripoti Kamili (Miezi Yote)</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                        <div>
                          <p className="text-[11px] text-slate-500">Jumla</p>
                          <p className="font-mono tabular-nums font-bold text-emerald-700">
                            {fmtTSh(monthTotalAmount)}
                          </p>
                        </div>
                        {reportMonth !== 'all' && (
                          <>
                            <div>
                              <p className="text-[11px] text-slate-500">Wamechanga</p>
                              <p className="font-mono tabular-nums font-bold text-navy-900">
                                {monthContributors.length} / {state.members.length}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500">Hawajachanga</p>
                              <p className="font-mono tabular-nums font-bold text-rose-700">
                                {monthUnpaidCount}
                              </p>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleDownloadExcel()}
                          disabled={excelDownloading}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          {excelDownloading ? 'Inaandaa Excel...' : 'Pakua Excel (.xlsx)'}
                        </button>
                        <a
                          href={waContributorsLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold transition-colors"
                        >
                          <Share2 className="w-4 h-4" />
                          Sambaza WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={handlePrintReport}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                        >
                          <Printer className="w-4 h-4" />
                          Print / PDF
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadCsv}
                          className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          CSV
                        </button>
                      </div>
                    </div>
                  </section>

                  <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                    <div>
                      <h2 className="font-display text-lg font-bold text-navy-900">
                        Backup na Urejeshaji (JSON)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Hifadhi nakala kamili ya data ya kikundi kutoka kwenye kifaa hiki au
                        pakia nakala ya awali.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleExportJson}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
                      >
                        <Upload className="w-4 h-4" />
                        Import JSON
                      </button>
                    </div>
                  </section>
                </div>

                {reportMonth !== 'all' && (
                  <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-navy-900">
                          Orodha ya Waliochanga — {MONTH_LABEL[reportMonth]} (
                          {monthContributors.length})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Hawa ndio wanaoingia moja kwa moja kwenye ukurasa wa kwanza wa Excel.
                        </p>
                      </div>
                    </div>
                    {monthContributors.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <th className="py-2.5 px-4 font-semibold">Na.</th>
                              <th className="py-2.5 px-4 font-semibold">Member ID</th>
                              <th className="py-2.5 px-4 font-semibold">Jina la Mwanachama</th>
                              <th className="py-2.5 px-4 font-semibold text-right">
                                Kiasi (TSh)
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {monthContributors.map((m, idx) => (
                              <tr key={m.id} className="hover:bg-slate-50">
                                <td className="py-2 px-4 text-slate-500">{idx + 1}</td>
                                <td className="py-2 px-4 font-mono text-[11px] font-semibold text-slate-500">
                                  {m.id}
                                </td>
                                <td className="py-2 px-4 font-semibold text-navy-900">
                                  {m.name}
                                </td>
                                <td className="py-2 px-4 font-mono tabular-nums font-bold text-right text-emerald-700">
                                  {fmtTSh(Number(m.months[reportMonth] || 0))}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="py-8 px-5 text-center text-xs text-slate-400">
                        Hakuna mwanachama aliyerekodiwa kuchanga kwa {MONTH_LABEL[reportMonth]}{' '}
                        bado.
                      </p>
                    )}
                  </section>
                )}
              </div>
            );
          })()}

          {/* 8. SECURITY & AUDIT LOG */}
          {activeTab === 'usalama' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-navy-900" />
                    <h2 className="font-display text-base font-bold text-navy-900">
                      Badili PIN Yangu (Kiongozi)
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    Tumia alama ya jicho kukagua PIN unayoandika.
                  </p>
                  <form autoComplete="on" onSubmit={handleLeaderPinSubmit} className="space-y-3">
                    <input
                      type="text"
                      name="username"
                      autoComplete="username"
                      readOnly
                      value={`KIONGOZI-${leader.id}`}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="sr-only"
                    />
                    <PasswordInput
                      name="current-password"
                      autoComplete="current-password"
                      inputMode="numeric"
                      required
                      maxLength={8}
                      value={lOldPin}
                      onChange={(e) => setLOldPin(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="PIN ya Sasa"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono tracking-widest"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <PasswordInput
                        name="new-password"
                        autoComplete="new-password"
                        inputMode="numeric"
                        required
                        minLength={4}
                        maxLength={8}
                        value={lNewPin}
                        onChange={(e) => setLNewPin(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="PIN Mpya (4–8)"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono tracking-widest"
                      />
                      <PasswordInput
                        name="confirm-new-password"
                        autoComplete="new-password"
                        inputMode="numeric"
                        required
                        minLength={4}
                        maxLength={8}
                        value={lConfirmPin}
                        onChange={(e) => setLConfirmPin(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="Thibitisha PIN"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono tracking-widest"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full h-10 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                    >
                      Hifadhi PIN Yangu Mpya
                    </button>
                  </form>
                </section>

                {isChairperson && (
                  <section className="bg-gold-50 rounded-xl border border-gold-500/40 p-5 space-y-4">
                    <div className="flex items-center gap-2">
                      <RotateCcw className="w-4 h-4 text-navy-900" />
                      <h2 className="font-display text-base font-bold text-navy-900">
                        Reset PIN Iliyosahaulika (Mwenyekiti)
                      </h2>
                    </div>
                    <p className="text-xs text-slate-700">
                      Mamlaka ya Mwenyekiti (Rajabu Piusi): rudisha PIN ya mwanachama (1234) au
                      kiongozi (2026).
                    </p>
                    <form onSubmit={handleResetPinSubmit} className="flex flex-col sm:flex-row gap-2">
                      <select
                        required
                        value={resetTargetId}
                        onChange={(e) => setResetTargetId(e.target.value)}
                        className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                      >
                        {state.members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.id} — {m.name}
                            {m.isLeader ? ' [Kiongozi]' : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="h-10 px-5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        Reset PIN
                      </button>
                    </form>
                  </section>
                )}
              </div>

              {/* Leader Election & Term Management */}
              <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-navy-900" />
                      <h2 className="font-display text-base font-bold text-navy-900">
                        Usimamizi wa Viongozi (Uchaguzi &amp; Muda)
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Teua viongozi wapya waliochaguliwa au ondoa kiongozi muda wake ukifika.
                      Rekodi za kifedha za mwanachama zinaendelea kuhifadhiwa.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-navy-900">
                    Viongozi hai: {leaders.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-700">Viongozi wa Sasa</h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {leaders.map((l) => {
                        const isSelf = l.id === leader.id;
                        const cannotDemote = isSelf || leaders.length <= 1;
                        return (
                          <div
                            key={l.id}
                            className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-navy-900 truncate">
                                {l.name}{' '}
                                {isSelf && (
                                  <span className="text-[11px] font-normal text-gold-700">
                                    (Wewe)
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500">{l.id}</p>
                            </div>

                            {confirmDemoteLeaderId === l.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDemoteLeaderId(null)}
                                  className="px-2.5 py-1 rounded-md bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold"
                                >
                                  Ghairi
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDemoteLeaderId(null);
                                    onDemoteLeader(l.id);
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold"
                                >
                                  Thibitisha
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={cannotDemote}
                                onClick={() => setConfirmDemoteLeaderId(l.id)}
                                title={
                                  isSelf
                                    ? 'Huwezi kujiondoa uongozi wewe mwenyewe'
                                    : 'Ondoa uongozi muda wake ukifika'
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold transition-colors whitespace-nowrap"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                Ondoa Uongozi
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <form
                    onSubmit={handlePromoteLeaderSubmit}
                    className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4"
                  >
                    <h3 className="text-xs font-bold text-navy-900">Teua Kiongozi Mpya</h3>
                    {nonLeaders.length > 0 ? (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Chagua Mwanachama Aliyechaguliwa
                          </label>
                          <select
                            required
                            value={promoteTargetId || nonLeaders[0].id}
                            onChange={(e) => setPromoteTargetId(e.target.value)}
                            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                          >
                            {nonLeaders.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.id} — {m.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            PIN ya Kiongozi Mpya (tarakimu 4–8)
                          </label>
                          <PasswordInput
                            inputMode="numeric"
                            required
                            minLength={4}
                            maxLength={8}
                            value={promoteLeaderPin}
                            onChange={(e) =>
                              setPromoteLeaderPin(e.target.value.replace(/[^0-9]/g, ''))
                            }
                            className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono tracking-widest"
                          />
                        </div>
                        <button
                          type="submit"
                          className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Teua Kuwa Kiongozi
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Wanachama wote tayari ni viongozi.
                      </p>
                    )}
                  </form>
                </div>
              </section>

              <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
                <h2 className="font-display text-base font-bold text-navy-900 pb-3 border-b border-slate-100">
                  Audit Log (Historia ya Vitendo vya Viongozi)
                </h2>
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                  {state.auditLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <span className="text-slate-800">
                        <strong className="text-navy-900">{entry.actor}:</strong> {entry.action}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        {entry.time}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
