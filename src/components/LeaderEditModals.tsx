import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, UserPlus, X } from 'lucide-react';
import {
  calcMemberStats,
  fmtTSh,
  generateNextMemberId,
  getInitials,
  MONTH_LABEL,
  MONTH_SHORT,
  MONTHS,
} from '../data/store';
import {
  isValidEmailFormat,
  isValidPhoneFormat,
  isValidPinFormat,
  sanitizeEmail,
  sanitizeImageSrc,
  sanitizePhone,
} from '../lib/security';
import { MAX_RAW_PASSPORT_BYTES, PassportPhotoModal } from './PassportPhotoModal';
import { PasswordInput } from './PasswordInput';
import type {
  Member,
  MonthKey,
  PaymentMethod,
  PaymentType,
  TransactionRecord,
} from '../types';

interface EditMemberModalProps {
  member: Member;
  onSave: (updated: Member) => void;
  onClose: () => void;
}

export function EditMemberModal({ member, onSave, onClose }: EditMemberModalProps) {
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone || '');
  const [email, setEmail] = useState(member.email || '');
  const [contactError, setContactError] = useState('');
  const [kingilio, setKingilio] = useState(String(member.kingilio || 0));
  const [chukuliwa, setChukuliwa] = useState(String(member.chukuliwa || 0));
  const [rejeshwa, setRejeshwa] = useState(String(member.rejeshwa || 0));
  const [faini, setFaini] = useState(String(member.faini || 0));
  const [passport, setPassport] = useState(sanitizeImageSrc(member.passport));
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showPassportModal, setShowPassportModal] = useState(false);
  const [passportError, setPassportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [months, setMonths] = useState<Record<MonthKey, string>>(() => {
    const initial = {} as Record<MonthKey, string>;
    MONTHS.forEach((k) => {
      initial[k] = String(member.months[k] || 0);
    });
    return initial;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showPassportModal) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showPassportModal]);

  const handlePassportPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setPassportError('Tafadhali chagua picha ya JPG, PNG, WebP au GIF.');
      return;
    }
    if (file.size > MAX_RAW_PASSPORT_BYTES) {
      setPassportError('Picha ni kubwa mno (upeo 12MB).');
      return;
    }
    setPassportError('');
    setPendingFile(file);
    setShowPassportModal(true);
  };

  const buildCandidate = (): Member => {
    const numericMonths = {} as Record<MonthKey, number>;
    MONTHS.forEach((k) => {
      numericMonths[k] = Math.max(0, Number(months[k] || 0));
    });
    const cleanPhone = sanitizePhone(phone);
    const cleanEmail = sanitizeEmail(email);
    return {
      ...member,
      name: name.trim() || member.name,
      kingilio: Math.max(0, Number(kingilio || 0)),
      chukuliwa: Math.max(0, Number(chukuliwa || 0)),
      rejeshwa: Math.max(0, Number(rejeshwa || 0)),
      faini: Math.max(0, Number(faini || 0)),
      passport: sanitizeImageSrc(passport),
      months: numericMonths,
      phone: cleanPhone || undefined,
      email: cleanEmail || undefined,
    };
  };

  const previewStats = calcMemberStats(buildCandidate());

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (!isValidPhoneFormat(phone)) {
      setContactError('Namba ya simu si sahihi (mfano: 0712345678 au +255712345678).');
      return;
    }
    if (!isValidEmailFormat(email)) {
      setContactError('Barua pepe (Email) si sahihi.');
      return;
    }
    setContactError('');
    onSave(buildCandidate());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      {showPassportModal && (
        <PassportPhotoModal
          file={pendingFile}
          initialSrc={pendingFile ? undefined : passport}
          memberName={`${name.trim() || member.name} (${member.id})`}
          onSave={(dataUrl) => setPassport(dataUrl)}
          onRemove={passport ? () => setPassport('') : undefined}
          onClose={() => {
            setShowPassportModal(false);
            setPendingFile(null);
          }}
          onError={(msg) => setPassportError(msg)}
        />
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handlePassportPick}
      />
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-navy-900 truncate">
              Hariri Taarifa za Mwanachama
            </h3>
            <p className="text-xs text-slate-500 font-mono">
              {member.id} · Mabadiliko yanaingia moja kwa moja kwenye akaunti ya mhusika
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Funga"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Passport photo quick aligner */}
          <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="w-[54px] h-[72px] rounded-lg overflow-hidden border border-gold-500 bg-navy-900 text-white flex items-center justify-center font-display text-sm font-bold shrink-0">
              {passport ? (
                <img src={passport} alt={member.name} className="w-full h-full object-cover object-top" />
              ) : (
                getInitials(name || member.name)
              )}
            </div>
            <div className="flex-1 min-w-[180px] space-y-1.5">
              <p className="text-xs font-bold text-navy-900">Picha ya Passport (35×45mm)</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-[11px] font-semibold transition-colors"
                >
                  <Camera className="w-3 h-3" />
                  {passport ? 'Badili Picha' : 'Pakia Passport'}
                </button>
                {passport && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingFile(null);
                        setShowPassportModal(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition-colors"
                    >
                      Panga Upya
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassport('')}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 text-[11px] font-semibold transition-colors"
                    >
                      Ondoa
                    </button>
                  </>
                )}
              </div>
              {passportError && <p className="text-[11px] text-rose-700 font-medium">{passportError}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jina Kamili
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kingilio (TSh)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={kingilio}
                onChange={(e) => setKingilio(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Namba ya Simu (SMS)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mf: 0712345678"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Barua Pepe (Email)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Mf: jina@gmail.com"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
            {contactError && (
              <p className="sm:col-span-2 text-xs text-rose-700 font-medium">{contactError}</p>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-navy-900">
              Michango ya Kila Mwezi (TSh)
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {MONTHS.map((k) => (
                <div key={k}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {MONTH_SHORT[k]}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={months[k]}
                    onChange={(e) =>
                      setMonths((prev) => ({ ...prev, [k]: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mkopo (Chukuliwa)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={chukuliwa}
                onChange={(e) => setChukuliwa(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rejesho (Rejeshwa)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={rejeshwa}
                onChange={(e) => setRejeshwa(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ada / Faini
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={faini}
                onChange={(e) => setFaini(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Live Calculated Preview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
            <div>
              <p className="text-[11px] text-slate-500">Jumla Michango</p>
              <p className="font-mono tabular-nums font-bold text-emerald-700">
                {fmtTSh(previewStats.totalContrib)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Deni la Mkopo</p>
              <p className="font-mono tabular-nums font-bold text-amber-700">
                {fmtTSh(previewStats.loanDebt)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Malimbikizo</p>
              <p className="font-mono tabular-nums font-bold text-amber-700">
                {fmtTSh(previewStats.arrears)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Jumla Deni Lote</p>
              <p className="font-mono tabular-nums font-bold text-rose-700">
                {fmtTSh(previewStats.totalDebt)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            >
              Ghairi
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Hifadhi Mabadiliko
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface TransactionUpdatePayload {
  type: PaymentType;
  month: MonthKey;
  amount: number;
  method: PaymentMethod;
  ref: string;
  notes: string;
}

interface EditTransactionModalProps {
  tx: TransactionRecord;
  onSave: (txId: number, updates: TransactionUpdatePayload) => void;
  onClose: () => void;
}

function inferMonthFromTx(tx: TransactionRecord): MonthKey {
  if (tx.month) return tx.month;
  const match = MONTHS.find((k) => tx.label.includes(MONTH_LABEL[k]));
  return match || 'm12';
}

export function EditTransactionModal({
  tx,
  onSave,
  onClose,
}: EditTransactionModalProps) {
  const [type, setType] = useState<PaymentType>(tx.type);
  const [month, setMonth] = useState<MonthKey>(() => inferMonthFromTx(tx));
  const [amount, setAmount] = useState(String(tx.amount));
  const [method, setMethod] = useState<PaymentMethod>(
    (['M-Pesa', 'Airtel Money', 'Yas/Mixx', 'Benki', 'Fedha Taslimu'].includes(
      tx.method
    )
      ? tx.method
      : 'M-Pesa') as PaymentMethod
  );
  const [ref, setRef] = useState(tx.ref === '—' ? '' : tx.ref);
  const [notes, setNotes] = useState(tx.notes || '');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (numericAmount <= 0) return;
    onSave(tx.id, {
      type,
      month,
      amount: numericAmount,
      method,
      ref: ref.trim() || '—',
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-navy-900">
              Hariri Muamala
            </h3>
            <p className="text-xs text-slate-500 truncate">
              {tx.memberId} · {tx.memberName} ({tx.dateText})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Funga"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 bg-gold-50 border border-gold-500/30 rounded-lg p-3">
            Ukibadili muamala huu, salio na risiti ya mwanachama husasishwa moja kwa moja
            kwenye mfumo.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Aina ya Malipo
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PaymentType)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="mchango">Mchango wa Mwezi</option>
                <option value="rejesho">Rejesho la Mkopo</option>
                <option value="mkopo">Mkopo Mpya</option>
                <option value="faini">Ada / Faini</option>
              </select>
            </div>

            {type === 'mchango' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mwezi
                </label>
                <select
                  value={month}
                  onChange={(e) => setMonth(e.target.value as MonthKey)}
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
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Njia ya Malipo
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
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
                Msimbo wa Muamala
              </label>
              <input
                type="text"
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                placeholder="Mf: SJ823K9L"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Maelezo (Hiari)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Sababu ya marekebisho au maelezo..."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            >
              Ghairi
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Hifadhi Marekebisho
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface NewMemberPayload {
  id: string;
  name: string;
  phone: string;
  email: string;
  kingilio: number;
  pin: string;
  m8Paid: number;
  isLeader: boolean;
  leaderPin: string;
}

interface AddMemberModalProps {
  existingMembers: Member[];
  onAdd: (payload: NewMemberPayload) => boolean;
  onClose: () => void;
}

export function AddMemberModal({ existingMembers, onAdd, onClose }: AddMemberModalProps) {
  const [id, setId] = useState(() => generateNextMemberId(existingMembers));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [kingilio, setKingilio] = useState('10000');
  const [m8Paid, setM8Paid] = useState('0');
  const [pin, setPin] = useState('1234');
  const [isLeader, setIsLeader] = useState(false);
  const [leaderPin, setLeaderPin] = useState('2026');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedId = id.trim().toUpperCase();
    const cleanedName = name.trim();
    const cleanedPin = pin.trim();
    const cleanedLeaderPin = leaderPin.trim();

    if (!/^MK-\d{3}$/.test(cleanedId)) {
      setError('ID lazima iwe katika muundo MK-XXX (mfano: MK-032).');
      return;
    }
    if (existingMembers.some((m) => m.id === cleanedId)) {
      setError(`ID ${cleanedId} tayari inatumika na mwanachama mwingine.`);
      return;
    }
    if (cleanedName.length < 3) {
      setError('Tafadhali andika jina kamili la mwanachama.');
      return;
    }
    if (!isValidPinFormat(cleanedPin)) {
      setError('PIN ya mwanachama iwe na tarakimu 4 hadi 8 pekee.');
      return;
    }
    if (isLeader && !isValidPinFormat(cleanedLeaderPin)) {
      setError('PIN ya kiongozi iwe na tarakimu 4 hadi 8 pekee.');
      return;
    }
    if (!isValidPhoneFormat(phone)) {
      setError('Namba ya simu si sahihi (mfano: 0712345678).');
      return;
    }
    if (!isValidEmailFormat(email)) {
      setError('Barua pepe (Email) si sahihi.');
      return;
    }

    setError('');
    const ok = onAdd({
      id: cleanedId,
      name: cleanedName,
      phone: sanitizePhone(phone),
      email: sanitizeEmail(email),
      kingilio: Math.max(0, Number(kingilio || 0)),
      m8Paid: Math.max(0, Number(m8Paid || 0)),
      pin: cleanedPin,
      isLeader,
      leaderPin: cleanedLeaderPin,
    });
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-navy-900">
              Ongeza Mwanachama Mpya
            </h3>
            <p className="text-xs text-slate-500">
              Mwanachama mpya ataingia moja kwa moja kwenye orodha ya kikundi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Funga"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Member ID
              </label>
              <input
                type="text"
                required
                value={id}
                onChange={(e) => setId(e.target.value.toUpperCase())}
                placeholder="MK-032"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jina Kamili
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mf: Amina Juma"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Namba ya Simu (SMS · Hiari)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mf: 0712345678"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Barua Pepe (Email · Hiari)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Mf: jina@gmail.com"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kingilio (TSh)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={kingilio}
                onChange={(e) => setKingilio(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Malipo ya M8 (Hiari)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={m8Paid}
                onChange={(e) => setM8Paid(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PIN ya Mwanachama
              </label>
              <PasswordInput
                inputMode="numeric"
                required
                minLength={4}
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-navy-900 cursor-pointer">
              <input
                type="checkbox"
                checked={isLeader}
                onChange={(e) => setIsLeader(e.target.checked)}
                className="rounded border-slate-300 text-navy-900 focus:ring-navy-900"
              />
              Teua mwanachama huyu kama Kiongozi pia
            </label>
            {isLeader && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  PIN ya Kiongozi (tarakimu 4–8)
                </label>
                <PasswordInput
                  inputMode="numeric"
                  required={isLeader}
                  minLength={4}
                  maxLength={8}
                  value={leaderPin}
                  onChange={(e) => setLeaderPin(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            >
              Ghairi
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Ongeza Mwanachama
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

