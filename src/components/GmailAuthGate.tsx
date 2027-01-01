import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  Globe,
  Loader2,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Trophy,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import {
  auth,
  FIREBASE_PROJECT_ID,
  FirestoreConnectionStatus,
  googleProvider,
  subscribeFirestoreStatus,
  testConnection,
} from '../firebase';
import { PUZZLES } from '../data/puzzles';
import { Language } from '../types/chess';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface GmailAuthGateProps {
  lang: Language;
  darkMode: boolean;
  externalError?: string | null;
  onRetryConnection?: () => Promise<void> | void;
  onToggleLang: () => void;
  onToggleDarkMode: () => void;
}

export const GmailAuthGate: React.FC<GmailAuthGateProps> = ({
  lang,
  darkMode,
  externalError,
  onRetryConnection,
  onToggleLang,
  onToggleDarkMode,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dbStatus, setDbStatus] = useState<FirestoreConnectionStatus>('checking');
  const [retryingDb, setRetryingDb] = useState(false);

  useEffect(() => {
    return subscribeFirestoreStatus(setDbStatus);
  }, []);

  const handleRetryConnection = async () => {
    setRetryingDb(true);
    try {
      await testConnection();
      if (onRetryConnection) {
        await onRetryConnection();
      }
    } finally {
      setRetryingDb(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg(
          lang === 'ar'
            ? 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.'
            : 'Sign-in popup was closed before completing.'
        );
      } else if (msg.includes('unauthorized-domain')) {
        setErrorMsg(
          lang === 'ar'
            ? `النطاق (${hostname}) غير مضاف في Authorized domains بمشروع ${FIREBASE_PROJECT_ID} في Firebase Authentication.`
            : `Domain (${hostname}) is not authorized in Firebase Authentication (${FIREBASE_PROJECT_ID}).`
        );
      } else if (msg.includes('operation-not-allowed')) {
        setErrorMsg(
          lang === 'ar'
            ? `مزوّد Google Sign-In غير مفعّل بعد في Firebase Console لمشروع ${FIREBASE_PROJECT_ID}.`
            : `Google Sign-In provider is not enabled yet in Firebase Console (${FIREBASE_PROJECT_ID}).`
        );
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg(
          lang === 'ar'
            ? 'المتصفح منع النافذة المنبثقة. اسمح بالنوافذ المنبثقة لهذا الموقع وأعد المحاولة.'
            : 'Browser blocked the sign-in popup. Allow popups and try again.'
        );
      } else {
        setErrorMsg(
          lang === 'ar'
            ? 'تعذّر تسجيل الدخول بحساب جوجل الآن. تأكد من السماح بالنوافذ المنبثقة وأعد المحاولة.'
            : 'Google Sign-In failed. Please allow popups and try again.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const activeError = externalError || errorMsg;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8FAFC] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="px-3 sm:px-5 h-14 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <BrandLogo size="sm" />
          <span className="font-display text-sm sm:text-lg font-extrabold tracking-tight truncate max-w-[140px] sm:max-w-none">
            Make Brilliant
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton lang={lang} variant="header" />
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label="Toggle theme"
            className="p-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs font-semibold cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
          </button>
        </div>
      </header>

      {/* Centered Gmail Sign-In Stage */}
      <main className="flex-1 flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl p-5 sm:p-7 space-y-4 sm:space-y-6">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <BrandLogo size="lg" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Make Brilliant
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'ar'
                ? 'منصة ألغاز التضحيات والنقلات العبقرية بتحليل محركات الشطرنج العالمية. سجل الدخول بحساب Gmail فقط للدخول إلى لوحتك الشخصية.'
                : 'Sacrifice & Brilliant Move chess tactics arena powered by global chess engines. Sign in with Gmail to access your personal dashboard.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/80 dark:border-slate-800 p-2.5">
              <Sparkles className="w-4 h-4 text-[#22D3EE] mx-auto mb-1" />
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {lang === 'ar' ? `${PUZZLES.length}+ لغز تضحية` : `${PUZZLES.length}+ Puzzles`}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/80 dark:border-slate-800 p-2.5">
              <Trophy className="w-4 h-4 text-amber-500 mx-auto mb-1" />
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {lang === 'ar' ? 'ملف واسم فريد' : 'Unique Profile'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/80 dark:border-slate-800 p-2.5">
              <Crown className="w-4 h-4 text-emerald-500 mx-auto mb-1" />
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {lang === 'ar' ? 'ترتيب ومستويات' : 'Levels & Elo'}
              </p>
            </div>
          </div>

          {(dbStatus === 'offline' ||
            dbStatus === 'webchannel-blocked' ||
            dbStatus === 'permission-denied') && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 space-y-2 text-xs text-amber-800 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {dbStatus === 'webchannel-blocked'
                      ? lang === 'ar'
                        ? 'قاعدة البيانات تعمل، لكن المتصفح يحجب البث المباشر (WebChannel)'
                        : 'Database is online, but live WebChannel stream is blocked'
                      : dbStatus === 'offline'
                      ? lang === 'ar'
                        ? 'تعذّر وصول المتصفح إلى خادم Firestore الآن'
                        : 'Browser could not reach firestore.googleapis.com'
                      : lang === 'ar'
                      ? `قواعد أمان Firestore في (${FIREBASE_PROJECT_ID}) ترفض الاتصال الاختباري`
                      : `Firestore rules in (${FIREBASE_PROJECT_ID}) need to be published`}
                  </p>
                  <p className="text-[11px] opacity-90 leading-relaxed">
                    {dbStatus === 'webchannel-blocked'
                      ? lang === 'ar'
                        ? 'تحقق من إيقاف مانع الإعلانات / Brave Shields / VPN أو البروكسي مؤقتاً ثم اضغط إعادة المحاولة.'
                        : 'Try temporarily disabling ad-blockers, Brave Shields, VPN, or proxy, then retry.'
                      : dbStatus === 'offline'
                      ? lang === 'ar'
                        ? 'تأكد من اتصال الإنترنت أو أوقف VPN / مانع الإعلانات / جدار الحماية الذي قد يحجب firestore.googleapis.com، ثم أعد المحاولة.'
                        : 'Check your internet connection or disable any VPN, ad-blocker, or firewall blocking firestore.googleapis.com, then retry.'
                      : lang === 'ar'
                      ? `في مشروع ${FIREBASE_PROJECT_ID}: تأكد من نشر قواعد الأمان وتسجيل الدخول بحساب Google.`
                      : `In Firebase project ${FIREBASE_PROJECT_ID}: ensure security rules and Google Sign-In are enabled.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRetryConnection}
                disabled={retryingDb}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-semibold text-[11px] cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${retryingDb ? 'animate-spin' : ''}`} />
                <span>{lang === 'ar' ? 'إعادة فحص الاتصال' : 'Retry connection'}</span>
              </button>
            </div>
          )}

          {activeError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 text-center space-y-2">
              <p>{activeError}</p>
              {onRetryConnection &&
                dbStatus !== 'offline' &&
                dbStatus !== 'webchannel-blocked' &&
                dbStatus !== 'permission-denied' && (
                  <button
                    type="button"
                    onClick={handleRetryConnection}
                    disabled={retryingDb}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 font-semibold text-[11px] cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${retryingDb ? 'animate-spin' : ''}`} />
                    <span>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</span>
                  </button>
                )}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-3 px-5 py-3 rounded-xl bg-[#1BA6B8] hover:bg-[#1793A4] disabled:opacity-60 text-white font-bold text-sm shadow-md shadow-[#1BA6B8]/20 transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
            )}
            <span>
              {lang === 'ar' ? 'تسجيل الدخول بحساب جيميل (Gmail)' : 'Sign in with Gmail / Google'}
            </span>
          </button>

          <PWAInstallButton lang={lang} variant="card" />
        </div>
      </main>

      <footer className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
        {lang === 'ar'
          ? `جميع حقوق الملكية الفكرية محفوظة © ${new Date().getFullYear()} Mohamed Hesham`
          : `All Intellectual Property Rights Reserved © ${new Date().getFullYear()} Mohamed Hesham`}
      </footer>
    </div>
  );
};
