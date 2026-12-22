import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Loader2, Lock } from 'lucide-react';
import {
  mapEmailAuthErrorMessage,
  registerWithEmail,
  sendPasswordReset,
  signInWithEmail,
  signOutLeaderGoogle,
} from '../lib/firebase';
import { tx, useLanguage } from '../lib/i18n';
import {
  clearFailedLoginAttempts,
  getLockoutRemainingSec,
  isValidEmailFormat,
  recordFailedLoginAttempt,
  sanitizeEmail,
} from '../lib/security';
import type { Member } from '../types';
import { EmblemLogo, LogoWatermark } from './EmblemLogo';
import { LanguageToggle } from './LanguageToggle';
import { PasswordInput } from './PasswordInput';
import type { PolicyTab } from './PoliciesModal';

const CHAIRPERSON_EMAIL = 'rajabupius25@gmail.com';
const LAST_EMAIL_KEY = 'mkoba_last_email';
const HERO_IMAGE = '/assets/aistudio/FB_IMG_1796816609134_9f9f8721.jpg';

function readSavedEmail(): string {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

function writeSavedEmail(value: string): void {
  try {
    if (value) {
      localStorage.setItem(LAST_EMAIL_KEY, value);
    } else {
      localStorage.removeItem(LAST_EMAIL_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

interface LoginScreenProps {
  members: Member[];
  logo: string;
  onMemberLogin: (member: Member, options?: { viaEmail?: boolean }) => void;
  onLeaderLogin: (leader: Member, options?: { viaEmail?: boolean }) => void;
  onOpenPolicy: (tab: PolicyTab) => void;
  onError: (msg: string) => void;
  onInfo: (msg: string) => void;
}

export function LoginScreen({
  members,
  logo,
  onMemberLogin,
  onLeaderLogin,
  onOpenPolicy,
  onError,
  onInfo,
}: LoginScreenProps) {
  const { lang } = useLanguage();
  const leaders = members.filter((m) => m.isLeader);

  const [role, setRole] = useState<'member' | 'leader'>('member');
  const [emailAction, setEmailAction] = useState<'signin' | 'register' | 'reset'>('signin');
  const [emailInput, setEmailInput] = useState(() => readSavedEmail());
  const [emailPassword, setEmailPassword] = useState('');
  const [emailConfirmPassword, setEmailConfirmPassword] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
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

  const findAccountByEmail = (normalizedEmail: string): Member | null => {
    const pool = role === 'leader' ? leaders : members;
    const direct = pool.find(
      (m) => (m.email || '').trim().toLowerCase() === normalizedEmail
    );
    if (direct) return direct;
    if (role === 'leader' && normalizedEmail === CHAIRPERSON_EMAIL) {
      return leaders.find((l) => l.id === 'MK-001') || leaders[0] || null;
    }
    return null;
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (emailLoading) return;

    const cleanedEmail = sanitizeEmail(emailInput).toLowerCase();
    if (!cleanedEmail || !isValidEmailFormat(cleanedEmail)) {
      onError(
        tx(
          lang,
          'Tafadhali weka barua pepe (Email) sahihi.',
          'Please enter a valid email address.'
        )
      );
      return;
    }

    if (emailAction === 'reset') {
      setEmailLoading(true);
      try {
        await sendPasswordReset(cleanedEmail);
        writeSavedEmail(cleanedEmail);
        onInfo(
          tx(
            lang,
            'Link ya kubadili password imetumwa kwenye barua pepe yako. Kagua inbox au spam.',
            'A password reset link has been sent to your email. Check your inbox or spam folder.'
          )
        );
        setEmailAction('signin');
      } catch (err) {
        onError(mapEmailAuthErrorMessage(err, lang));
      } finally {
        setEmailLoading(false);
      }
      return;
    }

    const locked = getLockoutRemainingSec(role);
    if (locked > 0) {
      setLockSeconds(locked);
      onError(
        tx(
          lang,
          `Umejaribu mara nyingi. Subiri sekunde ${locked} kabla ya kujaribu tena.`,
          `Too many attempts. Please wait ${locked} seconds before trying again.`
        )
      );
      return;
    }

    if (!emailPassword || emailPassword.length < 6) {
      onError(
        tx(
          lang,
          'Neno la siri (password) lazima liwe na angalau herufi/namba 6.',
          'Password must be at least 6 characters long.'
        )
      );
      return;
    }

    if (emailAction === 'register') {
      if (emailPassword !== emailConfirmPassword) {
        onError(
          tx(
            lang,
            'Password ulizorudia hazilingani.',
            'The passwords you entered do not match.'
          )
        );
        return;
      }
      const matched = findAccountByEmail(cleanedEmail);
      if (!matched) {
        onError(
          role === 'leader'
            ? tx(
                lang,
                'Email hii haijaunganishwa na kiongozi yeyote bado. Muombe mwenyekiti aiweke kwenye rekodi yako.',
                'This email is not linked to any leader yet. Ask the chairperson to add it to your record.'
              )
            : tx(
                lang,
                'Email hii haijasajiliwa kwenye rekodi ya mwanachama. Muombe kiongozi aiweke kwenye orodha ya wanachama.',
                'This email is not registered on any member record. Ask a leader to add it to the member directory.'
              )
        );
        return;
      }
      setEmailLoading(true);
      try {
        await registerWithEmail(cleanedEmail, emailPassword);
        clearFailedLoginAttempts(role);
        writeSavedEmail(cleanedEmail);
        setEmailPassword('');
        setEmailConfirmPassword('');
        onInfo(
          tx(
            lang,
            'Akaunti yako imewashwa! Tafadhali thibitisha link iliyotumwa kwenye inbox yako.',
            'Account activated! Please verify the link sent to your email inbox.'
          )
        );
        if (role === 'leader') {
          onLeaderLogin(matched, { viaEmail: true });
        } else {
          onMemberLogin(matched, { viaEmail: true });
        }
      } catch (err) {
        onError(mapEmailAuthErrorMessage(err, lang));
      } finally {
        setEmailLoading(false);
      }
      return;
    }

    // Standard Email + Password sign-in
    setEmailLoading(true);
    try {
      const user = await signInWithEmail(cleanedEmail, emailPassword);
      const signedInEmail = (user.email || cleanedEmail).trim().toLowerCase();
      const matched = findAccountByEmail(signedInEmail);
      if (!matched) {
        await signOutLeaderGoogle();
        onError(
          role === 'leader'
            ? tx(
                lang,
                'Akaunti hii ya email haijaunganishwa na kiongozi yeyote kwenye mfumo.',
                'This email account is not linked to any leader in the system.'
              )
            : tx(
                lang,
                'Akaunti hii ya email haijaunganishwa na mwanachama yeyote. Muombe kiongozi aiweke kwenye rekodi yako.',
                'This email account is not linked to any member. Ask a leader to add it to your record.'
              )
        );
        return;
      }
      clearFailedLoginAttempts(role);
      writeSavedEmail(signedInEmail);
      setEmailPassword('');
      if (!user.emailVerified) {
        onInfo(
          tx(
            lang,
            'Kumbuka kuthibitisha barua pepe yako kupitia link iliyotumwa kwenye inbox yako.',
            'Remember to verify your email address using the link sent to your inbox.'
          )
        );
      }
      if (role === 'leader') {
        onLeaderLogin(matched, { viaEmail: true });
      } else {
        onMemberLogin(matched, { viaEmail: true });
      }
    } catch (err) {
      setEmailPassword('');
      const status = recordFailedLoginAttempt(role);
      if (status.lockedSeconds > 0) {
        setLockSeconds(status.lockedSeconds);
        onError(
          tx(
            lang,
            `Majaribio yamezidi. Akaunti imefungwa kwa sekunde ${status.lockedSeconds} kwa usalama.`,
            `Too many failed attempts. Locked for ${status.lockedSeconds} seconds for security.`
          )
        );
      } else {
        onError(mapEmailAuthErrorMessage(err, lang));
      }
    } finally {
      setEmailLoading(false);
    }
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
        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageToggle />
          <a
            href="#ingia"
            className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {tx(lang, 'Ingia Sasa', 'Sign In')}
          </a>
        </div>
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
              alt={tx(
                lang,
                'Mazingira ya shule ya Nyambono Sekondari',
                'Nyambono Secondary School grounds'
              )}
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
                {tx(lang, 'Umoja, Uwazi, na Maendeleo ya', 'Unity, Transparency, and Growth in')}{' '}
                <span className="text-gold-400">2026/2027</span>
              </h1>
              <p className="text-sm text-slate-100 leading-relaxed drop-shadow-xs">
                {tx(
                  lang,
                  'Kila mwanachama anapata taarifa kutoka kwa viongozi papo hapo, anaona michango na risiti zake kwa faragha kamili, na anafuatilia maamuzi ya kikundi kwa urahisi.',
                  'Every member receives instant leader updates, views private contributions and receipts, and tracks group decisions effortlessly.'
                )}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-100 font-medium">
                <span>
                  {tx(lang, 'Wanachama', 'Members')} {members.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {tx(lang, 'Viongozi', 'Leaders')} {leaders.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>{tx(lang, 'Taarifa za Moja kwa Moja', 'Live Updates')}</span>
              </div>
            </div>
          </div>

          {/* Right Login Card — Email & Password Only */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center relative overflow-hidden">
            <LogoWatermark
              logo={logo}
              className="w-80 h-80 opacity-[0.065] absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            />
            <div className="max-w-md w-full mx-auto space-y-6 relative z-10">
              <div className="text-center space-y-1">
                <h2 className="font-display text-2xl font-bold text-navy-900">
                  {tx(lang, 'Ingia Kwenye Akaunti', 'Sign In to Your Account')}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'Tumia Barua Pepe (Email) na Password yako.',
                    'Use your Email address and Password.'
                  )}
                </p>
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
                  {tx(lang, 'Mwanachama', 'Member')}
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
                  {tx(lang, 'Kiongozi', 'Leader')}
                </button>
              </div>

              {lockSeconds > 0 && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    {tx(
                      lang,
                      'Kwa usalama wa akaunti, jaribu tena baada ya sekunde',
                      'For account security, please try again in'
                    )}{' '}
                    <strong className="font-mono">{lockSeconds}</strong>
                    {tx(lang, '.', 's.')}
                  </span>
                </div>
              )}

              <form
                method="post"
                action="#ingia"
                autoComplete="on"
                onSubmit={(e) => void handleEmailSubmit(e)}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setEmailAction('signin')}
                      className={`font-semibold pb-1 border-b-2 transition-colors ${
                        emailAction === 'signin'
                          ? 'border-navy-900 text-navy-900'
                          : 'border-transparent text-slate-500 hover:text-navy-900'
                      }`}
                    >
                      {tx(lang, 'Ingia', 'Sign In')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmailAction('register')}
                      className={`font-semibold pb-1 border-b-2 transition-colors ${
                        emailAction === 'register'
                          ? 'border-navy-900 text-navy-900'
                          : 'border-transparent text-slate-500 hover:text-navy-900'
                      }`}
                    >
                      {tx(lang, 'Washa Akaunti', 'Activate Account')}
                    </button>
                  </div>
                  {emailAction !== 'reset' && (
                    <button
                      type="button"
                      onClick={() => setEmailAction('reset')}
                      className="text-[11px] font-semibold text-navy-900 hover:underline underline-offset-2"
                    >
                      {tx(lang, 'Umesahau password?', 'Forgot password?')}
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="email-login-input"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    {tx(lang, 'Barua Pepe (Email)', 'Email Address')}
                  </label>
                  <input
                    id="email-login-input"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={emailLoading || lockSeconds > 0}
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder={
                      role === 'leader' ? 'rajabupius25@gmail.com' : 'name@gmail.com'
                    }
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white/95 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                  />
                </div>

                {emailAction !== 'reset' && (
                  <div>
                    <label
                      htmlFor="email-login-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      {tx(lang, 'Neno la Siri (Password)', 'Password')}
                    </label>
                    <PasswordInput
                      id="email-login-password"
                      name="password"
                      autoComplete={
                        emailAction === 'register' ? 'new-password' : 'current-password'
                      }
                      minLength={6}
                      required
                      disabled={emailLoading || lockSeconds > 0}
                      value={emailPassword}
                      onChange={(e) => setEmailPassword(e.target.value)}
                      placeholder={
                        emailAction === 'register'
                          ? tx(
                              lang,
                              'Tengeneza password (angalau herufi 6)',
                              'Create password (min 6 characters)'
                            )
                          : tx(lang, 'Ingiza password yako', 'Enter your password')
                      }
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white/95 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                    />
                  </div>
                )}

                {emailAction === 'register' && (
                  <div>
                    <label
                      htmlFor="email-login-confirm"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      {tx(lang, 'Rudia Password', 'Confirm Password')}
                    </label>
                    <PasswordInput
                      id="email-login-confirm"
                      name="confirm-password"
                      autoComplete="new-password"
                      minLength={6}
                      required
                      disabled={emailLoading || lockSeconds > 0}
                      value={emailConfirmPassword}
                      onChange={(e) => setEmailConfirmPassword(e.target.value)}
                      placeholder={tx(
                        lang,
                        'Rudia password ileile',
                        'Re-enter the same password'
                      )}
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white/95 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900/20 focus:border-navy-900 disabled:opacity-60"
                    />
                  </div>
                )}

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {emailAction === 'reset'
                    ? tx(
                        lang,
                        'Tutakutumia link ya kurejesha password kwenye email yako.',
                        'We will send a password reset link to your email.'
                      )
                    : emailAction === 'register'
                      ? tx(
                          lang,
                          'Tumia email iliyohifadhiwa kwenye rekodi yako ya kikundi. Link ya uthibitisho itatumwa kwenye inbox yako.',
                          'Use the email registered on your group record. A verification link will be sent to your inbox.'
                        )
                      : tx(
                          lang,
                          'Mara ya kwanza? Bonyeza "Washa Akaunti" juu ili kutengeneza password yako.',
                          'First time here? Click "Activate Account" above to create your password.'
                        )}
                </p>

                <button
                  type="submit"
                  disabled={emailLoading || lockSeconds > 0}
                  className={`w-full h-11 px-5 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                    role === 'leader'
                      ? 'bg-gold-500 hover:bg-gold-400 text-navy-950'
                      : 'bg-navy-900 hover:bg-navy-800 text-white'
                  }`}
                >
                  {emailLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {emailAction === 'reset'
                    ? tx(lang, 'Tuma Link ya Kurejesha Password', 'Send Reset Link')
                    : emailAction === 'register'
                      ? tx(lang, 'Washa Akaunti Yangu', 'Activate My Account')
                      : role === 'leader'
                        ? tx(lang, 'Ingia Dashibodi ya Kiongozi', 'Sign In to Leader Dashboard')
                        : tx(lang, 'Ingia Kwenye Akaunti Yangu', 'Sign In to My Account')}
                  {!emailLoading && <ArrowRight className="w-4 h-4" />}
                </button>

                {emailAction === 'reset' && (
                  <button
                    type="button"
                    onClick={() => setEmailAction('signin')}
                    className="w-full text-center text-xs font-semibold text-slate-600 hover:text-navy-900"
                  >
                    {tx(lang, 'Rudi kwenye kuingia', 'Back to sign in')}
                  </button>
                )}
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 text-center text-xs text-slate-500">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-5">
          <span>M-KOBA Nyambono (NYASECO) · 2026/2027</span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => onOpenPolicy('privacy')}
              className="hover:text-navy-900 underline-offset-2 hover:underline transition-colors"
            >
              {tx(lang, 'Sera ya Faragha', 'Privacy Policy')}
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy('refund')}
              className="hover:text-navy-900 underline-offset-2 hover:underline transition-colors"
            >
              {tx(lang, 'Sera ya Marejesho', 'Refund Policy')}
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy('terms')}
              className="hover:text-navy-900 underline-offset-2 hover:underline transition-colors"
            >
              {tx(lang, 'Masharti ya Matumizi', 'Terms of Use')}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
