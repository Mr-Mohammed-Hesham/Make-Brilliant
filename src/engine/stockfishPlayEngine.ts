import { Chess } from 'chess.js';

export type EngineBandId = 'beginner' | 'intermediate' | 'master' | 'grandmaster';

export interface EngineLevelProfile {
  elo: number;
  band: EngineBandId;
  labelAr: string;
  labelEn: string;
  skillLevel: number; // Stockfish UCI Skill Level (0..20)
  depth: number;
  movetimeMs: number;
  multiPv: number;
  /** Probability [0..1] of picking best line vs shallower suboptimal candidate */
  bestMoveProb: number;
  /** Max allowed centipawn drop from best move (null = unrestricted) */
  maxCpDrop: number | null;
}

export interface EngineBandMeta {
  id: EngineBandId;
  rangeLabel: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}

export const ENGINE_BANDS: EngineBandMeta[] = [
  {
    id: 'beginner',
    rangeLabel: '100 – 700',
    titleAr: 'مبتدئ',
    titleEn: 'Beginner',
    descAr: 'للتدريب الأساسي، يرتكب أخطاءً طبيعية مناسبة للمبتدئين.',
    descEn: 'Casual opening play with human-like beginner slips.',
  },
  {
    id: 'intermediate',
    rangeLabel: '800 – 1600',
    titleAr: 'متوسط — متقدم',
    titleEn: 'Club — Intermediate',
    descAr: 'دفاع تكتيكي متماسك، يعاقب القطع المكشوفة ويبحث عن الشوكات.',
    descEn: 'Solid club defense, punishes hanging pieces & 2–3 move tactics.',
  },
  {
    id: 'master',
    rangeLabel: '1700 – 2100',
    titleAr: 'أستاذ',
    titleEn: 'Master',
    descAr: 'حساب عميق حتى 14 نقلة للأمام مع فهم استراتيجي وتكتيكي دقيق.',
    descEn: 'Deep 11–14 ply Stockfish calculation with sharp endgame technique.',
  },
  {
    id: 'grandmaster',
    rangeLabel: '2250 – 2800+',
    titleAr: 'أستاذ كبير',
    titleEn: 'Grandmaster',
    descAr: 'أقصى قوة حقيقية لمحرك Stockfish بدون تساهل.',
    descEn: 'Unrestricted top-level Stockfish tournament strength.',
  },
];

export const ENGINE_LEVELS: EngineLevelProfile[] = [
  // Band 1: 100 – 700
  {
    elo: 150,
    band: 'beginner',
    labelAr: 'مبتدئ جداً (150)',
    labelEn: 'Novice (150)',
    skillLevel: 0,
    depth: 2,
    movetimeMs: 140,
    multiPv: 6,
    bestMoveProb: 0.22,
    maxCpDrop: null,
  },
  {
    elo: 400,
    band: 'beginner',
    labelAr: 'مبتدئ (400)',
    labelEn: 'Beginner (400)',
    skillLevel: 0,
    depth: 3,
    movetimeMs: 180,
    multiPv: 5,
    bestMoveProb: 0.36,
    maxCpDrop: 450,
  },
  {
    elo: 700,
    band: 'beginner',
    labelAr: 'هاوٍ صاعد (700)',
    labelEn: 'Developing (700)',
    skillLevel: 1,
    depth: 4,
    movetimeMs: 240,
    multiPv: 4,
    bestMoveProb: 0.52,
    maxCpDrop: 260,
  },

  // Band 2: 800 – 1600
  {
    elo: 850,
    band: 'intermediate',
    labelAr: 'نادي مبتدئ (850)',
    labelEn: 'Casual Club (850)',
    skillLevel: 3,
    depth: 5,
    movetimeMs: 320,
    multiPv: 3,
    bestMoveProb: 0.65,
    maxCpDrop: 180,
  },
  {
    elo: 1100,
    band: 'intermediate',
    labelAr: 'لاعب نادي (1100)',
    labelEn: 'Club Player (1100)',
    skillLevel: 6,
    depth: 6,
    movetimeMs: 420,
    multiPv: 3,
    bestMoveProb: 0.74,
    maxCpDrop: 120,
  },
  {
    elo: 1350,
    band: 'intermediate',
    labelAr: 'تكتيكي متقدم (1350)',
    labelEn: 'Tactician (1350)',
    skillLevel: 9,
    depth: 8,
    movetimeMs: 520,
    multiPv: 2,
    bestMoveProb: 0.84,
    maxCpDrop: 75,
  },
  {
    elo: 1600,
    band: 'intermediate',
    labelAr: 'منافس قوي (1600)',
    labelEn: 'Strong Club (1600)',
    skillLevel: 12,
    depth: 10,
    movetimeMs: 650,
    multiPv: 1,
    bestMoveProb: 1,
    maxCpDrop: 0,
  },

  // Band 3: 1700 – 2100
  {
    elo: 1750,
    band: 'master',
    labelAr: 'مرشح أستاذ (1750)',
    labelEn: 'Candidate Master (1750)',
    skillLevel: 14,
    depth: 11,
    movetimeMs: 780,
    multiPv: 1,
    bestMoveProb: 1,
    maxCpDrop: 0,
  },
  {
    elo: 1950,
    band: 'master',
    labelAr: 'أستاذ اتحادي (1950)',
    labelEn: 'FIDE Expert (1950)',
    skillLevel: 16,
    depth: 13,
    movetimeMs: 950,
    multiPv: 1,
    bestMoveProb: 1,
    maxCpDrop: 0,
  },
  {
    elo: 2100,
    band: 'master',
    labelAr: 'أستاذ دولي (2100)',
    labelEn: 'Master (2100)',
    skillLevel: 17,
    depth: 14,
    movetimeMs: 1150,
    multiPv: 1,
    bestMoveProb: 1,
    maxCpDrop: 0,
  },

  // Band 4: 2250 – 2800+
  {
    elo: 2350,
    band: 'grandmaster',
    labelAr: 'أستاذ كبير (2350)',
    labelEn: 'Grandmaster (2350)',
    skillLevel: 19,
    depth: 16,
    movetimeMs: 1400,
    multiPv: 1,
    bestMoveProb: 1,
    maxCpDrop: 0,
  },
  {
    elo: 2700,
    band: 'grandmaster',
    labelAr: 'سوبر جراند ماستر (2700+)',
    labelEn: 'Super GM (2700+)',
    skillLevel: 20,
    depth: 18,
    movetimeMs: 1800,
    multiPv: 1,
    bestMoveProb: 1,
    maxCpDrop: 0,
  },
];

interface PvCandidate {
  multipv: number;
  depth: number;
  scoreCp: number;
  moveUci: string;
}

class StockfishPlayEngine {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private currentAbort: (() => void) | null = null;

  private ensureWorker(): Promise<Worker> {
    if (this.worker && this.readyPromise) {
      return this.readyPromise.then(() => this.worker!);
    }

    const supportsWasm =
      typeof WebAssembly === 'object' &&
      WebAssembly.validate(Uint8Array.of(0x0, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00));
    const scriptUrl = `${import.meta.env.BASE_URL}${
      supportsWasm ? 'engine/stockfish.wasm.js' : 'engine/stockfish.js'
    }`;

    const worker = new Worker(scriptUrl);
    this.worker = worker;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      let uciOk = false;
      const timeout = window.setTimeout(() => {
        if (!uciOk) reject(new Error('STOCKFISH_INIT_TIMEOUT'));
      }, 8000);

      const onMsg = (ev: MessageEvent<string>) => {
        const line = typeof ev.data === 'string' ? ev.data : '';
        if (line === 'uciok') {
          uciOk = true;
          worker.postMessage('isready');
        } else if (line === 'readyok') {
          window.clearTimeout(timeout);
          worker.removeEventListener('message', onMsg);
          resolve();
        }
      };

      worker.addEventListener('message', onMsg);
      worker.addEventListener('error', () => {
        window.clearTimeout(timeout);
        reject(new Error('STOCKFISH_WORKER_ERROR'));
      });
      worker.postMessage('uci');
    });

    return this.readyPromise.then(() => worker);
  }

  public stop() {
    this.currentAbort?.();
    this.currentAbort = null;
  }

  public async chooseMove(fen: string, level: EngineLevelProfile): Promise<string | null> {
    this.stop();

    try {
      const worker = await this.ensureWorker();
      return await new Promise<string | null>((resolve) => {
        let settled = false;
        let maxDepthSeen = 0;
        const candidates = new Map<number, PvCandidate>();

        const cleanup = () => {
          worker.removeEventListener('message', onMessage);
          if (this.currentAbort === abort) {
            this.currentAbort = null;
          }
        };

        const finish = (bestMoveFromEngine: string | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimer);
          cleanup();

          const g = new Chess(fen);
          const legal = g.moves({ verbose: true });
          if (legal.length === 0) {
            resolve(null);
            return;
          }

          // For high tiers (multiPv === 1), use Stockfish's exact bestmove
          if (level.multiPv <= 1 || candidates.size <= 1) {
            if (bestMoveFromEngine && bestMoveFromEngine !== '(none)') {
              resolve(bestMoveFromEngine);
              return;
            }
            const firstCand = candidates.get(1);
            resolve(firstCand?.moveUci || `${legal[0].from}${legal[0].to}${legal[0].promotion || ''}`);
            return;
          }

          // Lower / Mid Elo: pick from MultiPV lines using calibrated strength curve
          const sorted = Array.from(candidates.values()).sort((a, b) => a.multipv - b.multipv);
          const best = sorted[0];

          // Never pass up an obvious mate-in-1 at Elo >= 400
          if (level.elo >= 400 && best.scoreCp >= 9000) {
            resolve(best.moveUci);
            return;
          }

          // Roll for best move vs controlled human inaccuracy
          if (Math.random() <= level.bestMoveProb) {
            resolve(best.moveUci);
            return;
          }

          const eligible = sorted.filter((c) => {
            if (level.maxCpDrop === null) return true;
            return best.scoreCp - c.scoreCp <= level.maxCpDrop;
          });

          const pool = eligible.length > 1 ? eligible.slice(1) : sorted.slice(0, level.multiPv);
          const pick = pool[Math.floor(Math.random() * pool.length)] || best;
          resolve(pick.moveUci || bestMoveFromEngine);
        };

        const abort = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimer);
          cleanup();
          try {
            worker.postMessage('stop');
          } catch {
            // ignore
          }
          resolve(null);
        };

        this.currentAbort = abort;

        const onMessage = (ev: MessageEvent<string>) => {
          const line = typeof ev.data === 'string' ? ev.data : '';
          if (line.startsWith('info ') && line.includes(' pv ')) {
            const depthMatch = line.match(/\bdepth (\d+)/);
            const mpvMatch = line.match(/\bmultipv (\d+)/);
            const cpMatch = line.match(/\bscore cp (-?\d+)/);
            const mateMatch = line.match(/\bscore mate (-?\d+)/);
            const pvMatch = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);

            if (pvMatch) {
              const depth = depthMatch ? Number(depthMatch[1]) : 1;
              const multipv = mpvMatch ? Number(mpvMatch[1]) : 1;
              let scoreCp = 0;
              if (mateMatch) {
                const m = Number(mateMatch[1]);
                scoreCp = m > 0 ? 10000 - m * 10 : -10000 - m * 10;
              } else if (cpMatch) {
                scoreCp = Number(cpMatch[1]);
              }

              if (depth > maxDepthSeen) {
                maxDepthSeen = depth;
              }
              if (depth >= maxDepthSeen - 1) {
                candidates.set(multipv, {
                  multipv,
                  depth,
                  scoreCp,
                  moveUci: pvMatch[1],
                });
              }
            }
          } else if (line.startsWith('bestmove ')) {
            const parts = line.split(/\s+/);
            finish(parts[1] || null);
          }
        };

        const safetyTimer = window.setTimeout(() => {
          try {
            worker.postMessage('stop');
          } catch {
            // ignore
          }
          finish(candidates.get(1)?.moveUci || null);
        }, level.movetimeMs + 900);

        worker.addEventListener('message', onMessage);
        worker.postMessage(`setoption name Skill Level value ${level.skillLevel}`);
        worker.postMessage(`setoption name MultiPV value ${level.multiPv}`);
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go depth ${level.depth} movetime ${level.movetimeMs}`);
      });
    } catch {
      // Pure chess.js emergency fallback
      const g = new Chess(fen);
      const legal = g.moves({ verbose: true });
      if (legal.length === 0) return null;
      const pick = legal[Math.floor(Math.random() * legal.length)];
      return `${pick.from}${pick.to}${pick.promotion || ''}`;
    }
  }
}

export const stockfishPlayEngine = new StockfishPlayEngine();
