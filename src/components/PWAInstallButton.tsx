import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { Language } from '../types/chess';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [inlineNotice, setInlineNotice] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      setInlineNotice(false);
      await install();
      return;
    }
    setInlineNotice(true);
    setTimeout(() => setInlineNotice(false), 4500);
  };

  if (variant === 'card') {
    return (
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full min-h-[42px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'ar' ? 'تثبيت التطبيق على جهازك' : 'Install App on Your Device'}
          </span>
        </button>
        {inlineNotice && (
          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'افتح التطبيق مباشرة في متصفح Chrome أو Edge ليبدأ التثبيت الفوري.'
              : 'Open the app directly in Chrome or Edge to trigger native installation.'}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex items-center">
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 border border-emerald-500/50 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
      </button>
      {inlineNotice && (
        <span className="hidden xl:inline-block ms-2 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
          {lang === 'ar'
            ? 'افتح الرابط مباشرة في المتصفح للتثبيت'
            : 'Open directly in browser to install'}
        </span>
      )}
    </div>
  );
};
