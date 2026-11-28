import React, { useEffect, useState } from 'react';
import { MonitorPlay } from 'lucide-react';
import { getAlternativeDriveImageUrl } from '../lib/mpiUtils';

interface WorkPreviewImageProps {
  src: string;
  originalDriveUrl?: string;
  alt: string;
  title: string;
  category: string;
  className?: string;
}

export const WorkPreviewImage: React.FC<WorkPreviewImageProps> = ({
  src,
  originalDriveUrl,
  alt,
  title,
  category,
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
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50 flex flex-col items-center justify-center p-6 text-center select-none ${className}`}
      >
        <div className="w-11 h-11 rounded-lg bg-white border border-slate-200 text-blue-700 flex items-center justify-center mb-3 shadow-xs">
          <MonitorPlay className="w-5 h-5" />
        </div>
        <p className="text-xs font-medium text-slate-500 mb-1">{category}</p>
        <p className="text-sm font-semibold text-slate-800 line-clamp-2 max-w-[24ch] text-balance">
          {title}
        </p>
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
