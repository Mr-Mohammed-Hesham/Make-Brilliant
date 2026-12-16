import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Camera,
  Check,
  Edit3,
  Loader2,
  Mail,
  MapPin,
  Save,
  Sparkles,
  Target,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Language,
  MemberProfile,
  PublicLeaderboardEntry,
  PuzzleAttemptRecord,
  SacrificeTheme,
} from '../types/chess';
import { THEME_LABELS, UI_COPY } from '../i18n/translations';
import { getPlayerRank } from '../utils/storage';
import {
  checkUsernameAvailable,
  fetchLeaderboard,
  normalizeDisplayName,
  sanitizeAvatarUrl,
} from '../services/firebaseService';
import { MemberAvatar, PRESET_AVATARS } from './MemberAvatar';

interface MemberDashboardProps {
  profile: MemberProfile;
  googlePhotoUrl?: string | null;
  attempts: PuzzleAttemptRecord[];
  lang: Language;
  onSaveProfile: (updates: {
    displayName: string;
    avatarUrl: string;
    customAvatarDataUrl?: string;
    country: string;
    bio: string;
    favoriteOpening: string;
  }) => Promise<void>;
  onStartPuzzle: () => void;
  onSelectPuzzleById: (puzzleId: string) => void;
}

const ALL_THEMES: SacrificeTheme[] = [
  'queen_sac',
  'greek_gift',
  'rook_sac',
  'minor_sac',
  'deflection',
  'clearance',
];

async function compressImageToAvatarDataUrl(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('UNSUPPORTED_IMAGE_TYPE');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
      el.src = objectUrl;
    });

    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_ERROR');

    const minSide = Math.min(img.width, img.height);
    const sx = (img.width - minSide) / 2;
    const sy = (img.height - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/webp', 0.8);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 28000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    }
    if (dataUrl.length > 31000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.45);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const MemberDashboard: React.FC<MemberDashboardProps> = ({
  profile,
  googlePhotoUrl,
  attempts,
  lang,
  onSaveProfile,
  onStartPuzzle,
  onSelectPuzzleById,
}) => {
  const copy = UI_COPY[lang];
  const rank = getPlayerRank(profile.rating);

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftAvatarUrl, setDraftAvatarUrl] = useState(profile.avatarUrl);
  const [draftCustomDataUrl, setDraftCustomDataUrl] = useState<string | undefined>(
    profile.customAvatarDataUrl
  );
  const [draftCountry, setDraftCountry] = useState(profile.country);
  const [draftOpening, setDraftOpening] = useState(profile.favoriteOpening);
  const [draftBio, setDraftBio] = useState(profile.bio);

  const [nameStatus, setNameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'brilliant' | 'solved' | 'failed'>('all');
  const [leaderboard, setLeaderboard] = useState<PublicLeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);

  useEffect(() => {
    setDraftName(profile.displayName);
    setDraftAvatarUrl(profile.avatarUrl);
    setDraftCustomDataUrl(profile.customAvatarDataUrl);
    setDraftCountry(profile.country);
    setDraftOpening(profile.favoriteOpening);
    setDraftBio(profile.bio);
  }, [profile]);

  useEffect(() => {
    let active = true;
    setLoadingBoard(true);
    fetchLeaderboard()
      .then((rows) => {
        if (active) setLeaderboard(rows);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingBoard(false);
      });
    return () => {
      active = false;
    };
  }, [profile.rating, profile.displayName, profile.puzzlesSolved]);

  useEffect(() => {
    if (!isEditing) return;
    const cleaned = normalizeDisplayName(draftName);
    if (cleaned.length < 2 || cleaned.length > 40) {
      setNameStatus('invalid');
      return;
    }
    if (cleaned.toLowerCase() === normalizeDisplayName(profile.displayName).toLowerCase()) {
      setNameStatus('available');
      return;
    }

    setNameStatus('checking');
    const timer = window.setTimeout(() => {
      checkUsernameAvailable(cleaned, profile.uid)
        .then((res) => {
          setNameStatus(res.available ? 'available' : 'taken');
        })
        .catch(() => {
          setNameStatus('idle');
        });
    }, 320);

    return () => window.clearTimeout(timer);
  }, [draftName, isEditing, profile.displayName, profile.uid]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaveError(null);
    try {
      const compressed = await compressImageToAvatarDataUrl(file);
      setDraftCustomDataUrl(compressed);
      setDraftAvatarUrl('custom');
    } catch {
      setSaveError(
        lang === 'ar'
          ? 'يرجى اختيار صورة صالحة بصيغة PNG أو JPG أو WebP.'
          : 'Please choose a valid PNG, JPG, or WebP image.'
      );
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameStatus === 'taken' || nameStatus === 'invalid') return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    try {
      await onSaveProfile({
        displayName: draftName,
        avatarUrl: draftAvatarUrl,
        customAvatarDataUrl: draftCustomDataUrl,
        country: draftCountry,
        bio: draftBio,
        favoriteOpening: draftOpening,
      });
      setSaveSuccess(true);
      setIsEditing(false);
      window.setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'USERNAME_TAKEN') {
        setNameStatus('taken');
        setSaveError(
          lang === 'ar'
            ? 'هذا الاسم مسجل بالفعل لعضو آخر، يرجى اختيار اسم مختلف.'
            : 'This display name is already taken. Please choose another.'
        );
      } else {
        setSaveError(
          lang === 'ar'
            ? 'تعذّر حفظ بيانات الملف الشخصي، تأكد من الحقول وأعد المحاولة.'
            : 'Could not save profile changes. Please check your inputs.'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const accuracyPct =
    profile.puzzlesAttempted > 0
      ? Math.round((profile.puzzlesSolved / profile.puzzlesAttempted) * 100)
      : 0;

  const avgTimeSec =
    profile.puzzlesAttempted > 0
      ? Math.round(profile.totalTimeSeconds / profile.puzzlesAttempted)
      : 0;

  const chartPoints = useMemo(() => {
    const chrono = [...attempts].reverse();
    return [1400, ...chrono.map((h) => h.ratingAfter)];
  }, [attempts]);

  const themeBreakdown = useMemo(() => {
    return ALL_THEMES.map((theme) => {
      const items = attempts.filter((h) => h.theme === theme);
      const solved = items.filter((h) => h.solved).length;
      const acc = items.length > 0 ? Math.round((solved / items.length) * 100) : 0;
      const avgSec =
        items.length > 0
          ? Math.round(items.reduce((sum, i) => sum + i.timeSeconds, 0) / items.length)
          : 0;
      return { theme, attempts: items.length, solved, accuracy: acc, avgSec };
    });
  }, [attempts]);

  const filteredHistory = useMemo(() => {
    return attempts.filter((row) => {
      if (outcomeFilter === 'brilliant') return row.firstTryBrilliant;
      if (outcomeFilter === 'solved') return row.solved;
      if (outcomeFilter === 'failed') return !row.solved;
      return true;
    });
  }, [attempts, outcomeFilter]);

  // SVG Chart Geometry
  const width = 680;
  const height = 200;
  const padX = 38;
  const padY = 22;
  const minVal = Math.min(...chartPoints) - 25;
  const maxVal = Math.max(...chartPoints) + 25;
  const range = Math.max(50, maxVal - minVal);
  const coords = chartPoints.map((val, idx) => {
    const x =
      chartPoints.length === 1
        ? width / 2
        : padX + (idx / (chartPoints.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (val - minVal) / range) * (height - padY * 2);
    return { x, y, val };
  });
  const linePath = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${
          height - padY
        } Z`
      : '';

  const cleanGooglePhoto = sanitizeAvatarUrl(googlePhotoUrl || '');

  return (
    <div className="space-y-6">
      {/* Member Profile & Level Header */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <MemberAvatar
              name={profile.displayName}
              avatarUrl={profile.avatarUrl}
              customAvatarDataUrl={profile.customAvatarDataUrl}
              size="xl"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
                  {profile.displayName}
                </h1>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold font-mono-tabular bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE]">
                  {lang === 'ar' ? `المستوى ${rank.level}` : `Level ${rank.level}`} ·{' '}
                  {lang === 'ar' ? rank.titleAr : rank.titleEn}
                </span>
                {profile.chessTitle && profile.chessTitle !== 'Member' && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                    {profile.chessTitle}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <Mail className="w-3.5 h-3.5" />
                  <span dir="ltr">{profile.email}</span>
                </span>
                {profile.country && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{profile.country}</span>
                  </span>
                )}
                {profile.favoriteOpening && (
                  <span className="inline-flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" />
                    <span>{profile.favoriteOpening}</span>
                  </span>
                )}
              </div>

              {profile.bio && (
                <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 max-w-2xl">
                  {profile.bio}
                </p>
              )}

              {/* Level Progress Bar */}
              <div className="pt-2 max-w-md space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {rank.nextTitleAr
                      ? lang === 'ar'
                        ? `التقدم نحو: ${rank.nextTitleAr}`
                        : `Next: ${rank.nextTitleEn}`
                      : lang === 'ar'
                      ? 'أعلى مستوى تكتيكي'
                      : 'Max Tactical Level'}
                  </span>
                  <span dir="ltr" className="font-mono-tabular font-semibold">
                    {profile.rating} / {rank.maxRating} Elo
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1BA6B8] transition-all duration-500"
                    style={{ width: `${Math.max(5, rank.progressPercent)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {saveSuccess && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تم حفظ التغييرات' : 'Profile saved'}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
            >
              {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              <span>
                {isEditing
                  ? lang === 'ar'
                    ? 'إغلاق التعديل'
                    : 'Close Editor'
                  : lang === 'ar'
                  ? 'تعديل الاسم والصورة والملف'
                  : 'Edit Name, Photo & Details'}
              </span>
            </button>
          </div>
        </div>

        {/* Full Member Customization Form */}
        {isEditing && (
          <form
            onSubmit={handleSubmitProfile}
            className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-5"
          >
            {/* Avatar Selection & Upload */}
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                {lang === 'ar' ? 'الصورة الشخصية للعضو' : 'Member Avatar Photo'}
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <MemberAvatar
                  name={draftName || profile.displayName}
                  avatarUrl={draftAvatarUrl}
                  customAvatarDataUrl={draftCustomDataUrl}
                  size="lg"
                />

                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#1BA6B8]/15 hover:bg-[#1BA6B8]/25 text-[#0E7490] dark:text-[#22D3EE] border border-[#1BA6B8]/35 cursor-pointer transition-colors">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'رفع صورة من جهازك' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                {cleanGooglePhoto && (
                  <button
                    type="button"
                    onClick={() => setDraftAvatarUrl(cleanGooglePhoto)}
                    className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      draftAvatarUrl === cleanGooglePhoto
                        ? 'bg-[#1BA6B8] text-white border-[#1BA6B8]'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {lang === 'ar' ? 'صورة حساب Gmail' : 'Gmail Photo'}
                  </button>
                )}

                <div className="flex items-center gap-2">
                  {PRESET_AVATARS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setDraftAvatarUrl(preset.src)}
                      title={lang === 'ar' ? preset.labelAr : preset.labelEn}
                      className={`w-9 h-9 rounded-lg overflow-hidden border-2 transition-transform cursor-pointer ${
                        draftAvatarUrl === preset.src
                          ? 'border-[#1BA6B8] scale-105'
                          : 'border-slate-300 dark:border-slate-700 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={preset.src}
                        alt={preset.labelEn}
                        className="w-full h-full object-cover object-top"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Unique Display Name + Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'الاسم الفريد (بدون تكرار)' : 'Unique Display Name'}
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  minLength={2}
                  maxLength={40}
                  required
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#1BA6B8]"
                />
                <p className="text-[11px] min-h-[16px]">
                  {nameStatus === 'checking' && (
                    <span className="text-slate-500">
                      {lang === 'ar' ? 'جاري فحص توفر الاسم...' : 'Checking availability...'}
                    </span>
                  )}
                  {nameStatus === 'available' && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {lang === 'ar' ? '✓ الاسم فريد ومتاح لك' : '✓ Name is unique & available'}
                    </span>
                  )}
                  {nameStatus === 'taken' && (
                    <span className="text-rose-500 font-semibold">
                      {lang === 'ar'
                        ? '✕ هذا الاسم محجوز لعضو آخر، اختر اسماً آخر'
                        : '✕ Already taken by another member'}
                    </span>
                  )}
                  {nameStatus === 'invalid' && (
                    <span className="text-rose-500">
                      {lang === 'ar'
                        ? 'الاسم يجب أن يكون بين حرفين و40 حرفاً'
                        : 'Must be 2–40 characters'}
                    </span>
                  )}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'الدولة / المدينة' : 'Country / City'}
                </label>
                <input
                  type="text"
                  value={draftCountry}
                  onChange={(e) => setDraftCountry(e.target.value)}
                  maxLength={60}
                  placeholder={lang === 'ar' ? 'مثال: مصر / القاهرة' : 'e.g. Cairo, Egypt'}
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#1BA6B8]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'ar' ? 'الافتتاح المفضل' : 'Favorite Opening'}
                </label>
                <input
                  type="text"
                  value={draftOpening}
                  onChange={(e) => setDraftOpening(e.target.value)}
                  maxLength={100}
                  placeholder={lang === 'ar' ? 'مثال: الدفاع الصقلي' : 'e.g. Sicilian Najdorf'}
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#1BA6B8]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'نبذة شخصية وأهدافك الشطرنجية' : 'Tactical Bio'}
              </label>
              <textarea
                value={draftBio}
                onChange={(e) => setDraftBio(e.target.value)}
                rows={2}
                maxLength={240}
                placeholder={
                  lang === 'ar'
                    ? 'اكتب نبذة قصيرة عن أسلوبك في الشطرنج...'
                    : 'Write a short bio about your attacking chess style...'
                }
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#1BA6B8]"
              />
            </div>

            {saveError && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {saveError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving || nameStatus === 'taken' || nameStatus === 'invalid' || nameStatus === 'checking'}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-[#1BA6B8] hover:bg-[#1793A4] disabled:opacity-50 text-white transition-colors cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{lang === 'ar' ? 'حفظ ملف العضو' : 'Save Member Profile'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 6-Metric KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.ratingLabel}</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
            {profile.rating}
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 mt-1">
            {lang === 'ar' ? `الأعلى: ${profile.peakRating}` : `Peak: ${profile.peakRating}`}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.solvedLabel}</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
            {profile.puzzlesSolved}
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 mt-1">
            {lang === 'ar' ? `محاولات: ${profile.puzzlesAttempted}` : `Attempts: ${profile.puzzlesAttempted}`}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.brilliantsLabel}</p>
          <p className="text-2xl font-bold font-mono-tabular text-[#0E7490] dark:text-[#22D3EE] mt-1">
            {profile.brilliantMovesFound}
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 mt-1">
            {lang === 'ar' ? 'من المحاولة الأولى' : 'First-try !!'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.accuracyLabel}</p>
          <p className="text-2xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400 mt-1">
            {accuracyPct}%
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 mt-1">
            {profile.puzzlesSolved}/{profile.puzzlesAttempted}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.streakLabel}</p>
          <p className="text-2xl font-bold font-mono-tabular text-amber-600 dark:text-amber-400 mt-1">
            {profile.currentStreak}
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 mt-1">
            {lang === 'ar' ? `أطول سلسلة: ${profile.bestStreak}` : `Best: ${profile.bestStreak}`}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.avgTimeLabel}</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
            {avgTimeSec}s
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 mt-1">
            {lang === 'ar' ? 'لكل لغز' : 'Per puzzle'}
          </p>
        </div>
      </div>

      {/* Empty CTA if no attempts yet */}
      {profile.puzzlesAttempted === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/30 flex items-center justify-center mx-auto mb-3">
            <Sparkles className="w-6 h-6 text-[#22D3EE]" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1.5">
            {copy.emptyDashboardTitle}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-5 leading-relaxed">
            {copy.emptyDashboardDesc}
          </p>
          <button
            type="button"
            onClick={onStartPuzzle}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-[#1BA6B8] hover:bg-[#1793A4] text-white transition-colors cursor-pointer"
          >
            <Target className="w-4 h-4" />
            <span>{copy.startFirstPuzzle}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Rating Progression Chart */}
          <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {copy.ratingProgression}
              </h2>
              <span className="text-xs font-mono-tabular text-slate-500">
                {chartPoints.length - 1} {lang === 'ar' ? 'محاولة' : 'sessions'}
              </span>
            </div>

            <div dir="ltr" className="w-full overflow-hidden">
              <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible">
                <defs>
                  <linearGradient id="memberEloGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1BA6B8" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#1BA6B8" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0.2, 0.5, 0.8].map((ratio) => {
                  const y = padY + ratio * (height - padY * 2);
                  const labelVal = Math.round(maxVal - ratio * range);
                  return (
                    <g key={ratio}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={width - padX}
                        y2={y}
                        stroke="currentColor"
                        className="text-slate-200 dark:text-slate-800"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padX - 6}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono-tabular"
                      >
                        {labelVal}
                      </text>
                    </g>
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#memberEloGrad)" />}
                <path
                  d={linePath}
                  fill="none"
                  stroke="#22D3EE"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {coords.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r="3.5"
                    className="fill-[#0B0F17] stroke-[#22D3EE]"
                    strokeWidth="2"
                  />
                ))}
              </svg>
            </div>
          </div>

          {/* Sacrifice Theme Mastery */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              {copy.themeMastery}
            </h2>
            <div className="space-y-3">
              {themeBreakdown.map((item) => (
                <div key={item.theme} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {THEME_LABELS[item.theme][lang]}
                    </span>
                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                      {item.attempts > 0
                        ? `${item.accuracy}% · ${item.solved}/${item.attempts} · ${item.avgSec}s`
                        : '—'}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1BA6B8] transition-all duration-300"
                      style={{ width: `${item.attempts > 0 ? Math.max(6, item.accuracy) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Leaderboard + Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Global Members Leaderboard */}
        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? 'ترتيب المشتركين' : 'Members Leaderboard'}
              </h2>
            </div>
            <span className="text-[11px] font-mono-tabular text-slate-500">
              {leaderboard.length} {lang === 'ar' ? 'عضو' : 'members'}
            </span>
          </div>

          <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 max-h-96 overflow-y-auto">
            {loadingBoard ? (
              <div className="p-6 text-center text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1" />
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {lang === 'ar' ? 'لا يوجد مشتركين بعد' : 'No members yet'}
              </div>
            ) : (
              leaderboard.map((entry, idx) => {
                const isMe = entry.ownerUid === profile.uid;
                return (
                  <div
                    key={entry.usernameKey}
                    className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                      isMe ? 'bg-[#1BA6B8]/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-xs font-mono-tabular font-bold text-slate-400 text-center shrink-0">
                        #{idx + 1}
                      </span>
                      <MemberAvatar
                        name={entry.displayName}
                        avatarUrl={entry.avatarUrl}
                        customAvatarDataUrl={
                          isMe ? profile.customAvatarDataUrl : entry.customAvatarDataUrl
                        }
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                          <span>{entry.displayName}</span>
                          {isMe && <UserCheck className="w-3 h-3 text-[#1BA6B8] shrink-0" />}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                          L{entry.level} · {entry.puzzlesSolved}{' '}
                          {lang === 'ar' ? 'لغز' : 'solved'} · {entry.brilliantMovesFound} !!
                        </p>
                      </div>
                    </div>
                    <span dir="ltr" className="text-xs font-extrabold font-mono-tabular text-[#0E7490] dark:text-[#22D3EE] shrink-0">
                      {entry.rating} Elo
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent History */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {copy.recentHistory}
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0F17]">
              {(
                [
                  { id: 'all', label: lang === 'ar' ? 'الكل' : 'All' },
                  { id: 'brilliant', label: copy.outcomeBrilliant },
                  { id: 'solved', label: copy.outcomeSolved },
                  { id: 'failed', label: copy.outcomeFailed },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOutcomeFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    outcomeFilter === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {lang === 'ar' ? 'لا توجد محاولات مسجلة في هذا التصنيف بعد.' : 'No attempts recorded in this filter yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 text-start font-medium">{copy.tablePuzzle}</th>
                    <th className="py-2.5 px-4 text-end font-medium">{copy.tableRating}</th>
                    <th className="py-2.5 px-4 text-start font-medium">{copy.tableOutcome}</th>
                    <th className="py-2.5 px-4 text-end font-medium">{copy.tableAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredHistory.slice(0, 12).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-medium text-xs text-slate-900 dark:text-slate-100">
                        {lang === 'ar' ? row.puzzleTitleAr : row.puzzleTitleEn}
                      </td>
                      <td className="py-2.5 px-4 text-end font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                        {row.puzzleRating}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium">
                        {row.firstTryBrilliant ? (
                          <span className="text-[#0E7490] dark:text-[#22D3EE] font-semibold">
                            !! {copy.outcomeBrilliant} ({row.ratingDelta >= 0 ? `+${row.ratingDelta}` : row.ratingDelta})
                          </span>
                        ) : row.solved ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            ✓ {copy.outcomeSolved} ({row.ratingDelta >= 0 ? `+${row.ratingDelta}` : row.ratingDelta})
                          </span>
                        ) : (
                          <span className="text-rose-500">
                            ✕ {copy.outcomeFailed} ({row.ratingDelta})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-end">
                        <button
                          type="button"
                          onClick={() => onSelectPuzzleById(row.puzzleId)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0E7490] dark:text-[#22D3EE] hover:underline cursor-pointer"
                        >
                          <span>{copy.solveNow}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
