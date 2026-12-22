import { Globe } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

interface LanguageToggleProps {
  className?: string;
}

export function LanguageToggle({ className = '' }: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      className={`inline-flex items-center rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold shrink-0 ${className}`}
      role="group"
      aria-label={lang === 'en' ? 'Select language' : 'Chagua lugha'}
    >
      <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-1 shrink-0" />
      <button
        type="button"
        onClick={() => setLang('sw')}
        aria-pressed={lang === 'sw'}
        className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap ${
          lang === 'sw'
            ? 'bg-navy-900 text-white'
            : 'text-slate-600 hover:text-navy-900 hover:bg-slate-100'
        }`}
      >
        SW
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap ${
          lang === 'en'
            ? 'bg-navy-900 text-white'
            : 'text-slate-600 hover:text-navy-900 hover:bg-slate-100'
        }`}
      >
        EN
      </button>
    </div>
  );
}
