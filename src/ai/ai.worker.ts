import { evaluateMoves, type MoveStat, type SearchSettings } from './monteCarlo.ts';
import type { GameState } from '../engine/types.ts';

export interface WorkerRequest {
  type: 'search';
  id: number;
  state: GameState;
  /** Which legal-move indices this worker evaluates. */
  indices: number[];
  settings: SearchSettings;
}

export type WorkerResponse =
  | { type: 'progress'; id: number; done: number }
  | { type: 'result'; id: number; stats: MoveStat[] };

// Minimal worker-scope type (the DOM and WebWorker libs conflict in one project).
const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(msg: WorkerResponse): void;
};

ctx.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, state, indices, settings } = e.data;
  const stats = evaluateMoves(state, indices, settings, (done) => {
    ctx.postMessage({ type: 'progress', id, done } satisfies WorkerResponse);
  });
  ctx.postMessage({ type: 'result', id, stats } satisfies WorkerResponse);
};
