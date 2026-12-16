import { Chess, Move, PieceSymbol } from 'chess.js';

interface WorkerAnalyzeRequest {
  type: 'analyze';
  id: number;
  fen: string;
  maxDepth: number;
  multiPv: number;
}

interface WorkerEvaluateMoveRequest {
  type: 'evaluate_move';
  id: number;
  fen: string;
  moveSan: string;
  maxDepth: number;
}

type WorkerRequest = WorkerAnalyzeRequest | WorkerEvaluateMoveRequest;

interface SearchLine {
  multipv: number;
  depth: number;
  scoreCp: number | null;
  mateIn: number | null;
  pvSan: string[];
  pvUci: string[];
  isSacrifice: boolean;
  materialSacrificedCp: number;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 12, 16, 16, 12, 0, -30],
  [-30, 5, 16, 22, 22, 16, 5, -30],
  [-30, 0, 16, 22, 22, 16, 0, -30],
  [-30, 5, 12, 16, 16, 12, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 8, 12, 12, 8, 0, -10],
  [-10, 8, 8, 12, 12, 8, 8, -10],
  [-10, 0, 12, 12, 12, 12, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [8, 14, 14, 14, 14, 14, 14, 8],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 6, 6, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 6, 6, 6, 6, 0, -10],
  [-5, 0, 6, 6, 6, 6, 0, -5],
  [0, 0, 6, 6, 6, 6, 0, -5],
  [-10, 6, 6, 6, 6, 6, 0, -10],
  [-10, 0, 6, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPst(type: PieceSymbol, r: number, c: number, color: 'w' | 'b'): number {
  const row = color === 'w' ? r : 7 - r;
  switch (type) {
    case 'p': return PAWN_PST[row][c];
    case 'n': return KNIGHT_PST[row][c];
    case 'b': return BISHOP_PST[row][c];
    case 'r': return ROOK_PST[row][c];
    case 'q': return QUEEN_PST[row][c];
    case 'k': return KING_MID_PST[row][c];
  }
}

function getMaterialBalanceWhite(chess: Chess): number {
  const board = chess.board();
  let mat = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq || sq.type === 'k') continue;
      mat += sq.color === 'w' ? PIECE_VALUES[sq.type] : -PIECE_VALUES[sq.type];
    }
  }
  return mat;
}

function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -90000 : 90000;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const val = PIECE_VALUES[sq.type] + getPst(sq.type, r, c, sq.color);
      score += sq.color === 'w' ? val : -val;
    }
  }

  if (chess.inCheck()) {
    score += chess.turn() === 'w' ? -45 : 45;
  }

  return score;
}

function scoreMoveOrder(m: Move): number {
  let score = 0;
  if (m.captured) {
    score += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
  }
  if (m.promotion) {
    score += PIECE_VALUES[m.promotion];
  }
  if (m.san.includes('+')) score += 260;
  if (m.san.includes('#')) score += 50000;
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

// Transposition table (bounded to 120k entries to avoid memory bloat)
interface TTEntry {
  depth: number;
  flag: 'EXACT' | 'LOWER' | 'UPPER';
  score: number;
}
const tt = new Map<string, TTEntry>();

let nodeCount = 0;
let activeSearchId = 0;

function quiescence(chess: Chess, alpha: number, beta: number, maximizing: boolean, qDepth: number): number {
  nodeCount++;
  const standPat = evaluateBoard(chess);
  if (qDepth <= 0) return standPat;

  if (maximizing) {
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;
    const captures = orderMoves(
      chess.moves({ verbose: true }).filter((m) => Boolean(m.captured) || m.san.includes('+'))
    ).slice(0, 14);
    for (const move of captures) {
      chess.move(move);
      const score = quiescence(chess, alpha, beta, false, qDepth - 1);
      chess.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  } else {
    if (standPat <= alpha) return alpha;
    if (beta > standPat) beta = standPat;
    const captures = orderMoves(
      chess.moves({ verbose: true }).filter((m) => Boolean(m.captured) || m.san.includes('+'))
    ).slice(0, 14);
    for (const move of captures) {
      chess.move(move);
      const score = quiescence(chess, alpha, beta, true, qDepth - 1);
      chess.undo();
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
    return beta;
  }
}

function alphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  ply: number
): { score: number; pv: Move[] } {
  nodeCount++;

  if (chess.isCheckmate()) {
    return {
      score: maximizing ? -90000 + ply * 100 : 90000 - ply * 100,
      pv: [],
    };
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return { score: 0, pv: [] };
  }

  const key = chess.fen();
  const cached = tt.get(key);
  if (cached && cached.depth >= depth && ply > 0) {
    if (cached.flag === 'EXACT') return { score: cached.score, pv: [] };
    if (cached.flag === 'LOWER' && cached.score > alpha) alpha = cached.score;
    else if (cached.flag === 'UPPER' && cached.score < beta) beta = cached.score;
    if (alpha >= beta) return { score: cached.score, pv: [] };
  }

  if (depth <= 0) {
    return { score: quiescence(chess, alpha, beta, maximizing, 4), pv: [] };
  }

  const origAlpha = alpha;
  const origBeta = beta;
  const moves = orderMoves(chess.moves({ verbose: true }));
  let bestPv: Move[] = [];

  if (maximizing) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const res = alphaBeta(chess, depth - 1, alpha, beta, false, ply + 1);
      chess.undo();
      if (res.score > maxEval) {
        maxEval = res.score;
        bestPv = [move, ...res.pv];
      }
      if (res.score > alpha) alpha = res.score;
      if (beta <= alpha) break;
    }
    if (tt.size < 120000) {
      const flag = maxEval <= origAlpha ? 'UPPER' : maxEval >= origBeta ? 'LOWER' : 'EXACT';
      tt.set(key, { depth, flag, score: maxEval });
    }
    return { score: maxEval, pv: bestPv };
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const res = alphaBeta(chess, depth - 1, alpha, beta, true, ply + 1);
      chess.undo();
      if (res.score < minEval) {
        minEval = res.score;
        bestPv = [move, ...res.pv];
      }
      if (res.score < beta) beta = res.score;
      if (beta <= alpha) break;
    }
    if (tt.size < 120000) {
      const flag = minEval >= origBeta ? 'LOWER' : minEval <= origAlpha ? 'UPPER' : 'EXACT';
      tt.set(key, { depth, flag, score: minEval });
    }
    return { score: minEval, pv: bestPv };
  }
}

function scoreToLineFields(score: number): { scoreCp: number | null; mateIn: number | null } {
  if (Math.abs(score) >= 85000) {
    const plies = Math.max(1, Math.round((90000 - Math.abs(score)) / 100));
    const mateIn = Math.max(1, Math.ceil(plies / 2));
    return {
      scoreCp: null,
      mateIn: score > 0 ? mateIn : -mateIn,
    };
  }
  return { scoreCp: Math.round(score), mateIn: null };
}

/**
 * Detects if playing `move` sacrifices material (either immediately onto an attacked square
 * or after opponent's strongest immediate capture) while preserving strong tactical advantage.
 */
function detectMaterialSacrifice(fen: string, move: Move): { isSacrifice: boolean; materialSacrificedCp: number } {
  const g = new Chess(fen);
  const moverColor = g.turn();
  const matBefore = getMaterialBalanceWhite(g);
  const sign = moverColor === 'w' ? 1 : -1;

  g.move(move);
  const matAfterMove = getMaterialBalanceWhite(g);
  const immediateGain = (matAfterMove - matBefore) * sign;

  // Check opponent's most material-gaining capture on the next ply (or capture on target square)
  const oppReplies = g.moves({ verbose: true }).filter((r) => Boolean(r.captured));
  let worstMaterialAfterOpp = matAfterMove * sign;

  for (const rep of oppReplies) {
    // Check capturing the moved piece or any hanging piece of ours
    g.move(rep);
    const matAfterOpp = getMaterialBalanceWhite(g) * sign;
    if (matAfterOpp < worstMaterialAfterOpp) {
      worstMaterialAfterOpp = matAfterOpp;
    }
    g.undo();
  }

  const netMaterialDrop = matBefore * sign - worstMaterialAfterOpp;
  // Also consider immediate capture-based sacrifice or hanging piece >= 200cp (e.g. leaving Queen or Rook or Bishop/Knight en prise)
  const sacrificed = Math.max(0, netMaterialDrop - Math.max(0, immediateGain > 0 ? 0 : 0));
  return {
    isSacrifice: netMaterialDrop >= 250,
    materialSacrificedCp: Math.round(sacrificed),
  };
}

function runAnalysis(id: number, fen: string, maxDepth: number, multiPv: number) {
  activeSearchId = id;
  nodeCount = 0;
  tt.clear();

  const startTime = performance.now();
  const chess = new Chess(fen);
  const sideToMove = chess.turn();
  const maximizing = sideToMove === 'w';
  const legalMoves = orderMoves(chess.moves({ verbose: true }));

  if (legalMoves.length === 0) {
    const evalScore = evaluateBoard(chess);
    const parsed = scoreToLineFields(evalScore);
    self.postMessage({
      type: 'analyze_result',
      id,
      fen,
      depth: 0,
      nodes: 1,
      nps: 1,
      evalWhiteCp: parsed.scoreCp ?? (parsed.mateIn && parsed.mateIn > 0 ? 9000 : -9000),
      mateWhite: parsed.mateIn,
      lines: [],
      done: true,
    });
    return;
  }

  for (let depth = 1; depth <= maxDepth; depth++) {
    if (activeSearchId !== id) return;

    const candidateResults: { move: Move; score: number; pv: Move[] }[] = [];

    for (const move of legalMoves) {
      if (activeSearchId !== id) return;
      chess.move(move);
      const res = alphaBeta(chess, depth - 1, -Infinity, Infinity, !maximizing, 1);
      chess.undo();
      candidateResults.push({
        move,
        score: res.score,
        pv: [move, ...res.pv],
      });
    }

    candidateResults.sort((a, b) => (maximizing ? b.score - a.score : a.score - b.score));
    legalMoves.splice(0, legalMoves.length, ...candidateResults.map((c) => c.move));

    const lines: SearchLine[] = candidateResults.slice(0, multiPv).map((cand, idx) => {
      const { scoreCp, mateIn } = scoreToLineFields(cand.score);
      const sac = detectMaterialSacrifice(fen, cand.move);
      const winningOrEqual = maximizing
        ? (mateIn !== null && mateIn > 0) || (scoreCp !== null && scoreCp >= 120)
        : (mateIn !== null && mateIn < 0) || (scoreCp !== null && scoreCp <= -120);

      return {
        multipv: idx + 1,
        depth,
        scoreCp,
        mateIn,
        pvSan: cand.pv.map((m) => m.san),
        pvUci: cand.pv.map((m) => `${m.from}${m.to}${m.promotion || ''}`),
        isSacrifice: sac.isSacrifice && winningOrEqual,
        materialSacrificedCp: sac.materialSacrificedCp,
      };
    });

    const elapsedSec = Math.max(0.01, (performance.now() - startTime) / 1000);
    const best = candidateResults[0];
    const bestParsed = scoreToLineFields(best.score);

    self.postMessage({
      type: 'analyze_result',
      id,
      fen,
      depth,
      nodes: nodeCount,
      nps: Math.round(nodeCount / elapsedSec),
      evalWhiteCp: bestParsed.scoreCp ?? (bestParsed.mateIn && bestParsed.mateIn > 0 ? 9900 : -9900),
      mateWhite: bestParsed.mateIn,
      lines,
      done: depth === maxDepth,
    });

    if (bestParsed.mateIn !== null && Math.abs(bestParsed.mateIn) <= 2 && depth >= 3) {
      break;
    }
  }
}

function runEvaluateCandidateMove(id: number, fen: string, moveSan: string, maxDepth: number) {
  nodeCount = 0;
  const chess = new Chess(fen);
  const sideToMove = chess.turn();
  const maximizing = sideToMove === 'w';
  const sign = maximizing ? 1 : -1;

  // Evaluate best move in position
  const legalMoves = orderMoves(chess.moves({ verbose: true }));
  let bestScore = maximizing ? -Infinity : Infinity;
  let bestMove: Move | null = null;
  let bestPv: Move[] = [];

  for (const m of legalMoves) {
    chess.move(m);
    const res = alphaBeta(chess, maxDepth - 1, -Infinity, Infinity, !maximizing, 1);
    chess.undo();
    if (maximizing ? res.score > bestScore : res.score < bestScore) {
      bestScore = res.score;
      bestMove = m;
      bestPv = [m, ...res.pv];
    }
  }

  // Evaluate played candidate move
  let playedMoveObj: Move | null = null;
  let playedScore = bestScore;
  let refutationPv: Move[] = [];

  try {
    playedMoveObj = chess.move(moveSan);
    const res = alphaBeta(chess, maxDepth - 1, -Infinity, Infinity, !maximizing, 1);
    playedScore = res.score;
    refutationPv = res.pv;
    chess.undo();
  } catch {
    // fallback if move invalid
  }

  const bestEffectiveCp =
    Math.abs(bestScore) >= 85000 ? (bestScore > 0 ? 1500 : -1500) : bestScore;
  const playedEffectiveCp =
    Math.abs(playedScore) >= 85000 ? (playedScore > 0 ? 1500 : -1500) : playedScore;

  const cpLoss = Math.max(0, Math.round((bestEffectiveCp - playedEffectiveCp) * sign));

  const sacInfo = playedMoveObj
    ? detectMaterialSacrifice(fen, playedMoveObj)
    : { isSacrifice: false, materialSacrificedCp: 0 };

  const playedParsed = scoreToLineFields(playedScore);
  const bestParsed = scoreToLineFields(bestScore);

  self.postMessage({
    type: 'evaluate_move_result',
    id,
    fen,
    moveSan,
    bestMoveSan: bestMove?.san || moveSan,
    bestLineSan: bestPv.slice(0, 5).map((m) => m.san),
    refutationLineSan: refutationPv.slice(0, 5).map((m) => m.san),
    refutationUci: refutationPv[0] ? `${refutationPv[0].from}${refutationPv[0].to}` : null,
    playedEvalCp: playedParsed.scoreCp ?? (playedParsed.mateIn && playedParsed.mateIn > 0 ? 9900 : -9900),
    playedMateIn: playedParsed.mateIn,
    bestEvalCp: bestParsed.scoreCp ?? (bestParsed.mateIn && bestParsed.mateIn > 0 ? 9900 : -9900),
    bestMateIn: bestParsed.mateIn,
    cpLoss,
    isSacrifice: sacInfo.isSacrifice,
    materialSacrificedCp: sacInfo.materialSacrificedCp,
    isBrilliant: sacInfo.isSacrifice && cpLoss <= 35 && playedEffectiveCp * sign >= 100,
  });
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (data.type === 'evaluate_move') {
    runEvaluateCandidateMove(data.id, data.fen, data.moveSan, data.maxDepth || 4);
  } else {
    runAnalysis(data.id, data.fen, data.maxDepth || 5, data.multiPv || 3);
  }
};
