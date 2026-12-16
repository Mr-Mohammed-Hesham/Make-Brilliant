import { Puzzle, PuzzleAttemptRecord, UserStats } from '../types/chess';

const STORAGE_KEY = 'make_a_brilliant_stats_v1';

export const DEFAULT_USER_STATS: UserStats = {
  rating: 1400,
  peakRating: 1400,
  puzzlesAttempted: 0,
  puzzlesSolved: 0,
  brilliantMovesFound: 0,
  currentStreak: 0,
  bestStreak: 0,
  totalTimeSeconds: 0,
  history: [],
};

export function loadUserStats(): UserStats {
  if (typeof window === 'undefined') return DEFAULT_USER_STATS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_STATS;
    const parsed = JSON.parse(raw) as UserStats;
    if (typeof parsed.rating !== 'number' || !Array.isArray(parsed.history)) {
      return DEFAULT_USER_STATS;
    }
    return parsed;
  } catch {
    return DEFAULT_USER_STATS;
  }
}

export function saveUserStats(stats: UserStats): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetUserStats(): UserStats {
  saveUserStats(DEFAULT_USER_STATS);
  return DEFAULT_USER_STATS;
}

export function calculateEloDelta(
  playerRating: number,
  puzzleRating: number,
  solved: boolean,
  mistakesCount: number,
  hintsUsed: number
): number {
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - playerRating) / 400));
  const kFactor = 32;
  if (!solved) {
    return Math.round(kFactor * (0 - expected));
  }
  let rawDelta = Math.round(kFactor * (1 - expected));
  if (mistakesCount === 0 && hintsUsed === 0) {
    rawDelta = Math.max(8, rawDelta + 4);
  } else {
    rawDelta = Math.max(3, rawDelta - mistakesCount * 3 - hintsUsed * 4);
  }
  return rawDelta;
}

export function recordPuzzleAttempt(
  prev: UserStats,
  puzzle: Puzzle,
  outcome: {
    solved: boolean;
    firstTryBrilliant: boolean;
    mistakesCount: number;
    hintsUsed: number;
    timeSeconds: number;
  }
): UserStats {
  const ratingDelta = calculateEloDelta(
    prev.rating,
    puzzle.rating,
    outcome.solved,
    outcome.mistakesCount,
    outcome.hintsUsed
  );
  const newRating = Math.max(800, prev.rating + ratingDelta);
  const newStreak = outcome.solved && outcome.mistakesCount === 0 ? prev.currentStreak + 1 : outcome.solved ? prev.currentStreak : 0;

  const entry: PuzzleAttemptRecord = {
    id: `${puzzle.id}-${Date.now()}`,
    puzzleId: puzzle.id,
    puzzleTitleAr: puzzle.titleAr,
    puzzleTitleEn: puzzle.titleEn,
    theme: puzzle.theme,
    puzzleRating: puzzle.rating,
    solved: outcome.solved,
    firstTryBrilliant: outcome.firstTryBrilliant,
    mistakesCount: outcome.mistakesCount,
    hintsUsed: outcome.hintsUsed,
    timeSeconds: Math.max(1, Math.round(outcome.timeSeconds)),
    ratingDelta,
    ratingAfter: newRating,
    sacrificedPiece: puzzle.sacrificedPiece,
    timestamp: Date.now(),
  };

  const next: UserStats = {
    rating: newRating,
    peakRating: Math.max(prev.peakRating, newRating),
    puzzlesAttempted: prev.puzzlesAttempted + 1,
    puzzlesSolved: prev.puzzlesSolved + (outcome.solved ? 1 : 0),
    brilliantMovesFound: prev.brilliantMovesFound + (outcome.firstTryBrilliant ? 1 : 0),
    currentStreak: newStreak,
    bestStreak: Math.max(prev.bestStreak, newStreak),
    totalTimeSeconds: prev.totalTimeSeconds + entry.timeSeconds,
    history: [entry, ...prev.history].slice(0, 100),
  };

  saveUserStats(next);
  return next;
}

export interface PlayerRank {
  level: number;
  titleAr: string;
  titleEn: string;
  minRating: number;
  maxRating: number;
  progressPercent: number;
  nextTitleAr: string | null;
  nextTitleEn: string | null;
}

const RANK_TIERS = [
  { level: 1, min: 800, max: 1300, titleAr: 'مبتدئ تكتيكي', titleEn: 'Tactical Initiate' },
  { level: 2, min: 1300, max: 1450, titleAr: 'قناص التضحيات', titleEn: 'Sacrifice Hunter' },
  { level: 3, min: 1450, max: 1600, titleAr: 'أستاذ الهجوم', titleEn: 'Attack Master' },
  { level: 4, min: 1600, max: 1800, titleAr: 'خبير الضربات الخارقة', titleEn: 'Brilliancy Expert' },
  { level: 5, min: 1800, max: 2000, titleAr: 'أستاذ دولي تكتيكي', titleEn: 'International Tactician' },
  { level: 6, min: 2000, max: 2400, titleAr: 'أستاذ كبير عبقري', titleEn: 'Grandmaster Tactician' },
];

export function getPlayerRank(rating: number): PlayerRank {
  let idx = RANK_TIERS.findIndex((t) => rating < t.max);
  if (idx === -1) idx = RANK_TIERS.length - 1;
  const tier = RANK_TIERS[idx];
  const nextTier = idx < RANK_TIERS.length - 1 ? RANK_TIERS[idx + 1] : null;
  const span = Math.max(1, tier.max - tier.min);
  const clamped = Math.max(0, Math.min(span, rating - tier.min));
  return {
    level: tier.level,
    titleAr: tier.titleAr,
    titleEn: tier.titleEn,
    minRating: tier.min,
    maxRating: tier.max,
    progressPercent: Math.round((clamped / span) * 100),
    nextTitleAr: nextTier ? nextTier.titleAr : null,
    nextTitleEn: nextTier ? nextTier.titleEn : null,
  };
}

