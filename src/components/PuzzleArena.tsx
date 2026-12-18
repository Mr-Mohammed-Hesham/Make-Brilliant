import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Eye,
  FlipVertical2,
  Gift,
  Lightbulb,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Undo2,
  XCircle,
} from 'lucide-react';
import {
  BoardTheme,
  EngineAnalysisResult,
  EngineLine,
  EngineProfileId,
  Language,
  Puzzle,
  UserStats,
} from '../types/chess';
import { DIFFICULTY_LABELS, THEME_LABELS, UI_COPY } from '../i18n/translations';
import {
  chessAnalysisService,
  ENGINE_PROFILES,
  formatEvaluation,
  MoveEvaluationReport,
} from '../engine/chessAnalysisService';
import { audioFx } from '../engine/audioFx';
import { copyFenSafely } from '../utils/fenUtils';
import { BoardArrow, ChessBoard, SquareBadge } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { EnginePanel } from './EnginePanel';
import { PlayerBar } from './PlayerBar';
import { PlayerPortrait } from './PlayerPortrait';
import { PuzzleVictoryModal } from './PuzzleVictoryModal';

interface PuzzleArenaProps {
  puzzle: Puzzle;
  stats: UserStats;
  lang: Language;
  boardTheme: BoardTheme;
  engineProfile: EngineProfileId;
  solvedIds: Set<string>;
  onChangeEngineProfile: (profileId: EngineProfileId) => void;
  onCompletePuzzle: (
    puzzle: Puzzle,
    outcome: {
      solved: boolean;
      firstTryBrilliant: boolean;
      mistakesCount: number;
      hintsUsed: number;
      timeSeconds: number;
    }
  ) => number;
  onNextPuzzle: () => void;
  onOpenInEngineLab: (fen: string) => void;
  onWatchMatch: (puzzleId: string) => void;
}

type ArenaPhase = 'SOLVING' | 'OPPONENT_TURN' | 'WRONG' | 'SOLVED';

export const PuzzleArena: React.FC<PuzzleArenaProps> = ({
  puzzle,
  stats,
  lang,
  boardTheme,
  engineProfile,
  solvedIds,
  onChangeEngineProfile,
  onCompletePuzzle,
  onNextPuzzle,
  onOpenInEngineLab,
  onWatchMatch,
}) => {
  const copy = UI_COPY[lang];

  const [fen, setFen] = useState(puzzle.fen);
  const [solutionStep, setSolutionStep] = useState(0);
  const [phase, setPhase] = useState<ArenaPhase>('SOLVING');
  const [playedMoves, setPlayedMoves] = useState<{ san: string; isBrilliant: boolean }[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [badge, setBadge] = useState<SquareBadge | null>(null);
  const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
  const [totalHintsUsed, setTotalHintsUsed] = useState(0);
  const [mistakesCount, setMistakesCount] = useState(0);
  const [brilliantFoundNow, setBrilliantFoundNow] = useState(false);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [revealEngine, setRevealEngine] = useState(false);
  const [previewLine, setPreviewLine] = useState<EngineLine | null>(null);
  const [analysis, setAnalysis] = useState<EngineAnalysisResult | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [moveReport, setMoveReport] = useState<MoveEvaluationReport | null>(null);
  const [showVictoryModal, setShowVictoryModal] = useState(false);
  const [solvedByPlayer, setSolvedByPlayer] = useState(false);
  const [victoryFirstTry, setVictoryFirstTry] = useState(false);
  const [copiedFen, setCopiedFen] = useState(false);

  const startTimeRef = useRef<number>(Date.now());
  const opponentTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const recordedRef = useRef<boolean>(false);

  const basePlayerColor: Color = useMemo(() => {
    const g = new Chess(puzzle.fen);
    if (puzzle.setupMove) g.move(puzzle.setupMove);
    return g.turn();
  }, [puzzle]);

  const orientation: Color = flipped ? (basePlayerColor === 'w' ? 'b' : 'w') : basePlayerColor;
  const topSide: Color = orientation === 'w' ? 'b' : 'w';
  const bottomSide: Color = orientation;

  const initPuzzle = useCallback(() => {
    if (opponentTimerRef.current) {
      window.clearTimeout(opponentTimerRef.current);
      opponentTimerRef.current = null;
    }
    if (victoryTimerRef.current) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
    const g = new Chess(puzzle.fen);
    let setupLast: { from: Square; to: Square } | null = null;
    if (puzzle.setupMove) {
      const m = g.move(puzzle.setupMove);
      if (m) setupLast = { from: m.from, to: m.to };
    }
    setFen(g.fen());
    setSolutionStep(0);
    setPhase('SOLVING');
    setPlayedMoves([]);
    setLastMove(setupLast);
    setBadge(null);
    setHintTier(0);
    setTotalHintsUsed(0);
    setMistakesCount(0);
    setBrilliantFoundNow(false);
    setRatingDelta(null);
    setRevealEngine(false);
    setPreviewLine(null);
    setMoveReport(null);
    setShowVictoryModal(false);
    setSolvedByPlayer(false);
    setVictoryFirstTry(false);
    setElapsedSec(0);
    startTimeRef.current = Date.now();
    recordedRef.current = false;
  }, [puzzle]);

  useEffect(() => {
    initPuzzle();
    return () => {
      if (opponentTimerRef.current) {
        window.clearTimeout(opponentTimerRef.current);
      }
      if (victoryTimerRef.current) {
        window.clearTimeout(victoryTimerRef.current);
      }
    };
  }, [initPuzzle]);

  useEffect(() => {
    if (phase === 'SOLVED') return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [phase, puzzle.id]);

  // Run deeper engine evaluation on current position with active engine profile
  useEffect(() => {
    const profile = ENGINE_PROFILES.find((p) => p.id === engineProfile) || ENGINE_PROFILES[0];
    setIsSearching(true);
    const cancel = chessAnalysisService.analyzePosition(
      fen,
      { profileId: engineProfile, multiPv: 3 },
      (res) => {
        setAnalysis(res);
        if (res.depth >= profile.maxDepth || res.source === 'stockfish-cloud') {
          setIsSearching(false);
        }
      }
    );
    return () => {
      cancel();
    };
  }, [fen, engineProfile]);

  const expectedMoveDetails = useMemo(() => {
    if (solutionStep >= puzzle.solution.length) return null;
    try {
      const g = new Chess(fen);
      return g.move(puzzle.solution[solutionStep]);
    } catch {
      return null;
    }
  }, [fen, puzzle.solution, solutionStep]);

  const playSoundForMove = (moveSan: string, isCapture: boolean, isCheck: boolean, isBrilliant: boolean) => {
    if (isBrilliant) {
      audioFx.playBrilliant();
    } else if (isCheck) {
      audioFx.playCheck();
    } else if (moveSan === 'O-O' || moveSan === 'O-O-O') {
      audioFx.playCastle();
    } else if (isCapture) {
      audioFx.playCapture();
    } else {
      audioFx.playMove();
    }
  };

  const handleMoveAttempt = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (phase !== 'SOLVING') return false;

    const fenBefore = fen;
    const g = new Chess(fenBefore);
    let userMove;
    try {
      userMove = g.move({ from, to, promotion: promotion || 'q' });
    } catch {
      return false;
    }
    if (!userMove) return false;

    const expectedSan = puzzle.solution[solutionStep];
    const isExactMatch = userMove.san === expectedSan || g.isCheckmate();

    // Ask the chess engine to evaluate this exact candidate move (sacrifice, CPL, refutation)
    chessAnalysisService.evaluateMove(fenBefore, userMove.san, 4).then((report) => {
      setMoveReport(report);
    });

    if (!isExactMatch) {
      audioFx.playWrong();
      setMistakesCount((prev) => prev + 1);
      setPhase('WRONG');
      setRevealEngine(true);
      setLastMove({ from: userMove.from, to: userMove.to });
      setBadge({ square: userMove.to, classification: 'blunder' });
      setFen(g.fen());
      return true;
    }

    const isBrilliant = solutionStep === puzzle.brilliantMoveIndex;
    playSoundForMove(userMove.san, Boolean(userMove.captured), g.inCheck(), isBrilliant);
    if (isBrilliant) {
      setBrilliantFoundNow(true);
    }

    setLastMove({ from: userMove.from, to: userMove.to });
    setBadge({
      square: userMove.to,
      classification: isBrilliant ? 'brilliant' : 'best',
    });
    setPlayedMoves((prev) => [...prev, { san: userMove.san, isBrilliant }]);
    setFen(g.fen());

    const nextStep = solutionStep + 1;

    const completePlayerSolve = () => {
      const isCleanFirstTry = mistakesCount === 0 && totalHintsUsed === 0;
      setPhase('SOLVED');
      setHintTier(0);
      setRevealEngine(true);
      setSolvedByPlayer(true);
      setVictoryFirstTry(isCleanFirstTry);
      window.setTimeout(() => audioFx.playSolved(), 220);
      if (!recordedRef.current) {
        recordedRef.current = true;
        const delta = onCompletePuzzle(puzzle, {
          solved: true,
          firstTryBrilliant: isCleanFirstTry,
          mistakesCount,
          hintsUsed: totalHintsUsed,
          timeSeconds: (Date.now() - startTimeRef.current) / 1000,
        });
        setRatingDelta(delta);
      }
      victoryTimerRef.current = window.setTimeout(() => {
        setShowVictoryModal(true);
      }, 480);
    };

    if (nextStep >= puzzle.solution.length || g.isCheckmate()) {
      completePlayerSolve();
      return true;
    }

    setPhase('OPPONENT_TURN');
    setHintTier(0);
    setSolutionStep(nextStep);

    opponentTimerRef.current = window.setTimeout(() => {
      const oppGame = new Chess(g.fen());
      const oppSan = puzzle.solution[nextStep];
      try {
        const oppMove = oppGame.move(oppSan);
        if (oppMove) {
          playSoundForMove(oppMove.san, Boolean(oppMove.captured), oppGame.inCheck(), false);
          setLastMove({ from: oppMove.from, to: oppMove.to });
          setBadge(null);
          setHintTier(0);
          setPlayedMoves((prev) => [...prev, { san: oppMove.san, isBrilliant: false }]);
          setFen(oppGame.fen());
          const afterOppStep = nextStep + 1;
          setSolutionStep(afterOppStep);
          if (afterOppStep >= puzzle.solution.length || oppGame.isCheckmate()) {
            completePlayerSolve();
          } else {
            setPhase('SOLVING');
          }
        }
      } catch {
        setPhase('SOLVED');
      }
    }, 460);

    return true;
  };

  const handleRetryWrongMove = () => {
    const g = new Chess(puzzle.fen);
    if (puzzle.setupMove) g.move(puzzle.setupMove);
    let last: { from: Square; to: Square } | null = null;
    for (let i = 0; i < solutionStep; i++) {
      const m = g.move(puzzle.solution[i]);
      if (m) last = { from: m.from, to: m.to };
    }
    setFen(g.fen());
    setLastMove(last);
    setBadge(null);
    setMoveReport(null);
    setPhase('SOLVING');
  };

  const handleStepBack = () => {
    if (phase === 'OPPONENT_TURN') return;
    if (phase === 'WRONG') {
      handleRetryWrongMove();
      return;
    }

    let targetStep = 0;
    if (phase === 'SOLVED') {
      const lastPlayerTurn =
        puzzle.solution.length % 2 === 1
          ? puzzle.solution.length - 1
          : puzzle.solution.length - 2;
      targetStep = Math.max(0, lastPlayerTurn);
    } else if (solutionStep >= 2) {
      targetStep = solutionStep - 2;
    } else {
      return;
    }

    const g = new Chess(puzzle.fen);
    let last: { from: Square; to: Square } | null = null;
    if (puzzle.setupMove) {
      const sm = g.move(puzzle.setupMove);
      if (sm) last = { from: sm.from, to: sm.to };
    }

    const rebuiltMoves: { san: string; isBrilliant: boolean }[] = [];
    for (let i = 0; i < targetStep; i++) {
      const m = g.move(puzzle.solution[i]);
      if (m) {
        last = { from: m.from, to: m.to };
        rebuiltMoves.push({
          san: m.san,
          isBrilliant: i === puzzle.brilliantMoveIndex,
        });
      }
    }

    audioFx.playMove();
    setFen(g.fen());
    setSolutionStep(targetStep);
    setPlayedMoves(rebuiltMoves);
    setLastMove(last);
    setBadge(null);
    setHintTier(0);
    setMoveReport(null);
    setPreviewLine(null);
    setBrilliantFoundNow(targetStep > puzzle.brilliantMoveIndex);
    setPhase('SOLVING');
  };

  const handleTriggerHint = () => {
    if (phase !== 'SOLVING' || hintTier >= 2) return;
    const nextTier = (hintTier + 1) as 1 | 2;
    setHintTier(nextTier);
    setTotalHintsUsed((prev) => prev + 1);
    audioFx.playMove();
  };

  const handleShowSolution = () => {
    if (opponentTimerRef.current) {
      window.clearTimeout(opponentTimerRef.current);
      opponentTimerRef.current = null;
    }
    const g = new Chess(puzzle.fen);
    if (puzzle.setupMove) g.move(puzzle.setupMove);
    const fullMoves: { san: string; isBrilliant: boolean }[] = [];
    let last: { from: Square; to: Square } | null = null;
    let brilliantSq: Square | null = null;

    puzzle.solution.forEach((san, idx) => {
      const m = g.move(san);
      if (m) {
        last = { from: m.from, to: m.to };
        const isBril = idx === puzzle.brilliantMoveIndex;
        if (isBril) brilliantSq = m.to;
        fullMoves.push({ san: m.san, isBrilliant: isBril });
      }
    });

    setFen(g.fen());
    setPlayedMoves(fullMoves);
    setSolutionStep(puzzle.solution.length);
    setLastMove(last);
    if (brilliantSq) {
      setBadge({ square: brilliantSq, classification: 'brilliant' });
    }
    setHintTier(0);
    setPhase('SOLVED');
    setRevealEngine(true);
    setBrilliantFoundNow(true);

    if (!recordedRef.current) {
      recordedRef.current = true;
      const delta = onCompletePuzzle(puzzle, {
        solved: false,
        firstTryBrilliant: false,
        mistakesCount: mistakesCount + 1,
        hintsUsed: Math.max(totalHintsUsed, 2),
        timeSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRatingDelta(delta);
    }
  };

  const activeArrows: BoardArrow[] = useMemo(() => {
    const list: BoardArrow[] = [];
    if (previewLine && previewLine.pvUci[0]) {
      const uci = previewLine.pvUci[0];
      list.push({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        color: 'cyan',
      });
    } else if (phase === 'WRONG' && moveReport?.refutationUci) {
      list.push({
        from: moveReport.refutationUci.slice(0, 2) as Square,
        to: moveReport.refutationUci.slice(2, 4) as Square,
        color: 'rose',
      });
    } else if (hintTier >= 2 && expectedMoveDetails && phase === 'SOLVING') {
      list.push({
        from: expectedMoveDetails.from,
        to: expectedMoveDetails.to,
        color: 'amber',
      });
    }
    return list;
  }, [previewLine, hintTier, expectedMoveDetails, phase, moveReport]);

  const highlightSquare = useMemo(() => {
    if (hintTier >= 1 && expectedMoveDetails && phase === 'SOLVING') {
      return expectedMoveDetails.from;
    }
    return null;
  }, [hintTier, expectedMoveDetails, phase]);

  const currentChess = useMemo(() => new Chess(fen), [fen]);
  const currentTurn = currentChess.turn();
  const themeText = THEME_LABELS[puzzle.theme][lang];
  const diffText = DIFFICULTY_LABELS[puzzle.difficulty][lang];
  const isAlreadySolved = solvedIds.has(puzzle.id);
  const canStepBack =
    phase === 'WRONG' || phase === 'SOLVED' || (phase === 'SOLVING' && solutionStep >= 2);

  const formattedClock = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(
    elapsedSec % 60
  ).padStart(2, '0')}`;

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100dvh-108px)] lg:min-h-[520px]">
      {/* Left/Center Full-Viewport Board Stage */}
      <div className="flex-1 min-w-0 flex flex-col items-center justify-center">
        <div className="w-full h-full flex flex-col items-center justify-center">
          {/* Square-locked container driven by available viewport height on desktop, full width on mobile */}
          <div
            className="flex flex-col justify-between gap-1.5 w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(320px,calc(100dvh-270px)))]"
          >
            {/* Opponent Player Bar (Top) */}
            <PlayerBar
              fen={fen}
              side={topSide}
              name={topSide === 'w' ? puzzle.playerWhite : puzzle.playerBlack}
              subtitle={`${puzzle.year}`}
              isTurn={currentTurn === topSide && phase !== 'SOLVED'}
            />

            {/* Eval Bar + Realistic Board Row */}
            <div className="flex items-stretch gap-2.5 w-full aspect-square">
              <EvalBar
                evalWhiteCp={analysis?.evalWhiteCp ?? 0}
                mateWhite={analysis?.mateWhite ?? null}
                orientation={orientation}
                title={copy.evalBarHint}
              />
              <div className="flex-1 min-w-0 h-full">
                <ChessBoard
                  fen={fen}
                  orientation={orientation}
                  boardTheme={boardTheme}
                  interactive={phase === 'SOLVING'}
                  lastMove={lastMove}
                  highlightSquare={highlightSquare}
                  badge={badge}
                  arrows={activeArrows}
                  promoteTitle={copy.promoteTitle}
                  onMoveAttempt={handleMoveAttempt}
                />
              </div>
            </div>

            {/* Active Player Bar (Bottom) */}
            <PlayerBar
              fen={fen}
              side={bottomSide}
              name={bottomSide === 'w' ? puzzle.playerWhite : puzzle.playerBlack}
              subtitle={
                bottomSide === basePlayerColor
                  ? `${stats.rating} Elo`
                  : `${puzzle.rating} Elo`
              }
              isTurn={currentTurn === bottomSide && phase !== 'SOLVED'}
              clockText={formattedClock}
            />

            {/* Chess.com-style On-Board Tactical Control Dock (Hint / Back / Solution) */}
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap sm:flex-nowrap">
                <button
                  type="button"
                  disabled={phase !== 'SOLVING' || hintTier >= 2}
                  onClick={handleTriggerHint}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    hintTier > 0 && phase === 'SOLVING'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                      : 'bg-slate-100 dark:bg-slate-800/90 hover:bg-amber-500/15 hover:text-amber-600 dark:hover:text-amber-300 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.hintBtn}</span>
                  {hintTier > 0 && phase === 'SOLVING' && (
                    <span dir="ltr" className="font-mono-tabular text-[11px] opacity-85">
                      {hintTier}/2
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!canStepBack}
                  onClick={handleStepBack}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Undo2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.backBtn}</span>
                </button>

                {phase !== 'SOLVED' ? (
                  <button
                    type="button"
                    onClick={handleShowSolution}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>{copy.shortSolutionBtn}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={initPuzzle}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>{copy.retryBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onNextPuzzle}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-[#1BA6B8] hover:bg-[#1793A4] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{copy.nextPuzzleBtn}</span>
                      <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyFenSafely(fen);
                    if (ok) {
                      setCopiedFen(true);
                      window.setTimeout(() => setCopiedFen(false), 1800);
                    }
                  }}
                  title={lang === 'ar' ? 'نسخ FEN' : 'Copy FEN'}
                  aria-label={lang === 'ar' ? 'نسخ FEN' : 'Copy FEN'}
                  className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:text-[#1BA6B8] dark:hover:text-[#22D3EE] text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  {copiedFen ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  title={copy.flipBoard}
                  aria-label={copy.flipBoard}
                  className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInEngineLab(fen)}
                  title={copy.analyzeInLab}
                  aria-label={copy.analyzeInLab}
                  className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:text-[#1BA6B8] dark:hover:text-[#22D3EE] text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  <Cpu className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Scrollable Analysis & Tactical Sidebar */}
      <aside className="w-full lg:w-[380px] xl:w-[430px] shrink-0 flex flex-col gap-3 lg:h-full lg:overflow-y-auto pb-2">
        {/* Puzzle Header & Live Status */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>{themeText}</span>
            <span aria-hidden="true">·</span>
            <span>{diffText}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{puzzle.rating} Elo</span>
            {isAlreadySolved && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-500 font-medium">{copy.solvedBadge}</span>
              </>
            )}
          </div>

          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
            {lang === 'ar' ? puzzle.titleAr : puzzle.titleEn}
          </h2>

          {/* GM Match Players & Historical Metadata */}
          <div className="mt-2.5 mb-3 flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/80 dark:border-slate-800/80">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex -space-x-2 rtl:space-x-reverse shrink-0">
                <PlayerPortrait name={puzzle.playerWhite} side="w" size="sm" />
                <PlayerPortrait name={puzzle.playerBlack} side="b" size="sm" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {puzzle.playerWhite} vs {puzzle.playerBlack}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {puzzle.event}
                  {puzzle.location ? ` · ${puzzle.location}` : ''}
                  {` · ${puzzle.matchDate || puzzle.year}`}
                </p>
                {puzzle.opening && (
                  <p className="text-[10px] font-mono-tabular text-slate-400 dark:text-slate-500 truncate">
                    {puzzle.opening}
                  </p>
                )}
              </div>
            </div>

            {puzzle.fullGameMoves && puzzle.fullGameMoves.length > 0 && (
              <button
                type="button"
                onClick={() => onWatchMatch(puzzle.id)}
                title={copy.watchFullMatch}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[#1BA6B8]/15 hover:bg-[#1BA6B8] text-[#0E7490] dark:text-[#22D3EE] hover:text-white transition-colors shrink-0 cursor-pointer whitespace-nowrap"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'المباراة' : 'Match'}</span>
              </button>
            )}
          </div>

          {/* Tactical Status Callout */}
          {phase === 'SOLVING' && !brilliantFoundNow && (
            <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/30 px-3 py-2.5 flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#22D3EE] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-cyan-900 dark:text-cyan-200">
                  {basePlayerColor === 'w' ? copy.whiteToMove : copy.blackToMove} · {copy.findBrilliant}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  {copy.sacrificedLabel}: <span className="font-mono-tabular font-bold">{puzzle.sacrificedPiece}</span>
                  {' · '}
                  {lang === 'ar' ? 'اسحب بالزر الأيمن لرسم أسهم الحساب' : 'Right-drag on board to draw arrows'}
                </p>
              </div>
            </div>
          )}

          {(phase === 'OPPONENT_TURN' || (phase === 'SOLVING' && brilliantFoundNow)) && (
            <div className="rounded-lg bg-[#1BA6B8]/15 border border-[#1BA6B8]/50 px-3 py-2.5 flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-md bg-[#1BA6B8] text-white font-mono-tabular font-extrabold text-xs flex items-center justify-center shrink-0">
                !!
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0E7490] dark:text-[#22D3EE]">
                  {copy.brilliantFoundTitle}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {phase === 'OPPONENT_TURN' ? copy.opponentThinking : copy.findBrilliant}
                </p>
              </div>
            </div>
          )}

          {phase === 'WRONG' && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2.5 space-y-2">
              <div className="flex items-start gap-2">
                <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {copy.wrongMoveTitle}
                  </p>
                  {moveReport && (
                    <p className="text-[11px] font-mono-tabular text-rose-600 dark:text-rose-300/90 mt-1">
                      -{moveReport.cpLoss} CPL
                      {moveReport.refutationLineSan.length > 0 && (
                        <> · {lang === 'ar' ? 'الرد:' : 'Refutation:'} {moveReport.refutationLineSan.slice(0, 3).join(' ')}</>
                      )}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetryWrongMove}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{copy.retryBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShowSolution}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{copy.solutionBtn}</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'SOLVED' && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {copy.puzzleSolvedTitle}
                  </span>
                </div>
                {ratingDelta !== null && (
                  <span
                    dir="ltr"
                    className={`text-xs font-bold font-mono-tabular ${
                      ratingDelta >= 0 ? 'text-emerald-500' : 'text-rose-400'
                    }`}
                  >
                    {ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta} Elo
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? puzzle.explanationAr : puzzle.explanationEn}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onNextPuzzle}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#1BA6B8] hover:bg-[#1793A4] text-white transition-colors cursor-pointer"
                >
                  <span>{copy.nextPuzzleBtn}</span>
                  <ArrowRight className={`w-3.5 h-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={initPuzzle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{copy.retryBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInEngineLab(fen)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1BA6B8] hover:text-[#1BA6B8] transition-colors cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'التحليل' : 'Analyze'}</span>
                </button>
                {solvedByPlayer && (
                  <button
                    type="button"
                    onClick={() => setShowVictoryModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'الهدية والمشاركة' : 'Reward & Share'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Engine Sacrifice & Brilliancy Verification Telemetry */}
          {moveReport && (moveReport.isSacrifice || moveReport.isBrilliant) && phase !== 'WRONG' && (
            <div className="mt-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#0E7490] dark:text-[#22D3EE]">
                {lang === 'ar' ? 'تحقق المحرك: تضحية عبقرية !!' : 'Engine Verified: Sacrifice !!'}
              </span>
              <span dir="ltr" className="font-mono-tabular text-slate-600 dark:text-slate-300">
                -{(moveReport.materialSacrificedCp / 100).toFixed(1)} mat ·{' '}
                {formatEvaluation(moveReport.playedEvalCp, moveReport.playedMateIn)}
              </span>
            </div>
          )}

          {/* Hint Display */}
          {hintTier >= 1 && phase === 'SOLVING' && (
            <div className="mt-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
              {solutionStep === 0
                ? hintTier === 1
                  ? lang === 'ar'
                    ? puzzle.hint1Ar
                    : puzzle.hint1En
                  : lang === 'ar'
                  ? puzzle.hint2Ar
                  : puzzle.hint2En
                : hintTier === 1
                ? lang === 'ar'
                  ? `تلميح الخطوة التالية: ركِّز على القطعة المظللة على الرقعة (${expectedMoveDetails?.from ?? ''}).`
                  : `Next-step hint: focus on the highlighted piece (${expectedMoveDetails?.from ?? ''}).`
                : lang === 'ar'
                ? `اتبع السهم الذهبي على الرقعة: ${expectedMoveDetails?.from ?? ''} ← ${expectedMoveDetails?.to ?? ''}`
                : `Follow the amber arrow on the board: ${expectedMoveDetails?.from ?? ''} → ${expectedMoveDetails?.to ?? ''}`}
            </div>
          )}

          {/* Engine Analysis Toggle */}
          {phase === 'SOLVING' && (
            <div className="flex items-center justify-end mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRevealEngine((r) => !r)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-cyan-500/15 hover:text-[#22D3EE] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? revealEngine
                      ? 'إخفاء المحرك'
                      : 'تحليل المحرك'
                    : revealEngine
                    ? 'Hide Engine'
                    : 'Show Engine'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Move Notation Box */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {copy.moveListTitle}
            </h3>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {playedMoves.length}/{puzzle.solution.length}
            </span>
          </div>
          {playedMoves.length === 0 ? (
            <p className="text-xs text-slate-500 py-0.5">
              {lang === 'ar' ? 'نفِّذ النقلة الأولى على الرقعة...' : 'Play the first move on the board...'}
            </p>
          ) : (
            <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
              {playedMoves.map((mv, idx) => (
                <span
                  key={`${mv.san}-${idx}`}
                  className={`px-2 py-0.5 rounded text-xs font-mono-tabular font-medium ${
                    mv.isBrilliant
                      ? 'bg-[#1BA6B8]/20 text-[#0E7490] dark:text-[#22D3EE] border border-[#1BA6B8]/40 font-bold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                  {mv.san}
                  {mv.isBrilliant ? '!!' : ''}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Multi-PV Engine Lines Panel */}
        {revealEngine && (
          <EnginePanel
            analysis={analysis}
            isSearching={isSearching}
            lang={lang}
            engineProfile={engineProfile}
            onChangeEngineProfile={onChangeEngineProfile}
            onPreviewLine={setPreviewLine}
          />
        )}
      </aside>

      {showVictoryModal && (
        <PuzzleVictoryModal
          puzzle={puzzle}
          stats={stats}
          ratingDelta={ratingDelta ?? 12}
          elapsedSec={elapsedSec}
          firstTryBrilliant={victoryFirstTry}
          lang={lang}
          onClose={() => setShowVictoryModal(false)}
          onNextPuzzle={() => {
            setShowVictoryModal(false);
            onNextPuzzle();
          }}
          onRetryPuzzle={() => {
            setShowVictoryModal(false);
            initPuzzle();
          }}
          onAnalyzePuzzle={() => {
            setShowVictoryModal(false);
            onOpenInEngineLab(fen);
          }}
        />
      )}
    </div>
  );
};
