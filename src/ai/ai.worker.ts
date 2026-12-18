import { runMcts, type MoveStat, type SearchSettings } from './monteCarlo.ts';
import type { GameState } from '../engine/types.ts';

export interface WorkerRequest {
  type: 'search';
  id: number;
  state: GameState;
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
  const { id, state, settings } = e.data;
  const stats = runMcts(state, settings, (done) => {
    ctx.postMessage({ type: 'progress', id, done } satisfies WorkerResponse);
  });
  ctx.postMessage({ type: 'result', id, stats } satisfies WorkerResponse);
};
