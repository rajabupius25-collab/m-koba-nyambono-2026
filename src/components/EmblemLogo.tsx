import { sanitizeImageSrc } from '../lib/security';

export const OFFICIAL_LOGO_URL = '/assets/aistudio/Screenshot_20261209_071010_WhatsApp_8762dad7.jpg';

interface EmblemLogoProps {
  logo?: string;
  className?: string;
}

export function EmblemLogo({ logo, className = 'w-12 h-12' }: EmblemLogoProps) {
  const safeCustomLogo = sanitizeImageSrc(logo);
  const src = safeCustomLogo || OFFICIAL_LOGO_URL;

  return (
    <div
      className={`${className} rounded-full bg-white overflow-hidden border border-gold-500 shrink-0 flex items-center justify-center shadow-xs`}
    >
      <img
        src={src}
        alt="Nembo ya NYAMBONO SEC Class of 2016"
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover rounded-full ${safeCustomLogo ? '' : 'scale-[1.12]'}`}
      />
    </div>
  );
}

interface LogoWatermarkProps {
  logo?: string;
  className?: string;
}

export function LogoWatermark({
  logo,
  className = 'w-72 h-72 opacity-[0.06]',
}: LogoWatermarkProps) {
  const safeCustomLogo = sanitizeImageSrc(logo);
  const src = safeCustomLogo || OFFICIAL_LOGO_URL;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none rounded-full overflow-hidden flex items-center justify-center ${className}`}
    >
      <img
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover rounded-full mix-blend-multiply ${safeCustomLogo ? '' : 'scale-[1.12]'}`}
      />
    </div>
  );
}
