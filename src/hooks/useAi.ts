import { useEffect, useRef, useState } from 'react';
import { aiPool, type SearchHandle } from '../ai/aiClient.ts';
import type { MoveStat } from '../ai/monteCarlo.ts';
import { generateMoves } from '../engine/movegen.ts';
import type { GameState, Move, Player } from '../engine/types.ts';

/** What the AI considered for its last decision, shown in the stats panel. */
export interface AiInfo {
  player: Player;
  ply: number;
  moves: Move[];
  stats: MoveStat[];
  bestIndex: number;
  simsPerMove: number;
  elapsedMs: number;
  totalPlayouts: number;
  /** True when there was only one legal move, so no simulation ran. */
  forced: boolean;
}

interface Params {
  game: GameState;
  /** True when the AI should be choosing a move for `game.turn` right now. */
  active: boolean;
  simsPerMove: number;
  delayMs: number;
  onMove(move: Move, info: AiInfo): void;
}

/**
 * Runs a Monte Carlo search in the worker pool whenever it is the AI's turn.
 * A change to the position (a move, undo or new game) or deactivation
 * cancels any search in flight.
 */
export function useAi({ game, active, simsPerMove, delayMs, onMove }: Params) {
  const [thinking, setThinking] = useState(false);
  const [progress, setProgress] = useState(0);
  const onMoveRef = useRef(onMove);
  const delayRef = useRef(delayMs);
  useEffect(() => {
    onMoveRef.current = onMove;
    delayRef.current = delayMs;
  });

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let handle: SearchHandle | null = null;
    const moves = generateMoves(game.board, game.turn);
    const base = { player: game.turn, ply: game.ply, moves, simsPerMove };

    const timer = setTimeout(() => {
      if (moves.length === 1) {
        onMoveRef.current(moves[0], { ...base, stats: [], bestIndex: 0, elapsedMs: 0, totalPlayouts: 0, forced: true });
        return;
      }
      setThinking(true);
      setProgress(0);
      handle = aiPool.search(game, simsPerMove, (p) => {
        if (!cancelled) setProgress(p);
      });
      handle.promise.then((r) => {
        if (cancelled || !r) return;
        setThinking(false);
        onMoveRef.current(moves[r.bestIndex], { ...base, ...r, forced: false });
      });
    }, delayRef.current);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      handle?.cancel();
      setThinking(false);
    };
  }, [game, active, simsPerMove]);

  return { thinking, progress };
}
