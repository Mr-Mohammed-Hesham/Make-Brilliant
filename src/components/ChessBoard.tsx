import React, { useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { BoardTheme, MoveClassification } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

export interface BoardArrow {
  from: Square;
  to: Square;
  color: 'cyan' | 'emerald' | 'amber' | 'rose';
}

export interface SquareBadge {
  square: Square;
  classification: MoveClassification;
}

interface ChessBoardProps {
  fen: string;
  orientation: Color;
  boardTheme: BoardTheme;
  interactive: boolean;
  lastMove?: { from: Square; to: Square } | null;
  highlightSquare?: Square | null;
  badge?: SquareBadge | null;
  arrows?: BoardArrow[];
  promoteTitle: string;
  onMoveAttempt: (from: Square, to: Square, promotion?: PieceSymbol) => boolean | void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

// Authentic Chess.com & Lichess board color palettes
const THEME_COLORS: Record<
  BoardTheme,
  { light: string; dark: string; lightCoord: string; darkCoord: string; lastLight: string; lastDark: string }
> = {
  emerald: {
    // Classic Chess.com Tournament Green
    light: 'bg-[#EEEED2]',
    dark: 'bg-[#769656]',
    lightCoord: 'text-[#769656]',
    darkCoord: 'text-[#EEEED2]',
    lastLight: 'bg-[#F6F669]/80',
    lastDark: 'bg-[#BACA2B]/80',
  },
  walnut: {
    // Classic Lichess Wood Brown
    light: 'bg-[#F0D9B5]',
    dark: 'bg-[#B58863]',
    lightCoord: 'text-[#B58863]',
    darkCoord: 'text-[#F0D9B5]',
    lastLight: 'bg-[#CDD26A]/75',
    lastDark: 'bg-[#AAA23A]/75',
  },
  slate: {
    // Tournament Blue-Slate
    light: 'bg-[#DEE3E6]',
    dark: 'bg-[#8CA2AD]',
    lightCoord: 'text-[#64748B]',
    darkCoord: 'text-[#F1F5F9]',
    lastLight: 'bg-[#FDE68A]/75',
    lastDark: 'bg-[#D97706]/50',
  },
};

function squareToCoords(square: Square, orientation: Color): { x: number; y: number } {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function getBadgeStyle(classification: MoveClassification): { label: string; bg: string; text: string } {
  switch (classification) {
    case 'brilliant':
      return { label: '!!', bg: 'bg-[#1BA6B8] border-white/80', text: 'text-white' };
    case 'great':
      return { label: '!', bg: 'bg-sky-500 border-white/80', text: 'text-white' };
    case 'best':
      return { label: '✓', bg: 'bg-emerald-500 border-white/80', text: 'text-white' };
    case 'inaccuracy':
      return { label: '?!', bg: 'bg-amber-400 border-white/80', text: 'text-slate-950' };
    case 'mistake':
      return { label: '?', bg: 'bg-orange-500 border-white/80', text: 'text-white' };
    case 'blunder':
      return { label: '✕', bg: 'bg-rose-600 border-white/80', text: 'text-white' };
  }
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  boardTheme,
  interactive,
  lastMove,
  highlightSquare,
  badge,
  arrows = [],
  promoteTitle,
  onMoveAttempt,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);

  // User right-click square highlights & calculation arrows (Chess.com / Lichess style)
  const [userHighlights, setUserHighlights] = useState<Set<Square>>(new Set());
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const rightDragStartRef = useRef<Square | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const turnColor = chess.turn();
  const isInCheck = chess.inCheck();

  const legalTargets = useMemo(() => {
    const source = selectedSquare || dragFrom;
    if (!source || !interactive) return new Map<Square, boolean>();
    const moves = chess.moves({ square: source, verbose: true });
    const map = new Map<Square, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare, dragFrom, interactive]);

  const checkedKingSquare = useMemo(() => {
    if (!isInCheck) return null;
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turnColor) {
          return `${FILES[c]}${RANKS[r]}` as Square;
        }
      }
    }
    return null;
  }, [chess, isInCheck, turnColor]);

  const displayedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayedFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const palette = THEME_COLORS[boardTheme];

  const attemptMove = (from: Square, to: Square) => {
    const moves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (moves.length === 0) return false;
    const needsPromotion = moves.some((m) => Boolean(m.promotion));
    if (needsPromotion) {
      setPendingPromotion({ from, to });
      setSelectedSquare(null);
      return true;
    }
    setSelectedSquare(null);
    setDragFrom(null);
    setUserHighlights(new Set());
    setUserArrows([]);
    onMoveAttempt(from, to);
    return true;
  };

  const handleSquareClick = (sq: Square) => {
    // Left click clears manual drawing overlays like Chess.com / Lichess
    if (userHighlights.size > 0 || userArrows.length > 0) {
      setUserHighlights(new Set());
      setUserArrows([]);
    }

    if (!interactive || pendingPromotion) return;

    const piece = chess.get(sq);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        attemptMove(selectedSquare, sq);
        return;
      }
      if (piece && piece.color === turnColor) {
        setSelectedSquare(sq);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (piece && piece.color === turnColor) {
      setSelectedSquare(sq);
    }
  };

  const handleRightMouseDown = (sq: Square, e: React.MouseEvent) => {
    if (e.button === 2) {
      e.preventDefault();
      rightDragStartRef.current = sq;
    }
  };

  const handleRightMouseUp = (sq: Square, e: React.MouseEvent) => {
    if (e.button !== 2) return;
    e.preventDefault();
    const startSq = rightDragStartRef.current;
    rightDragStartRef.current = null;
    if (!startSq) return;

    if (startSq === sq) {
      setUserHighlights((prev) => {
        const next = new Set(prev);
        if (next.has(sq)) next.delete(sq);
        else next.add(sq);
        return next;
      });
    } else {
      setUserArrows((prev) => {
        const existsIdx = prev.findIndex((a) => a.from === startSq && a.to === sq);
        if (existsIdx !== -1) {
          return prev.filter((_, idx) => idx !== existsIdx);
        }
        return [...prev, { from: startSq, to: sq, color: 'amber' }];
      });
    }
  };

  const handleDragStart = (sq: Square, e: React.DragEvent) => {
    if (!interactive) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(sq);
    if (!piece || piece.color !== turnColor) {
      e.preventDefault();
      return;
    }
    setDragFrom(sq);
    setSelectedSquare(sq);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', sq);
  };

  const handleDrop = (targetSq: Square, e: React.DragEvent) => {
    e.preventDefault();
    const sourceSq = (e.dataTransfer.getData('text/plain') as Square) || dragFrom;
    setDragFrom(null);
    if (!sourceSq || !interactive) return;
    if (sourceSq === targetSq) return;
    attemptMove(sourceSq, targetSq);
  };

  const combinedArrows = [...arrows, ...userArrows];

  return (
    <div
      dir="ltr"
      onContextMenu={(e) => e.preventDefault()}
      className="relative w-full h-full aspect-square select-none rounded-md overflow-hidden shadow-[0_14px_40px_rgba(0,0,0,0.55)] ring-1 ring-black/40"
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayedRanks.map((rank, rIdx) =>
          displayedFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileOriginalIdx = FILES.indexOf(file);
            const rankOriginalIdx = RANKS.indexOf(rank);
            const isLight = (fileOriginalIdx + rankOriginalIdx) % 2 === 0;
            const piece = chess.get(sq);

            const isLastMoveSq = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isSelected = selectedSquare === sq;
            const isLegalTarget = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isKingChecked = checkedKingSquare === sq;
            const isHintSquare = highlightSquare === sq;
            const isUserHighlighted = userHighlights.has(sq);
            const squareBadge = badge && badge.square === sq ? getBadgeStyle(badge.classification) : null;

            return (
              <div
                key={sq}
                role="button"
                tabIndex={interactive ? 0 : -1}
                aria-label={`Square ${sq}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
                onClick={() => handleSquareClick(sq)}
                onMouseDown={(e) => handleRightMouseDown(sq, e)}
                onMouseUp={(e) => handleRightMouseUp(sq, e)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSquareClick(sq);
                  }
                }}
                onDragOver={(e) => {
                  if (interactive) e.preventDefault();
                }}
                onDrop={(e) => handleDrop(sq, e)}
                className={`relative flex items-center justify-center ${
                  isLight ? palette.light : palette.dark
                } ${interactive ? 'cursor-pointer' : 'cursor-default'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-inset`}
              >
                {/* Last move highlight */}
                {isLastMoveSq && (
                  <div
                    className={`absolute inset-0 pointer-events-none ${
                      isLight ? palette.lastLight : palette.lastDark
                    }`}
                  />
                )}

                {/* User right-click highlight */}
                {isUserHighlighted && (
                  <div className="absolute inset-0 bg-rose-500/55 pointer-events-none" />
                )}

                {/* Selected square tint */}
                {isSelected && (
                  <div className="absolute inset-0 bg-cyan-400/35 ring-2 ring-inset ring-cyan-300 pointer-events-none" />
                )}

                {/* Hint square highlight */}
                {isHintSquare && !isSelected && (
                  <div className="absolute inset-0 bg-amber-400/40 ring-2 ring-inset ring-amber-300 pointer-events-none" />
                )}

                {/* King in check radial glow */}
                {isKingChecked && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(220,38,38,0.92) 0%, rgba(220,38,38,0.35) 58%, transparent 78%)',
                    }}
                  />
                )}

                {/* Rank coordinate on left edge */}
                {fIdx === 0 && (
                  <span
                    className={`absolute top-0.5 left-1 text-[11px] font-bold leading-none pointer-events-none ${
                      isLight ? palette.lightCoord : palette.darkCoord
                    }`}
                  >
                    {rank}
                  </span>
                )}

                {/* File coordinate on bottom edge */}
                {rIdx === 7 && (
                  <span
                    className={`absolute bottom-0.5 right-1 text-[11px] font-bold leading-none pointer-events-none ${
                      isLight ? palette.lightCoord : palette.darkCoord
                    }`}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move target markers */}
                {isLegalTarget && !isCaptureTarget && (
                  <div className="w-[28%] h-[28%] rounded-full bg-black/18 pointer-events-none z-10" />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <div className="absolute inset-[5%] rounded-full border-[5px] border-black/20 pointer-events-none z-10" />
                )}

                {/* Chess Piece */}
                {piece && (
                  <div
                    draggable={interactive && piece.color === turnColor}
                    onDragStart={(e) => handleDragStart(sq, e)}
                    className={`relative z-10 w-[88%] h-[88%] transition-transform duration-150 ${
                      interactive && piece.color === turnColor ? 'cursor-grab active:cursor-grabbing hover:scale-[1.03]' : ''
                    }`}
                  >
                    <ChessPieceSvg type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Brilliant / Move Classification Badge */}
                {squareBadge && (
                  <div
                    className={`absolute top-0.5 right-0.5 z-30 min-w-[24px] h-[24px] px-1 rounded-full border-2 flex items-center justify-center text-[11px] font-extrabold font-mono-tabular shadow-lg ${squareBadge.bg} ${squareBadge.text}`}
                  >
                    {squareBadge.label}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SVG Tactical & User Calculation Arrows Overlay */}
      {combinedArrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          aria-hidden="true"
        >
          <defs>
            <marker id="arrow-cyan" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
              <polygon points="0 0, 4 2, 0 4" fill="#22D3EE" />
            </marker>
            <marker id="arrow-emerald" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
              <polygon points="0 0, 4 2, 0 4" fill="#10B981" />
            </marker>
            <marker id="arrow-amber" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
              <polygon points="0 0, 4 2, 0 4" fill="#F59E0B" />
            </marker>
            <marker id="arrow-rose" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
              <polygon points="0 0, 4 2, 0 4" fill="#F43F5E" />
            </marker>
          </defs>
          {combinedArrows.map((arrow, idx) => {
            const start = squareToCoords(arrow.from, orientation);
            const end = squareToCoords(arrow.to, orientation);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy) || 1;
            const endX = end.x - (dx / len) * 20;
            const endY = end.y - (dy / len) * 20;
            const strokeColor =
              arrow.color === 'cyan'
                ? '#22D3EE'
                : arrow.color === 'emerald'
                ? '#10B981'
                : arrow.color === 'rose'
                ? '#F43F5E'
                : '#F59E0B';
            return (
              <line
                key={`${arrow.from}-${arrow.to}-${idx}`}
                x1={start.x}
                y1={start.y}
                x2={endX}
                y2={endY}
                stroke={strokeColor}
                strokeWidth="14"
                strokeLinecap="round"
                strokeOpacity="0.84"
                markerEnd={`url(#arrow-${arrow.color})`}
              />
            );
          })}
        </svg>
      )}

      {/* Pawn Promotion Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-40 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 sm:p-4 shadow-2xl max-w-[92%] sm:max-w-xs max-h-full overflow-y-auto w-full text-center">
            <p className="text-xs sm:text-sm font-semibold text-slate-100 mb-2.5 sm:mb-3">{promoteTitle}</p>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((pType) => (
                <button
                  key={pType}
                  type="button"
                  onClick={() => {
                    const { from, to } = pendingPromotion;
                    setPendingPromotion(null);
                    onMoveAttempt(from, to, pType);
                  }}
                  className="aspect-square min-h-[44px] rounded-lg bg-slate-800 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-400 p-1.5 sm:p-2 transition-colors flex items-center justify-center cursor-pointer"
                >
                  <ChessPieceSvg type={pType} color={turnColor} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
