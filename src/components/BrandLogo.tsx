import React, { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'sm' }) => {
  const [imgError, setImgError] = useState(false);

  const dim =
    size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : size === 'md'
      ? 'w-10 h-10 rounded-xl'
      : 'w-8 h-8 rounded-lg';

  if (imgError) {
    return (
      <div
        className={`${dim} shrink-0 bg-[#0B0F1B] border border-cyan-400/40 flex items-center justify-center select-none shadow-sm`}
        role="img"
        aria-label="Make Brilliant"
      >
        <svg viewBox="0 0 64 64" className="w-4/5 h-4/5" fill="none">
          <path
            d="M22 44 C24 36 22 26 30 19 L34 14 L36 19 C41 21 45 25 47 30 L42 34 C38 30 34 32 34 36 C34 40 38 42 42 44 Z"
            fill="#F8FAFC"
          />
          <rect x="19" y="46" width="26" height="5" rx="2.5" fill="#22D3EE" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={`${import.meta.env.BASE_URL}logo.png?v=2`}
      alt="Make Brilliant"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${dim} shrink-0 object-cover select-none shadow-sm ring-1 ring-slate-200/60 dark:ring-cyan-400/30 bg-[#0B0F1B]`}
    />
  );
};
