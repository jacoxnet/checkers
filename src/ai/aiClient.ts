import { generateMoves } from '../engine/movegen.ts';
import { randomSeed } from '../engine/rng.ts';
import type { GameState } from '../engine/types.ts';
import type { WorkerRequest, WorkerResponse } from './ai.worker.ts';
import { pickBest, type MoveStat, type SearchResult } from './monteCarlo.ts';

export interface SearchHandle {
  /** Resolves to null if the search was cancelled. */
  promise: Promise<SearchResult | null>;
  cancel(): void;
}

function createWorker(): Worker {
  return new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
}

function mergeStats(workerStats: MoveStat[][], moveCount: number): MoveStat[] {
  const merged: MoveStat[] = Array.from({ length: moveCount }, (_, index) => ({
    index,
    wins: 0,
    draws: 0,
    losses: 0,
    sims: 0,
  }));
  for (const list of workerStats) {
    for (const s of list) {
      const m = merged[s.index];
      m.wins += s.wins;
      m.draws += s.draws;
      m.losses += s.losses;
      m.sims += s.sims;
    }
  }
  return merged;
}

/**
 * A pool of Web Workers using root parallelization: each worker runs an
 * independent MCTS tree from the same root state for its share of total
 * iterations, then root move stats are merged across all workers.
 */
export class AiPool {
  private workers: (Worker | null)[];
  private nextId = 1;
  readonly size: number;

  constructor(size: number) {
    this.size = size;
    this.workers = new Array(size).fill(null);
  }

  private worker(i: number): Worker {
    return (this.workers[i] ??= createWorker());
  }

  search(state: GameState, iterations: number, onProgress?: (fraction: number) => void): SearchHandle {
    const id = this.nextId++;
    const t0 = performance.now();
    const moveCount = generateMoves(state.board, state.turn).length;
    const total = Math.max(1, Math.floor(iterations));

    const workerCount = Math.min(this.size, total);
    const base = Math.floor(total / workerCount);
    const rem = total % workerCount;
    const shares = Array.from({ length: workerCount }, (_, i) => base + (i < rem ? 1 : 0));

    const used = shares.map((_, i) => i);
    const progress = new Array(workerCount).fill(0);
    const workerResults: MoveStat[][] = [];
    let remaining = workerCount;
    let finished = false;
    let resolveFn!: (r: SearchResult | null) => void;
    const promise = new Promise<SearchResult | null>((res) => (resolveFn = res));

    const finish = (r: SearchResult | null) => {
      if (finished) return;
      finished = true;
      for (const i of used) {
        const w = this.workers[i];
        if (w) w.onmessage = null;
      }
      resolveFn(r);
    };

    shares.forEach((workerIters, wi) => {
      const w = this.worker(wi);
      w.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const msg = e.data;
        if (msg.id !== id || finished) return;
        if (msg.type === 'progress') {
          progress[wi] = msg.done;
          onProgress?.(progress.reduce((a, b) => a + b, 0) / total);
        } else {
          workerResults.push(msg.stats);
          progress[wi] = workerIters;
          onProgress?.(progress.reduce((a, b) => a + b, 0) / total);
          if (--remaining === 0) {
            const merged = mergeStats(workerResults, moveCount);
            finish({
              bestIndex: pickBest(merged),
              stats: merged,
              elapsedMs: performance.now() - t0,
              totalPlayouts: merged.reduce((n, s) => n + s.sims, 0),
            });
          }
        }
      };
      w.onerror = (err) => {
        console.error('AI worker error', err);
        finish(null);
      };
      const req: WorkerRequest = {
        type: 'search',
        id,
        state,
        settings: { iterations: workerIters, seed: randomSeed() },
      };
      w.postMessage(req);
    });

    return {
      promise,
      cancel: () => {
        if (finished) return;
        // Stop the busy workers immediately. They are recreated on next use.
        for (const i of used) {
          this.workers[i]?.terminate();
          this.workers[i] = null;
        }
        finish(null);
      },
    };
  }
}

const defaultSize = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
export const aiPool = new AiPool(defaultSize);
