import React, { useEffect } from 'react';
import { AlertTriangle, Loader2, LogOut, X } from 'lucide-react';
import { Language } from '../types/chess';

interface SignOutConfirmModalProps {
  open: boolean;
  lang: Language;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const SignOutConfirmModal: React.FC<SignOutConfirmModalProps> = ({
  open,
  lang,
  loading = false,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 flex items-start sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signout-warning-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="my-auto w-full max-w-[calc(100vw-1.5rem)] sm:max-w-md max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 space-y-4 sm:space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="signout-warning-title"
                className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white"
              >
                {lang === 'ar' ? 'تحذير قبل تسجيل الخروج' : 'Sign-Out Warning'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'تأكيد إنهاء الجلسة الحالية' : 'Confirm ending your current session'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 space-y-2 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
          <p className="font-bold">
            {lang === 'ar'
              ? 'تنبيه: عند تسجيل الخروج سيتم إغلاق حسابك على هذا الجهاز وإيقاف حفظ المحاولات الجارية.'
              : 'Warning: Signing out will end your active session on this device and pause progress syncing.'}
          </p>
          <p className="opacity-90">
            {lang === 'ar'
              ? 'إذا كنت في منتصف لغز أو تحليل لم يكتمل بعد، يُنصح بإكماله أولاً قبل الخروج. ستحتاج إلى تسجيل الدخول مجدداً للوصول إلى لوحتك.'
              : 'If you have an unfinished puzzle or engine analysis, finish it before leaving. You will need to sign in again to access your dashboard.'}
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {lang === 'ar' ? 'إلغاء والبقاء' : 'Cancel & Stay'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogOut className="w-4 h-4" />
            )}
            <span>{lang === 'ar' ? 'تأكيد تسجيل الخروج' : 'Yes, Sign Out'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
