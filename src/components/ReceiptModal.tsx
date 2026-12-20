import { useEffect } from 'react';
import { Printer, Share2, X } from 'lucide-react';
import {
  buildWhatsAppLink,
  calcMemberStats,
  fmtTSh,
  MONTH_LABEL,
} from '../data/store';
import { sanitizeImageSrc } from '../lib/security';
import type { Member, PrintableDocument } from '../types';
import { EmblemLogo, LogoWatermark } from './EmblemLogo';

interface ReceiptModalProps {
  doc: PrintableDocument | null;
  logo: string;
  members: Member[];
  onClose: () => void;
}

export function ReceiptModal({ doc, logo, members, onClose }: ReceiptModalProps) {
  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, onClose]);

  if (!doc) return null;

  const timestamp = new Date().toLocaleString('sw-TZ');
  const memberPassport = doc.member ? sanitizeImageSrc(doc.member.passport) : '';

  const renderBody = () => {
    if (doc.kind === 'tx-receipt' && doc.tx && doc.member) {
      const st = calcMemberStats(doc.member);
      return (
        <dl className="divide-y divide-slate-100 text-sm">
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Mwanachama</dt>
            <dd className="font-semibold text-navy-900 text-right">
              {doc.member.name} ({doc.member.id})
            </dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Aina ya Malipo</dt>
            <dd className="font-medium text-slate-800 text-right">{doc.tx.label}</dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Kiasi</dt>
            <dd className="font-mono font-bold tabular-nums text-emerald-700 text-right">
              {fmtTSh(doc.tx.amount)}
            </dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Njia ya Malipo</dt>
            <dd className="font-medium text-slate-800 text-right">{doc.tx.method}</dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Msimbo wa Muamala</dt>
            <dd className="font-mono text-xs text-slate-800 text-right">{doc.tx.ref}</dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Tarehe</dt>
            <dd className="text-slate-800 text-right">{doc.tx.dateText}</dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Aliyerekodi</dt>
            <dd className="text-slate-800 text-right">{doc.tx.by}</dd>
          </div>
          {doc.tx.notes && (
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500">Maelezo</dt>
              <dd className="text-slate-700 text-right max-w-[60%]">{doc.tx.notes}</dd>
            </div>
          )}
          <div className="pt-3 mt-1 flex justify-between gap-4 border-t border-slate-200">
            <dt className="font-semibold text-rose-700">Baki ya Deni Lote</dt>
            <dd className="font-mono font-bold tabular-nums text-rose-700 text-right">
              {fmtTSh(st.totalDebt)}
            </dd>
          </div>
        </dl>
      );
    }

    if (doc.kind === 'member-summary' && doc.member) {
      const m = doc.member;
      const st = calcMemberStats(m);
      return (
        <dl className="divide-y divide-slate-100 text-sm">
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Mwanachama</dt>
            <dd className="font-semibold text-navy-900 text-right">
              {m.name} ({m.id})
            </dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Jumla ya Michango (M8–M4)</dt>
            <dd className="font-mono font-semibold tabular-nums text-emerald-700 text-right">
              {fmtTSh(st.totalContrib)}
            </dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Mkopo M-KOBA (Chuk / Rej)</dt>
            <dd className="font-mono tabular-nums text-slate-800 text-right">
              {fmtTSh(m.chukuliwa)} / {fmtTSh(m.rejeshwa)}
            </dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Deni la Mkopo</dt>
            <dd className="font-mono tabular-nums text-slate-800 text-right">
              {fmtTSh(st.loanDebt)}
            </dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Malimbikizo (M9–M12)</dt>
            <dd className="font-mono tabular-nums text-amber-700 text-right">
              {fmtTSh(st.arrears)}
            </dd>
          </div>
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-slate-500">Ada / Faini</dt>
            <dd className="font-mono tabular-nums text-slate-800 text-right">
              {fmtTSh(st.fines)}
            </dd>
          </div>
          <div className="pt-3 mt-1 flex justify-between gap-4 border-t border-slate-200">
            <dt className="font-bold text-rose-700">Jumla ya Deni Lote</dt>
            <dd className="font-mono text-base font-bold tabular-nums text-rose-700 text-right">
              {fmtTSh(st.totalDebt)}
            </dd>
          </div>
        </dl>
      );
    }

    const sel = doc.reportMonth || 'all';
    const totalCol = members.reduce((sum, m) => {
      const st = calcMemberStats(m);
      return sum + (sel === 'all' ? st.totalContrib : Number(m.months[sel] || 0));
    }, 0);
    const totalDebtCol = members.reduce((sum, m) => sum + calcMemberStats(m).totalDebt, 0);

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-navy-900 text-slate-600">
              <th className="py-2 pr-2 font-semibold">ID</th>
              <th className="py-2 pr-2 font-semibold">Jina</th>
              <th className="py-2 pr-2 font-semibold text-right">
                {sel === 'all' ? 'Michango' : MONTH_LABEL[sel]}
              </th>
              <th className="py-2 font-semibold text-right">Deni Lote</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {members.map((m) => {
              const st = calcMemberStats(m);
              return (
                <tr key={m.id}>
                  <td className="py-1.5 pr-2 font-mono text-[11px] text-slate-500">{m.id}</td>
                  <td className="py-1.5 pr-2 font-medium text-navy-900">{m.name}</td>
                  <td className="py-1.5 pr-2 font-mono tabular-nums text-right text-slate-800">
                    {fmtTSh(sel === 'all' ? st.totalContrib : Number(m.months[sel] || 0))}
                  </td>
                  <td className="py-1.5 font-mono tabular-nums text-right font-semibold text-rose-700">
                    {fmtTSh(st.totalDebt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-navy-900 font-bold">
              <td colSpan={2} className="py-2 text-navy-900">
                Jumla ({members.length} Wanachama)
              </td>
              <td className="py-2 pr-2 font-mono tabular-nums text-right text-emerald-700">
                {fmtTSh(totalCol)}
              </td>
              <td className="py-2 font-mono tabular-nums text-right text-rose-700">
                {fmtTSh(totalDebtCol)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-doc-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white rounded-2xl border border-slate-200 shadow-2xl w-full overflow-hidden animate-fade-in ${
          doc.kind === 'monthly-report' ? 'max-w-2xl' : 'max-w-lg'
        }`}
      >
        <div id="printArea" className="relative p-6 space-y-4 overflow-hidden">
          <LogoWatermark
            logo={logo}
            className="w-64 h-64 opacity-[0.075] absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0"
          />
          <div className="relative z-10 flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <EmblemLogo logo={logo} className="w-12 h-12" />
              <div>
                <h3 id="modal-doc-title" className="font-display font-bold text-navy-900 text-base">
                  {doc.title}
                </h3>
                <p className="text-xs text-slate-500">
                  M-KOBA Nyambono (NYASECO) · Mzunguko 2026/2027
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 shrink-0">
              {memberPassport && doc.member && (
                <div className="w-[45px] h-[60px] rounded-md overflow-hidden border border-gold-500 bg-white shadow-xs">
                  <img
                    src={memberPassport}
                    alt={doc.member.name}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Funga dirisha"
                className="no-print p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="relative z-10 max-h-[60vh] overflow-y-auto pr-1">{renderBody()}</div>

          <div className="relative z-10 pt-3 border-t border-dashed border-slate-300 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
            <span>
              Imetolewa: <strong className="text-slate-700">{timestamp}</strong>
            </span>
            <span className="font-mono">NYASECO · M-KOBA 2026/2027</span>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 no-print">
          {doc.waText && (
            <a
              href={buildWhatsAppLink(doc.waText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              Tuma WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Chapisha / PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Funga
          </button>
        </div>
      </div>
    </div>
  );
}
