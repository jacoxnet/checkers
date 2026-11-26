import { BLACK, KING, MAN, type Board, type Player } from './types.ts';

export const NUM_SQUARES = 32;

/*
 * Square layout (standard checkers numbering is index + 1), drawn with
 * Black at the top:
 *
 *   row 0:   .  0  .  1  .  2  .  3
 *   row 1:   4  .  5  .  6  .  7  .
 *   ...
 *   row 7:  28  . 29  . 30  . 31  .
 *
 * A square is dark (playable) when (row + col) is odd.
 */

export function rowOf(sq: number): number {
  return sq >> 2;
}

export function colOf(sq: number): number {
  const row = sq >> 2;
  return ((sq & 3) << 1) + (row % 2 === 0 ? 1 : 0);
}

/** Returns the square index at (row, col), or -1 for off-board or light squares. */
export function squareAt(row: number, col: number): number {
  if (row < 0 || row > 7 || col < 0 || col > 7) return -1;
  if ((row + col) % 2 === 0) return -1;
  return row * 4 + (col >> 1);
}

/** Directions: 0 = up-left, 1 = up-right, 2 = down-left, 3 = down-right. */
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

/** NEIGHBOR[sq * 4 + dir]: the adjacent square in that direction, or -1. */
export const NEIGHBOR = new Int8Array(NUM_SQUARES * 4);
/** JUMP[sq * 4 + dir]: the square two steps away in that direction, or -1. */
export const JUMP = new Int8Array(NUM_SQUARES * 4);

for (let sq = 0; sq < NUM_SQUARES; sq++) {
  const r = rowOf(sq);
  const c = colOf(sq);
  for (let d = 0; d < 4; d++) {
    const [dr, dc] = DIRS[d];
    NEIGHBOR[sq * 4 + d] = squareAt(r + dr, c + dc);
    JUMP[sq * 4 + d] = squareAt(r + 2 * dr, c + 2 * dc);
  }
}

/** Direction ranges [start, end) for men. Black men move down, White men up. */
export function manDirStart(player: Player): number {
  return player === BLACK ? 2 : 0;
}
export function manDirEnd(player: Player): number {
  return player === BLACK ? 4 : 2;
}

/** True if a man of `player` arriving on `sq` is crowned. */
export function isPromotionSquare(sq: number, player: Player): boolean {
  return player === BLACK ? sq >= 28 : sq <= 3;
}

export function initialBoard(): Board {
  const b = new Int8Array(NUM_SQUARES);
  for (let i = 0; i < 12; i++) b[i] = BLACK * MAN;
  for (let i = 20; i < 32; i++) b[i] = -BLACK * MAN;
  return b;
}

export function isKing(piece: number): boolean {
  return piece === KING || piece === -KING;
}

/** Standard 1-based square number, as used in checkers notation. */
export function squareName(sq: number): string {
  return String(sq + 1);
}
