import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  Camera,
  FileText,
  Home,
  KeyRound,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Phone,
  Printer,
  Receipt,
  X,
} from 'lucide-react';
import {
  calcMemberStats,
  fmtNum,
  fmtTSh,
  getInitials,
  getMonthTarget,
  getOverdueSummary,
  MONTH_SHORT,
  MONTHS,
} from '../data/store';
import type {
  AppState,
  Member,
  MemberRequest,
  PrintableDocument,
  RequestStatus,
  TransactionRecord,
} from '../types';
import {
  isValidEmailFormat,
  isValidPhoneFormat,
  offerSaveCredentialToBrowser,
  sanitizeEmail,
  sanitizeImageSrc,
  sanitizePhone,
} from '../lib/security';
import { AnnouncementsBoard } from './AnnouncementsBoard';
import { EmblemLogo, LogoWatermark } from './EmblemLogo';
import { LanguageToggle } from './LanguageToggle';
import { MAX_RAW_PASSPORT_BYTES, PassportPhotoModal } from './PassportPhotoModal';
import { PasswordInput } from './PasswordInput';
import type { PolicyTab } from './PoliciesModal';
import { tx, useLanguage } from '../lib/i18n';

type MemberTab = 'muhtasari' | 'taarifa' | 'michango' | 'maombi' | 'vikao' | 'usalama';

interface MemberPortalProps {
  member: Member;
  state: AppState;
  unreadCount: number;
  onMarkAnnouncementsRead: () => void;
  onLogout: () => void;
  onOpenDoc: (doc: PrintableDocument) => void;
  onOpenPolicy: (tab: PolicyTab) => void;
  onUpdatePassport: (memberId: string, dataUrl: string) => void;
  onUpdateContact: (memberId: string, phone: string, email: string) => void;
  onChangePin: (memberId: string, oldPin: string, newPin: string) => boolean;
  onSubmitRequest: (
    req: Omit<MemberRequest, 'id' | 'date' | 'status' | 'reply' | 'handledBy'>
  ) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const NAV_ITEMS: { id: MemberTab; label: string; icon: typeof Home }[] = [
  { id: 'muhtasari', label: 'Muhtasari', icon: Home },
  { id: 'taarifa', label: 'Taarifa & Matangazo', icon: Bell },
  { id: 'michango', label: 'Michango', icon: Calendar },
  { id: 'maombi', label: 'Maombi', icon: MessageSquare },
  { id: 'vikao', label: 'Vikao & Katiba', icon: BookOpen },
  { id: 'usalama', label: 'Usalama & Picha', icon: KeyRound },
];

function getRequestStatusColor(status: RequestStatus): string {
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

export function MemberPortal({
  member,
  state,
  unreadCount,
  onMarkAnnouncementsRead,
  onLogout,
  onOpenDoc,
  onOpenPolicy,
  onUpdatePassport,
  onUpdateContact,
  onChangePin,
  onSubmitRequest,
  onToast,
}: MemberPortalProps) {
  const { lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<MemberTab>('muhtasari');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [reqCategory, setReqCategory] = useState('Mchango haujaingia');
  const [reqAmount, setReqAmount] = useState('');
  const [reqRef, setReqRef] = useState('');
  const [reqMessage, setReqMessage] = useState('');

  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');

  const [contactPhone, setContactPhone] = useState(member.phone || '');
  const [contactEmail, setContactEmail] = useState(member.email || '');

  useEffect(() => {
    setContactPhone(member.phone || '');
    setContactEmail(member.email || '');
  }, [member.id, member.phone, member.email]);

  const [pendingPassportFile, setPendingPassportFile] = useState<File | null>(null);
  const [showPassportModal, setShowPassportModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const st = calcMemberStats(member);
  const overdue = getOverdueSummary(member);
  const safePassport = sanitizeImageSrc(member.passport);
  const myTxs = state.transactions.filter((t) => t.memberId === member.id);
  const myRequests = state.requests.filter((r) => r.memberId === member.id);
  const topAnnouncement = state.announcements[0];
  const leaderCount = state.members.filter((m) => m.isLeader).length;

  const handleSelectTab = (tab: MemberTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (tab === 'taarifa') {
      onMarkAnnouncementsRead();
    }
  };

  const openSummaryModal = () => {
    const waText = `M-KOBA Nyambono (2026/2027)\nMwanachama: ${member.name} (${member.id})\nJumla Michango: ${fmtTSh(st.totalContrib)}\nDeni la Mkopo: ${fmtTSh(st.loanDebt)}\nMalimbikizo: ${fmtTSh(st.arrears)}\nAda/Faini: ${fmtTSh(st.fines)}\nJumla Deni: ${fmtTSh(st.totalDebt)}`;
    onOpenDoc({
      title: `Muhtasari wa Akaunti — ${member.id}`,
      kind: 'member-summary',
      member,
      waText,
    });
  };

  const openTxReceipt = (tx: TransactionRecord) => {
    const waText = `RISITI YA M-KOBA NYAMBONO (2026/2027)\nMwanachama: ${member.name} (${member.id})\nMalipo: ${tx.label}\nKiasi: ${fmtTSh(tx.amount)}\nNjia: ${tx.method} | Ref: ${tx.ref}\nTarehe: ${tx.dateText}\nBaki ya Deni Lote: ${fmtTSh(st.totalDebt)}`;
    onOpenDoc({
      title: 'Risiti Rasmi ya Muamala',
      kind: 'tx-receipt',
      tx,
      member,
      waText,
    });
  };

  const handlePassportChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      onToast('Tafadhali chagua picha ya JPG, PNG, WebP au GIF.', 'error');
      return;
    }
    if (file.size > MAX_RAW_PASSPORT_BYTES) {
      onToast('Picha ni kubwa mno (upeo 12MB). Chagua picha nyingine.', 'error');
      return;
    }
    setPendingPassportFile(file);
    setShowPassportModal(true);
  };

  const openExistingPassportAligner = () => {
    if (!safePassport) return;
    setPendingPassportFile(null);
    setShowPassportModal(true);
  };

  const handlePinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (newPin.trim().length < 4) {
      onToast('PIN mpya iwe na tarakimu 4 hadi 8.', 'error');
      return;
    }
    if (newPin.trim() !== confirmNewPin.trim()) {
      onToast('PIN mpya hazifanani.', 'error');
      return;
    }
    const ok = onChangePin(member.id, oldPin.trim(), newPin.trim());
    if (ok) {
      void offerSaveCredentialToBrowser(member.id, member.name, newPin.trim());
      setOldPin('');
      setNewPin('');
      setConfirmNewPin('');
    }
  };

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValidPhoneFormat(contactPhone)) {
      onToast('Namba ya simu si sahihi (mfano: 0712345678 au +255712345678).', 'error');
      return;
    }
    if (!isValidEmailFormat(contactEmail)) {
      onToast('Barua pepe (Email) si sahihi.', 'error');
      return;
    }
    onUpdateContact(member.id, sanitizePhone(contactPhone), sanitizeEmail(contactEmail));
  };

  const handleRequestSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!reqMessage.trim()) return;
    onSubmitRequest({
      memberId: member.id,
      memberName: member.name,
      category: reqCategory,
      amount: Number(reqAmount || 0),
      ref: reqRef.trim(),
      message: reqMessage.trim(),
    });
    setReqAmount('');
    setReqRef('');
    setReqMessage('');
  };

  const localizedNavItems = NAV_ITEMS.map((item) => {
    switch (item.id) {
      case 'muhtasari':
        return { ...item, label: tx(lang, 'Muhtasari', 'Overview') };
      case 'taarifa':
        return { ...item, label: tx(lang, 'Taarifa & Matangazo', 'Announcements') };
      case 'michango':
        return { ...item, label: tx(lang, 'Michango', 'Contributions') };
      case 'maombi':
        return { ...item, label: tx(lang, 'Maombi', 'Requests') };
      case 'vikao':
        return { ...item, label: tx(lang, 'Vikao & Katiba', 'Meetings & Rules') };
      case 'usalama':
        return { ...item, label: tx(lang, 'Usalama & Picha', 'Security & Photo') };
      default:
        return item;
    }
  });
  const currentTabLabel =
    localizedNavItems.find((item) => item.id === activeTab)?.label ||
    tx(lang, 'Muhtasari', 'Overview');

  return (
    <div className="min-h-screen flex bg-[#f4f6f9]">
      {showPassportModal && (
        <PassportPhotoModal
          file={pendingPassportFile}
          initialSrc={pendingPassportFile ? undefined : safePassport}
          memberName={`${member.name} (${member.id})`}
          onSave={(dataUrl) => onUpdatePassport(member.id, dataUrl)}
          onRemove={safePassport ? () => onUpdatePassport(member.id, '') : undefined}
          onClose={() => {
            setShowPassportModal(false);
            setPendingPassportFile(null);
          }}
          onError={(msg) => onToast(msg, 'error')}
        />
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handlePassportChange}
        className="hidden"
      />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-navy-900 text-white shrink-0 sticky top-0 h-screen no-print">
        <div className="p-5 flex items-center gap-3 border-b border-white/10">
          <EmblemLogo logo={state.logo} className="w-10 h-10" />
          <div className="min-w-0">
            <p className="font-display font-bold text-sm truncate">M-KOBA Nyambono</p>
            <p className="text-[11px] text-gold-400 truncate">
              {tx(lang, 'Lango la Mwanachama', 'Member Portal')}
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
                onClick={() => handleSelectTab(item.id)}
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
                {item.id === 'taarifa' && unreadCount > 0 && (
                  <span className="font-mono text-[11px] font-bold text-gold-400">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-full overflow-hidden border border-gold-500/70 bg-navy-800 flex items-center justify-center text-xs font-bold shrink-0">
              {safePassport ? (
                <img
                  src={safePassport}
                  alt={member.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                getInitials(member.name)
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{member.name}</p>
              <p className="text-[11px] font-mono text-slate-400">{member.id}</p>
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
                <span className="font-display font-bold text-sm">M-KOBA</span>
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
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-white/12 text-white font-semibold'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${active ? 'text-gold-400' : 'text-slate-400'}`} />
                      {item.label}
                    </span>
                    {item.id === 'taarifa' && unreadCount > 0 && (
                      <span className="font-mono text-[11px] font-bold text-gold-400">
                        {unreadCount}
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

      {/* Main Content Area */}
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
              <span className="hidden sm:inline">{tx(lang, 'Mwanachama', 'Member')} / </span>
              <span className="font-display font-bold text-navy-900">{currentTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => handleSelectTab('taarifa')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-navy-900 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{tx(lang, 'Taarifa', 'Alerts')}</span>
              {unreadCount > 0 && (
                <span className="font-mono text-[11px] font-bold text-rose-700">
                  ({unreadCount})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={openSummaryModal}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tx(lang, 'Risiti Yangu', 'My Receipt')}</span>
            </button>
          </div>
        </header>

        <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in">
          {/* OVERVIEW TAB */}
          {activeTab === 'muhtasari' && (
            <>
              {/* Automatic Overdue Monthly Contribution Reminder */}
              {overdue.totalOwed > 0 && (
                <section className="bg-gold-50 border border-gold-500/45 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center shrink-0 mt-0.5">
                      <CalendarClock className="w-4.5 h-4.5" />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <p className="font-display text-sm font-bold text-navy-900">
                        Kikumbusho cha Mchango wa Mwezi
                      </p>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        Hujakamilisha mchango kwa{' '}
                        <strong className="text-navy-900">
                          {overdue.unpaidMonths.length}{' '}
                          {overdue.unpaidMonths.length === 1 ? 'mwezi' : 'miezi'}
                        </strong>
                        . Kiasi unachotakiwa kulipa sasa ni{' '}
                        <strong className="font-mono tabular-nums text-navy-900">
                          {fmtTSh(overdue.totalOwed)}
                        </strong>
                        .
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {overdue.unpaidMonths.map((u) => (
                          <span
                            key={u.key}
                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-white border border-gold-500/35 text-[11px] font-medium text-navy-900 font-mono tabular-nums"
                          >
                            {u.label}: {fmtTSh(u.owed)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('michango')}
                    className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    Angalia Michango
                  </button>
                </section>
              )}

              {/* Latest Leader Notice Strip */}
              {topAnnouncement && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('taarifa')}
                  className="w-full text-left bg-gold-50 hover:bg-gold-100/80 border border-gold-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Bell className="w-4 h-4 text-gold-700 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-600">
                        <strong className="text-navy-900">
                          Taarifa ya Viongozi ({topAnnouncement.category})
                        </strong>{' '}
                        · {topAnnouncement.dateText}
                        {unreadCount > 0 && (
                          <span className="ml-2 text-rose-700 font-semibold">
                            · Mpya ({unreadCount})
                          </span>
                        )}
                      </p>
                      <p className="font-display text-sm font-bold text-navy-900 truncate">
                        {topAnnouncement.title}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-navy-900 whitespace-nowrap shrink-0">
                    Soma zote
                  </span>
                </button>
              )}

              {/* Member Hero Card */}
              <div className="bg-navy-900 rounded-2xl p-6 text-white flex flex-col sm:flex-row items-center gap-6">
                <div className="relative shrink-0">
                  <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-gold-500 bg-navy-800 flex items-center justify-center font-display text-2xl font-bold">
                    {safePassport ? (
                      <img
                        src={safePassport}
                        alt={member.name}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      getInitials(member.name)
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Pakia au badili picha ya passport"
                    aria-label="Pakia au badili picha ya passport"
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-gold-500 hover:bg-gold-400 text-navy-950 flex items-center justify-center shadow-sm transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-1">
                  <p className="text-xs text-gold-400 font-medium">
                    <span className="font-mono">{member.id}</span> · Faragha Kamili · Mzunguko
                    2026/2027
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                    {member.name}
                  </h1>
                  <p className="text-sm text-slate-300">
                    Kingilio:{' '}
                    <span className="font-mono tabular-nums font-medium text-white">
                      {fmtTSh(member.kingilio)}
                    </span>
                  </p>
                </div>

                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    Badili Passport
                  </button>
                </div>
              </div>

              {/* 5 KPI Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Jumla ya Michango</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-navy-900 mt-1.5">
                    {fmtTSh(st.totalContrib)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Miezi 8–4</p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Deni la Mkopo</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-amber-700 mt-1.5">
                    {fmtTSh(st.loanDebt)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                    Chuk: {fmtNum(member.chukuliwa)} · Rej: {fmtNum(member.rejeshwa)}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Malimbikizo</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-amber-700 mt-1.5">
                    {fmtTSh(st.arrears)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Miezi 9–12 (TSh 8,000)</p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Ada / Faini</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-slate-800 mt-1.5">
                    {fmtTSh(st.fines)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Kuchelewa / Kanuni</p>
                </div>
                <div className="bg-rose-50 rounded-xl border border-rose-200 p-4">
                  <p className="text-xs text-rose-700 font-semibold">Jumla ya Deni Lote</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-rose-700 mt-1.5">
                    {fmtTSh(st.totalDebt)}
                  </p>
                  <p className="text-[11px] text-rose-700/80 mt-1">Mkopo + Malimb. + Faini</p>
                </div>
              </div>

              {/* Privacy-Safe Live Feed + Own Transactions */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
                  <div className="pb-3 border-b border-slate-100">
                    <h2 className="font-display text-base font-bold text-navy-900">
                      Mwenendo wa Malipo (Live Feed)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Uwazi bila kufichua kiasi cha malipo wala deni la mwanachama mwingine.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto mt-1">
                    {state.publicFeed.length > 0 ? (
                      state.publicFeed.map((item) => (
                        <div key={item.id} className="py-3 text-xs text-slate-800 leading-relaxed">
                          {item.text}
                        </div>
                      ))
                    ) : (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Hakuna taarifa mpya kwenye Live Feed.
                      </p>
                    )}
                  </div>
                </section>

                <section className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
                  <div className="pb-3 border-b border-slate-100">
                    <h2 className="font-display text-base font-bold text-navy-900">
                      Miamala Yangu Binafsi
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Unaona kiasi kamili, msimbo wa muamala, na risiti zako pekee.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto mt-1">
                    {myTxs.length > 0 ? (
                      myTxs.map((tx) => (
                        <div
                          key={tx.id}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-navy-900 truncate">
                              {tx.label}{' '}
                              <span className="font-mono tabular-nums text-emerald-700 ml-1">
                                {fmtTSh(tx.amount)}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {tx.method} · Ref: <span className="font-mono">{tx.ref}</span> ·{' '}
                              {tx.dateText}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openTxReceipt(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-navy-900 hover:text-white text-navy-900 text-[11px] font-semibold transition-colors shrink-0"
                          >
                            <Receipt className="w-3 h-3" />
                            Risiti
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Hakuna miamala mipya iliyorekodiwa bado.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* LEADER ANNOUNCEMENTS TAB */}
          {activeTab === 'taarifa' && (
            <AnnouncementsBoard announcements={state.announcements} />
          )}

          {/* MONTHLY CONTRIBUTIONS TAB */}
          {activeTab === 'michango' && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-navy-900">
                    Michango Yako ya Kila Mwezi (2026/2027)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mwezi 8 (Ago): TSh 10,000 · Miezi 9–4 (Sep–Apr): TSh 2,000 kila mwezi.
                  </p>
                </div>
                <p className="text-sm font-mono tabular-nums font-bold text-navy-900">
                  Jumla: {fmtTSh(st.totalContrib)}
                </p>
              </div>

              {overdue.totalOwed > 0 && (
                <div className="bg-gold-50 border border-gold-500/45 rounded-xl p-4 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="text-xs text-slate-700 space-y-1">
                    <p className="font-bold text-navy-900">
                      Kikumbusho: Kiasi kinachosubiriwa ni{' '}
                      <span className="font-mono tabular-nums text-navy-900">
                        {fmtTSh(overdue.totalOwed)}
                      </span>
                    </p>
                    <p className="leading-relaxed">
                      {overdue.unpaidMonths
                        .map((u) => `${u.label} (${fmtTSh(u.owed)})`)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3">
                {MONTHS.map((key) => {
                  const paid = Number(member.months[key] || 0);
                  const target = getMonthTarget(key);
                  const isPaidFull = paid >= target;
                  const isPartial = paid > 0 && paid < target;
                  const statusLabel = isPaidFull
                    ? 'Imekamilika'
                    : isPartial
                      ? 'Nusu'
                      : 'Haijalipwa';

                  return (
                    <div
                      key={key}
                      className={`rounded-xl border p-3.5 text-center space-y-1 ${
                        isPaidFull
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                          : isPartial
                            ? 'bg-amber-50/70 border-amber-200 text-amber-800'
                            : 'bg-rose-50/60 border-rose-200 text-rose-700'
                      }`}
                    >
                      <p className="text-[11px] font-semibold">{MONTH_SHORT[key]}</p>
                      <p className="font-mono tabular-nums text-base font-bold">
                        {fmtNum(paid)}
                      </p>
                      <p className="text-[10px] font-medium opacity-90">{statusLabel}</p>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap gap-x-6 gap-y-2">
                <span>
                  Lengo la M8:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">TSh 10,000</strong>
                </span>
                <span>
                  Lengo la M9–M4:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    TSh 2,000 / mwezi
                  </strong>
                </span>
                <span>
                  Malimbikizo (M9–M12):{' '}
                  <strong className="font-mono tabular-nums text-amber-700">
                    {fmtTSh(st.arrears)}
                  </strong>
                </span>
              </div>
            </section>
          )}

          {/* REQUESTS TAB */}
          {activeTab === 'maombi' && (
            <div className="space-y-6">
              <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-navy-900">
                    Tuma Maombi ya Masahihisho
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kama hesabu zako haziko sawa, tuma ombi. Linaonekana kwa viongozi wote{' '}
                    {leaderCount}.
                  </p>
                </div>

                <form
                  onSubmit={handleRequestSubmit}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sababu / Aina
                    </label>
                    <select
                      value={reqCategory}
                      onChange={(e) => setReqCategory(e.target.value)}
                      required
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      <option value="Mchango haujaingia">Mchango haujaingia</option>
                      <option value="Rejesho la M-KOBA">Rejesho la M-KOBA</option>
                      <option value="Deni limekosewa">Deni / Faini imekosewa</option>
                      <option value="Taarifa binafsi">Marekebisho ya Taarifa</option>
                      <option value="Nyingine">Nyingine</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kiasi (TSh)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={reqAmount}
                      onChange={(e) => setReqAmount(e.target.value)}
                      placeholder="Mf: 2000"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Msimbo / Kumbukumbu
                    </label>
                    <input
                      type="text"
                      value={reqRef}
                      onChange={(e) => setReqRef(e.target.value)}
                      placeholder="Mf: M-Pesa Ref"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Maelezo
                    </label>
                    <input
                      type="text"
                      required
                      value={reqMessage}
                      onChange={(e) => setReqMessage(e.target.value)}
                      placeholder="Eleza tatizo lako..."
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end pt-1">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold transition-colors"
                    >
                      Tuma Ombi
                    </button>
                  </div>
                </form>
              </section>

              <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
                <h3 className="font-display text-base font-bold text-navy-900 pb-3 border-b border-slate-100">
                  Historia ya Maombi Yangu ({myRequests.length})
                </h3>
                <div className="divide-y divide-slate-100">
                  {myRequests.length > 0 ? (
                    myRequests.map((r) => (
                      <div key={r.id} className="py-4 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-navy-900 text-sm">
                            {r.category}{' '}
                            <span className="text-xs font-normal text-slate-500">· {r.date}</span>
                          </p>
                          <span className={`font-semibold ${getRequestStatusColor(r.status)}`}>
                            {r.status}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">
                          {r.message}
                          {r.amount > 0 ? ` · ${fmtTSh(r.amount)}` : ''}
                          {r.ref ? ` · Ref: ${r.ref}` : ''}
                        </p>
                        {r.reply && (
                          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                            <strong>
                              Jibu{r.handledBy ? ` (${r.handledBy})` : ''}:
                            </strong>{' '}
                            {r.reply}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="py-8 text-center text-xs text-slate-400">
                      Hujatuma ombi lolote bado.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* MINUTES, CALENDAR & CONSTITUTION TAB */}
          {activeTab === 'vikao' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <FileText className="w-4 h-4 text-navy-900" />
                  <h2 className="font-display text-base font-bold text-navy-900">
                    Muhtasari wa Vikao
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {state.minutes.length > 0 ? (
                    state.minutes.map((min) => (
                      <article key={min.id} className="py-3 space-y-1">
                        <h3 className="font-semibold text-xs text-navy-900">{min.title}</h3>
                        <p className="text-[11px] font-mono text-gold-700">{min.date}</p>
                        <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed pt-1">
                          {min.body}
                        </p>
                      </article>
                    ))
                  ) : (
                    <p className="py-6 text-xs text-slate-400">Hakuna muhtasari uliowekwa.</p>
                  )}
                </div>
              </section>

              <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <Calendar className="w-4 h-4 text-navy-900" />
                  <h2 className="font-display text-base font-bold text-navy-900">
                    Kalenda ya Vikao
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {state.calendar.length > 0 ? (
                    state.calendar.map((ev) => (
                      <article key={ev.id} className="py-3 space-y-0.5">
                        <h3 className="font-semibold text-xs text-navy-900">{ev.title}</h3>
                        <p className="text-[11px] font-mono text-gold-700">{ev.date}</p>
                        {ev.note && <p className="text-xs text-slate-600 pt-0.5">{ev.note}</p>}
                      </article>
                    ))
                  ) : (
                    <p className="py-6 text-xs text-slate-400">Hakuna vikao vilivyopangwa.</p>
                  )}
                </div>
              </section>

              <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <BookOpen className="w-4 h-4 text-navy-900" />
                  <h2 className="font-display text-base font-bold text-navy-900">
                    Katiba na Kanuni
                  </h2>
                </div>
                <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {state.constitution}
                </p>
              </section>
            </div>
          )}

          {/* SECURITY & PHOTO TAB */}
          {activeTab === 'usalama' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-navy-900">
                    Picha ya Passport (35×45mm)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pakia picha yoyote kutoka kwenye simu (JPG, PNG au WebP). Mfumo utakupa fremu
                    ya kuipanga na kuiweka katika kiwango sahihi cha passport.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-5">
                  <div className="w-[84px] h-[112px] rounded-xl overflow-hidden border-2 border-gold-500 bg-navy-900 text-white flex items-center justify-center font-display text-2xl font-bold shrink-0 shadow-xs">
                    {safePassport ? (
                      <img
                        src={safePassport}
                        alt={member.name}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      getInitials(member.name)
                    )}
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Chagua Picha Mpya
                      </button>
                      {safePassport && (
                        <>
                          <button
                            type="button"
                            onClick={openExistingPassportAligner}
                            className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-navy-900 text-xs font-semibold transition-colors"
                          >
                            Panga Upya
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdatePassport(member.id, '')}
                            className="px-3.5 py-2 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold transition-colors"
                          >
                            Ondoa
                          </button>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      JPG, PNG, WebP · Upeo 12MB · Inapangwa kiotomatiki kuwa 360×480px (3:4)
                    </p>
                  </div>
                </div>
              </section>

              <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-navy-900">
                    Badili PIN Yako ya Mwanachama
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tumia alama ya jicho kukagua PIN unayoandika kabla ya kuhifadhi.
                  </p>
                </div>
                <form autoComplete="on" onSubmit={handlePinSubmit} className="space-y-3">
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    readOnly
                    value={member.id}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="sr-only"
                  />
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PIN ya Sasa
                    </label>
                    <PasswordInput
                      name="current-password"
                      autoComplete="current-password"
                      inputMode="numeric"
                      required
                      maxLength={8}
                      value={oldPin}
                      onChange={(e) => setOldPin(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PIN Mpya (4–8)
                    </label>
                    <PasswordInput
                      name="new-password"
                      autoComplete="new-password"
                      inputMode="numeric"
                      required
                      minLength={4}
                      maxLength={8}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Thibitisha PIN Mpya
                    </label>
                    <PasswordInput
                      name="confirm-new-password"
                      autoComplete="new-password"
                      inputMode="numeric"
                      required
                      minLength={4}
                      maxLength={8}
                      value={confirmNewPin}
                      onChange={(e) => setConfirmNewPin(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full h-10 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
                  >
                    Hifadhi PIN Mpya
                  </button>
                </form>
              </section>

              <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-navy-900">
                    Mawasiliano Yangu (SMS &amp; Barua Pepe)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Weka namba yako ya simu na barua pepe ili upokee taarifa na risiti moja kwa
                    moja kwenye inbox yako, pamoja na kuweza kuingia kwa Email na Password.
                  </p>
                </div>
                <form
                  onSubmit={handleContactSubmit}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                      <Phone className="w-3.5 h-3.5 text-navy-900" />
                      Namba ya Simu (SMS)
                    </label>
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="Mf: 0712345678"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                      <Mail className="w-3.5 h-3.5 text-navy-900" />
                      Barua Pepe (Email)
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="Mf: jina@gmail.com"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full h-10 px-4 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      Hifadhi
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
