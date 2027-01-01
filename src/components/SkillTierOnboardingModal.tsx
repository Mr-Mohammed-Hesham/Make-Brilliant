import React, { useState } from 'react';
import { Award, Check, Loader2, ShieldCheck, Sparkles, Swords } from 'lucide-react';
import { Language, MemberProfile, SkillTier } from '../types/chess';
import { SKILL_TIER_META } from '../utils/storage';

interface SkillTierOnboardingModalProps {
  profile: MemberProfile;
  lang: Language;
  onConfirmTier: (tier: SkillTier) => Promise<void>;
}

const TIER_ORDER: SkillTier[] = ['beginner', 'intermediate', 'professional'];

export const SkillTierOnboardingModal: React.FC<SkillTierOnboardingModalProps> = ({
  profile,
  lang,
  onConfirmTier,
}) => {
  const [selected, setSelected] = useState<SkillTier>('intermediate');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onConfirmTier(selected);
    } catch {
      setError(
        lang === 'ar'
          ? 'تعذّر حفظ اختيار المستوى، يرجى المحاولة مرة أخرى.'
          : 'Could not save your skill tier. Please try again.'
      );
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-950/75 backdrop-blur-xs p-3 sm:p-5 flex items-start sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tier-title"
    >
      <div className="my-auto w-full max-w-[calc(100vw-1.5rem)] sm:max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[92dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#1BA6B8]/15 border border-[#1BA6B8]/30 text-[#0E7490] dark:text-[#22D3EE] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h1
              id="onboarding-tier-title"
              className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white"
            >
              {lang === 'ar'
                ? `مرحباً ${profile.displayName} — اختر مستواك في الشطرنج`
                : `Welcome ${profile.displayName} — Select Your Chess Skill Level`}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'ar'
                ? 'يرتبط اختيارك مباشرة برقم الإيلو (Elo) ومستوى المنافسين المتكافئين معك في اللعب أون لاين والألغاز.'
                : 'Your choice links directly to your starting Elo rating and balanced matchmaking tier.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {TIER_ORDER.map((tierId) => {
            const meta = SKILL_TIER_META[tierId];
            const isSelected = selected === tierId;
            return (
              <button
                key={tierId}
                type="button"
                onClick={() => setSelected(tierId)}
                className={`text-start rounded-xl border p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-[#1BA6B8]/12 border-[#1BA6B8] ring-1 ring-[#1BA6B8]'
                    : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                      {lang === 'ar' ? meta.labelAr : meta.labelEn}
                    </span>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                        isSelected
                          ? 'bg-[#1BA6B8] border-[#1BA6B8] text-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                  </div>

                  <p className="text-xs font-mono-tabular font-bold text-[#0E7490] dark:text-[#22D3EE]" dir="ltr">
                    {meta.initialElo} Elo
                  </p>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {lang === 'ar' ? meta.descAr : meta.descEn}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 flex items-center gap-1.5 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  <Swords className="w-3.5 h-3.5 shrink-0 text-[#1BA6B8]" />
                  <span>
                    {lang === 'ar'
                      ? `محرك مقترح: ${meta.recommendedEngineElo} Elo`
                      : `Suggested Engine: ${meta.recommendedEngineElo} Elo`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
          <div>
            <p className="font-bold">
              {lang === 'ar'
                ? 'نظام المعايرة التلقائية وتكافؤ الفرص'
                : 'Automatic First-Match Calibration'}
            </p>
            <p className="opacity-90 mt-0.5">
              {lang === 'ar'
                ? 'إذا اخترت مستوى أعلى مثل «محترف» وخسرت أول مباراة لك، سينخفض مستواك وتصنيف الإيلو تلقائياً إلى «متوسط» لضمان منافسة عادلة ومتوازنة مع مستواك الحقيقي.'
                : 'If you start as Professional and lose your very first match, your tier and Elo automatically adjust down to Intermediate so every match stays fair and balanced.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#1BA6B8]" />
            <span>
              {lang === 'ar'
                ? `المستوى المختار: ${SKILL_TIER_META[selected].labelAr} (${SKILL_TIER_META[selected].initialElo} Elo)`
                : `Selected: ${SKILL_TIER_META[selected].labelEn} (${SKILL_TIER_META[selected].initialElo} Elo)`}
            </span>
          </span>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1BA6B8] hover:bg-[#1793A4] disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>
              {lang === 'ar' ? 'تأكيد المستوى والبدء' : 'Confirm Level & Start'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
