import { useCallback, useMemo, useReducer } from 'react';
import { generateMoves } from '../engine/movegen.ts';
import { applyMove, getResult, initialState } from '../engine/rules.ts';
import type { Board, GameState, Move } from '../engine/types.ts';

export interface LastMove {
  move: Move;
  /** The board before the move, used to draw the pieces being captured. */
  prevBoard: Board;
  /** False after an undo, so the restored last move is shown without replaying the animation. */
  animate: boolean;
}

interface Store {
  game: GameState;
  /** history[i] is the state before moves[i]. */
  history: GameState[];
  moves: Move[];
  last: LastMove | null;
}

type Action = { type: 'play'; move: Move } | { type: 'undo'; plies: number } | { type: 'reset' };

function init(): Store {
  return { game: initialState(), history: [], moves: [], last: null };
}

function reducer(s: Store, a: Action): Store {
  switch (a.type) {
    case 'play':
      return {
        game: applyMove(s.game, a.move),
        history: [...s.history, s.game],
        moves: [...s.moves, a.move],
        last: { move: a.move, prevBoard: s.game.board, animate: true },
      };
    case 'undo': {
      const n = Math.min(a.plies, s.history.length);
      if (n === 0) return s;
      const keep = s.history.length - n;
      const history = s.history.slice(0, keep);
      const moves = s.moves.slice(0, keep);
      return {
        game: s.history[keep],
        history,
        moves,
        last: keep > 0 ? { move: moves[keep - 1], prevBoard: history[keep - 1].board, animate: false } : null,
      };
    }
    case 'reset':
      return init();
  }
}

export function useGame() {
  const [store, dispatch] = useReducer(reducer, undefined, init);
  const legalMoves = useMemo(() => generateMoves(store.game.board, store.game.turn), [store.game]);
  const result = useMemo(() => getResult(store.game, legalMoves), [store.game, legalMoves]);

  const play = useCallback((move: Move) => dispatch({ type: 'play', move }), []);
  const undo = useCallback((plies: number) => dispatch({ type: 'undo', plies }), []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  return { ...store, legalMoves, result, play, undo, reset };
}
