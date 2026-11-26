import { generateMoves } from '../engine/movegen.ts';
import { DRAW_QUIET_PLIES, applyMoveInPlace, isProgressMove } from '../engine/rules.ts';
import type { Rng } from '../engine/rng.ts';
import type { Board, Player } from '../engine/types.ts';

/** Hard cap on playout length. Reaching it counts as a draw. */
export const DEFAULT_MAX_PLIES = 400;

/**
 * Plays uniformly random legal moves (captures are still mandatory) until the
 * game ends. `scratch` is a reusable 32-cell buffer, so the playout allocates
 * no board copies.
 *
 * @returns the winner (1 = Black, -1 = White) or 0 for a draw.
 */
export function randomPlayout(
  board: Board,
  turn: Player,
  quietPlies: number,
  rng: Rng,
  maxPlies: number,
  scratch: Board,
): number {
  scratch.set(board);
  let side = turn;
  let quiet = quietPlies;
  for (let ply = 0; ply < maxPlies; ply++) {
    const moves = generateMoves(scratch, side);
    if (moves.length === 0) return -side; // side to move cannot move: loses
    const move = moves[(rng() * moves.length) | 0];
    quiet = isProgressMove(scratch, move) ? 0 : quiet + 1;
    applyMoveInPlace(scratch, move);
    if (quiet >= DRAW_QUIET_PLIES) return 0;
    side = -side as Player;
  }
  return 0;
}
