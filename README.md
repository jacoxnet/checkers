# Monte Carlo Checkers

A browser checkers game (American/English rules) with an AI that uses **flat Monte Carlo** search. For each legal move, it plays N uniformly random games to completion and picks the move with the best score, (wins + ½ draws) / N. You can play against it, or watch it play itself with different strengths on each side.

## Running

```sh
npm install
npm run dev         # dev server at http://localhost:5173
npm test            # engine and AI tests (perft, rule edge cases, MC sanity checks)
npm run build       # type-check, then a static build in dist/ (host anywhere)
npm run bench       # single-thread playout throughput: npm run bench -- 2000
npm run tournament  # AI vs AI matches: npm run tournament -- 500 50 10
```

## Deployment

Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml). It installs dependencies, runs the tests, builds, and publishes `dist/` to GitHub Pages at https://jacoxnet.github.io/checkers/. If a test fails, nothing is deployed. You can also start a run by hand from the repo's **Actions** tab ("Run workflow").

One-time setup: in the repo, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.

`vite.config.ts` uses `base: './'`, so all asset and worker URLs are relative. The same build works at the `/checkers/` subpath, at a custom domain, or locally.

## Rules implemented

- 8×8 board. Black moves first from squares 1–12.
- Men move and capture diagonally forward only. Kings move and capture one square in any diagonal direction.
- Captures are mandatory, and a multi-jump must be completed. A man crowned during a jump ends its turn.
- A side with no legal moves (including no pieces) loses.
- Draw after 40 moves by each side (80 plies) with no capture and no man move.

## Layout

```
src/engine/   Pure TypeScript rules engine (no DOM). Runs in the UI, the workers and Node.
  board.ts      32-square Int8Array layout, precomputed neighbor and jump tables
  movegen.ts    legal moves, recursive multi-jumps, mandatory capture, notation
  rules.ts      applyMove, crowning, win/draw detection
  rng.ts        seeded mulberry32 PRNG
src/ai/
  playout.ts    one random game to completion on a reusable scratch board
  monteCarlo.ts evaluateMoves / chooseMove / pickBest
  ai.worker.ts  Web Worker entry point: evaluates a subset of the candidate moves
  aiClient.ts   worker pool: splits candidates across cores, merges stats, cancels
src/hooks/    useGame (reducer, history, undo) and useAi (runs a search on the AI's turn)
src/ui/       SVG Board, animated pieces, Controls, StatusBar, MoveStats
tests/        Vitest: perft to depth 7, capture rules, AI sanity checks
scripts/      bench.ts, tournament.ts (run directly by Node's TypeScript support)
```

The UI thread never runs playouts. A search is split across a pool of Web Workers (cores − 1, at most 8). Undo, new game, and changing settings cancel a search by terminating the busy workers.

## Ideas for next steps

- **UCB1 allocation:** spend the playout budget adaptively on promising moves instead of evenly.
- **Biased playouts:** e.g. prefer captures that take more pieces, or moves that crown. Random games then look more like real ones, which sharpens the estimates.
- **Full MCTS:** grow a tree below the root instead of evaluating only one ply deep.
