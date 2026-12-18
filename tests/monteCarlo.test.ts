import { describe, expect, it } from 'vitest';
import { chooseMove, scoreOf } from '../src/ai/monteCarlo.ts';
import { squareAt } from '../src/engine/board.ts';
import { moveDestination } from '../src/engine/movegen.ts';
import { initialState } from '../src/engine/rules.ts';
import { BLACK, MAN, WHITE, type GameState } from '../src/engine/types.ts';

function stateWith(pieces: Array<[number, number, number]>, turn = BLACK): GameState {
  const board = new Int8Array(32);
  for (const [r, c, p] of pieces) board[squareAt(r, c)] = p;
  return { board, turn, quietPlies: 0, ply: 20 };
}

describe('MCTS with UCB1', () => {
  it('avoids a move that loses its last piece immediately', () => {
    // Black's only man on (2,3). Moving to (3,4) lets White's (4,5) jump it and win.
    const s = stateWith([
      [2, 3, BLACK * MAN],
      [4, 5, WHITE * MAN],
      [7, 6, WHITE * MAN],
    ]);
    const r = chooseMove(s, { iterations: 400, seed: 1 });
    expect(moveDestination(r.move)).toBe(squareAt(3, 2));
    const losing = r.stats.find((st) => st.index !== r.bestIndex)!;
    expect(scoreOf(losing)).toBe(0);
    expect(r.stats[r.bestIndex].sims).toBeGreaterThan(losing.sims);
  });

  it('takes the capture that wins the game', () => {
    const s = stateWith([
      [2, 3, BLACK * MAN],
      [3, 4, WHITE * MAN],
      [0, 1, BLACK * MAN],
    ]);
    // The capture is forced anyway; check that it returns without error.
    const r = chooseMove(s, { iterations: 50, seed: 2 });
    expect(r.move.captures).toEqual([squareAt(3, 4)]);
  });

  it('is deterministic for a given seed', () => {
    const a = chooseMove(initialState(), { iterations: 200, seed: 42 });
    const b = chooseMove(initialState(), { iterations: 200, seed: 42 });
    expect(a.stats).toEqual(b.stats);
    expect(a.bestIndex).toBe(b.bestIndex);
  });

  it('runs every requested iteration and allocates more visits to promising moves', () => {
    const r = chooseMove(initialState(), { iterations: 500, seed: 3 });
    expect(r.stats).toHaveLength(7);
    expect(r.totalPlayouts).toBe(500);
    for (const st of r.stats) {
      expect(st.wins + st.draws + st.losses).toBe(st.sims);
    }
    const maxVisits = Math.max(...r.stats.map((st) => st.sims));
    expect(r.stats[r.bestIndex].sims).toBe(maxVisits);
  });
});
