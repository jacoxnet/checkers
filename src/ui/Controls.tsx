import { BLACK, WHITE, type Player } from '../engine/types.ts';

export type Mode = 'hvc' | 'cvc';
export const SIM_OPTIONS = [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000];

interface Props {
  mode: Mode;
  humanColor: Player;
  sims: Record<Player, number>;
  paused: boolean;
  delayMs: number;
  showNumbers: boolean;
  canUndo: boolean;
  onMode(m: Mode): void;
  onHumanColor(p: Player): void;
  onSims(p: Player, n: number): void;
  onPaused(p: boolean): void;
  onStep(): void;
  onDelay(ms: number): void;
  onShowNumbers(v: boolean): void;
  onFlip(): void;
  onNewGame(): void;
  onUndo(): void;
}

function SimsSelect({ label, value, onChange }: { label: string; value: number; onChange(n: number): void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {SIM_OPTIONS.map((n) => (
          <option key={n} value={n}>
            {n.toLocaleString()} playouts / move
          </option>
        ))}
      </select>
    </label>
  );
}

export function Controls(p: Props) {
  const aiColor = -p.humanColor as Player;
  return (
    <section className="panel controls">
      <div className="segmented" role="radiogroup" aria-label="Mode">
        <button className={p.mode === 'hvc' ? 'on' : ''} onClick={() => p.onMode('hvc')}>
          You vs Computer
        </button>
        <button className={p.mode === 'cvc' ? 'on' : ''} onClick={() => p.onMode('cvc')}>
          Computer vs Computer
        </button>
      </div>

      {p.mode === 'hvc' ? (
        <>
          <div className="field">
            <span>You play</span>
            <div className="segmented small">
              <button className={p.humanColor === BLACK ? 'on' : ''} onClick={() => p.onHumanColor(BLACK)}>
                Black (moves first)
              </button>
              <button className={p.humanColor === WHITE ? 'on' : ''} onClick={() => p.onHumanColor(WHITE)}>
                White
              </button>
            </div>
          </div>
          <SimsSelect label="Computer strength" value={p.sims[aiColor]} onChange={(n) => p.onSims(aiColor, n)} />
        </>
      ) : (
        <>
          <SimsSelect label="Black AI" value={p.sims[BLACK]} onChange={(n) => p.onSims(BLACK, n)} />
          <SimsSelect label="White AI" value={p.sims[WHITE]} onChange={(n) => p.onSims(WHITE, n)} />
          <label className="field">
            <span>Pause between moves: {p.delayMs} ms</span>
            <input
              type="range"
              min={0}
              max={2000}
              step={50}
              value={p.delayMs}
              onChange={(e) => p.onDelay(Number(e.target.value))}
            />
          </label>
          <div className="row">
            <button onClick={() => p.onPaused(!p.paused)}>{p.paused ? 'Resume' : 'Pause'}</button>
            <button onClick={p.onStep} disabled={!p.paused}>
              Step
            </button>
          </div>
        </>
      )}

      <div className="row">
        <button className="primary" onClick={p.onNewGame}>
          New game
        </button>
        <button onClick={p.onUndo} disabled={!p.canUndo}>
          Undo
        </button>
        <button onClick={p.onFlip}>Flip board</button>
      </div>
      <label className="check">
        <input type="checkbox" checked={p.showNumbers} onChange={(e) => p.onShowNumbers(e.target.checked)} />
        Show square numbers
      </label>
    </section>
  );
}
