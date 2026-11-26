import { colOf, rowOf, squareName } from '../engine/board.ts';
import { moveDestination } from '../engine/movegen.ts';
import type { Board as BoardCells, Move } from '../engine/types.ts';
import type { LastMove } from '../hooks/useGame.ts';
import { AnimatedPiece, PieceShape, StaticPiece, type Point } from './Piece.tsx';

const S = 100; // SVG units per square
export const HOP_MS = 200;

export interface BoardProps {
  board: BoardCells;
  /** False: Black at the top (standard diagram). True: rotated 180 degrees. */
  flipped: boolean;
  selected: number | null;
  /** Squares the selected piece can finish its move on. */
  targets: Set<number>;
  /** Intermediate landing squares, used to choose between jump routes. */
  steps: Set<number>;
  /** Pieces that have a legal move (shown on the human's turn). */
  movable: Set<number>;
  last: LastMove | null;
  /** Changes on every move, so the move animation restarts. */
  animKey: number;
  hoverMove: Move | null;
  showNumbers: boolean;
  onSquareClick(sq: number): void;
}

function center(sq: number, flipped: boolean): Point {
  let r = rowOf(sq);
  let c = colOf(sq);
  if (flipped) {
    r = 7 - r;
    c = 7 - c;
  }
  return { x: c * S + S / 2, y: r * S + S / 2 };
}

export function Board(props: BoardProps) {
  const { board, flipped, selected, targets, steps, movable, last, animKey, hoverMove, showNumbers, onSquareClick } =
    props;

  const lastDest = last ? moveDestination(last.move) : -1;
  const lastSquares = new Set(last ? [last.move.from, ...last.move.path] : []);

  const cells = [];
  for (let vr = 0; vr < 8; vr++) {
    for (let vc = 0; vc < 8; vc++) {
      const dark = (vr + vc) % 2 === 1;
      const x = vc * S;
      const y = vr * S;
      if (!dark) {
        cells.push(<rect key={`l${vr}${vc}`} x={x} y={y} width={S} height={S} className="sq-light" />);
        continue;
      }
      const r = flipped ? 7 - vr : vr;
      const c = flipped ? 7 - vc : vc;
      const sq = r * 4 + (c >> 1);
      cells.push(
        <g key={`d${sq}`} onClick={() => onSquareClick(sq)} className="sq-hit">
          <rect x={x} y={y} width={S} height={S} className={lastSquares.has(sq) ? 'sq-dark sq-last' : 'sq-dark'} />
          {showNumbers && (
            <text x={x + 6} y={y + 18} className="sq-num">
              {squareName(sq)}
            </text>
          )}
        </g>,
      );
    }
  }

  const pieces = [];
  for (let sq = 0; sq < 32; sq++) {
    const piece = board[sq];
    if (piece === 0) continue;
    if (last?.animate && sq === lastDest) {
      const points = [last.move.from, ...last.move.path].map((s) => center(s, flipped));
      pieces.push(
        <AnimatedPiece
          key={`anim-${animKey}`}
          startPiece={last.prevBoard[last.move.from]}
          endPiece={piece}
          points={points}
          hopMs={HOP_MS}
        />,
      );
    } else {
      pieces.push(<StaticPiece key={`p${sq}`} piece={piece} at={center(sq, flipped)} />);
    }
  }

  // Captured pieces fade out as the jumping piece passes over them.
  const ghosts =
    last?.animate
      ? last.move.captures.map((c, i) => {
          const p = center(c, flipped);
          return (
            <g
              key={`ghost-${animKey}-${c}`}
              className="ghost"
              style={{ transform: `translate(${p.x}px, ${p.y}px)`, animationDelay: `${30 + (i + 0.6) * HOP_MS}ms` }}
            >
              <PieceShape piece={last.prevBoard[c]} />
            </g>
          );
        })
      : [];

  const marker = (sq: number, cls: string, r: number) => {
    const p = center(sq, flipped);
    return <circle key={`${cls}${sq}`} cx={p.x} cy={p.y} r={r} className={cls} />;
  };

  const hoverPath = hoverMove
    ? [hoverMove.from, ...hoverMove.path].map((s) => center(s, flipped))
    : null;

  return (
    <svg className="board" viewBox={`0 0 ${8 * S} ${8 * S}`} role="img" aria-label="Checkers board">
      <defs>
        <radialGradient id="grad-black" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#5a5a5a" />
          <stop offset="100%" stopColor="#151515" />
        </radialGradient>
        <radialGradient id="grad-white" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="100%" stopColor="#d9c7a3" />
        </radialGradient>
        <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" className="hover-arrow-head" />
        </marker>
      </defs>
      {cells}
      {[...movable].map((sq) => marker(sq, 'mark-movable', 44))}
      {selected !== null && marker(selected, 'mark-selected', 45)}
      <g className="no-hit">
        {ghosts}
        {pieces}
      </g>
      <g className="no-hit">
        {[...steps].map((sq) => marker(sq, 'mark-step', 16))}
        {[...targets].map((sq) => marker(sq, 'mark-target', 14))}
        {hoverPath && (
          <polyline
            points={hoverPath.map((p) => `${p.x},${p.y}`).join(' ')}
            className="hover-path"
            markerEnd="url(#arrow)"
          />
        )}
      </g>
    </svg>
  );
}
