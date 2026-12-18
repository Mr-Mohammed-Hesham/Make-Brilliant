import { Chess } from 'chess.js';
import { Puzzle, SacrificeTheme } from '../types/chess';

const STORAGE_KEY = 'make_brilliant_live_imported_puzzles_v1';
const LEGACY_STORAGE_KEY = 'make_brilliant_chesscom_imported_v1';

const PIECE_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const PIECE_UPPER: Record<string, 'Q' | 'R' | 'B' | 'N' | 'P'> = {
  p: 'P',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
};

const LIVE_GMS = [
  'hikaru',
  'magnuscarlsen',
  'firouzja2003',
  'danielnaroditsky',
  'nihalsarin',
  'fabianocaruana',
  'wesleyso',
  'anishgiri',
];

const TOURNAMENT_SLUGS = [
  'fide-wcc-match-2026',
  'tata-steel-masters-2026',
  'fide-candidates-2026',
  'fide-grand-swiss-2025',
  'sinquefield-cup-2025',
  'norway-chess-2025',
  'tata-steel-masters-2025',
  'fide-world-cup-2025',
];

function parsePgnTag(pgn: string, tag: string): string {
  const m = pgn.match(new RegExp(`\\[${tag}\\s+"([^"]*)"\\]`));
  return m ? m[1] : '';
}

function mapTheme(piece: string, san: string): SacrificeTheme {
  if (piece === 'q') return 'queen_sac';
  if (piece === 'r') return 'rook_sac';
  if (piece === 'b' && /h7|h2|f7|f2/.test(san)) return 'greek_gift';
  if (piece === 'b' || piece === 'n') return 'minor_sac';
  return 'deflection';
}

function stripExternalSiteMentions(text: string): string {
  return text
    .replace(/chess\.com/gi, 'Global Master Arena')
    .replace(/chessbase\.com/gi, 'International Masters Archive')
    .replace(/chessbase/gi, 'International Masters Archive')
    .replace(/lichess\.org/gi, 'International Masters Archive')
    .replace(/lichess/gi, 'International Masters Archive');
}

const MAT_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function computeSideMaterial(g: Chess, side: 'w' | 'b'): number {
  let score = 0;
  for (const row of g.board()) {
    for (const cell of row) {
      if (!cell) continue;
      score += (cell.color === side ? 1 : -1) * (MAT_VAL[cell.type] || 0);
    }
  }
  return score;
}

export function isCompleteWinningPuzzle(p: Partial<Puzzle>): boolean {
  if (!p?.fen || !Array.isArray(p.solution) || p.solution.length < 1) return false;
  try {
    const g = new Chess(p.fen);
    const side = g.turn();
    const startMat = computeSideMaterial(g, side);
    for (const m of p.solution) {
      const mv = g.move(m);
      if (!mv || mv.san !== m) return false;
    }
    const brIdx = typeof p.brilliantMoveIndex === 'number' ? p.brilliantMoveIndex : 0;
    if (brIdx < 0 || brIdx >= p.solution.length) return false;
    if (g.isCheckmate()) return true;
    const endMat = computeSideMaterial(g, side);
    const delta = endMat - startMat;
    return delta >= 2 && endMat >= 2 && !g.inCheck() && brIdx < p.solution.length - 1;
  } catch {
    return false;
  }
}

export function loadImportedLivePuzzles(): Puzzle[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => isCompleteWinningPuzzle(p))
      .map((p) => ({
        ...p,
        titleAr: stripExternalSiteMentions(String(p.titleAr || '')),
        titleEn: stripExternalSiteMentions(String(p.titleEn || '')),
        event: stripExternalSiteMentions(String(p.event || 'Grand Tactical Archive')),
        location: p.location ? stripExternalSiteMentions(String(p.location)) : undefined,
        explanationAr: stripExternalSiteMentions(String(p.explanationAr || '')),
        explanationEn: stripExternalSiteMentions(String(p.explanationEn || '')),
        storyAr: p.storyAr ? stripExternalSiteMentions(String(p.storyAr)) : undefined,
        storyEn: p.storyEn ? stripExternalSiteMentions(String(p.storyEn)) : undefined,
      }));
  } catch {
    return [];
  }
}

export function saveImportedLivePuzzles(items: Puzzle[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 300)));
  } catch {
    // storage quota ignored
  }
}

export function shufflePuzzles<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface DailyPuzzlePayload {
  title?: string;
  url?: string;
  fen?: string;
  pgn?: string;
}

function convertDailyPayload(
  data: DailyPuzzlePayload,
  seenFens: Set<string>,
  seenIds: Set<string>
): Puzzle | null {
  if (!data?.fen || !data?.pgn || seenFens.has(data.fen)) return null;

  const pgnLoader = new Chess();
  try {
    pgnLoader.loadPgn(data.pgn);
  } catch {
    return null;
  }
  const verboseMoves = pgnLoader.history({ verbose: true });
  if (verboseMoves.length < 2 || verboseMoves.length > 16) return null;

  const verify = new Chess(data.fen);
  const side = verify.turn();
  const startMat = computeSideMaterial(verify, side);
  const sans: string[] = [];
  let brIdx = 0;
  let sacPiece: 'Q' | 'R' | 'B' | 'N' | 'P' = 'Q';
  let bestScore = -1;

  for (let i = 0; i < verboseMoves.length; i++) {
    const mv = verify.move(verboseMoves[i].san);
    if (!mv) return null;
    sans.push(mv.san);
    if (i % 2 === 0 && ['q', 'r', 'b', 'n'].includes(mv.piece)) {
      const val = PIECE_VAL[mv.piece] || 1;
      const isSac =
        verify.isAttacked(mv.to, verify.turn()) &&
        val > (mv.captured ? PIECE_VAL[mv.captured] : 0);
      const score = (isSac ? 20 : 0) + val;
      if (score > bestScore && (i < verboseMoves.length - 1 || verify.isCheckmate())) {
        bestScore = score;
        brIdx = i;
        sacPiece = PIECE_UPPER[mv.piece] || 'Q';
      }
    }
  }

  const endsMate = verify.isCheckmate();
  const endMat = computeSideMaterial(verify, side);
  const delta = endMat - startMat;
  if (!endsMate && (delta < 2 || endMat < 2 || verify.inCheck() || brIdx >= sans.length - 1)) {
    return null;
  }

  const slug = (data.url || data.title || `live-${Date.now()}`)
    .split('/')
    .pop()!
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .toLowerCase();
  const id = `live-tactic-${slug}`.slice(0, 80);
  if (seenIds.has(id)) return null;

  const whiteName = stripExternalSiteMentions(parsePgnTag(data.pgn, 'White') || 'Grandmaster');
  const blackName = stripExternalSiteMentions(parsePgnTag(data.pgn, 'Black') || 'Master Defense');
  const dateStr = parsePgnTag(data.pgn, 'Date') || '2026';
  const yearNum = parseInt(dateStr.slice(0, 4), 10) || 2026;
  const brMove = sans[brIdx] || sans[0];
  const cleanTitle = stripExternalSiteMentions(data.title || brMove);

  seenIds.add(id);
  seenFens.add(data.fen);

  return {
    id,
    titleAr: `تحدي تكتيكي — ${cleanTitle}`,
    titleEn: `Tactical Challenge — ${cleanTitle}`,
    playerWhite: whiteName,
    playerBlack: blackName,
    event: 'Grand Tactical Archive',
    matchDate: dateStr,
    year: Math.max(1800, Math.min(2026, yearNum)),
    rating: 1580 + Math.min(450, sans.length * 45),
    difficulty: sans.length >= 6 ? 'master' : 'advanced',
    theme: mapTheme(sacPiece.toLowerCase(), brMove),
    sacrificedPiece: sacPiece,
    fen: data.fen,
    solution: sans,
    brilliantMoveIndex: brIdx,
    evalLabel: endsMate ? `#${Math.ceil(sans.length / 2)}` : `+${Math.max(4.5, delta).toFixed(1)}`,
    explanationAr: `النقلة الحاسمة (${brMove}!!) تطلق التسلسل التكتيكي الإجباري حتى حسم الموقف الفائز عبر (${sans.join(' ')}).`,
    explanationEn: `${brMove}!! launches the forced winning sequence leading through (${sans.join(' ')}).`,
    hint1Ar: 'ابحث عن نقلة إجبارية أو تضحية تقلب الموقف.',
    hint1En: 'Look for a forcing sacrifice that breaks the opponent’s defense.',
    hint2Ar: `ابدأ بالنقلة ${sans[0]} وتابع التسلسل حتى ${sans[sans.length - 1]}.`,
    hint2En: `Start with ${sans[0]} and play through ${sans[sans.length - 1]}.`,
  };
}

function splitPgnGames(raw: string): string[] {
  return raw
    .split(/(?=\[Event\s+")/g)
    .map((c) => c.trim())
    .filter((c) => c.includes('[White ') && c.length > 40);
}

function parseAnnotatedGame(rawGame: string): Chess {
  const tags: string[] = [];
  const rest = rawGame.replace(/\[([A-Za-z0-9_]+)\s+"([^"]*)"\]/g, (full) => {
    tags.push(full);
    return ' ';
  });
  let body = rest.replace(/\{[^}]*\}/g, ' ');
  let prev = '';
  do {
    prev = body;
    body = body.replace(/\([^()]*\)/g, ' ');
  } while (body !== prev);
  const cleanPgn =
    tags.join('\n') + '\n\n' + body.replace(/\$\d+/g, ' ').replace(/\s+/g, ' ').trim();
  const ch = new Chess();
  ch.loadPgn(cleanPgn);
  return ch;
}

function extractSacrificeFromGame(
  pgnText: string,
  sourceTag: string,
  seenFens: Set<string>,
  seenIds: Set<string>
): Puzzle | null {
  let ch: Chess;
  try {
    ch = parseAnnotatedGame(pgnText);
  } catch {
    return null;
  }

  const hist = ch.history({ verbose: true });
  if (hist.length < 14 || hist.length > 140) return null;
  const allMoves = hist.map((h) => h.san);

  const whiteName = stripExternalSiteMentions(
    (parsePgnTag(pgnText, 'White') || 'Grandmaster').replace(/,\s*/g, ' ')
  );
  const blackName = stripExternalSiteMentions(
    (parsePgnTag(pgnText, 'Black') || 'Grandmaster').replace(/,\s*/g, ' ')
  );
  const eventName = stripExternalSiteMentions(
    parsePgnTag(pgnText, 'Event') || 'Global Master Arena'
  );
  const dateStr = (parsePgnTag(pgnText, 'UTCDate') || parsePgnTag(pgnText, 'Date') || '2026')
    .replace(/\.\?\?/g, '')
    .replace(/\./g, '-');
  const resTag = parsePgnTag(pgnText, 'Result');
  const wElo = Number(parsePgnTag(pgnText, 'WhiteElo')) || 2600;
  const bElo = Number(parsePgnTag(pgnText, 'BlackElo')) || 2600;
  const avgElo = Math.max(1600, Math.min(2450, Math.round(((wElo + bElo) / 2) * 0.72)));

  let candidate: {
    startPly: number;
    startFen: string;
    sol: string[];
    brIdx: number;
    sacPiece: 'Q' | 'R' | 'B' | 'N' | 'P';
    evalLabel: string;
  } | null = null;

  if (ch.isCheckmate()) {
    for (const len of [5, 3]) {
      if (hist.length < len + 6) continue;
      const startPly = hist.length - len;
      const startFen = hist[startPly].before;
      if (seenFens.has(startFen)) continue;
      const sim = new Chess(startFen);
      let hasSac = false;
      let brIdx = 0;
      let sacPiece: 'Q' | 'R' | 'B' | 'N' | 'P' = 'Q';
      let bestVal = 0;
      let valid = true;

      for (let k = 0; k < len; k++) {
        if (k % 2 === 1 && sim.moves().length !== 1) {
          valid = false;
          break;
        }
        const mv = sim.move(hist[startPly + k].san);
        if (!mv) {
          valid = false;
          break;
        }
        if (k % 2 === 0 && ['q', 'r', 'b', 'n'].includes(mv.piece)) {
          const val = PIECE_VAL[mv.piece] || 1;
          const capVal = mv.captured ? PIECE_VAL[mv.captured] : 0;
          if (sim.isAttacked(mv.to, sim.turn()) && val > capVal) {
            hasSac = true;
            if (val > bestVal) {
              bestVal = val;
              brIdx = k;
              sacPiece = PIECE_UPPER[mv.piece] || 'Q';
            }
          }
        }
      }

      if (valid && hasSac && sim.isCheckmate()) {
        candidate = {
          startPly,
          startFen,
          sol: allMoves.slice(startPly),
          brIdx,
          sacPiece,
          evalLabel: `#${Math.ceil(len / 2)}`,
        };
        break;
      }
    }
  }

  if (!candidate && (resTag === '1-0' || resTag === '0-1')) {
    for (let ply = 12; ply < hist.length - 4 && !candidate; ply++) {
      const mv0 = hist[ply];
      if (mv0.color === 'w' && resTag !== '1-0') continue;
      if (mv0.color === 'b' && resTag !== '0-1') continue;
      if (!['q', 'r', 'b', 'n'].includes(mv0.piece)) continue;
      const startFen = mv0.before;
      if (seenFens.has(startFen)) continue;

      const sim = new Chess(startFen);
      const side = sim.turn();
      const startMat = computeSideMaterial(sim, side);
      const sol: string[] = [];
      let sacIdx = -1;
      let bestScore = -1;
      let sacPiece: 'Q' | 'R' | 'B' | 'N' | 'P' = 'Q';

      for (let k = 0; k < 9 && ply + k < hist.length; k++) {
        const curMoves = sim.moves().length;
        const wasCheck = sim.inCheck();
        const prevMv = k > 0 ? hist[ply + k - 1] : null;
        const mv = sim.move(hist[ply + k].san);
        if (!mv) break;
        sol.push(mv.san);

        if (k % 2 === 0) {
          const val = PIECE_VAL[mv.piece] || 1;
          const capVal = mv.captured ? PIECE_VAL[mv.captured] : 0;
          const isSac =
            ['q', 'r', 'b', 'n'].includes(mv.piece) &&
            val > capVal &&
            sim.isAttacked(mv.to, sim.turn());
          const isCheckOrPromo = sim.inCheck() || !!mv.promotion;
          if (k === 0 && !isSac) break;
          if (k > 0 && !isCheckOrPromo && !mv.captured) break;

          if (isSac) {
            const score = val * 10 + (k === 0 ? 5 : 0);
            if (score > bestScore) {
              bestScore = score;
              sacIdx = k;
              sacPiece = PIECE_UPPER[mv.piece] || 'Q';
            }
          }

          const endMat = computeSideMaterial(sim, side);
          const delta = endMat - startMat;
          const mate = sim.isCheckmate();
          if (
            k >= 2 &&
            sacIdx >= 0 &&
            (mate || (delta >= 2 && endMat >= 2 && !sim.inCheck() && sacIdx < sol.length - 1))
          ) {
            candidate = {
              startPly: ply,
              startFen,
              sol,
              brIdx: sacIdx,
              sacPiece,
              evalLabel: mate ? `#${Math.ceil(sol.length / 2)}` : `+${Math.max(4.5, delta).toFixed(1)}`,
            };
            break;
          }
        } else {
          const isRecapture = prevMv && mv.to === prevMv.to;
          if (!wasCheck && !mv.captured && !isRecapture) break;
          if (wasCheck && curMoves > 4) break;
        }
      }
    }
  }

  if (!candidate) return null;

  const id = `live-${sourceTag}-${whiteName}-${blackName}-${candidate.startPly}`
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .toLowerCase()
    .slice(0, 80);
  if (seenIds.has(id)) return null;

  const brMove = candidate.sol[candidate.brIdx];
  seenIds.add(id);
  seenFens.add(candidate.startFen);

  return {
    id,
    titleAr: `مباراة ${whiteName} ضد ${blackName} — تضحية (${brMove}!!)`,
    titleEn: `${whiteName} vs ${blackName} — Sacrifice (${brMove}!!)`,
    playerWhite: whiteName,
    playerBlack: blackName,
    whiteTitle: wElo >= 2500 ? 'GM' : 'Master',
    blackTitle: bElo >= 2500 ? 'GM' : 'Master',
    event: eventName,
    location: 'Global Master Arena',
    matchDate: dateStr,
    year: parseInt(dateStr.slice(0, 4), 10) || 2026,
    opening: parsePgnTag(pgnText, 'ECO') || 'Grandmaster Opening',
    rating: avgElo,
    difficulty: candidate.sol.length >= 5 || avgElo >= 1950 ? 'master' : 'advanced',
    theme: mapTheme(candidate.sacPiece.toLowerCase(), brMove),
    sacrificedPiece: candidate.sacPiece,
    fen: candidate.startFen,
    solution: candidate.sol,
    brilliantMoveIndex: candidate.brIdx,
    evalLabel: candidate.evalLabel,
    explanationAr: `من مباراة أساتذة (${whiteName} ضد ${blackName}): التضحية العبقرية (${brMove}!!) تفرض التفريع الحاسم (${candidate.sol.join(' ')}).`,
    explanationEn: `From a master match (${whiteName} vs ${blackName}): ${brMove}!! forces the winning continuation (${candidate.sol.join(' ')}).`,
    hint1Ar: 'الخصم يواجه تضحية إجبارية تفتح دفاعه فوراً.',
    hint1En: 'Find the forcing tactical sacrifice that shatters the defense.',
    hint2Ar: `العب (${brMove}!!) وتابع بالتسلسل (${candidate.sol.join(' ')}).`,
    hint2En: `Play (${brMove}!!) leading to (${candidate.sol.join(' ')}).`,
    fullGameMoves: allMoves,
    puzzleStartPly: candidate.startPly,
    storyAr: `مباراة كاملة موثقة بين ${whiteName} و${blackName} (${dateStr}) حُسمت بهذه التضحية.`,
    storyEn: `Full documented master game between ${whiteName} and ${blackName} (${dateStr}).`,
  };
}

export async function fetchFreshPuzzlesSilently(existingPuzzles: Puzzle[]): Promise<Puzzle[]> {
  const seenFens = new Set(existingPuzzles.map((p) => p.fen));
  const seenIds = new Set(existingPuzzles.map((p) => p.id));
  const added: Puzzle[] = [];

  // Source 1: Public daily & random tactical puzzles
  const endpoints = [
    'https://api.chess.com/pub/puzzle',
    ...Array.from({ length: 6 }, () => 'https://api.chess.com/pub/puzzle/random'),
  ];

  await Promise.all(
    endpoints.map(async (url) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const data = (await res.json()) as DailyPuzzlePayload;
        const p = convertDailyPayload(data, seenFens, seenIds);
        if (p) added.push(p);
      } catch {
        // silent fallback
      }
    })
  );

  // Source 2: Rotating GM live games archive
  const gm = LIVE_GMS[Math.floor(Math.random() * LIVE_GMS.length)];
  const fetchGmGames = (async () => {
    try {
      const archRes = await fetch(`https://api.chess.com/pub/player/${gm}/games/archives`);
      if (!archRes.ok) return;
      const arch = (await archRes.json()) as { archives?: string[] };
      const latestUrl = arch.archives?.[arch.archives.length - 1];
      if (!latestUrl) return;
      const gamesRes = await fetch(latestUrl);
      if (!gamesRes.ok) return;
      const gamesJson = (await gamesRes.json()) as {
        games?: { pgn?: string; rules?: string }[];
      };
      for (const g of (gamesJson.games || []).reverse()) {
        if (added.length >= 20) break;
        if (!g.pgn || g.rules !== 'chess' || !g.pgn.includes('#')) continue;
        const puzzle = extractSacrificeFromGame(g.pgn, gm, seenFens, seenIds);
        if (puzzle) added.push(puzzle);
      }
    } catch {
      // silent fallback
    }
  })();

  // Source 3: Rotating tournament round PGN feed
  const slug = TOURNAMENT_SLUGS[Math.floor(Math.random() * TOURNAMENT_SLUGS.length)];
  const round = Math.floor(Math.random() * 8) + 1;
  const fetchTournamentGames = (async () => {
    try {
      const res = await fetch(`https://liveserver.chessbase.com:6009/pgn/${slug}/${round}/0/.pgn`);
      if (!res.ok) return;
      const rawText = await res.text();
      for (const gamePgn of splitPgnGames(rawText)) {
        if (added.length >= 25) break;
        const puzzle = extractSacrificeFromGame(gamePgn, slug, seenFens, seenIds);
        if (puzzle) added.push(puzzle);
      }
    } catch {
      // silent fallback
    }
  })();

  await Promise.all([fetchGmGames, fetchTournamentGames]);

  return added;
}
