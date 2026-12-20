import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import {
  clearFailedLoginAttempts,
  getLockoutRemainingSec,
  isValidPinFormat,
  offerSaveCredentialToBrowser,
  recordFailedLoginAttempt,
} from '../lib/security';
import type { Member } from '../types';
import { EmblemLogo, LogoWatermark } from './EmblemLogo';
import { PasswordInput } from './PasswordInput';

const LAST_MEMBER_ID_KEY = 'mkoba_last_member_id';
const LAST_LEADER_ID_KEY = 'mkoba_last_leader_id';

function readSavedId(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeSavedId(key: string, value: string): void {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage failures
  }
}

interface LoginScreenProps {
  members: Member[];
  logo: string;
  leaderPins: Record<string, string>;
  onMemberLogin: (member: Member) => void;
  onLeaderLogin: (leader: Member) => void;
  onError: (msg: string) => void;
}

const HERO_IMAGE = '/assets/aistudio/FB_IMG_1796816609134_9f9f8721.jpg';

export function LoginScreen({
  members,
  logo,
  leaderPins,
  onMemberLogin,
  onLeaderLogin,
  onError,
}: LoginScreenProps) {
  const leaders = members.filter((m) => m.isLeader);
  const [role, setRole] = useState<'member' | 'leader'>('member');
  const [selectedMemberId, setSelectedMemberId] = useState(() => readSavedId(LAST_MEMBER_ID_KEY));
  const [memberPin, setMemberPin] = useState('');
  const [selectedLeaderId, setSelectedLeaderId] = useState(() => {
    const saved = readSavedId(LAST_LEADER_ID_KEY);
    return leaders.some((l) => l.id === saved) ? saved : leaders[0]?.id || '';
  });
  const [leaderPin, setLeaderPin] = useState('');
  const [lockSeconds, setLockSeconds] = useState<number>(() =>
    getLockoutRemainingSec('member')
  );

  useEffect(() => {
    setLockSeconds(getLockoutRemainingSec(role));
    const timer = window.setInterval(() => {
      setLockSeconds(getLockoutRemainingSec(role));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [role]);

  useEffect(() => {
    if (!leaders.some((l) => l.id === selectedLeaderId)) {
      setSelectedLeaderId(leaders[0]?.id || '');
    }
  }, [leaders, selectedLeaderId]);

  const handleMemberSubmit = (e: FormEvent) => {
    e.preventDefault();
    const locked = getLockoutRemainingSec('member');
    if (locked > 0) {
      setLockSeconds(locked);
      onError(`Umejaribu mara nyingi. Subiri sekunde ${locked} kabla ya kujaribu tena.`);
      return;
    }

    const cleanedId = selectedMemberId.trim().toUpperCase();
    const member = members.find((m) => m.id === cleanedId);
    const cleanedPin = memberPin.trim();
    if (!member || !isValidPinFormat(cleanedPin) || String(member.pin) !== cleanedPin) {
      setMemberPin('');
      const status = recordFailedLoginAttempt('member');
      if (status.lockedSeconds > 0) {
        setLockSeconds(status.lockedSeconds);
        onError(
          `Majaribio yamezidi. Akaunti imefungwa kwa sekunde ${status.lockedSeconds} kwa usalama.`
        );
      } else {
        onError(`Member ID au PIN si sahihi. Majaribio yaliyobaki: ${status.attemptsLeft}.`);
      }
      return;
    }
    clearFailedLoginAttempts('member');
    writeSavedId(LAST_MEMBER_ID_KEY, member.id);
    void offerSaveCredentialToBrowser(member.id, member.name, cleanedPin);
    setMemberPin('');
    onMemberLogin(member);
  };

  const handleLeaderSubmit = (e: FormEvent) => {
    e.preventDefault();
    const locked = getLockoutRemainingSec('leader');
    if (locked > 0) {
      setLockSeconds(locked);
      onError(`Umejaribu mara nyingi. Subiri sekunde ${locked} kabla ya kujaribu tena.`);
      return;
    }

    const normalizedLeaderId = selectedLeaderId
      .trim()
      .toUpperCase()
      .replace(/^KIONGOZI-/, '');
    const leader = leaders.find((l) => l.id === normalizedLeaderId);
    const cleanedPin = leaderPin.trim();
    const expectedPin = leader ? leaderPins[leader.id] || '2026' : '';
    if (!leader || !isValidPinFormat(cleanedPin) || cleanedPin !== expectedPin) {
      setLeaderPin('');
      const status = recordFailedLoginAttempt('leader');
      if (status.lockedSeconds > 0) {
        setLockSeconds(status.lockedSeconds);
        onError(
          `Majaribio yamezidi. Sehemu ya viongozi imefungwa kwa sekunde ${status.lockedSeconds} kwa usalama.`
        );
      } else {
        onError(`PIN ya kiongozi si sahihi. Majaribio yaliyobaki: ${status.attemptsLeft}.`);
      }
      return;
    }
    clearFailedLoginAttempts('leader');
    writeSavedId(LAST_LEADER_ID_KEY, leader.id);
    void offerSaveCredentialToBrowser(`KIONGOZI-${leader.id}`, `${leader.name} (Kiongozi)`, cleanedPin);
    setLeaderPin('');
    onLeaderLogin(leader);
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9] flex flex-col">
      {/* Clean Top Bar */}
      <header className="h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
        <a
          href="#ingia"
          className="font-display text-lg font-extrabold tracking-tight text-navy-900 whitespace-nowrap shrink-0"
        >
          M-KOBA Nyambono
        </a>
        <a
          href="#ingia"
          className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          Ingia Sasa
        </a>
      </header>

      <main
        id="top"
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 flex items-center justify-center"
      >
        {/* Hero Split Layout */}
        <section
          id="ingia"
          className="w-full bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-xs animate-fade-in"
        >
          {/* Left Real Nyambono Sekondari Photo & Centered Brand Panel */}
          <div className="lg:col-span-6 relative min-h-[360px] lg:min-h-[540px] bg-navy-900 flex flex-col items-center justify-center text-center p-8 lg:p-10 text-white overflow-hidden gap-7">
            <img
              src={HERO_IMAGE}
              alt="Mazingira ya shule ya Nyambono Sekondari"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-navy-950/88 via-navy-950/60 to-navy-950/52"
              aria-hidden="true"
            />

            <div className="relative z-10 flex flex-col items-center gap-3">
              <EmblemLogo logo={logo} className="w-20 h-20 shadow-md" />
              <div>
                <p className="text-xs font-semibold text-gold-400 tracking-wide drop-shadow-xs">
                  NYASECO · 2026/2027
                </p>
                <p className="font-display text-lg font-bold tracking-tight drop-shadow-xs">
                  M-KOBA Nyambono
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-4 max-w-md mx-auto">
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-balance drop-shadow-xs">
                Umoja, Uwazi, na Maendeleo ya{' '}
                <span className="text-gold-400">2026/2027</span>
              </h1>
              <p className="text-sm text-slate-100 leading-relaxed drop-shadow-xs">
                Kila mwanachama anapata taarifa kutoka kwa viongozi papo hapo, anaona michango na
                risiti zake kwa faragha kamili, na anafuatilia maamuzi ya kikundi kwa urahisi.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-100 font-medium">
                <span>Wanachama {members.length}</span>
                <span aria-hidden="true">·</span>
                <span>Viongozi {leaders.length}</span>
                <span aria-hidden="true">·</span>
                <span>Taarifa za Moja kwa Moja</span>
              </div>
            </div>
          </div>

          {/* Right Login Card */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center relative overflow-hidden">
            <LogoWatermark
              logo={logo}
              className="w-80 h-80 opacity-[0.065] absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            />
            <div className="max-w-md w-full mx-auto space-y-6 relative z-10">
              <div className="text-center">
                <h2 className="font-display text-2xl font-bold text-navy-900">
                  Ingia Kwenye Akaunti
                </h2>
              </div>

              {/* Segmented Role Tabs */}
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200 gap-1">
                <button
                  type="button"
                  onClick={() => setRole('member')}
                  className={`py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    role === 'member'
                      ? 'bg-white text-navy-900 shadow-xs'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Mwanachama
                </button>
                <button
                  type="button"
                  onClick={() => setRole('leader')}
                  className={`py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    role === 'leader'
                      ? 'bg-white text-navy-900 shadow-xs'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  Kiongozi
                </button>
              </div>

              {lockSeconds > 0 && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Kwa usalama wa akaunti, jaribu tena baada ya sekunde{' '}
                    <strong className="font-mono">{lockSeconds}</strong>.
                  </span>
                </div>
              )}

              {role === 'member' ? (
                <form
                  method="post"
                  action="#ingia"
                  autoComplete="on"
                  onSubmit={handleMemberSubmit}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="member-select"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Chagua Jina la Mwanachama
                    </label>
                    <select
                      id="member-select"
                      disabled={lockSeconds > 0}
                      value={members.some((m) => m.id === selectedMemberId) ? selectedMemberId : ''}
                      onChange={(e) => setSelectedMemberId(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                    >
                      <option value="">-- Chagua Mwanachama --</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} — {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="member-username"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Member ID (Kwa Google Autofill)
                    </label>
                    <input
                      id="member-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      required
                      disabled={lockSeconds > 0}
                      value={selectedMemberId}
                      onChange={(e) => setSelectedMemberId(e.target.value.toUpperCase())}
                      placeholder="Mf: MK-001"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white/95 text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="member-pin"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Namba ya Siri (PIN)
                    </label>
                    <PasswordInput
                      id="member-pin"
                      name="password"
                      inputMode="numeric"
                      autoComplete="current-password"
                      maxLength={8}
                      required
                      disabled={lockSeconds > 0}
                      value={memberPin}
                      onChange={(e) => setMemberPin(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Ingiza PIN yako"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white/95 text-sm font-mono font-semibold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                    />
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Google / kivinjari chako kitakupa nafasi ya kuhifadhi PIN hii kwa usalama ili
                    usiwe unaiandika kila mara unapoingia.
                  </p>

                  <button
                    type="submit"
                    disabled={lockSeconds > 0}
                    className="w-full h-11 px-5 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    Ingia Kwenye Akaunti Yangu
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form
                  method="post"
                  action="#ingia"
                  autoComplete="on"
                  onSubmit={handleLeaderSubmit}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="leader-select"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Chagua Kiongozi
                    </label>
                    <select
                      id="leader-select"
                      disabled={lockSeconds > 0}
                      value={leaders.some((l) => l.id === selectedLeaderId) ? selectedLeaderId : ''}
                      onChange={(e) => setSelectedLeaderId(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white/95 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                    >
                      {leaders.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} ({l.id})
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    readOnly
                    value={selectedLeaderId ? `KIONGOZI-${selectedLeaderId}` : ''}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="sr-only"
                  />

                  <div>
                    <label
                      htmlFor="leader-pin"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      PIN Binafsi ya Kiongozi
                    </label>
                    <PasswordInput
                      id="leader-pin"
                      name="password"
                      inputMode="numeric"
                      autoComplete="current-password"
                      maxLength={8}
                      required
                      disabled={lockSeconds > 0}
                      value={leaderPin}
                      onChange={(e) => setLeaderPin(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Ingiza PIN yako"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white/95 text-sm font-mono font-semibold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={lockSeconds > 0}
                    className="w-full h-11 px-5 rounded-lg bg-gold-500 hover:bg-gold-400 disabled:opacity-60 text-navy-950 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    Ingia Dashibodi ya Kiongozi
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 text-center text-xs text-slate-500">
        M-KOBA Nyambono (NYASECO) · 2026/2027
      </footer>
    </div>
  );
}
