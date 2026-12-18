import React, { useEffect, useMemo, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { Check, Copy, FlipVertical2, RotateCcw, Undo2, Upload } from 'lucide-react';
import { BoardTheme, EngineAnalysisResult, EngineLine, EngineProfileId, Language } from '../types/chess';
import { CLASSIFICATION_LABELS, UI_COPY } from '../i18n/translations';
import { chessAnalysisService, ENGINE_PROFILES, MoveEvaluationReport } from '../engine/chessAnalysisService';
import { audioFx } from '../engine/audioFx';
import { copyFenSafely, exportCleanFen, normalizeFenInput } from '../utils/fenUtils';
import { BoardArrow, ChessBoard, SquareBadge } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { EnginePanel } from './EnginePanel';
import { PlayerBar } from './PlayerBar';

interface EngineLabProps {
  initialFen?: string;
  lang: Language;
  boardTheme: BoardTheme;
  engineProfile: EngineProfileId;
  onChangeEngineProfile: (profileId: EngineProfileId) => void;
}

export const EngineLab: React.FC<EngineLabProps> = ({
  initialFen,
  lang,
  boardTheme,
  engineProfile,
  onChangeEngineProfile,
}) => {
  const copy = UI_COPY[lang];
  const [fen, setFen] = useState(
    initialFen || '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16'
  );
  const [fenInput, setFenInput] = useState(fen);
  const [fenError, setFenError] = useState<string | null>(null);
  const [fenSuccess, setFenSuccess] = useState(false);
  const [copiedFen, setCopiedFen] = useState(false);
  const [historyFens, setHistoryFens] = useState<string[]>([]);
  const [moveSans, setMoveSans] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [badge, setBadge] = useState<SquareBadge | null>(null);
  const [lastReport, setLastReport] = useState<MoveEvaluationReport | null>(null);
  const [orientation, setOrientation] = useState<Color>('w');
  const [analysis, setAnalysis] = useState<EngineAnalysisResult | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [previewLine, setPreviewLine] = useState<EngineLine | null>(null);

  useEffect(() => {
    if (initialFen) {
      const normalized = normalizeFenInput(initialFen);
      try {
        const g = new Chess(normalized);
        const validFen = g.fen();
        setFen(validFen);
        setFenInput(validFen);
        setHistoryFens([]);
        setMoveSans([]);
        setLastMove(null);
        setBadge(null);
        setLastReport(null);
        setPreviewLine(null);
        setFenError(null);
        setOrientation(g.turn());
      } catch {
        // ignore invalid external FEN
      }
    }
  }, [initialFen]);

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
    return () => cancel();
  }, [fen, engineProfile]);

  const handleMoveAttempt = (from: Square, to: Square, promotion?: PieceSymbol) => {
    const fenBefore = fen;
    const g = new Chess(fenBefore);
    try {
      const m = g.move({ from, to, promotion: promotion || 'q' });
      if (!m) return false;

      if (g.inCheck()) audioFx.playCheck();
      else if (m.san === 'O-O' || m.san === 'O-O-O') audioFx.playCastle();
      else if (m.captured) audioFx.playCapture();
      else audioFx.playMove();

      setHistoryFens((prev) => [...prev, fenBefore]);
      setMoveSans((prev) => [...prev, m.san]);
      setLastMove({ from: m.from, to: m.to });
      setBadge(null);
      const nextFen = g.fen();
      setFen(nextFen);
      setFenInput(nextFen);
      setPreviewLine(null);

      chessAnalysisService.evaluateMove(fenBefore, m.san, 4).then((report) => {
        setLastReport(report);
        setBadge({ square: m.to, classification: report.classification });
        if (report.isBrilliant) {
          audioFx.playBrilliant();
        }
      });

      return true;
    } catch {
      return false;
    }
  };

  const handlePlayUciMove = (uci: string) => {
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promotion = (uci.length > 4 ? uci.slice(4, 5) : undefined) as PieceSymbol | undefined;
    handleMoveAttempt(from, to, promotion);
  };

  const handleUndo = () => {
    if (historyFens.length === 0) return;
    const prevFen = historyFens[historyFens.length - 1];
    setHistoryFens((prev) => prev.slice(0, -1));
    setMoveSans((prev) => prev.slice(0, -1));
    setFen(prevFen);
    setFenInput(prevFen);
    setLastMove(null);
    setBadge(null);
    setLastReport(null);
    setPreviewLine(null);
  };

  const handleReset = () => {
    const startFen = new Chess().fen();
    setFen(startFen);
    setFenInput(startFen);
    setHistoryFens([]);
    setMoveSans([]);
    setLastMove(null);
    setBadge(null);
    setLastReport(null);
    setPreviewLine(null);
    setOrientation('w');
    setFenError(null);
  };

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = normalizeFenInput(fenInput);
    if (!candidate) {
      setFenError(lang === 'ar' ? 'يرجى لصق كود FEN أولاً' : 'Please paste a FEN string first');
      return;
    }
    try {
      const g = new Chess(candidate);
      const validFen = g.fen();
      setFen(validFen);
      setFenInput(validFen);
      setHistoryFens([]);
      setMoveSans([]);
      setLastMove(null);
      setBadge(null);
      setLastReport(null);
      setPreviewLine(null);
      setOrientation(g.turn());
      setFenError(null);
      setFenSuccess(true);
      setTimeout(() => setFenSuccess(false), 2200);
    } catch {
      setFenSuccess(false);
      setFenError(
        lang === 'ar'
          ? 'صيغة FEN غير صالحة — تأكد من ترتيب الصفوف والقطع'
          : 'Invalid FEN string — check piece placement and turn fields'
      );
    }
  };

  const handleCopyFen = async () => {
    const clean = exportCleanFen(fen);
    setFenInput(clean);
    const ok = await copyFenSafely(clean);
    if (ok) {
      setCopiedFen(true);
      setTimeout(() => setCopiedFen(false), 1800);
    }
  };

  const arrows: BoardArrow[] = useMemo(() => {
    const active = previewLine?.pvUci[0] || analysis?.lines[0]?.pvUci[0];
    if (!active || active.length < 4) return [];
    return [
      {
        from: active.slice(0, 2) as Square,
        to: active.slice(2, 4) as Square,
        color: previewLine ? 'cyan' : 'emerald',
      },
    ];
  }, [previewLine, analysis]);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const topSide: Color = orientation === 'w' ? 'b' : 'w';
  const bottomSide: Color = orientation;

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100dvh-108px)] lg:min-h-[520px]">
      {/* Full-Viewport Board Stage */}
      <div className="flex-1 min-w-0 flex flex-col items-center justify-center">
        <div
          className="flex flex-col justify-between gap-1.5 w-full max-w-[min(100%,520px)] lg:max-w-[min(100%,max(320px,calc(100dvh-236px)))]"
        >
          <PlayerBar
            fen={fen}
            side={topSide}
            name={topSide === 'w' ? 'White' : 'Black'}
            isTurn={chess.turn() === topSide && !chess.isGameOver()}
          />

          <div className="flex items-stretch gap-2.5 w-full aspect-square">
            <EvalBar
              evalWhiteCp={analysis?.evalWhiteCp ?? 0}
              mateWhite={analysis?.mateWhite ?? null}
              orientation={orientation}
            />
            <div className="flex-1 min-w-0 h-full">
              <ChessBoard
                fen={fen}
                orientation={orientation}
                boardTheme={boardTheme}
                interactive={!chess.isGameOver()}
                lastMove={lastMove}
                badge={badge}
                arrows={arrows}
                promoteTitle={copy.promoteTitle}
                onMoveAttempt={handleMoveAttempt}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              <PlayerBar
                fen={fen}
                side={bottomSide}
                name={bottomSide === 'w' ? 'White' : 'Black'}
                isTurn={chess.turn() === bottomSide && !chess.isGameOver()}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyFens.length === 0}
                title={copy.undoMove}
                className="p-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                title={copy.resetPosition}
                className="p-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                title={copy.flipBoard}
                className="p-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <FlipVertical2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right Engine Sidebar */}
      <aside className="w-full lg:w-[380px] xl:w-[430px] shrink-0 flex flex-col gap-3 lg:h-full lg:overflow-y-auto pb-2">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {copy.engineLabTitle}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {copy.engineLabSubtitle}
          </p>

          {lastReport && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className={`font-mono-tabular font-bold ${CLASSIFICATION_LABELS[lastReport.classification].colorClass}`}>
                  {CLASSIFICATION_LABELS[lastReport.classification].symbol}{' '}
                  {CLASSIFICATION_LABELS[lastReport.classification][lang]}
                </span>
                <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
                  ({lastReport.moveSan})
                </span>
              </div>
              <span dir="ltr" className="font-mono-tabular text-slate-500">
                -{lastReport.cpLoss} CPL
              </span>
            </div>
          )}
        </div>

        <EnginePanel
          analysis={analysis}
          isSearching={isSearching}
          lang={lang}
          engineProfile={engineProfile}
          onChangeEngineProfile={onChangeEngineProfile}
          onPreviewLine={setPreviewLine}
          onPlayLineMove={handlePlayUciMove}
        />

        <form
          onSubmit={handleLoadFen}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="fen-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              FEN
            </label>
            <button
              type="button"
              onClick={handleCopyFen}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#1BA6B8] cursor-pointer"
            >
              {copiedFen ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              <span>{copiedFen ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : (lang === 'ar' ? 'نسخ FEN' : 'Copy FEN')}</span>
            </button>
          </div>
          <div className="flex gap-2">
            <input
              id="fen-input"
              dir="ltr"
              type="text"
              value={fenInput}
              onChange={(e) => {
                setFenInput(e.target.value);
                if (fenError) setFenError(null);
              }}
              onFocus={(e) => e.currentTarget.select()}
              placeholder={copy.fenPlaceholder}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-xs font-mono-tabular bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1BA6B8]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1BA6B8] hover:bg-[#1793A4] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{copy.loadFen}</span>
            </button>
          </div>
          {fenError && <p className="text-xs text-rose-500">{fenError}</p>}
          {fenSuccess && (
            <p className="text-xs text-emerald-500">
              {lang === 'ar' ? 'تم تحميل الموقف بنجاح.' : 'Position loaded successfully.'}
            </p>
          )}
        </form>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            {copy.moveListTitle}
          </h3>
          {moveSans.length === 0 ? (
            <p className="text-xs text-slate-500">
              {lang === 'ar'
                ? 'حرّك القطع بحرية أو اضغط على أي تفريع من المحرك لتجربته.'
                : 'Move pieces freely or click any top engine move.'}
            </p>
          ) : (
            <div dir="ltr" className="flex flex-wrap gap-1.5">
              {moveSans.map((san, idx) => (
                <span
                  key={`${san}-${idx}`}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono-tabular text-slate-800 dark:text-slate-200"
                >
                  {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                  {san}
                </span>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
