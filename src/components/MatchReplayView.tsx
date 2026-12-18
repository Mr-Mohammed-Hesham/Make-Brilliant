import React, { useEffect, useMemo, useState } from 'react';
import { Chess, Color, Square } from 'chess.js';
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Pause,
  Play,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  BoardTheme,
  EngineAnalysisResult,
  EngineLine,
  EngineProfileId,
  Language,
  Puzzle,
} from '../types/chess';
import { UI_COPY } from '../i18n/translations';
import { chessAnalysisService, ENGINE_PROFILES } from '../engine/chessAnalysisService';
import { audioFx } from '../engine/audioFx';
import { BoardArrow, ChessBoard, SquareBadge } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { EnginePanel } from './EnginePanel';
import { PlayerBar } from './PlayerBar';
import { MATCH_HERO_ARTWORK, PlayerPortrait } from './PlayerPortrait';

interface MatchReplayViewProps {
  puzzle: Puzzle;
  lang: Language;
  boardTheme: BoardTheme;
  engineProfile: EngineProfileId;
  onChangeEngineProfile: (profileId: EngineProfileId) => void;
  onPlayAsGm: (puzzleId: string) => void;
  onBack: () => void;
}

interface ReplaySnapshot {
  fen: string;
  san: string | null;
  lastMove: { from: Square; to: Square } | null;
  captured: boolean;
  inCheck: boolean;
  isCastle: boolean;
  isBrilliantMove: boolean;
  turn: Color;
}

export const MatchReplayView: React.FC<MatchReplayViewProps> = ({
  puzzle,
  lang,
  boardTheme,
  engineProfile,
  onChangeEngineProfile,
  onPlayAsGm,
  onBack,
}) => {
  const copy = UI_COPY[lang];

  const { snapshots, brilliantPly, gmColor } = useMemo(() => {
    const moves = puzzle.fullGameMoves && puzzle.fullGameMoves.length > 0 ? puzzle.fullGameMoves : [];
    const startOffset = puzzle.puzzleStartPly ?? 0;
    const setupAdvance = puzzle.setupMove ? 1 : 0;
    const targetBrilliantPly = startOffset + setupAdvance + puzzle.brilliantMoveIndex;

    const g = new Chess();
    const list: ReplaySnapshot[] = [
      {
        fen: g.fen(),
        san: null,
        lastMove: null,
        captured: false,
        inCheck: false,
        isCastle: false,
        isBrilliantMove: false,
        turn: g.turn(),
      },
    ];

    for (let i = 0; i < moves.length; i++) {
      try {
        const res = g.move(moves[i]);
        if (!res) break;
        list.push({
          fen: g.fen(),
          san: res.san,
          lastMove: { from: res.from, to: res.to },
          captured: Boolean(res.captured),
          inCheck: g.inCheck(),
          isCastle: res.san === 'O-O' || res.san === 'O-O-O',
          isBrilliantMove: i === targetBrilliantPly,
          turn: g.turn(),
        });
      } catch {
        break;
      }
    }

    // Determine which GM executed the brilliant move
    const prePuzzleChess = new Chess(puzzle.fen);
    if (puzzle.setupMove) {
      try {
        prePuzzleChess.move(puzzle.setupMove);
      } catch {
        // ignore
      }
    }

    return {
      snapshots: list,
      brilliantPly: Math.min(targetBrilliantPly + 1, Math.max(0, list.length - 1)),
      gmColor: prePuzzleChess.turn(),
    };
  }, [puzzle]);

  const [ply, setPly] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [fastSpeed, setFastSpeed] = useState<boolean>(false);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<EngineAnalysisResult | null>(null);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [previewLine, setPreviewLine] = useState<EngineLine | null>(null);

  useEffect(() => {
    setPly(0);
    setIsPlaying(false);
    setFlipped(false);
    setPreviewLine(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [puzzle.id]);

  const currentSnap = snapshots[ply] || snapshots[0];
  const orientation: Color = flipped ? (gmColor === 'w' ? 'b' : 'w') : gmColor;
  const topSide: Color = orientation === 'w' ? 'b' : 'w';
  const bottomSide: Color = orientation;

  const playStepAudio = (snap: ReplaySnapshot) => {
    if (snap.isBrilliantMove) {
      audioFx.playBrilliant();
    } else if (snap.inCheck) {
      audioFx.playCheck();
    } else if (snap.isCastle) {
      audioFx.playCastle();
    } else if (snap.captured) {
      audioFx.playCapture();
    } else if (snap.san) {
      audioFx.playMove();
    }
  };

  const jumpToPly = (target: number) => {
    const clamped = Math.max(0, Math.min(snapshots.length - 1, target));
    setPly(clamped);
    setPreviewLine(null);
    const snap = snapshots[clamped];
    if (snap && clamped > 0) {
      playStepAudio(snap);
    }
  };

  useEffect(() => {
    if (!isPlaying) return;
    if (ply >= snapshots.length - 1) {
      setIsPlaying(false);
      return;
    }
    const delay = fastSpeed ? 550 : 950;
    const timer = window.setTimeout(() => {
      const next = ply + 1;
      setPly(next);
      const snap = snapshots[next];
      if (snap) playStepAudio(snap);
      if (next >= snapshots.length - 1) {
        setIsPlaying(false);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isPlaying, ply, snapshots, fastSpeed]);

  useEffect(() => {
    const profile = ENGINE_PROFILES.find((p) => p.id === engineProfile) || ENGINE_PROFILES[0];
    setIsSearching(true);
    const cancel = chessAnalysisService.analyzePosition(
      currentSnap.fen,
      { profileId: engineProfile, multiPv: 3 },
      (res) => {
        setAnalysis(res);
        if (res.depth >= profile.maxDepth || res.source === 'stockfish-cloud') {
          setIsSearching(false);
        }
      }
    );
    return () => cancel();
  }, [currentSnap.fen, engineProfile]);

  const badge: SquareBadge | null = useMemo(() => {
    if (currentSnap.isBrilliantMove && currentSnap.lastMove) {
      return { square: currentSnap.lastMove.to, classification: 'brilliant' };
    }
    return null;
  }, [currentSnap]);

  const arrows: BoardArrow[] = useMemo(() => {
    const active = previewLine?.pvUci[0];
    if (!active || active.length < 4) return [];
    return [
      {
        from: active.slice(0, 2) as Square,
        to: active.slice(2, 4) as Square,
        color: 'cyan',
      },
    ];
  }, [previewLine]);

  const gmName = gmColor === 'w' ? puzzle.playerWhite : puzzle.playerBlack;
  const moveRows = useMemo(() => {
    const pairs: { moveNum: number; whiteIdx: number; blackIdx: number | null }[] = [];
    for (let i = 1; i < snapshots.length; i += 2) {
      pairs.push({
        moveNum: Math.floor((i - 1) / 2) + 1,
        whiteIdx: i,
        blackIdx: i + 1 < snapshots.length ? i + 1 : null,
      });
    }
    return pairs;
  }, [snapshots]);

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100dvh-74px)] lg:min-h-[520px]">
      {/* Left/Center Full-Screen Realistic Board Stage */}
      <div className="flex-1 min-w-0 flex flex-col items-center justify-center">
        <div className="w-full h-full flex flex-col items-center justify-center">
          <div
            className="flex flex-col justify-between gap-1.5 w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(320px,calc(100dvh-215px)))]"
          >
            <PlayerBar
              fen={currentSnap.fen}
              side={topSide}
              name={topSide === 'w' ? puzzle.playerWhite : puzzle.playerBlack}
              subtitle={topSide === 'w' ? puzzle.whiteTitle : puzzle.blackTitle}
              isTurn={currentSnap.turn === topSide && ply < snapshots.length - 1}
            />

            <div className="flex items-stretch gap-2.5 w-full aspect-square">
              <EvalBar
                evalWhiteCp={analysis?.evalWhiteCp ?? 0}
                mateWhite={analysis?.mateWhite ?? null}
                orientation={orientation}
                title={copy.evalBarHint}
              />
              <div className="flex-1 min-w-0 h-full">
                <ChessBoard
                  fen={currentSnap.fen}
                  orientation={orientation}
                  boardTheme={boardTheme}
                  interactive={false}
                  lastMove={currentSnap.lastMove}
                  badge={badge}
                  arrows={arrows}
                  promoteTitle={copy.promoteTitle}
                  onMoveAttempt={() => false}
                />
              </div>
            </div>

            <PlayerBar
              fen={currentSnap.fen}
              side={bottomSide}
              name={bottomSide === 'w' ? puzzle.playerWhite : puzzle.playerBlack}
              subtitle={bottomSide === 'w' ? puzzle.whiteTitle : puzzle.blackTitle}
              isTurn={currentSnap.turn === bottomSide && ply < snapshots.length - 1}
            />

            {/* On-Board VCR Replay Controls Bar */}
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-2 py-1.5">
              <div dir="ltr" className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToPly(0);
                  }}
                  disabled={ply === 0}
                  aria-label="First move"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronFirst className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToPly(ply - 1);
                  }}
                  disabled={ply === 0}
                  aria-label="Previous move"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (ply >= snapshots.length - 1) setPly(0);
                    setIsPlaying((p) => !p);
                  }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="px-3 py-1.5 rounded-lg bg-[#1BA6B8] hover:bg-[#1793A4] text-white cursor-pointer flex items-center gap-1 text-xs font-semibold"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToPly(ply + 1);
                  }}
                  disabled={ply >= snapshots.length - 1}
                  aria-label="Next move"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToPly(snapshots.length - 1);
                  }}
                  disabled={ply >= snapshots.length - 1}
                  aria-label="Last move"
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLast className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    jumpToPly(brilliantPly);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-cyan-500/15 text-[#0E7490] dark:text-[#22D3EE] cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>!!</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  title={copy.flipBoard}
                  aria-label={copy.flipBoard}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Grandmaster Match Theater & Replay Sidebar */}
      <aside className="w-full lg:w-[390px] xl:w-[450px] shrink-0 flex flex-col gap-3 lg:h-full lg:overflow-y-auto pb-2">
        {/* Historical Match Header Card */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="relative h-24 w-full overflow-hidden bg-slate-900">
            <img
              src={MATCH_HERO_ARTWORK}
              alt={puzzle.event}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111827] via-[#111827]/60 to-transparent" />
            <div className="absolute inset-x-4 bottom-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#22D3EE] truncate">
                {copy.matchReplayTitle}
              </span>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 text-xs text-slate-200 hover:text-white cursor-pointer"
              >
                <ArrowLeft className={`w-3.5 h-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                <span>{copy.backToPuzzles}</span>
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3">
            {/* Players Row with Portraits */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <PlayerPortrait name={puzzle.playerWhite} side="w" size="md" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {puzzle.playerWhite}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {puzzle.whiteTitle || (lang === 'ar' ? 'الأبيض' : 'White')}
                  </p>
                </div>
              </div>

              <span className="text-xs font-mono-tabular font-bold text-slate-400 shrink-0">vs</span>

              <div className="flex items-center gap-2.5 min-w-0 flex-1 justify-end text-end">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {puzzle.playerBlack}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {puzzle.blackTitle || (lang === 'ar' ? 'الأسود' : 'Black')}
                  </p>
                </div>
                <PlayerPortrait name={puzzle.playerBlack} side="b" size="md" />
              </div>
            </div>

            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {lang === 'ar' ? puzzle.titleAr : puzzle.titleEn}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {puzzle.event}
                {puzzle.location ? ` · ${puzzle.location}` : ''}
                {` · ${puzzle.matchDate || puzzle.year}`}
              </p>
              {puzzle.opening && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                  {copy.openingLabel}: {puzzle.opening}
                </p>
              )}
            </div>

            {(puzzle.storyAr || puzzle.storyEn) && (
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0B0F17] rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/80">
                {lang === 'ar' ? puzzle.storyAr : puzzle.storyEn}
              </p>
            )}

            {/* Play as the GM CTA */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onPlayAsGm(puzzle.id)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#1BA6B8] hover:bg-[#1793A4] text-white transition-colors cursor-pointer"
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span>
                  {copy.playAsGm} ({gmName})
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  jumpToPly(brilliantPly);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 text-[#0E7490] dark:text-[#22D3EE] border border-cyan-500/30 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{copy.jumpToBrilliant}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Interactive VCR & Full PGN Move List */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div dir="ltr" className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  jumpToPly(0);
                }}
                disabled={ply === 0}
                aria-label="First move"
                className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronFirst className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  jumpToPly(ply - 1);
                }}
                disabled={ply === 0}
                aria-label="Previous move"
                className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ply >= snapshots.length - 1) setPly(0);
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="px-2.5 py-1.5 rounded-md bg-[#1BA6B8] text-white cursor-pointer flex items-center gap-1 text-xs font-semibold"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  jumpToPly(ply + 1);
                }}
                disabled={ply >= snapshots.length - 1}
                aria-label="Next move"
                className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  jumpToPly(snapshots.length - 1);
                }}
                disabled={ply >= snapshots.length - 1}
                aria-label="Last move"
                className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLast className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFastSpeed((f) => !f)}
                className="px-2 py-1 rounded text-xs font-mono-tabular font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {fastSpeed ? '1.8x' : '1.0x'}
              </button>
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {ply}/{Math.max(0, snapshots.length - 1)}
              </span>
            </div>
          </div>

          <div
            dir="ltr"
            className="max-h-40 overflow-y-auto pr-1 space-y-1 text-xs font-mono-tabular"
          >
            {moveRows.map((row) => {
              const wSnap = snapshots[row.whiteIdx];
              const bSnap = row.blackIdx !== null ? snapshots[row.blackIdx] : null;
              return (
                <div key={row.moveNum} className="grid grid-cols-[36px_1fr_1fr] items-center gap-1">
                  <span className="text-slate-400 dark:text-slate-500">{row.moveNum}.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      jumpToPly(row.whiteIdx);
                    }}
                    className={`text-left px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      ply === row.whiteIdx
                        ? 'bg-[#1BA6B8] text-white font-bold'
                        : wSnap.isBrilliantMove
                        ? 'bg-cyan-500/15 text-[#0E7490] dark:text-[#22D3EE] font-bold'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {wSnap.san}
                    {wSnap.isBrilliantMove ? '!!' : ''}
                  </button>
                  {bSnap && row.blackIdx !== null ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        jumpToPly(row.blackIdx!);
                      }}
                      className={`text-left px-2 py-0.5 rounded transition-colors cursor-pointer ${
                        ply === row.blackIdx
                          ? 'bg-[#1BA6B8] text-white font-bold'
                          : bSnap.isBrilliantMove
                          ? 'bg-cyan-500/15 text-[#0E7490] dark:text-[#22D3EE] font-bold'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {bSnap.san}
                      {bSnap.isBrilliantMove ? '!!' : ''}
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Engine Panel with Switchable Depth Profiles */}
        <EnginePanel
          analysis={analysis}
          isSearching={isSearching}
          lang={lang}
          engineProfile={engineProfile}
          onChangeEngineProfile={onChangeEngineProfile}
          onPreviewLine={setPreviewLine}
        />
      </aside>
    </div>
  );
};
