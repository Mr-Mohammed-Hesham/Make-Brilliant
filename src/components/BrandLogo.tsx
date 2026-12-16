import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'sm' }) => {
  const dim =
    size === 'lg' ? 'w-14 h-14 rounded-2xl' : size === 'md' ? 'w-10 h-10 rounded-xl' : 'w-8 h-8 rounded-lg';

  return (
    <img
      src="/icon.svg"
      alt="Make a Brilliant"
      className={`${dim} shrink-0 object-cover select-none shadow-sm`}
    />
  );
};
