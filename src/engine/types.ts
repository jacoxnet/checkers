/**
 * Core engine types. The engine is pure TypeScript (no DOM / React) so it can
 * run on the main thread, inside Web Workers, and under Node for tests.
 */

/** 1 = Black (moves first, starts on squares 1-12 at the top), -1 = White. */
export type Player = 1 | -1;
export const BLACK: Player = 1;
export const WHITE: Player = -1;

/**
 * Board cell values. The sign gives the owner, the magnitude the rank:
 * 0 empty, ±1 man, ±2 king.
 */
export const EMPTY = 0;
export const MAN = 1;
export const KING = 2;

/** Only the 32 playable (dark) squares are stored, indexed 0..31. */
export type Board = Int8Array;

/** A complete turn. A multi-jump is a single atomic move. */
export interface Move {
  from: number;
  /** Squares landed on, in order. The last entry is the destination. */
  path: number[];
  /** Squares of captured pieces, in capture order. Empty for a simple move. */
  captures: number[];
}

export interface GameState {
  board: Board;
  turn: Player;
  /** Consecutive plies with no capture and no man move (for the draw rule). */
  quietPlies: number;
  /** Plies played since the start of the game. */
  ply: number;
}

export type GameResult =
  | { kind: 'ongoing' }
  | { kind: 'win'; winner: Player; reason: string }
  | { kind: 'draw'; reason: string };
