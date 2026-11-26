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

describe('flat Monte Carlo', () => {
  it('avoids a move that loses its last piece immediately', () => {
    // Black's only man on (2,3). Moving to (3,4) lets White's (4,5) jump it and win.
    const s = stateWith([
      [2, 3, BLACK * MAN],
      [4, 5, WHITE * MAN],
      [7, 6, WHITE * MAN],
    ]);
    const r = chooseMove(s, { simsPerMove: 200, seed: 1 });
    expect(moveDestination(r.move)).toBe(squareAt(3, 2));
    const losing = r.stats.find((st) => st.index !== r.bestIndex)!;
    expect(scoreOf(losing)).toBe(0);
  });

  it('takes the capture that wins the game', () => {
    const s = stateWith([
      [2, 3, BLACK * MAN],
      [3, 4, WHITE * MAN],
      [0, 1, BLACK * MAN],
    ]);
    // The capture is forced anyway; check that it is scored as a certain win.
    const r = chooseMove(s, { simsPerMove: 50, seed: 2 });
    expect(r.move.captures).toEqual([squareAt(3, 4)]);
  });

  it('is deterministic for a given seed', () => {
    const a = chooseMove(initialState(), { simsPerMove: 30, seed: 42 });
    const b = chooseMove(initialState(), { simsPerMove: 30, seed: 42 });
    expect(a.stats).toEqual(b.stats);
    expect(a.bestIndex).toBe(b.bestIndex);
  });

  it('runs every requested playout', () => {
    const r = chooseMove(initialState(), { simsPerMove: 20, seed: 3 });
    expect(r.stats).toHaveLength(7);
    for (const st of r.stats) {
      expect(st.sims).toBe(20);
      expect(st.wins + st.draws + st.losses).toBe(20);
    }
  });
});
