import React, { useEffect, useState } from 'react';
import {
  Atom,
  BookOpen,
  Calculator,
  Compass,
  Layers,
  Palette,
} from 'lucide-react';
import { getAlternativeDriveImageUrl } from '../lib/mpiUtils';

interface WorkPreviewImageProps {
  src: string;
  originalDriveUrl?: string;
  alt: string;
  title: string;
  category: string;
  compact?: boolean;
  className?: string;
}

interface CategoryVisualTheme {
  bgClass: string;
  accentTextClass: string;
  iconBgClass: string;
  strokeColor: string;
  kicker: string;
  Icon: React.ComponentType<{ className?: string }>;
  pattern: 'orbital' | 'grid' | 'editorial' | 'meridian' | 'prism' | 'mosaic';
}

function getCategoryVisualTheme(category: string): CategoryVisualTheme {
  switch (category) {
    case 'Matematika':
      return {
        bgClass: 'bg-gradient-to-br from-[#F0F9FF] via-[#F8FAFC] to-[#E0F2FE]',
        accentTextClass: 'text-sky-800',
        iconBgClass: 'bg-white border-sky-200/80 text-sky-700',
        strokeColor: 'rgba(2, 132, 199, 0.14)',
        kicker: 'MATEMATIKA INTERAKTIF',
        Icon: Calculator,
        pattern: 'grid',
      };
    case 'IPA & Sains':
      return {
        bgClass: 'bg-gradient-to-br from-[#EFF6FF] via-[#F8FAFC] to-[#DBEAFE]',
        accentTextClass: 'text-blue-800',
        iconBgClass: 'bg-white border-blue-200/80 text-blue-700',
        strokeColor: 'rgba(29, 78, 216, 0.13)',
        kicker: 'EKSPLORASI SAINS & STEM',
        Icon: Atom,
        pattern: 'orbital',
      };
    case 'Bahasa & Literasi':
      return {
        bgClass: 'bg-gradient-to-br from-[#FFFBEB] via-[#FAFAF9] to-[#FEF3C7]',
        accentTextClass: 'text-amber-800',
        iconBgClass: 'bg-white border-amber-200/80 text-amber-700',
        strokeColor: 'rgba(180, 83, 9, 0.13)',
        kicker: 'BAHASA & LITERASI DIGITAL',
        Icon: BookOpen,
        pattern: 'editorial',
      };
    case 'IPS & Sejarah':
      return {
        bgClass: 'bg-gradient-to-br from-[#ECFDF5] via-[#F8FAFC] to-[#D1FAE5]',
        accentTextClass: 'text-emerald-800',
        iconBgClass: 'bg-white border-emerald-200/80 text-emerald-700',
        strokeColor: 'rgba(4, 120, 87, 0.13)',
        kicker: 'IPS, BUDAYA & SEJARAH',
        Icon: Compass,
        pattern: 'meridian',
      };
    case 'Seni & Vokasi':
      return {
        bgClass: 'bg-gradient-to-br from-[#FFF1F2] via-[#FAF8F8] to-[#FFE4E6]',
        accentTextClass: 'text-rose-800',
        iconBgClass: 'bg-white border-rose-200/80 text-rose-700',
        strokeColor: 'rgba(190, 18, 60, 0.12)',
        kicker: 'SENI, KREASI & VOKASI',
        Icon: Palette,
        pattern: 'prism',
      };
    default:
      return {
        bgClass: 'bg-gradient-to-br from-[#F1F5F9] via-[#F8FAFC] to-[#E2E8F0]',
        accentTextClass: 'text-slate-700',
        iconBgClass: 'bg-white border-slate-200 text-slate-700',
        strokeColor: 'rgba(51, 65, 85, 0.12)',
        kicker: 'MEDIA PEMBELAJARAN',
        Icon: Layers,
        pattern: 'mosaic',
      };
  }
}

const CategoryPatternBackdrop: React.FC<{
  pattern: CategoryVisualTheme['pattern'];
  strokeColor: string;
}> = ({ pattern, strokeColor }) => {
  switch (pattern) {
    case 'orbital':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 300"
          className="absolute inset-0 w-full h-full pointer-events-none"
          fill="none"
        >
          <circle cx="330" cy="40" r="110" stroke={strokeColor} strokeWidth="1.2" />
          <circle cx="330" cy="40" r="70" stroke={strokeColor} strokeWidth="1.2" strokeDasharray="4 5" />
          <circle cx="55" cy="255" r="85" stroke={strokeColor} strokeWidth="1.2" />
          <ellipse
            cx="200"
            cy="150"
            rx="165"
            ry="68"
            transform="rotate(-14 200 150)"
            stroke={strokeColor}
            strokeWidth="1.1"
          />
        </svg>
      );
    case 'grid':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 300"
          className="absolute inset-0 w-full h-full pointer-events-none"
          fill="none"
        >
          <path
            d="M0 75H400M0 150H400M0 225H400M100 0V300M200 0V300M300 0V300"
            stroke={strokeColor}
            strokeWidth="1"
          />
          <path
            d="M30 245Q140 60 240 165T380 55"
            stroke={strokeColor}
            strokeWidth="2"
          />
          <polygon points="320,210 365,265 275,265" stroke={strokeColor} strokeWidth="1.5" />
        </svg>
      );
    case 'editorial':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 300"
          className="absolute inset-0 w-full h-full pointer-events-none"
          fill="none"
        >
          <rect x="260" y="24" width="110" height="145" rx="8" stroke={strokeColor} strokeWidth="1.4" />
          <path d="M278 55H352M278 78H342M278 101H350M278 124H328" stroke={strokeColor} strokeWidth="1.4" />
          <circle cx="48" cy="245" r="72" stroke={strokeColor} strokeWidth="1.3" />
        </svg>
      );
    case 'meridian':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 300"
          className="absolute inset-0 w-full h-full pointer-events-none"
          fill="none"
        >
          <circle cx="320" cy="230" r="115" stroke={strokeColor} strokeWidth="1.3" />
          <ellipse cx="320" cy="230" rx="58" ry="115" stroke={strokeColor} strokeWidth="1.1" />
          <path d="M205 230H400M220 175H400M220 285H400" stroke={strokeColor} strokeWidth="1" />
          <path d="M25 60Q90 35 155 68T270 50" stroke={strokeColor} strokeWidth="1.4" strokeDasharray="5 5" />
        </svg>
      );
    case 'prism':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 300"
          className="absolute inset-0 w-full h-full pointer-events-none"
          fill="none"
        >
          <polygon points="315,28 380,145 250,145" stroke={strokeColor} strokeWidth="1.5" />
          <polygon points="280,68 345,185 215,185" stroke={strokeColor} strokeWidth="1.2" />
          <circle cx="65" cy="240" r="65" stroke={strokeColor} strokeWidth="1.3" />
        </svg>
      );
    default:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 300"
          className="absolute inset-0 w-full h-full pointer-events-none"
          fill="none"
        >
          <rect x="268" y="26" width="96" height="96" rx="14" stroke={strokeColor} strokeWidth="1.4" />
          <rect x="292" y="50" width="96" height="96" rx="14" stroke={strokeColor} strokeWidth="1.1" />
          <circle cx="52" cy="248" r="68" stroke={strokeColor} strokeWidth="1.2" />
        </svg>
      );
  }
};

export const WorkPreviewImage: React.FC<WorkPreviewImageProps> = ({
  src,
  originalDriveUrl,
  alt,
  title,
  category,
  compact = false,
  className = '',
}) => {
  const [currentSrc, setCurrentSrc] = useState(src);
  const [triedFallback, setTriedFallback] = useState(false);
  const [hasError, setHasError] = useState(!src);

  useEffect(() => {
    setCurrentSrc(src);
    setTriedFallback(false);
    setHasError(!src);
  }, [src, originalDriveUrl]);

  const handleImageError = () => {
    if (!triedFallback) {
      const altUrl = getAlternativeDriveImageUrl(originalDriveUrl || src);
      if (altUrl && altUrl !== currentSrc) {
        setTriedFallback(true);
        setCurrentSrc(altUrl);
        return;
      }
    }
    setHasError(true);
  };

  if (hasError || !currentSrc) {
    const theme = getCategoryVisualTheme(category);
    const { Icon } = theme;

    if (compact) {
      return (
        <div
          className={`w-full h-full relative overflow-hidden ${theme.bgClass} flex items-center justify-center select-none ${className}`}
        >
          <div className={`w-7 h-7 rounded-md border flex items-center justify-center shadow-2xs ${theme.iconBgClass}`}>
            <Icon className="w-3.5 h-3.5" />
          </div>
        </div>
      );
    }

    return (
      <div
        className={`w-full h-full relative overflow-hidden ${theme.bgClass} p-6 flex flex-col justify-between text-left select-none ${className}`}
      >
        <CategoryPatternBackdrop pattern={theme.pattern} strokeColor={theme.strokeColor} />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shadow-xs ${theme.iconBgClass}`}>
            <Icon className="w-5 h-5" />
          </div>
          <span className={`text-[10px] font-mono font-medium tracking-[0.14em] uppercase ${theme.accentTextClass}`}>
            {theme.kicker}
          </span>
        </div>

        <div className="relative z-10 mt-auto pt-4">
          <div className="w-8 h-[2px] bg-slate-900/15 mb-2.5" />
          <p className="text-base sm:text-[17px] font-bold font-display text-slate-900 leading-snug line-clamp-2 text-balance">
            {title}
          </p>
        </div>
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={handleImageError}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};
