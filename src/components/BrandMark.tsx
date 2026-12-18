import React, { useState } from 'react';
import logoImageUrl from '../assets/images/brick_kiln_logo_1797576603126.jpg';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  alt?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 'sm',
  alt = 'ইটভাটা লেজার লোগো',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden bg-[#0F172A] border border-slate-200/80 dark:border-slate-700 flex items-center justify-center`}
    >
      {!imgFailed ? (
        <img
          src={logoImageUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover scale-115"
        />
      ) : (
        <svg viewBox="0 0 64 64" className="w-3/4 h-3/4" aria-hidden="true">
          <rect x="10" y="14" width="44" height="36" rx="4" fill="none" stroke="#F59E0B" strokeWidth="3.5" />
          <rect x="18" y="24" width="12" height="7" rx="1" fill="#EA580C" />
          <rect x="34" y="24" width="12" height="7" rx="1" fill="#F59E0B" />
          <rect x="18" y="34" width="16" height="7" rx="1" fill="#F59E0B" />
          <path d="M36 37l5 5 11-11" fill="none" stroke="#10B981" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
};
