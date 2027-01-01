import React, { useState } from 'react';

const ASSET_BASE = `${import.meta.env.BASE_URL}src/assets/images/`;

export const MATCH_HERO_ARTWORK = `${ASSET_BASE}match_opera_paris_1797094455364.jpg`;

const GM_PORTRAIT_MAP: { match: RegExp; src: string }[] = [
  { match: /morphy/i, src: `${ASSET_BASE}gm_paul_morphy_1797094452924.jpg` },
  { match: /\btal\b/i, src: `${ASSET_BASE}gm_mikhail_tal_1797094454869.jpg` },
  { match: /fischer/i, src: `${ASSET_BASE}gm_bobby_fischer_1797094455335.jpg` },
  { match: /kasparov/i, src: `${ASSET_BASE}gm_garry_kasparov_1797094454264.jpg` },
  { match: /carlsen/i, src: `${ASSET_BASE}gm_magnus_carlsen_1797094459358.jpg` },
];

export function getPlayerPortraitUrl(name: string): string | null {
  for (const entry of GM_PORTRAIT_MAP) {
    if (entry.match.test(name)) return entry.src;
  }
  return null;
}

function getInitials(name: string): string {
  const parts = name
    .replace(/style|study|classic/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface PlayerPortraitProps {
  name: string;
  side?: 'w' | 'b';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const PlayerPortrait: React.FC<PlayerPortraitProps> = ({
  name,
  side = 'w',
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = getPlayerPortraitUrl(name);

  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
      ? 'w-14 h-14 text-base'
      : 'w-10 h-10 text-xs';

  if (src && !imgFailed) {
    return (
      <div
        className={`${sizeClass} rounded-lg overflow-hidden border border-slate-700/80 bg-slate-900 shrink-0 ${className}`}
      >
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg border flex items-center justify-center font-display font-bold shrink-0 ${
        side === 'w'
          ? 'bg-slate-100 text-slate-900 border-slate-300 dark:bg-slate-200 dark:text-slate-900'
          : 'bg-slate-800 text-slate-100 border-slate-600'
      } ${className}`}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
};
