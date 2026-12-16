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

  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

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
    if (!isInstallable && inIframe) {
      return (
        <a
          href={typeof window !== 'undefined' ? window.location.href : '/'}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-600/20 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'ar' ? 'تثبيت التطبيق على جهازك' : 'Install App on Your Device'}
          </span>
        </a>
      );
    }

    return (
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-600/20 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'ar' ? 'تثبيت التطبيق على جهازك' : 'Install App on Your Device'}
          </span>
        </button>
        {inlineNotice && (
          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'افتح التطبيق في Chrome أو Edge ثم أعد المحاولة للتثبيت المباشر.'
              : 'Open in Chrome or Edge to trigger direct installation.'}
          </p>
        )}
      </div>
    );
  }

  if (!isInstallable && inIframe) {
    return (
      <a
        href={typeof window !== 'undefined' ? window.location.href : '/'}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-semibold shadow-sm shadow-emerald-600/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
      </a>
    );
  }

  return (
    <div className="relative flex items-center">
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-semibold shadow-sm shadow-emerald-600/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'}</span>
      </button>
      {inlineNotice && (
        <span className="hidden xl:inline-block ms-2 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
          {lang === 'ar'
            ? 'افتح في Chrome أو Edge للتثبيت'
            : 'Open in Chrome or Edge to install'}
        </span>
      )}
    </div>
  );
};
