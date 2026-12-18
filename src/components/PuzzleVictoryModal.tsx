import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Check,
  Cpu,
  Flame,
  Gift,
  RotateCcw,
  Share2,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { Language, Puzzle, UserStats } from '../types/chess';
import { getPlayerRank } from '../utils/storage';

interface PuzzleVictoryModalProps {
  puzzle: Puzzle;
  stats: UserStats;
  ratingDelta: number;
  elapsedSec: number;
  firstTryBrilliant: boolean;
  lang: Language;
  onClose: () => void;
  onNextPuzzle: () => void;
  onRetryPuzzle: () => void;
  onAnalyzePuzzle: () => void;
}

export const PuzzleVictoryModal: React.FC<PuzzleVictoryModalProps> = ({
  puzzle,
  stats,
  ratingDelta,
  elapsedSec,
  firstTryBrilliant,
  lang,
  onClose,
  onNextPuzzle,
  onRetryPuzzle,
  onAnalyzePuzzle,
}) => {
  const [copiedShare, setCopiedShare] = useState(false);

  const prevRating = Math.max(800, stats.rating - ratingDelta);
  const prevRank = getPlayerRank(prevRating);
  const currRank = getPlayerRank(stats.rating);
  const leveledUp = currRank.level > prevRank.level;

  const startPercent = leveledUp ? 0 : prevRank.progressPercent;
  const endPercent = currRank.progressPercent;
  const brilliantSan = puzzle.solution[puzzle.brilliantMoveIndex] || puzzle.solution[0];

  const handleShare = async () => {
    const title = lang === 'ar' ? puzzle.titleAr : puzzle.titleEn;
    const shareText =
      lang === 'ar'
        ? `مبروك! وجدت النقلة العبقرية (${brilliantSan}!!) في لغز "${title}" (${puzzle.playerWhite} ضد ${puzzle.playerBlack}) على Make a Brilliant!\nتصنيفي الآن: ${stats.rating} Elo (${currRank.titleAr}) · سلسلة الانتصارات: ${stats.currentStreak}`
        : `Brilliant Move (${brilliantSan}!!) solved in "${title}" (${puzzle.playerWhite} vs ${puzzle.playerBlack}) on Make a Brilliant!\nRating: ${stats.rating} Elo (${currRank.titleEn}) · Streak: ${stats.currentStreak}`;

    const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Make a Brilliant',
          text: shareText,
          url: shareUrl,
        });
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 2600);
        return;
      } catch {
        // User cancelled or share unsupported in iframe -> fall back to clipboard
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 2600);
      } catch {
        // Ignore clipboard denial
      }
    }
  };

  const rankTitle = lang === 'ar' ? currRank.titleAr : currRank.titleEn;
  const nextRankTitle = lang === 'ar' ? currRank.nextTitleAr : currRank.nextTitleEn;
  const pointsToNext = Math.max(0, currRank.maxRating - stats.rating);

  const giftRewardLabel = firstTryBrilliant
    ? lang === 'ar'
      ? 'هدية العبقرية الخالصة (!!): حل مثالي بدون أخطاء أو تلميحات'
      : 'Pure Brilliancy Gift (!!): Clean solve with zero mistakes or hints'
    : stats.currentStreak >= 2
    ? lang === 'ar'
      ? `مكافأة السلسلة الذهبية: ${stats.currentStreak} ألغاز متتالية بنجاح`
      : `Win Streak Gift: ${stats.currentStreak} consecutive tactical solves`
    : lang === 'ar'
    ? 'هدية التقدم التكتيكي: ارتفاع في التصنيف والخبرة'
    : 'Tactical Mastery Gift: Rating & Level XP Boost Unlocked';

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-950/70 backdrop-blur-sm p-2.5 sm:p-4 flex items-start sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="my-auto relative w-full max-w-[calc(100vw-1.25rem)] sm:max-w-md max-h-[calc(100dvh-1.25rem)] sm:max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700/90 shadow-2xl overflow-hidden"
      >
        {/* Top Accent Header Band */}
        <div className="relative shrink-0 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 bg-gradient-to-b from-[#1BA6B8]/18 via-[#1BA6B8]/6 to-transparent dark:from-[#1BA6B8]/22 dark:via-[#1BA6B8]/8 dark:to-transparent border-b border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            className="absolute top-2.5 end-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-center text-center px-6">
            {/* Gift / Level-Up Emblem */}
            <motion.div
              initial={{ scale: 0.5, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.08 }}
              className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 flex items-center justify-center shadow-lg shadow-amber-500/25 mb-2 sm:mb-2.5"
            >
              <Gift className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.25, type: 'spring', stiffness: 500, damping: 20 }}
                dir="ltr"
                className="absolute -top-1.5 -end-1.5 px-1.5 py-0.5 rounded-md bg-[#1BA6B8] text-white font-mono-tabular font-extrabold text-[10px] sm:text-[11px] shadow-md border border-white/30"
              >
                !!
              </motion.span>
            </motion.div>

            <p className="text-[11px] sm:text-xs font-bold tracking-wide text-[#0E7490] dark:text-[#22D3EE] uppercase mb-0.5">
              {leveledUp
                ? lang === 'ar'
                  ? `ترقية إلى المستوى ${currRank.level}!`
                  : `Level ${currRank.level} Promotion!`
                : lang === 'ar'
                ? 'مبروك! تم حل اللغز بنجاح'
                : 'Congratulations! Puzzle Solved'}
            </p>

            <h2
              id="victory-modal-title"
              className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight text-balance"
            >
              {lang === 'ar' ? puzzle.titleAr : puzzle.titleEn}
            </h2>

            <p className="mt-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 flex items-center justify-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{giftRewardLabel}</span>
            </p>
          </div>
        </div>

        {/* Scrollable Body: Level Progress & Tactical Metrics */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-3 sm:space-y-3.5">
          {/* Level Up / Elo Progress Bar Box */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 p-3 sm:p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#1BA6B8]/15 text-[#0E7490] dark:text-[#22D3EE] font-mono-tabular font-bold text-xs flex items-center justify-center shrink-0">
                  L{currRank.level}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {rankTitle}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {nextRankTitle
                      ? lang === 'ar'
                        ? `متبقي ${pointsToNext} نقطة للوصول إلى: ${nextRankTitle}`
                        : `${pointsToNext} Elo to ${nextRankTitle}`
                      : lang === 'ar'
                      ? 'وصلت إلى أعلى رتبة تكتيكية!'
                      : 'Maximum Tactical Rank Reached!'}
                  </p>
                </div>
              </div>

              <div className="text-end shrink-0">
                <div dir="ltr" className="text-sm font-extrabold font-mono-tabular text-slate-900 dark:text-white">
                  {stats.rating} Elo
                </div>
                <div
                  dir="ltr"
                  className="inline-flex items-center gap-0.5 text-xs font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400"
                >
                  <TrendingUp className="w-3 h-3" />
                  <span>{ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta}</span>
                </div>
              </div>
            </div>

            {/* Animated Level XP Track */}
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <motion.div
                initial={{ width: `${startPercent}%` }}
                animate={{ width: `${Math.max(6, endPercent)}%` }}
                transition={{ duration: 0.85, ease: 'easeOut', delay: 0.15 }}
                className="h-full rounded-full bg-gradient-to-r from-[#1BA6B8] via-[#22D3EE] to-emerald-400"
              />
            </div>
          </div>

          {/* Compact 3-Metric Row */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-center">
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-1.5 sm:px-2.5 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'ar' ? 'النقلة العبقرية' : 'Brilliant'}
              </p>
              <p dir="ltr" className="text-xs sm:text-sm font-extrabold font-mono-tabular text-[#0E7490] dark:text-[#22D3EE] mt-0.5 truncate">
                {brilliantSan}!!
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-1.5 sm:px-2.5 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'ar' ? 'الزمن' : 'Time'}
              </p>
              <p dir="ltr" className="text-xs sm:text-sm font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100 mt-0.5">
                {elapsedSec}s
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-1.5 sm:px-2.5 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {lang === 'ar' ? 'السلسلة' : 'Streak'}
              </p>
              <p className="text-xs sm:text-sm font-extrabold font-mono-tabular text-amber-500 mt-0.5 inline-flex items-center justify-center gap-1">
                <Flame className="w-3.5 h-3.5" />
                <span>{stats.currentStreak}</span>
              </p>
            </div>
          </div>

          {/* Brief Tactical Summary */}
          <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 px-3 py-2.5 flex items-start gap-2">
            <Award className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? puzzle.explanationAr : puzzle.explanationEn}
            </p>
          </div>
        </div>

        {/* Pinned Action Footer: Always visible on mobile and laptop */}
        <div className="shrink-0 px-3.5 pb-3.5 pt-2.5 sm:px-5 sm:pb-5 sm:pt-3 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
          <button
            type="button"
            onClick={onNextPuzzle}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-bold bg-[#1BA6B8] hover:bg-[#1793A4] text-white shadow-md shadow-[#1BA6B8]/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{lang === 'ar' ? 'حل اللغز التالي' : 'Solve Next Puzzle'}</span>
            <ArrowRight className={`w-4 h-4 shrink-0 ${lang === 'ar' ? 'rotate-180' : ''}`} />
          </button>

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleShare}
              className={`inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-2 min-h-[40px] rounded-xl text-[11px] sm:text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                copiedShare
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 hover:border-slate-400 text-slate-700 dark:text-slate-200'
              }`}
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'تم النسخ' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'مشاركة' : 'Share'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRetryPuzzle}
              className="inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-2 min-h-[40px] rounded-xl text-[11px] sm:text-xs font-semibold bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-slate-400 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{lang === 'ar' ? 'إعادة الحل' : 'Replay'}</span>
            </button>

            <button
              type="button"
              onClick={onAnalyzePuzzle}
              className="inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-2 min-h-[40px] rounded-xl text-[11px] sm:text-xs font-semibold bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-[#1BA6B8] hover:text-[#0E7490] dark:hover:text-[#22D3EE] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{lang === 'ar' ? 'التحليل' : 'Analyze'}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
