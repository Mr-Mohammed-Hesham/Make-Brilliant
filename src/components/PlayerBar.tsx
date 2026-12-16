import React, { useMemo } from 'react';
import { Chess, Color, PieceSymbol } from 'chess.js';

interface PlayerBarProps {
  fen: string;
  side: Color;
  name: string;
  subtitle?: string;
  isTurn: boolean;
  clockText?: string;
}

const START_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const PIECE_WEIGHTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

const PIECE_GLYPHS: Record<Exclude<PieceSymbol, 'k'>, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export const PlayerBar: React.FC<PlayerBarProps> = ({
  fen,
  side,
  name,
  subtitle,
  isTurn,
  clockText,
}) => {
  const { capturedPieces, advantage } = useMemo(() => {
    const chess = new Chess(fen);
    const board = chess.board();
    const presentW: Record<Exclude<PieceSymbol, 'k'>, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
    const presentB: Record<Exclude<PieceSymbol, 'k'>, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };

    let totalW = 0;
    let totalB = 0;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (!sq || sq.type === 'k') continue;
        if (sq.color === 'w') {
          presentW[sq.type]++;
          totalW += PIECE_WEIGHTS[sq.type];
        } else {
          presentB[sq.type]++;
          totalB += PIECE_WEIGHTS[sq.type];
        }
      }
    }

    // Pieces captured BY `side` are the opponent's missing pieces
    const oppPresent = side === 'w' ? presentB : presentW;
    const captured: Exclude<PieceSymbol, 'k'>[] = [];
    (['q', 'r', 'b', 'n', 'p'] as Exclude<PieceSymbol, 'k'>[]).forEach((t) => {
      const missing = Math.max(0, START_COUNTS[t] - oppPresent[t]);
      for (let i = 0; i < missing; i++) captured.push(t);
    });

    const diff = side === 'w' ? totalW - totalB : totalB - totalW;
    return { capturedPieces: captured, advantage: diff > 0 ? diff : 0 };
  }, [fen, side]);

  return (
    <div dir="ltr" className="flex items-center justify-between gap-3 px-1 py-1.5 min-h-[38px]">
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-7 h-7 rounded-md flex items-center justify-center text-sm font-bold border shrink-0 ${
            side === 'w'
              ? 'bg-slate-100 text-slate-900 border-slate-300'
              : 'bg-slate-800 text-slate-100 border-slate-600'
          }`}
          aria-hidden="true"
        >
          {side === 'w' ? '♔' : '♚'}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {name}
            </span>
            {subtitle && (
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                {subtitle}
              </span>
            )}
          </div>

          {capturedPieces.length > 0 && (
            <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 leading-none mt-0.5">
              <span className="tracking-tighter">
                {capturedPieces.slice(0, 12).map((p, idx) => (
                  <span key={`${p}-${idx}`}>{PIECE_GLYPHS[p]}</span>
                ))}
              </span>
              {advantage > 0 && (
                <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                  +{advantage}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {clockText && (
          <div
            className={`px-2.5 py-1 rounded-md text-xs font-mono-tabular font-bold border ${
              isTurn
                ? 'bg-slate-900 text-white border-slate-700 dark:bg-slate-100 dark:text-slate-950 dark:border-slate-300'
                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#111827] dark:text-slate-400 dark:border-slate-800'
            }`}
          >
            {clockText}
          </div>
        )}
      </div>
    </div>
  );
};
