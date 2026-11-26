// AI vs AI matches: node scripts/tournament.ts <simsA> <simsB> [games]
// Colors alternate each game. Prints A's wins/draws/losses.
import { chooseMove } from '../src/ai/monteCarlo.ts';
import { generateMoves } from '../src/engine/movegen.ts';
import { applyMove, getResult, initialState } from '../src/engine/rules.ts';
import { BLACK, type Player } from '../src/engine/types.ts';

const simsA = Number(process.argv[2] ?? 200);
const simsB = Number(process.argv[3] ?? 50);
const games = Number(process.argv[4] ?? 10);
let w = 0, d = 0, l = 0;

for (let g = 0; g < games; g++) {
  const aColor: Player = g % 2 === 0 ? BLACK : -BLACK as Player;
  let s = initialState();
  for (;;) {
    const moves = generateMoves(s.board, s.turn);
    const res = getResult(s, moves);
    if (res.kind === 'win') { res.winner === aColor ? w++ : l++; break; }
    if (res.kind === 'draw') { d++; break; }
    const sims = s.turn === aColor ? simsA : simsB;
    s = applyMove(s, chooseMove(s, { simsPerMove: sims, seed: g * 100003 + s.ply }).move);
  }
  console.log(`game ${g + 1}: A(${simsA}) ${w}W ${d}D ${l}L vs B(${simsB}) after ${s.ply} plies`);
}
