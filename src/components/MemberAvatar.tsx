import React, { useState } from 'react';

interface MemberAvatarProps {
  name: string;
  avatarUrl?: string;
  customAvatarDataUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const PRESET_AVATARS = [
  { id: 'morphy', labelAr: 'بول مورفي', labelEn: 'Paul Morphy', src: '/src/assets/images/gm_paul_morphy_1797094452924.jpg' },
  { id: 'tal', labelAr: 'ميخائيل تال', labelEn: 'Mikhail Tal', src: '/src/assets/images/gm_mikhail_tal_1797094454869.jpg' },
  { id: 'fischer', labelAr: 'بوبي فيشر', labelEn: 'Bobby Fischer', src: '/src/assets/images/gm_bobby_fischer_1797094455335.jpg' },
  { id: 'kasparov', labelAr: 'غاري كاسباروف', labelEn: 'Garry Kasparov', src: '/src/assets/images/gm_garry_kasparov_1797094454264.jpg' },
  { id: 'carlsen', labelAr: 'ماغنوس كارلسن', labelEn: 'Magnus Carlsen', src: '/src/assets/images/gm_magnus_carlsen_1797094459358.jpg' },
];

export function resolveAssetUrl(path: string): string {
  if (path.startsWith('/src/assets/images/')) {
    return `${import.meta.env.BASE_URL}${path.slice(1)}`;
  }
  return path;
}

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  name,
  avatarUrl,
  customAvatarDataUrl,
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const resolvedSrc =
    avatarUrl === 'custom' && customAvatarDataUrl
      ? customAvatarDataUrl
      : avatarUrl &&
        avatarUrl !== 'custom' &&
        (avatarUrl.startsWith('https://') || avatarUrl.startsWith('/src/assets/images/'))
      ? resolveAssetUrl(avatarUrl)
      : null;

  const sizeMap: Record<NonNullable<MemberAvatarProps['size']>, string> = {
    xs: 'w-7 h-7 text-[11px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-20 h-20 text-xl',
  };

  const initials = (name || 'M')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  if (resolvedSrc && !failed) {
    return (
      <div
        className={`${sizeMap[size]} rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-900 shrink-0 ${className}`}
      >
        <img
          src={resolvedSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeMap[size]} rounded-xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/40 text-[#0E7490] dark:text-[#22D3EE] font-display font-bold flex items-center justify-center shrink-0 ${className}`}
      aria-label={name}
    >
      {initials || 'M'}
    </div>
  );
};
