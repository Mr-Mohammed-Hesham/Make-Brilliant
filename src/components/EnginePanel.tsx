import React from 'react';
import { Cpu, Eye } from 'lucide-react';
import { EngineAnalysisResult, EngineLine, EngineProfileId, Language } from '../types/chess';
import { UI_COPY } from '../i18n/translations';
import { ENGINE_PROFILES, formatEvaluation } from '../engine/chessAnalysisService';

interface EnginePanelProps {
  analysis: EngineAnalysisResult | null;
  isSearching: boolean;
  lang: Language;
  engineProfile: EngineProfileId;
  onChangeEngineProfile: (profileId: EngineProfileId) => void;
  onPreviewLine?: (line: EngineLine | null) => void;
  onPlayLineMove?: (uciMove: string) => void;
}

export const EnginePanel: React.FC<EnginePanelProps> = ({
  analysis,
  isSearching,
  lang,
  engineProfile,
  onChangeEngineProfile,
  onPreviewLine,
  onPlayLineMove,
}) => {
  const copy = UI_COPY[lang];

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="w-4 h-4 text-[#1BA6B8] shrink-0" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {copy.engineTitle}
          </h3>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap shrink-0">
          {isSearching ? copy.engineSearching : copy.engineReady}
        </span>
      </div>

      {/* Engine Depth / Model Switcher */}
      <div className="py-2.5 border-b border-slate-200/70 dark:border-slate-800/70">
        <label htmlFor="engine-profile-select" className="sr-only">
          {copy.engineTitle}
        </label>
        <select
          id="engine-profile-select"
          value={engineProfile}
          onChange={(e) => onChangeEngineProfile(e.target.value as EngineProfileId)}
          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#1BA6B8] cursor-pointer"
        >
          {ENGINE_PROFILES.map((prof) => (
            <option key={prof.id} value={prof.id}>
              {lang === 'ar' ? prof.nameAr : prof.nameEn}
            </option>
          ))}
        </select>
      </div>

      {/* Engine metadata bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200/70 dark:border-slate-800/70">
        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
          {analysis ? analysis.engineName : 'Stockfish 16+ NNUE / Alpha-Beta'}
        </span>
        {analysis && (
          <div className="flex items-center gap-2 font-mono-tabular whitespace-nowrap">
            <span>
              {copy.depthLabel} {analysis.depth}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {(analysis.nodes / 1000).toFixed(1)}k {copy.nodesLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {Math.round(analysis.nps / 1000)}k {copy.npsLabel}
            </span>
          </div>
        )}
      </div>

      {/* Multi-PV Lines */}
      <div className="pt-3 space-y-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{copy.bestLines}</p>

        {!analysis || analysis.lines.length === 0 ? (
          <div className="space-y-2 py-1">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-8 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-1.5">
            {analysis.lines.map((line) => {
              const scoreText = formatEvaluation(line.scoreCp ?? 0, line.mateIn);
              const isWinningWhite = line.mateIn !== null ? line.mateIn > 0 : (line.scoreCp ?? 0) >= 0;
              return (
                <div
                  key={line.multipv}
                  onMouseEnter={() => onPreviewLine?.(line)}
                  onMouseLeave={() => onPreviewLine?.(null)}
                  className="group flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0F17] border border-slate-200/80 dark:border-slate-800/80 hover:border-[#1BA6B8]/60 transition-colors"
                >
                  <span
                    dir="ltr"
                    className={`min-w-[52px] text-center py-0.5 px-1.5 rounded text-xs font-bold font-mono-tabular shrink-0 ${
                      isWinningWhite
                        ? 'bg-slate-200 text-slate-900 dark:bg-slate-100 dark:text-slate-950'
                        : 'bg-slate-800 text-slate-100 border border-slate-700'
                    }`}
                  >
                    {scoreText}
                  </span>

                  <div
                    dir="ltr"
                    className="flex-1 flex items-center gap-1.5 overflow-x-auto text-xs font-mono-tabular text-slate-700 dark:text-slate-300"
                  >
                    {line.isSacrifice && (
                      <span
                        title="Verified Sacrifice"
                        className="px-1.5 py-0.5 rounded bg-[#1BA6B8]/20 text-[#0E7490] dark:text-[#22D3EE] font-extrabold shrink-0"
                      >
                        !!
                      </span>
                    )}
                    {line.pvSan.slice(0, 6).map((san, idx) => (
                      <button
                        key={`${san}-${idx}`}
                        type="button"
                        disabled={idx > 0 || !onPlayLineMove}
                        onClick={() => idx === 0 && line.pvUci[0] && onPlayLineMove?.(line.pvUci[0])}
                        className={`px-1 py-0.5 rounded whitespace-nowrap ${
                          idx === 0 && onPlayLineMove
                            ? 'font-semibold text-[#0E7490] dark:text-[#22D3EE] hover:bg-cyan-500/15 cursor-pointer'
                            : 'text-slate-600 dark:text-slate-400 cursor-default'
                        }`}
                      >
                        {san}
                      </button>
                    ))}
                  </div>

                  {onPreviewLine && (
                    <Eye className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#22D3EE] shrink-0 transition-colors" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
