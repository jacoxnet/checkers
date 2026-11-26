import { initialBoard, isPromotionSquare } from './board.ts';
import { generateMoves } from './movegen.ts';
import { BLACK, KING, MAN, type Board, type GameResult, type GameState, type Move, type Player } from './types.ts';

/**
 * Draw rule: 40 moves by each side (80 plies) with no capture and no man move.
 * This is a simplified form of the "40-move rule" that keeps king-only
 * endgames, and random playouts, finite.
 */
export const DRAW_QUIET_PLIES = 80;

export function initialState(): GameState {
  return { board: initialBoard(), turn: BLACK, quietPlies: 0, ply: 0 };
}

/** True if the move is "progress" (resets the draw counter). Call before applying. */
export function isProgressMove(board: Board, move: Move): boolean {
  const piece = board[move.from];
  return move.captures.length > 0 || piece === MAN || piece === -MAN;
}

/** Applies a move to `board` in place, including captures and crowning. */
export function applyMoveInPlace(board: Board, move: Move): void {
  let piece = board[move.from];
  board[move.from] = 0;
  const caps = move.captures;
  for (let i = 0; i < caps.length; i++) board[caps[i]] = 0;
  const to = move.path[move.path.length - 1];
  if ((piece === MAN || piece === -MAN) && isPromotionSquare(to, piece > 0 ? 1 : -1)) {
    piece = piece > 0 ? KING : -KING;
  }
  board[to] = piece;
}

/** Returns a new state. The input state is not modified. */
export function applyMove(state: GameState, move: Move): GameState {
  const board = state.board.slice();
  const progress = isProgressMove(board, move);
  applyMoveInPlace(board, move);
  return {
    board,
    turn: -state.turn as Player,
    quietPlies: progress ? 0 : state.quietPlies + 1,
    ply: state.ply + 1,
  };
}

/** Result of the position. Pass `moves` if they are already computed. */
export function getResult(state: GameState, moves?: Move[]): GameResult {
  const legal = moves ?? generateMoves(state.board, state.turn);
  if (legal.length === 0) {
    const winner = -state.turn as Player;
    const hasPieces = state.board.some((p) => p * state.turn > 0);
    return { kind: 'win', winner, reason: hasPieces ? 'opponent has no legal moves' : 'all opponent pieces captured' };
  }
  if (state.quietPlies >= DRAW_QUIET_PLIES) {
    return { kind: 'draw', reason: '40 moves each without a capture or man move' };
  }
  return { kind: 'ongoing' };
}

export function playerName(p: Player): string {
  return p === BLACK ? 'Black' : 'White';
}
