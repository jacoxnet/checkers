import { playerName } from '../engine/rules.ts';
import type { GameResult, Player } from '../engine/types.ts';

interface Props {
  result: GameResult;
  turn: Player;
  isHumanTurn: boolean;
  thinking: boolean;
  progress: number;
  paused: boolean;
  notice: string | null;
}

export function StatusBar({ result, turn, isHumanTurn, thinking, progress, paused, notice }: Props) {
  let text: string;
  if (result.kind === 'win') text = `${playerName(result.winner)} wins: ${result.reason}.`;
  else if (result.kind === 'draw') text = `Draw: ${result.reason}.`;
  else if (isHumanTurn) text = `Your move (${playerName(turn)}).`;
  else if (thinking) text = `${playerName(turn)} is thinking…`;
  else if (paused) text = `Paused. ${playerName(turn)} to move.`;
  else text = `${playerName(turn)} to move.`;

  return (
    <div className={`status ${result.kind !== 'ongoing' ? 'status-over' : ''}`} aria-live="polite">
      <span className={`turn-dot turn-${turn > 0 ? 'black' : 'white'}`} />
      <span className="status-text">{text}</span>
      {thinking && (
        <span className="progress" title={`${Math.round(progress * 100)}%`}>
          <span className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
        </span>
      )}
      {notice && <span className="notice">{notice}</span>}
    </div>
  );
}
