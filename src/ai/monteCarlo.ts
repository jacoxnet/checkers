import { generateMoves } from '../engine/movegen.ts';
import { applyMove } from '../engine/rules.ts';
import { mulberry32, randomSeed, type Rng } from '../engine/rng.ts';
import type { GameState, Move } from '../engine/types.ts';
import { DEFAULT_MAX_PLIES, randomPlayout } from './playout.ts';

export interface SearchSettings {
  /** Random playouts run for each candidate move. */
  simsPerMove: number;
  maxPlies?: number;
  seed?: number;
}

/** Playout tallies for one candidate move, from the mover's point of view. */
export interface MoveStat {
  /** Index into generateMoves(state.board, state.turn). */
  index: number;
  wins: number;
  draws: number;
  losses: number;
  sims: number;
}

export interface SearchResult {
  bestIndex: number;
  stats: MoveStat[];
  elapsedMs: number;
  totalPlayouts: number;
}

/** Expected score in [0, 1]: win = 1, draw = 0.5, loss = 0. */
export function scoreOf(stat: MoveStat): number {
  return stat.sims === 0 ? 0 : (stat.wins + 0.5 * stat.draws) / stat.sims;
}

/**
 * Flat Monte Carlo evaluation of the moves at `indices` (indices into the
 * legal-move list of `state`). Each Web Worker in the pool calls this on its
 * share of the candidate moves.
 *
 * @param onProgress called every so often with the playouts completed so far.
 */
export function evaluateMoves(
  state: GameState,
  indices: number[],
  settings: SearchSettings,
  onProgress?: (playoutsDone: number) => void,
): MoveStat[] {
  const moves = generateMoves(state.board, state.turn);
  const rng = mulberry32(settings.seed ?? randomSeed());
  const maxPlies = settings.maxPlies ?? DEFAULT_MAX_PLIES;
  const scratch = new Int8Array(32);
  const mover = state.turn;
  const progressEvery = Math.max(25, Math.floor(settings.simsPerMove / 4));
  let done = 0;

  return indices.map((index) => {
    const child = applyMove(state, moves[index]);
    const stat: MoveStat = { index, wins: 0, draws: 0, losses: 0, sims: 0 };
    for (let i = 0; i < settings.simsPerMove; i++) {
      const winner = randomPlayout(child.board, child.turn, child.quietPlies, rng, maxPlies, scratch);
      if (winner === mover) stat.wins++;
      else if (winner === 0) stat.draws++;
      else stat.losses++;
      stat.sims++;
      done++;
      if (onProgress && done % progressEvery === 0) onProgress(done);
    }
    return stat;
  });
}

/** Index of the highest-scoring move. Ties are broken randomly. */
export function pickBest(stats: MoveStat[], rng: Rng = Math.random): number {
  let best: MoveStat[] = [];
  let bestScore = -Infinity;
  for (const s of stats) {
    const sc = scoreOf(s);
    if (sc > bestScore + 1e-12) {
      bestScore = sc;
      best = [s];
    } else if (Math.abs(sc - bestScore) <= 1e-12) {
      best.push(s);
    }
  }
  return best[(rng() * best.length) | 0].index;
}

/**
 * Synchronous search on the current thread. Used by tests and Node scripts;
 * the browser uses the worker pool in aiClient.ts instead.
 */
export function chooseMove(state: GameState, settings: SearchSettings): SearchResult & { move: Move } {
  const t0 = performance.now();
  const moves = generateMoves(state.board, state.turn);
  if (moves.length === 0) throw new Error('No legal moves');
  const seed = settings.seed ?? randomSeed();
  const stats =
    moves.length === 1
      ? [{ index: 0, wins: 0, draws: 0, losses: 0, sims: 0 }]
      : evaluateMoves(state, moves.map((_, i) => i), { ...settings, seed });
  const bestIndex = moves.length === 1 ? 0 : pickBest(stats, mulberry32(seed ^ 0x9e3779b9));
  return {
    move: moves[bestIndex],
    bestIndex,
    stats,
    elapsedMs: performance.now() - t0,
    totalPlayouts: stats.reduce((n, s) => n + s.sims, 0),
  };
}
