export type Language = 'ar' | 'en';

export type BoardTheme = 'slate' | 'emerald' | 'walnut';

export type EngineProfileId =
  | 'stockfish_cloud_deep'
  | 'gm_horizon_6'
  | 'sacrifice_hunter_5'
  | 'rapid_scan_4';

export type SacrificeTheme =
  | 'queen_sac'
  | 'greek_gift'
  | 'rook_sac'
  | 'minor_sac'
  | 'deflection'
  | 'clearance';

export type DifficultyLevel = 'intermediate' | 'advanced' | 'master' | 'grandmaster';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export const ADMIN_EMAILS = [
  'mohammedhesham872@gmail.com',
  'mr.mohamed.hesham93@gmail.com',
] as const;

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export interface Puzzle {
  id: string;
  titleAr: string;
  titleEn: string;
  playerWhite: string;
  playerBlack: string;
  whiteTitle?: string;
  blackTitle?: string;
  event: string;
  location?: string;
  matchDate?: string;
  year: number;
  opening?: string;
  rating: number;
  difficulty: DifficultyLevel;
  theme: SacrificeTheme;
  sacrificedPiece: 'Q' | 'R' | 'B' | 'N' | 'P';
  /** Starting FEN before setupMove (or directly the puzzle position if no setupMove) */
  fen: string;
  /** Optional opponent move played automatically as the puzzle opens */
  setupMove?: string;
  /** Alternating moves starting with the player's first move (SAN format) */
  solution: string[];
  /** Index in `solution` where the signature Brilliant Move (!!) occurs */
  brilliantMoveIndex: number;
  /** Centipawn or Mate evaluation from side-to-move perspective */
  evalLabel: string;
  explanationAr: string;
  explanationEn: string;
  hint1Ar: string;
  hint1En: string;
  hint2Ar: string;
  hint2En: string;
  /** Complete historical game moves from move 1 (SAN) for Match Replay Theater */
  fullGameMoves?: string[];
  /** Ply index (0-based) in fullGameMoves where the puzzle / GM challenge starts */
  puzzleStartPly?: number;
  storyAr?: string;
  storyEn?: string;
  isCustom?: boolean;
}

export interface CustomPuzzleRecord extends Puzzle {
  isActive: boolean;
  createdBy: string;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  scoreCp: number | null;
  mateIn: number | null;
  pvSan: string[];
  pvUci: string[];
  isSacrifice?: boolean;
  materialSacrificedCp?: number;
}

export interface EngineAnalysisResult {
  fen: string;
  source: 'stockfish-cloud' | 'local-engine';
  engineName: string;
  depth: number;
  nodes: number;
  nps: number;
  /** Evaluation in centipawns from White's perspective (+ = White better) */
  evalWhiteCp: number;
  /** Mate in N from White's perspective (+ = White mates, - = Black mates) */
  mateWhite: number | null;
  lines: EngineLine[];
  isSacrificeCandidate?: boolean;
  timestamp: number;
}

export interface PuzzleAttemptRecord {
  id: string;
  puzzleId: string;
  puzzleTitleAr: string;
  puzzleTitleEn: string;
  theme: SacrificeTheme;
  puzzleRating: number;
  solved: boolean;
  firstTryBrilliant: boolean;
  mistakesCount: number;
  hintsUsed: number;
  timeSeconds: number;
  ratingDelta: number;
  ratingAfter: number;
  sacrificedPiece: 'Q' | 'R' | 'B' | 'N' | 'P';
  timestamp: number;
}

export interface UserStats {
  rating: number;
  peakRating: number;
  puzzlesAttempted: number;
  puzzlesSolved: number;
  brilliantMovesFound: number;
  currentStreak: number;
  bestStreak: number;
  totalTimeSeconds: number;
  history: PuzzleAttemptRecord[];
}

export interface MemberProfile {
  uid: string;
  email: string;
  displayName: string;
  usernameKey: string;
  avatarUrl: string;
  customAvatarDataUrl?: string;
  country: string;
  bio: string;
  favoriteOpening: string;
  chessTitle: string;
  status: 'active' | 'suspended';
  rating: number;
  peakRating: number;
  level: number;
  puzzlesAttempted: number;
  puzzlesSolved: number;
  brilliantMovesFound: number;
  currentStreak: number;
  bestStreak: number;
  totalTimeSeconds: number;
}

export interface PublicLeaderboardEntry {
  usernameKey: string;
  ownerUid: string;
  displayName: string;
  avatarUrl: string;
  customAvatarDataUrl?: string;
  rating: number;
  level: number;
  puzzlesSolved: number;
  brilliantMovesFound: number;
}

export interface AppConfig {
  announcementAr: string;
  announcementEn: string;
  featuredPuzzleId: string;
  allowNewSignups: boolean;
  updatedBy: string;
}
