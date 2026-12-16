import { Chess } from 'chess.js';
import {
  EngineAnalysisResult,
  EngineLine,
  EngineProfileId,
  MoveClassification,
} from '../types/chess';

type AnalysisCallback = (result: EngineAnalysisResult) => void;

export interface EngineProfileMeta {
  id: EngineProfileId;
  nameAr: string;
  nameEn: string;
  maxDepth: number;
  preferCloud: boolean;
}

export const ENGINE_PROFILES: EngineProfileMeta[] = [
  {
    id: 'stockfish_cloud_deep',
    nameAr: 'Stockfish 16+ NNUE (سحابي + عميق)',
    nameEn: 'Stockfish 16+ NNUE (Cloud + Deep)',
    maxDepth: 5,
    preferCloud: true,
  },
  {
    id: 'gm_horizon_6',
    nameAr: 'محرك الأستاذ الكبير (عمق 6)',
    nameEn: 'GM Horizon Search (Depth 6)',
    maxDepth: 6,
    preferCloud: false,
  },
  {
    id: 'sacrifice_hunter_5',
    nameAr: 'صائد التضحيات (عمق 5)',
    nameEn: 'Sacrifice Hunter (Depth 5)',
    maxDepth: 5,
    preferCloud: false,
  },
  {
    id: 'rapid_scan_4',
    nameAr: 'فحص تكتيكي سريع (عمق 4)',
    nameEn: 'Rapid Tactical Scan (Depth 4)',
    maxDepth: 4,
    preferCloud: false,
  },
];

export interface MoveEvaluationReport {
  fen: string;
  moveSan: string;
  bestMoveSan: string;
  bestLineSan: string[];
  refutationLineSan: string[];
  refutationUci: string | null;
  playedEvalCp: number;
  playedMateIn: number | null;
  bestEvalCp: number;
  bestMateIn: number | null;
  cpLoss: number;
  isSacrifice: boolean;
  materialSacrificedCp: number;
  isBrilliant: boolean;
  classification: MoveClassification;
}

interface LichessCloudPv {
  moves: string;
  cp?: number;
  mate?: number;
}

interface LichessCloudResponse {
  fen: string;
  knodes: number;
  depth: number;
  pvs: LichessCloudPv[];
}

function uciLineToSan(fen: string, uciMoves: string[]): string[] {
  const chess = new Chess(fen);
  const sans: string[] = [];
  for (const uci of uciMoves.slice(0, 8)) {
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci.slice(4, 5) : undefined;
    try {
      const m = chess.move({ from, to, promotion });
      if (!m) break;
      sans.push(m.san);
    } catch {
      break;
    }
  }
  return sans;
}

class ChessAnalysisService {
  private worker: Worker | null = null;
  private requestCounter = 0;
  private analysisCallbacks = new Map<number, AnalysisCallback>();
  private moveEvalCallbacks = new Map<number, (report: MoveEvaluationReport) => void>();

  private getWorker(): Worker | null {
    if (typeof window === 'undefined') return null;
    if (!this.worker) {
      this.worker = new Worker(new URL('./engineWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => {
        const data = e.data;
        if (data.type === 'evaluate_move_result') {
          const cb = this.moveEvalCallbacks.get(data.id);
          if (!cb) return;
          this.moveEvalCallbacks.delete(data.id);
          const classification = classifyEngineMove(
            data.isBrilliant,
            data.cpLoss,
            data.moveSan === data.bestMoveSan
          );
          cb({
            ...data,
            classification,
          });
          return;
        }

        const cb = this.analysisCallbacks.get(data.id);
        if (!cb) return;
        cb({
          fen: data.fen,
          source: 'local-engine',
          engineName:
            data.depth >= 6
              ? 'GM Horizon Alpha-Beta (Depth 6)'
              : 'Brilliant Tactical Search (Alpha-Beta)',
          depth: data.depth,
          nodes: data.nodes,
          nps: data.nps,
          evalWhiteCp: data.evalWhiteCp,
          mateWhite: data.mateWhite,
          lines: data.lines,
          isSacrificeCandidate: Boolean(data.lines?.[0]?.isSacrifice),
          timestamp: Date.now(),
        });
      };
    }
    return this.worker;
  }

  public analyzePosition(
    fen: string,
    options: {
      profileId?: EngineProfileId;
      maxDepth?: number;
      multiPv?: number;
      preferCloudStockfish?: boolean;
    },
    onUpdate: AnalysisCallback
  ): () => void {
    const profile =
      ENGINE_PROFILES.find((p) => p.id === options.profileId) || ENGINE_PROFILES[0];

    const id = ++this.requestCounter;
    const maxDepth = options.maxDepth ?? profile.maxDepth;
    const multiPv = options.multiPv ?? 3;
    const preferCloudStockfish = options.preferCloudStockfish ?? profile.preferCloud;

    let cancelled = false;
    let cloudReceived = false;

    this.analysisCallbacks.set(id, (localResult) => {
      if (!cancelled && !cloudReceived) {
        onUpdate(localResult);
      }
    });

    const worker = this.getWorker();
    if (worker) {
      worker.postMessage({ type: 'analyze', id, fen, maxDepth, multiPv });
    }

    if (preferCloudStockfish) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2200);

      fetch(`https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=${multiPv}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((cloud: LichessCloudResponse | null) => {
          clearTimeout(timeout);
          if (cancelled || !cloud || !cloud.pvs || cloud.pvs.length === 0) return;
          cloudReceived = true;

          const lines: EngineLine[] = cloud.pvs.map((pv, index) => {
            const pvUci = pv.moves.split(' ').filter(Boolean);
            const pvSan = uciLineToSan(fen, pvUci);
            return {
              multipv: index + 1,
              depth: cloud.depth,
              scoreCp: pv.cp !== undefined ? pv.cp : null,
              mateIn: pv.mate !== undefined ? pv.mate : null,
              pvSan,
              pvUci,
            };
          });

          const top = lines[0];
          const evalWhiteCp =
            top.scoreCp !== null ? top.scoreCp : top.mateIn && top.mateIn > 0 ? 9900 : -9900;

          onUpdate({
            fen,
            source: 'stockfish-cloud',
            engineName: 'Stockfish 16+ NNUE (Global Cloud)',
            depth: cloud.depth,
            nodes: (cloud.knodes || 1000) * 1000,
            nps: 1850000,
            evalWhiteCp,
            mateWhite: top.mateIn,
            lines,
            timestamp: Date.now(),
          });
        })
        .catch(() => {
          clearTimeout(timeout);
        });
    }

    return () => {
      cancelled = true;
      this.analysisCallbacks.delete(id);
    };
  }

  public evaluateMove(fen: string, moveSan: string, maxDepth = 4): Promise<MoveEvaluationReport> {
    return new Promise((resolve) => {
      const id = ++this.requestCounter;
      const worker = this.getWorker();
      if (!worker) {
        resolve({
          fen,
          moveSan,
          bestMoveSan: moveSan,
          bestLineSan: [moveSan],
          refutationLineSan: [],
          refutationUci: null,
          playedEvalCp: 0,
          playedMateIn: null,
          bestEvalCp: 0,
          bestMateIn: null,
          cpLoss: 0,
          isSacrifice: false,
          materialSacrificedCp: 0,
          isBrilliant: false,
          classification: 'best',
        });
        return;
      }
      this.moveEvalCallbacks.set(id, resolve);
      worker.postMessage({ type: 'evaluate_move', id, fen, moveSan, maxDepth });
    });
  }
}

export const chessAnalysisService = new ChessAnalysisService();

export function formatEvaluation(evalWhiteCp: number, mateWhite: number | null): string {
  if (mateWhite !== null) {
    return mateWhite > 0 ? `M${mateWhite}` : `-M${Math.abs(mateWhite)}`;
  }
  const pawns = evalWhiteCp / 100;
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

export function evalToWhiteBarPercent(evalWhiteCp: number, mateWhite: number | null): number {
  if (mateWhite !== null) {
    return mateWhite > 0 ? 97 : 3;
  }
  const pawns = Math.max(-10, Math.min(10, evalWhiteCp / 100));
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.45 * pawns)) - 1);
  return Math.max(4, Math.min(96, pct));
}

export function classifyEngineMove(
  isBrilliant: boolean,
  cpLoss: number,
  isTopEngineMove: boolean
): MoveClassification {
  if (isBrilliant) return 'brilliant';
  if (isTopEngineMove || cpLoss <= 12) return 'best';
  if (cpLoss <= 45) return 'great';
  if (cpLoss <= 120) return 'inaccuracy';
  if (cpLoss <= 280) return 'mistake';
  return 'blunder';
}
