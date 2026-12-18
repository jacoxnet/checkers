import { generateMoves } from '../engine/movegen.ts';
import { applyMove, DRAW_QUIET_PLIES } from '../engine/rules.ts';
import { mulberry32, randomSeed, type Rng } from '../engine/rng.ts';
import type { GameState, Move, Player } from '../engine/types.ts';
import { DEFAULT_MAX_PLIES, randomPlayout } from './playout.ts';

export const DEFAULT_EXPLORATION = Math.SQRT2;

export interface SearchSettings {
  /** Total MCTS iterations (selection -> expansion -> playout -> backprop). */
  iterations: number;
  /** UCB1 exploration constant c (defaults to sqrt(2)). */
  exploration?: number;
  maxPlies?: number;
  seed?: number;
}

/** Root-move statistics from MCTS, from the root mover's point of view. */
export interface MoveStat {
  /** Index into generateMoves(state.board, state.turn). */
  index: number;
  wins: number;
  draws: number;
  losses: number;
  /** Number of MCTS visits (playouts) through this move. */
  sims: number;
}

export interface SearchResult {
  bestIndex: number;
  stats: MoveStat[];
  elapsedMs: number;
  totalPlayouts: number;
}

interface MctsNode {
  state: GameState;
  /** Player who made the move leading into this node (-state.turn). */
  mover: Player;
  /** Index of the move in parent's legal moves (-1 for root). */
  moveIndex: number;
  parent: MctsNode | null;
  children: MctsNode[];
  untriedIndices: number[];
  allMoves: Move[];
  /** Winner (1, -1, or 0) if this state is terminal, otherwise null. */
  terminalWinner: number | null;
  wins: number;
  draws: number;
  losses: number;
  visits: number;
}

/** Expected score in [0, 1]: win = 1, draw = 0.5, loss = 0. */
export function scoreOf(stat: MoveStat): number {
  return stat.sims === 0 ? 0 : (stat.wins + 0.5 * stat.draws) / stat.sims;
}

function createNode(state: GameState, mover: Player, moveIndex: number, parent: MctsNode | null): MctsNode {
  const allMoves = generateMoves(state.board, state.turn);
  let terminalWinner: number | null = null;
  if (allMoves.length === 0) {
    terminalWinner = -state.turn;
  } else if (state.quietPlies >= DRAW_QUIET_PLIES) {
    terminalWinner = 0;
  }
  const untriedIndices = terminalWinner === null ? allMoves.map((_, i) => i) : [];
  return {
    state,
    mover,
    moveIndex,
    parent,
    children: [],
    untriedIndices,
    allMoves,
    terminalWinner,
    wins: 0,
    draws: 0,
    losses: 0,
    visits: 0,
  };
}

function selectUcbChild(node: MctsNode, exploration: number): MctsNode {
  const logParent = Math.log(node.visits);
  let best = node.children[0];
  let bestUcb = -Infinity;
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    const exploit = (child.wins + 0.5 * child.draws) / child.visits;
    const explore = exploration * Math.sqrt(logParent / child.visits);
    const ucb = exploit + explore;
    if (ucb > bestUcb) {
      bestUcb = ucb;
      best = child;
    }
  }
  return best;
}

function expandChild(node: MctsNode, rng: Rng): MctsNode {
  const pick = (rng() * node.untriedIndices.length) | 0;
  const moveIndex = node.untriedIndices[pick];
  node.untriedIndices[pick] = node.untriedIndices[node.untriedIndices.length - 1];
  node.untriedIndices.pop();

  const nextState = applyMove(node.state, node.allMoves[moveIndex]);
  const child = createNode(nextState, node.state.turn, moveIndex, node);
  node.children.push(child);
  return child;
}

function backpropagate(node: MctsNode | null, winner: number): void {
  let cur = node;
  while (cur !== null) {
    cur.visits++;
    if (winner === 0) cur.draws++;
    else if (winner === cur.mover) cur.wins++;
    else cur.losses++;
    cur = cur.parent;
  }
}

/**
 * Runs Monte Carlo Tree Search with UCB1 (UCT) from `state` for
 * `settings.iterations` iterations and returns per-root-move statistics.
 */
export function runMcts(
  state: GameState,
  settings: SearchSettings,
  onProgress?: (playoutsDone: number) => void,
): MoveStat[] {
  const rng = mulberry32(settings.seed ?? randomSeed());
  const exploration = settings.exploration ?? DEFAULT_EXPLORATION;
  const maxPlies = settings.maxPlies ?? DEFAULT_MAX_PLIES;
  const scratch = new Int8Array(32);

  const root = createNode(state, (-state.turn) as Player, -1, null);
  const moveCount = root.allMoves.length;
  const iterations = Math.max(0, Math.floor(settings.iterations));
  const progressEvery = Math.max(25, Math.floor(iterations / 20));

  for (let i = 0; i < iterations; i++) {
    // 1. Selection
    let node = root;
    while (node.terminalWinner === null && node.untriedIndices.length === 0 && node.children.length > 0) {
      node = selectUcbChild(node, exploration);
    }

    // 2. Expansion
    if (node.terminalWinner === null && node.untriedIndices.length > 0) {
      node = expandChild(node, rng);
    }

    // 3. Simulation
    const winner =
      node.terminalWinner !== null
        ? node.terminalWinner
        : randomPlayout(node.state.board, node.state.turn, node.state.quietPlies, rng, maxPlies, scratch);

    // 4. Backpropagation
    backpropagate(node, winner);

    const done = i + 1;
    if (onProgress && (done % progressEvery === 0 || done === iterations)) {
      onProgress(done);
    }
  }

  const stats: MoveStat[] = Array.from({ length: moveCount }, (_, index) => ({
    index,
    wins: 0,
    draws: 0,
    losses: 0,
    sims: 0,
  }));
  for (const child of root.children) {
    stats[child.moveIndex] = {
      index: child.moveIndex,
      wins: child.wins,
      draws: child.draws,
      losses: child.losses,
      sims: child.visits,
    };
  }
  return stats;
}

/**
 * Picks the best root move using robust-child selection (most visits),
 * breaking ties by highest win rate, then randomly.
 */
export function pickBest(stats: MoveStat[], rng: Rng = Math.random): number {
  let best: MoveStat[] = [];
  let bestVisits = -1;
  let bestScore = -Infinity;
  for (const s of stats) {
    const sc = scoreOf(s);
    if (s.sims > bestVisits || (s.sims === bestVisits && sc > bestScore + 1e-12)) {
      bestVisits = s.sims;
      bestScore = sc;
      best = [s];
    } else if (s.sims === bestVisits && Math.abs(sc - bestScore) <= 1e-12) {
      best.push(s);
    }
  }
  return best[(rng() * best.length) | 0].index;
}

/**
 * Synchronous MCTS search on the current thread. Used by tests and Node scripts;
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
      : runMcts(state, { ...settings, seed });
  const bestIndex = moves.length === 1 ? 0 : pickBest(stats, mulberry32(seed ^ 0x9e3779b9));
  return {
    move: moves[bestIndex],
    bestIndex,
    stats,
    elapsedMs: performance.now() - t0,
    totalPlayouts: stats.reduce((n, s) => n + s.sims, 0),
  };
}
