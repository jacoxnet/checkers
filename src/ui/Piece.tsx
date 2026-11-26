import { useEffect, useState } from 'react';
import { isKing } from '../engine/board.ts';

export interface Point {
  x: number;
  y: number;
}

/** A piece drawn centered on (0, 0), 100 units per square. */
export function PieceShape({ piece }: { piece: number }) {
  const color = piece > 0 ? 'black' : 'white';
  return (
    <g className={`piece piece-${color}`}>
      <circle r={39} cy={5} className="piece-shadow" />
      <circle r={38} className="piece-body" fill={`url(#grad-${color})`} />
      <circle r={27} className="piece-ring" />
      {isKing(piece) && (
        <path className="piece-crown" d="M -19 11 L -22 -11 L -10 -1 L 0 -18 L 10 -1 L 22 -11 L 19 11 Z" />
      )}
    </g>
  );
}

export function StaticPiece({ piece, at }: { piece: number; at: Point }) {
  return (
    <g style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
      <PieceShape piece={piece} />
    </g>
  );
}

/**
 * Slides a piece hop by hop along `points` (the start square, then each
 * landing square). It shows `startPiece` while moving and `endPiece` when it
 * arrives, so a crowning appears on arrival. Remount it with a new `key`
 * for each move.
 */
export function AnimatedPiece({
  startPiece,
  endPiece,
  points,
  hopMs,
}: {
  startPiece: number;
  endPiece: number;
  points: Point[];
  hopMs: number;
}) {
  // step === points.length means "arrived".
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step >= points.length) return;
    const t = setTimeout(() => setStep(step + 1), step === 0 ? 30 : hopMs);
    return () => clearTimeout(t);
  }, [step, points.length, hopMs]);

  const p = points[Math.min(step, points.length - 1)];
  return (
    <g style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: `transform ${hopMs}ms ease-in-out` }}>
      <PieceShape piece={step >= points.length ? endPiece : startPiece} />
    </g>
  );
}
