import { describe, expect, it } from 'vitest';
import { colOf, initialBoard, rowOf, squareAt } from '../src/engine/board.ts';
import { generateMoves, moveDestination, moveToString } from '../src/engine/movegen.ts';
import { applyMove, applyMoveInPlace, getResult, initialState } from '../src/engine/rules.ts';
import { BLACK, KING, MAN, WHITE, type Board, type Player } from '../src/engine/types.ts';

function perft(board: Board, turn: Player, depth: number): number {
  if (depth === 0) return 1;
  const moves = generateMoves(board, turn);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) {
    const child = board.slice();
    applyMoveInPlace(child, m);
    n += perft(child, -turn as Player, depth - 1);
  }
  return n;
}

/** Builds a board from [row, col, piece] triples. */
function boardWith(pieces: Array<[number, number, number]>): Board {
  const b = new Int8Array(32);
  for (const [r, c, p] of pieces) {
    const sq = squareAt(r, c);
    if (sq < 0) throw new Error(`(${r},${c}) is not a dark square`);
    b[sq] = p;
  }
  return b;
}
const sq = squareAt;

describe('board geometry', () => {
  it('maps squares to dark cells and back', () => {
    for (let s = 0; s < 32; s++) {
      expect((rowOf(s) + colOf(s)) % 2).toBe(1);
      expect(squareAt(rowOf(s), colOf(s))).toBe(s);
    }
  });
});

describe('perft from the initial position', () => {
  // Published perft values for English draughts / American checkers.
  const expected = [1, 7, 49, 302, 1469, 7361, 36768, 179740];
  expected.forEach((count, depth) => {
    it(`depth ${depth} = ${count}`, () => {
      expect(perft(initialBoard(), BLACK, depth)).toBe(count);
    });
  });

  it('lists the seven standard opening moves', () => {
    const names = generateMoves(initialBoard(), BLACK).map(moveToString).sort();
    expect(names).toEqual(['10-14', '10-15', '11-15', '11-16', '12-16', '9-13', '9-14'].sort());
  });
});

describe('captures', () => {
  it('captures are mandatory', () => {
    const b = boardWith([
      [2, 3, BLACK * MAN],
      [3, 4, WHITE * MAN], // capturable: landing (4,5) is empty
      [0, 1, BLACK * MAN], // has simple moves, which must be ignored
      [7, 0, WHITE * MAN],
    ]);
    const moves = generateMoves(b, BLACK);
    expect(moves).toHaveLength(1);
    expect(moves[0].captures).toEqual([sq(3, 4)]);
    expect(moveDestination(moves[0])).toBe(sq(4, 5));
  });

  it('multi-jumps must be completed', () => {
    const b = boardWith([
      [0, 1, BLACK * MAN],
      [1, 2, WHITE * MAN],
      [3, 4, WHITE * MAN],
    ]);
    const moves = generateMoves(b, BLACK);
    expect(moves).toHaveLength(1);
    expect(moves[0].path).toEqual([sq(2, 3), sq(4, 5)]);
    expect(moves[0].captures).toEqual([sq(1, 2), sq(3, 4)]);
  });

  it('branching multi-jumps produce one move per branch', () => {
    const b = boardWith([
      [0, 3, BLACK * MAN],
      [1, 4, WHITE * MAN],
      [3, 4, WHITE * MAN], // from (2,5): jump down-left to (4,3)
      [3, 6, WHITE * MAN], // from (2,5): jump down-right to (4,7)
    ]);
    const moves = generateMoves(b, BLACK);
    expect(moves.map(moveToString).sort()).toEqual(['2x11x18', '2x11x20'].sort());
  });

  it('men cannot capture backwards, kings can', () => {
    const man = boardWith([
      [4, 3, BLACK * MAN],
      [3, 2, WHITE * MAN], // behind the black man
      [7, 0, WHITE * MAN],
    ]);
    expect(generateMoves(man, BLACK).every((m) => m.captures.length === 0)).toBe(true);

    const king = boardWith([
      [4, 3, BLACK * KING],
      [3, 2, WHITE * MAN],
      [7, 0, WHITE * MAN],
    ]);
    const moves = generateMoves(king, BLACK);
    expect(moves).toHaveLength(1);
    expect(moves[0].captures).toEqual([sq(3, 2)]);
  });

  it('a man crowned by a capture ends its turn', () => {
    // Black man jumps into row 7. As a king it could jump again, but must stop.
    const b = boardWith([
      [5, 2, BLACK * MAN],
      [6, 3, WHITE * MAN],
      [6, 5, WHITE * MAN], // a new king on (7,4) could jump this, but the turn ends
    ]);
    const moves = generateMoves(b, BLACK);
    expect(moves).toHaveLength(1);
    expect(moves[0].path).toEqual([sq(7, 4)]);
    const next = applyMove({ board: b, turn: BLACK, quietPlies: 0, ply: 0 }, moves[0]);
    expect(next.board[sq(7, 4)]).toBe(BLACK * KING);
  });

  it('a king can loop around, but never jumps the same piece twice', () => {
    const b = boardWith([
      [2, 3, BLACK * KING],
      [3, 2, WHITE * MAN],
      [5, 2, WHITE * MAN],
      [5, 4, WHITE * MAN],
      [3, 4, WHITE * MAN],
    ]);
    const moves = generateMoves(b, BLACK);
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) {
      expect(new Set(m.captures).size).toBe(m.captures.length);
      expect(m.captures).toHaveLength(4);
      expect(moveDestination(m)).toBe(sq(2, 3)); // back to its start square
    }
  });
});

describe('game result', () => {
  it('a side with no pieces loses', () => {
    const b = boardWith([[3, 2, BLACK * MAN]]);
    expect(getResult({ board: b, turn: WHITE, quietPlies: 0, ply: 10 })).toMatchObject({ kind: 'win', winner: BLACK });
  });

  it('a blocked side loses', () => {
    // White man on (7,0) is blocked by a black man on (6,1), which is protected by (5,2).
    const b = boardWith([
      [7, 0, WHITE * MAN],
      [6, 1, BLACK * MAN],
      [5, 2, BLACK * MAN],
    ]);
    expect(getResult({ board: b, turn: WHITE, quietPlies: 0, ply: 10 })).toMatchObject({ kind: 'win', winner: BLACK });
  });

  it('the quiet-move rule produces a draw', () => {
    const s = { ...initialState(), quietPlies: 80 };
    expect(getResult(s).kind).toBe('draw');
  });
});
