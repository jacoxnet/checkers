import {
  JUMP,
  NEIGHBOR,
  NUM_SQUARES,
  isPromotionSquare,
  manDirEnd,
  manDirStart,
  squareName,
} from './board.ts';
import { KING, type Board, type Move, type Player } from './types.ts';

// Scratch state for the jump search. Module-level storage avoids allocating
// closures in the hot path (move generation runs millions of times per search).
const jumpPath: number[] = [];
const jumpCaps: number[] = [];

/**
 * Depth-first search for multi-jumps from `sq`. Captured pieces stay on the
 * board until the move finishes, so they block landing squares, and `capturedMask`
 * stops a piece from being jumped twice. This is the correct English-draughts
 * behavior for kings that loop around.
 */
function searchJumps(
  board: Board,
  from: number,
  sq: number,
  turn: Player,
  king: boolean,
  dStart: number,
  dEnd: number,
  capturedMask: number,
  out: Move[],
): void {
  let extended = false;
  for (let d = dStart; d < dEnd; d++) {
    const idx = sq * 4 + d;
    const land = JUMP[idx];
    if (land < 0 || board[land] !== 0) continue;
    const over = NEIGHBOR[idx];
    if (board[over] * turn >= 0) continue; // must be an opponent piece
    const bit = 1 << over;
    if (capturedMask & bit) continue; // already captured in this move

    extended = true;
    jumpPath.push(land);
    jumpCaps.push(over);
    if (!king && isPromotionSquare(land, turn)) {
      // In English draughts, a man crowned by a capture ends the turn.
      out.push({ from, path: jumpPath.slice(), captures: jumpCaps.slice() });
    } else {
      searchJumps(board, from, land, turn, king, dStart, dEnd, capturedMask | bit, out);
    }
    jumpPath.pop();
    jumpCaps.pop();
  }
  if (!extended && jumpPath.length > 0) {
    out.push({ from, path: jumpPath.slice(), captures: jumpCaps.slice() });
  }
}

/**
 * All legal moves for `turn`. Captures are mandatory: if any capture exists,
 * only captures are returned. A multi-jump must be completed.
 */
export function generateMoves(board: Board, turn: Player): Move[] {
  const moves: Move[] = [];

  // Captures first.
  for (let sq = 0; sq < NUM_SQUARES; sq++) {
    const piece = board[sq];
    if (piece * turn <= 0) continue;
    const king = piece === KING || piece === -KING;
    const dStart = king ? 0 : manDirStart(turn);
    const dEnd = king ? 4 : manDirEnd(turn);
    // Lift the piece so a king's loop can land back on its own start square.
    board[sq] = 0;
    searchJumps(board, sq, sq, turn, king, dStart, dEnd, 0, moves);
    board[sq] = piece;
  }
  if (moves.length > 0) return moves;

  // No captures: simple moves.
  for (let sq = 0; sq < NUM_SQUARES; sq++) {
    const piece = board[sq];
    if (piece * turn <= 0) continue;
    const king = piece === KING || piece === -KING;
    const dStart = king ? 0 : manDirStart(turn);
    const dEnd = king ? 4 : manDirEnd(turn);
    for (let d = dStart; d < dEnd; d++) {
      const to = NEIGHBOR[sq * 4 + d];
      if (to >= 0 && board[to] === 0) moves.push({ from: sq, path: [to], captures: [] });
    }
  }
  return moves;
}

export function moveDestination(move: Move): number {
  return move.path[move.path.length - 1];
}

/** Standard notation: "11-15" for a simple move, "15x24x31" for jumps. */
export function moveToString(move: Move): string {
  if (move.captures.length === 0) {
    return `${squareName(move.from)}-${squareName(move.path[0])}`;
  }
  return [move.from, ...move.path].map(squareName).join('x');
}
