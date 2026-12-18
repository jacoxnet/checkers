// Measures MCTS throughput on a single thread: node scripts/bench.ts [iterations]
import { chooseMove } from '../src/ai/monteCarlo.ts';
import { generateMoves, moveToString } from '../src/engine/movegen.ts';
import { applyMove, initialState } from '../src/engine/rules.ts';

const iterations = Number(process.argv[2] ?? 5000);

// Benchmark a few positions: the opening, and after several random moves.
let state = initialState();
for (let i = 0; i < 3; i++) {
  const r = chooseMove(state, { iterations, seed: 1234 + i });
  const n = generateMoves(state.board, state.turn).length;
  console.log(
    `ply ${state.ply}: ${n} moves, ${r.totalPlayouts} iterations in ${r.elapsedMs.toFixed(0)} ms ` +
      `(${Math.round(r.totalPlayouts / (r.elapsedMs / 1000)).toLocaleString()} playouts/s), best ${moveToString(r.move)}`,
  );
  for (let k = 0; k < 6; k++) {
    const moves = generateMoves(state.board, state.turn);
    state = applyMove(state, moves[(k * 7) % moves.length]);
  }
}
