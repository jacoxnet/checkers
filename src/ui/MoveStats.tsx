import { useEffect, useRef } from 'react';
import { scoreOf } from '../ai/monteCarlo.ts';
import { moveToString } from '../engine/movegen.ts';
import { playerName } from '../engine/rules.ts';
import type { Move } from '../engine/types.ts';
import type { AiInfo } from '../hooks/useAi.ts';

interface Props {
  info: AiInfo | null;
  onHover(move: Move | null): void;
}

export function MoveStats({ info, onHover }: Props) {
  if (!info) {
    return (
      <section className="panel stats">
        <h2>Monte Carlo analysis</h2>
        <p className="muted">After each computer move, its candidate moves and their playout results appear here.</p>
      </section>
    );
  }

  const header = `${playerName(info.player)}, move ${Math.floor(info.ply / 2) + 1}`;
  if (info.forced) {
    return (
      <section className="panel stats">
        <h2>Monte Carlo analysis</h2>
        <p className="muted">
          {header}: only one legal move ({moveToString(info.moves[0])}), so it was played without simulation.
        </p>
      </section>
    );
  }

  const rows = [...info.stats].sort((a, b) => b.sims - a.sims || scoreOf(b) - scoreOf(a));
  const rate = info.elapsedMs > 0 ? Math.round(info.totalPlayouts / (info.elapsedMs / 1000)) : 0;

  return (
    <section className="panel stats">
      <h2>Monte Carlo analysis</h2>
      <p className="muted">
        {header}: {info.totalPlayouts.toLocaleString()} iterations across {info.moves.length} moves in{' '}
        {(info.elapsedMs / 1000).toFixed(2)} s ({rate.toLocaleString()}/s).
      </p>
      <table onMouseLeave={() => onHover(null)}>
        <thead>
          <tr>
            <th>Move</th>
            <th>Visits</th>
            <th className="bar-col">Score</th>
            <th>W / D / L</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const move = info.moves[s.index];
            const score = scoreOf(s);
            const chosen = s.index === info.bestIndex;
            return (
              <tr key={s.index} className={chosen ? 'chosen' : ''} onMouseEnter={() => onHover(move)}>
                <td className="mono">
                  {chosen ? '▶ ' : ''}
                  {moveToString(move)}
                </td>
                <td className="mono muted">{s.sims.toLocaleString()}</td>
                <td className="bar-col">
                  <span className="bar">
                    <span className="bar-fill" style={{ width: `${score * 100}%` }} />
                  </span>
                  <span className="mono">{(score * 100).toFixed(1)}%</span>
                </td>
                <td className="mono muted">
                  {s.wins}/{s.draws}/{s.losses}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hint">Hover a row to see the move on the board. Score = (wins + ½ draws) / playouts.</p>
    </section>
  );
}

export function MoveList({ moves }: { moves: Move[] }) {
  // Keep the newest move in view.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [moves.length]);

  const pairs: Array<[Move, Move | undefined]> = [];
  for (let i = 0; i < moves.length; i += 2) pairs.push([moves[i], moves[i + 1]]);
  return (
    <section className="panel moves">
      <h2>Moves</h2>
      {pairs.length === 0 ? (
        <p className="muted">No moves yet. Black moves first.</p>
      ) : (
        <ol className="mono" ref={listRef}>
          {pairs.map(([b, w], i) => (
            <li key={i}>
              <span>{moveToString(b)}</span>
              <span>{w ? moveToString(w) : ''}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
