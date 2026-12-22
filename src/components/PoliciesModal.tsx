import { useEffect } from 'react';
import { FileText, RotateCcw, Shield, X } from 'lucide-react';
import { tx, useLanguage } from '../lib/i18n';

export type PolicyTab = 'privacy' | 'refund' | 'terms';

interface PoliciesModalProps {
  activeTab: PolicyTab | null;
  onChangeTab: (tab: PolicyTab) => void;
  onClose: () => void;
}

const TABS: Array<{ id: PolicyTab; sw: string; en: string; icon: typeof Shield }> = [
  { id: 'privacy', sw: 'Sera ya Faragha', en: 'Privacy Policy', icon: Shield },
  { id: 'refund', sw: 'Sera ya Marejesho', en: 'Refund Policy', icon: RotateCcw },
  { id: 'terms', sw: 'Masharti ya Matumizi', en: 'Terms of Use', icon: FileText },
];

export function PoliciesModal({ activeTab, onChangeTab, onClose }: PoliciesModalProps) {
  const { lang } = useLanguage();
  useEffect(() => {
    if (!activeTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, onClose]);

  if (!activeTab) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-950/65 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-navy-900 text-white flex items-center justify-between gap-3">
          <div>
            <h2 id="policy-modal-title" className="font-display text-base font-bold">
              {tx(
                lang,
                'Sera na Masharti ya M-KOBA Nyambono (NYASECO)',
                'Policies & Terms — M-KOBA Nyambono (NYASECO)'
              )}
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {tx(
                lang,
                'Mzunguko 2026/2027 · Mwongozo wa faragha, marejesho na matumizi salama',
                'Cycle 2026/2027 · Privacy, refund, and safe-use guidelines'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx(lang, 'Funga dirisha', 'Close dialog')}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-2">
          {TABS.map(({ id, sw, en, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'border-navy-900 text-navy-900 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-navy-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tx(lang, sw, en)}
            </button>
          ))}
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
          {activeTab === 'privacy' && (
            <>
              <h3 className="font-display text-base font-bold text-navy-900">
                1. Sera ya Faragha (Privacy Policy)
              </h3>
              <p>
                Mfumo wa <strong>M-KOBA Nyambono (NYASECO)</strong> unalinda faragha ya kila
                mwanachama. Taarifa za binafsi zinazohifadhiwa ni jina, namba ya uanachama,
                namba ya simu na barua pepe (hiari), picha ya pasipoti (hiari), michango,
                mikopo, marejesho na risiti.
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Faragha ya Madeni na Kiasi:</strong> Ukurasa wa matangazo ya jumla na
                  Live Feed hauonyeshi kiasi cha mchango wala deni binafsi la mwanachama yeyote.
                </li>
                <li>
                  <strong>Matumizi ya Simu &amp; Barua Pepe:</strong> Hutumika pekee kutuma
                  vikumbusho vya michango, matangazo rasmi ya kikundi, majibu ya maombi, na
                  risiti za malipo kwa idhini ya viongozi.
                </li>
                <li>
                  <strong>Uunganishaji wa Google &amp; Gmail:</strong> Ruhusa ya Gmail hutumika
                  pekee wakati kiongozi anapothibitisha kutuma barua pepe. Mfumo hauhifadhi
                  tokeni ya Google kwenye kumbukumbu ya kudumu ya kifaa.
                </li>
                <li>
                  <strong>Ujumbe wa M-Pesa / M-Koba:</strong> Ujumbe unaobandikwa kuchambua
                  muamala huchakatwa ndani ya kifaa pekee bila kuunganishwa na mtandao wa
                  Vodacom. Mfumo huhifadhi alama ya kipekee ya kuzuia kurudia muamala pekee.
                </li>
                <li>
                  <strong>Haki ya Mwanachama:</strong> Mwanachama ana haki ya kuona taarifa
                  zake, kusasisha namba ya simu, barua pepe au picha ya pasipoti, na kuomba
                  marekebisho kupitia viongozi wa kikundi.
                </li>
              </ul>
            </>
          )}

          {activeTab === 'refund' && (
            <>
              <h3 className="font-display text-base font-bold text-navy-900">
                2. Sera ya Marejesho na Marekebisho (Refund Policy)
              </h3>
              <p>
                Kwa kuwa mfumo huu ni daftari la kielektroniki la kikundi cha M-KOBA, fedha
                halisi zinatunzwa kwenye akaunti rasmi ya kikundi (M-Koba / Benki) na{' '}
                <strong>sio</strong> ndani ya tovuti hii.
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Malipo Yaliyorekodiwa Kimakosa:</strong> Mwanachama akiona kosa
                  kwenye mchango, rejesho, au deni lake, anapaswa kutuma ombi kupitia sehemu ya{' '}
                  <strong>Maombi</strong> akiambatanisha kiasi na uthibitisho wa muamala.
                </li>
                <li>
                  <strong>Miamala Iliyorudiwa:</strong> Mfumo hukataa kiotomatiki miamala
                  yenye msimbo (Ref), SMS, au mchanganyiko wa simu + kiasi + tarehe &amp; muda
                  uliokwisha ingizwa. Ikiwa malipo halisi yalilipwa mara mbili kwa bahati
                  mbaya kwenye akaunti ya kikundi, viongozi watahakiki taarifa ya akaunti kabla
                  ya kurudisha au kuhamisha kwenda mwezi unaofuata.
                </li>
                <li>
                  <strong>Uthibitisho na Ukaguzi:</strong> Marekebisho au kufuta muamala
                  hufanywa na viongozi walioidhinishwa pekee na kila hatua hurekodiwa kwenye{' '}
                  <strong>Kumbukumbu za Ukaguzi (Audit Log)</strong>.
                </li>
                <li>
                  <strong>Muda wa Kushughulikia:</strong> Maombi ya masahihisho au marejesho
                  yatashughulikiwa ndani ya siku 3 hadi 7 za kazi baada ya viongozi kuthibitisha
                  muamala halisi kwenye akaunti ya kikundi.
                </li>
              </ul>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <h3 className="font-display text-base font-bold text-navy-900">
                3. Masharti ya Matumizi (Terms of Use)
              </h3>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Usiri wa PIN:</strong> Kila mwanachama na kiongozi anawajibika kulinda
                  PIN yake binafsi na kutoshiriki na mtu mwingine. Mfumo hufunga akaunti
                  kiotomatiki baada ya muda wa kutotumika ili kulinda vifaa vya pamoja.
                </li>
                <li>
                  <strong>Uadilifu wa Taarifa:</strong> Viongozi wanapaswa kuhakiki ujumbe
                  rasmi wa muamala kabla ya kubonyeza <em>Tuma na Hifadhi</em>. Hairuhusiwi
                  kuingiza miamala isiyo halali au ya kughushi.
                </li>
                <li>
                  <strong>Uchaguzi na Muda wa Uongozi:</strong> Upatikanaji wa zana za uongozi
                  unahusu viongozi waliochaguliwa pekee. Muda wa uongozi ukifika, akaunti
                  inarudishwa kuwa ya mwanachama wa kawaida huku rekodi za kifedha zikibaki
                  salama.
                </li>
                <li>
                  <strong>Nakala za Akiba (Backup):</strong> Viongozi wanashauriwa kupakua
                  ripoti ya Excel na nakala ya JSON mara kwa mara kila mwisho wa mwezi kwa
                  usalama wa ziada wa kumbukumbu za kikundi.
                </li>
                <li>
                  <strong>Katiba ya Kikundi:</strong> Masharti haya yanafanya kazi pamoja na
                  Katiba na Kanuni rasmi za <strong>M-KOBA Nyambono (NYASECO)</strong>.
                </li>
              </ul>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            {tx(
              lang,
              'Imesasishwa: Desemba 2026 · M-KOBA Nyambono (NYASECO)',
              'Updated: December 2026 · M-KOBA Nyambono (NYASECO)'
            )}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold transition-colors"
          >
            {tx(lang, 'Nimeelewa', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
}
