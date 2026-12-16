import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PlayCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { DifficultyLevel, Language, Puzzle, SacrificeTheme } from '../types/chess';
import { DIFFICULTY_LABELS, THEME_LABELS, UI_COPY } from '../i18n/translations';
import { PlayerPortrait } from './PlayerPortrait';

const PAGE_SIZE = 24;

interface SacrificeArchiveProps {
  puzzles: Puzzle[];
  solvedIds: Set<string>;
  lang: Language;
  updatingPuzzles?: boolean;
  onSelectPuzzle: (puzzleId: string) => void;
  onWatchMatch: (puzzleId: string) => void;
  onUpdatePuzzles?: () => Promise<number>;
}

const THEMES: SacrificeTheme[] = [
  'queen_sac',
  'greek_gift',
  'rook_sac',
  'minor_sac',
  'deflection',
  'clearance',
];

const DIFFICULTIES: DifficultyLevel[] = ['intermediate', 'advanced', 'master', 'grandmaster'];

const SAC_PIECES: { id: 'Q' | 'R' | 'B' | 'N' | 'P'; ar: string; en: string }[] = [
  { id: 'Q', ar: 'وزير Q', en: 'Queen' },
  { id: 'R', ar: 'رخ R', en: 'Rook' },
  { id: 'B', ar: 'فيل B', en: 'Bishop' },
  { id: 'N', ar: 'حصان N', en: 'Knight' },
  { id: 'P', ar: 'بيدق P', en: 'Pawn' },
];

export const SacrificeArchive: React.FC<SacrificeArchiveProps> = ({
  puzzles,
  solvedIds,
  lang,
  updatingPuzzles = false,
  onSelectPuzzle,
  onWatchMatch,
  onUpdatePuzzles,
}) => {
  const copy = UI_COPY[lang];
  const [query, setQuery] = useState('');
  const [selectedTheme, setSelectedTheme] = useState<'all' | SacrificeTheme>('all');
  const [selectedDiff, setSelectedDiff] = useState<'all' | DifficultyLevel>('all');
  const [selectedPiece, setSelectedPiece] = useState<'all' | 'Q' | 'R' | 'B' | 'N' | 'P'>('all');
  const [onlyFullMatches, setOnlyFullMatches] = useState(false);
  const [onlyUnsolved, setOnlyUnsolved] = useState(false);
  const [page, setPage] = useState(1);
  const [localUpdating, setLocalUpdating] = useState(false);
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null);

  const isUpdating = updatingPuzzles || localUpdating;

  const handleUpdateClick = async () => {
    if (!onUpdatePuzzles || isUpdating) return;
    setLocalUpdating(true);
    setUpdateFeedback(null);
    try {
      const added = await onUpdatePuzzles();
      setPage(1);
      setUpdateFeedback(
        added > 0
          ? lang === 'ar'
            ? `تم تحديث الألغاز وإضافة ${added} لغزاً جديداً بنجاح.`
            : `Puzzles updated with ${added} new challenges.`
          : lang === 'ar'
          ? 'تم تحديث ترتيب الألغاز بنجاح.'
          : 'Puzzle order updated.'
      );
    } catch {
      setUpdateFeedback(
        lang === 'ar'
          ? 'تعذّر جلب ألغاز جديدة حالياً، وتمت إعادة ترتيب الألغاز.'
          : 'Could not fetch new puzzles right now; existing puzzles shuffled.'
      );
    } finally {
      setLocalUpdating(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return puzzles.filter((p) => {
      if (selectedTheme !== 'all' && p.theme !== selectedTheme) return false;
      if (selectedDiff !== 'all' && p.difficulty !== selectedDiff) return false;
      if (selectedPiece !== 'all' && p.sacrificedPiece !== selectedPiece) return false;
      if (onlyFullMatches && (!p.fullGameMoves || p.fullGameMoves.length === 0)) return false;
      if (onlyUnsolved && solvedIds.has(p.id)) return false;
      if (q) {
        const haystack = [
          p.titleAr,
          p.titleEn,
          p.playerWhite,
          p.playerBlack,
          p.event,
          p.location || '',
          p.opening || '',
          String(p.year),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    puzzles,
    query,
    selectedTheme,
    selectedDiff,
    selectedPiece,
    onlyFullMatches,
    onlyUnsolved,
    solvedIds,
  ]);

  useEffect(() => {
    setPage(1);
  }, [query, selectedTheme, selectedDiff, selectedPiece, onlyFullMatches, onlyUnsolved]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const fullMatchCount = useMemo(
    () => puzzles.filter((p) => p.fullGameMoves && p.fullGameMoves.length > 0).length,
    [puzzles]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {copy.archiveTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{copy.archiveSubtitle}</p>
        </div>
        <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
          {filtered.length}/{puzzles.length}{' '}
          {lang === 'ar' ? 'لغز تضحية' : 'sacrifices'} · {fullMatchCount}{' '}
          {lang === 'ar' ? 'مباراة تاريخية كاملة' : 'full GM matches'}
        </p>
      </div>

      {/* Search + Historical Matches Toggle */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="w-full ps-9 pe-9 py-2 rounded-lg text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1BA6B8]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 -translate-y-1/2 end-2.5 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFullMatches((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              onlyFullMatches
                ? 'bg-[#1BA6B8] border-[#1BA6B8] text-white'
                : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#1BA6B8]'
            }`}
          >
            <PlayCircle className="w-4 h-4" />
            <span>
              {lang === 'ar'
                ? `المباريات الكاملة (${fullMatchCount})`
                : `Full GM Matches (${fullMatchCount})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setOnlyUnsolved((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              onlyUnsolved
                ? 'bg-[#1BA6B8] border-[#1BA6B8] text-white'
                : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#1BA6B8]'
            }`}
          >
            <span>{lang === 'ar' ? 'غير المحلولة فقط' : 'Unsolved Only'}</span>
          </button>

          {onUpdatePuzzles && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void handleUpdateClick()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500 hover:text-white disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>{lang === 'ar' ? 'تحديث الألغاز' : 'Update Puzzles'}</span>
            </button>
          )}
        </div>
      </div>

      {updateFeedback && (
        <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
          {updateFeedback}
        </p>
      )}

      {/* Filter Bars */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Theme Filter */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedTheme('all')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              selectedTheme === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {copy.allThemes}
          </button>
          {THEMES.map((theme) => (
            <button
              key={theme}
              type="button"
              onClick={() => setSelectedTheme(theme)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedTheme === theme
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {THEME_LABELS[theme][lang]}
            </button>
          ))}
        </div>

        {/* Sacrificed Piece Filter */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedPiece('all')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              selectedPiece === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {copy.allPieces}
          </button>
          {SAC_PIECES.map((piece) => (
            <button
              key={piece.id}
              type="button"
              onClick={() => setSelectedPiece(piece.id)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedPiece === piece.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {lang === 'ar' ? piece.ar : piece.en}
            </button>
          ))}
        </div>

        {/* Difficulty Filter */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedDiff('all')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              selectedDiff === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {copy.allDifficulties}
          </button>
          {DIFFICULTIES.map((diff) => (
            <button
              key={diff}
              type="button"
              onClick={() => setSelectedDiff(diff)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedDiff === diff
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {DIFFICULTY_LABELS[diff][lang]}
            </button>
          ))}
        </div>
      </div>

      {/* Puzzle Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          {lang === 'ar'
            ? 'لا توجد تضحيات مطابقة لمعايير البحث الحالية.'
            : 'No sacrifice puzzles match your current filters.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginated.map((p) => {
              const isSolved = solvedIds.has(p.id);
              const hasFullGame = Boolean(p.fullGameMoves && p.fullGameMoves.length > 0);
              return (
                <div
                  key={p.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-[#1BA6B8]/60 rounded-xl p-4 flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2.5">
                      <div className="flex items-center gap-1.5 truncate">
                        <span>{THEME_LABELS[p.theme][lang]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{DIFFICULTY_LABELS[p.difficulty][lang]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{p.rating}</span>
                      </div>
                      {isSolved && (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-500 shrink-0"
                          aria-label={copy.solvedBadge}
                        />
                      )}
                    </div>

                    {/* Players + Portraits */}
                    <div className="flex items-center gap-2.5 mb-2.5">
                      <div className="flex -space-x-2 rtl:space-x-reverse shrink-0">
                        <PlayerPortrait name={p.playerWhite} side="w" size="sm" />
                        <PlayerPortrait name={p.playerBlack} side="b" size="sm" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {p.playerWhite} vs {p.playerBlack}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {p.event}
                          {p.location ? ` · ${p.location}` : ''}
                          {` · ${p.matchDate || p.year}`}
                        </p>
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {lang === 'ar' ? p.titleAr : p.titleEn}
                    </h3>

                    {p.opening && (
                      <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-1 truncate">
                        {p.opening}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
                    <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {copy.sacrificedLabel}: {p.sacrificedPiece} · {p.evalLabel}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {hasFullGame && (
                        <button
                          type="button"
                          onClick={() => onWatchMatch(p.id)}
                          title={copy.watchFullMatch}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'المباراة' : 'Match'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelectPuzzle(p.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1BA6B8]/15 hover:bg-[#1BA6B8] text-[#0E7490] dark:text-[#22D3EE] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>{copy.solveNow}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                <span>{lang === 'ar' ? 'السابق' : 'Previous'}</span>
              </button>

              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? `صفحة ${safePage} من ${totalPages}`
                  : `Page ${safePage} of ${totalPages}`}
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>{lang === 'ar' ? 'التالي' : 'Next'}</span>
                <ChevronRight className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
