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

/**
 * A pool of Web Workers. Each search splits the candidate moves across the
 * workers and merges their stats. A worker running a playout loop cannot be
 * interrupted, so cancelling terminates the busy workers. New ones are
 * created lazily.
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

  search(state: GameState, simsPerMove: number, onProgress?: (fraction: number) => void): SearchHandle {
    const id = this.nextId++;
    const t0 = performance.now();
    const moveCount = generateMoves(state.board, state.turn).length;
    const total = moveCount * simsPerMove;

    // Deal move indices round-robin across the workers.
    const chunks: number[][] = Array.from({ length: Math.min(this.size, moveCount) }, () => []);
    for (let i = 0; i < moveCount; i++) chunks[i % chunks.length].push(i);

    const used = chunks.map((_, i) => i);
    const progress = new Array(chunks.length).fill(0);
    const results: MoveStat[] = [];
    let remaining = chunks.length;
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

    chunks.forEach((indices, wi) => {
      const w = this.worker(wi);
      w.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const msg = e.data;
        if (msg.id !== id || finished) return;
        if (msg.type === 'progress') {
          progress[wi] = msg.done;
          onProgress?.(progress.reduce((a, b) => a + b, 0) / total);
        } else {
          results.push(...msg.stats);
          progress[wi] = indices.length * simsPerMove;
          onProgress?.(progress.reduce((a, b) => a + b, 0) / total);
          if (--remaining === 0) {
            results.sort((a, b) => a.index - b.index);
            finish({
              bestIndex: pickBest(results),
              stats: results,
              elapsedMs: performance.now() - t0,
              totalPlayouts: total,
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
        indices,
        settings: { simsPerMove, seed: randomSeed() },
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
