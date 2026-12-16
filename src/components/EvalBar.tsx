import React from 'react';
import { Color } from 'chess.js';
import { evalToWhiteBarPercent, formatEvaluation } from '../engine/chessAnalysisService';

interface EvalBarProps {
  evalWhiteCp: number;
  mateWhite: number | null;
  orientation: Color;
  title?: string;
}

export const EvalBar: React.FC<EvalBarProps> = ({ evalWhiteCp, mateWhite, orientation, title }) => {
  const whitePct = evalToWhiteBarPercent(evalWhiteCp, mateWhite);
  const label = formatEvaluation(evalWhiteCp, mateWhite);
  const whiteAdvantage = mateWhite !== null ? mateWhite > 0 : evalWhiteCp >= 0;

  return (
    <div
      dir="ltr"
      title={title}
      className="relative w-7 sm:w-8 h-full min-h-[260px] rounded-md overflow-hidden border border-slate-700/80 bg-[#1B2230] flex flex-col justify-between select-none shrink-0"
      aria-label={`Evaluation ${label}`}
    >
      {orientation === 'w' ? (
        <>
          <div
            className="w-full bg-[#1B2230] transition-all duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
          <div
            className="w-full bg-[#F1F5F9] transition-all duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#F1F5F9] transition-all duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
          <div
            className="w-full bg-[#1B2230] transition-all duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
        </>
      )}

      {/* Score indicator pinned to winning side */}
      <span
        className={`absolute left-0 right-0 text-center text-[10px] font-bold font-mono-tabular px-0.5 pointer-events-none ${
          whiteAdvantage
            ? orientation === 'w'
              ? 'bottom-1.5 text-slate-900'
              : 'top-1.5 text-slate-900'
            : orientation === 'w'
            ? 'top-1.5 text-slate-100'
            : 'bottom-1.5 text-slate-100'
        }`}
      >
        {label}
      </span>
    </div>
  );
};
