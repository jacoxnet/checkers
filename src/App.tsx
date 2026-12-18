import { useCallback, useEffect, useMemo, useState } from 'react';
import { moveDestination } from './engine/movegen.ts';
import { BLACK, WHITE, type Move, type Player } from './engine/types.ts';
import { useAi, type AiInfo } from './hooks/useAi.ts';
import { useGame } from './hooks/useGame.ts';
import { Board } from './ui/Board.tsx';
import { Controls, type Mode } from './ui/Controls.tsx';
import { MoveList, MoveStats } from './ui/MoveStats.tsx';
import { StatusBar } from './ui/StatusBar.tsx';
import './App.css';

interface Selection {
  from: number;
  /** Landing squares clicked so far, used when several jump routes exist. */
  partial: number[];
}

const startsWith = (path: number[], prefix: number[]) => prefix.every((s, i) => path[i] === s);
const sameCaptures = (a: Move, b: Move) =>
  a.captures.length === b.captures.length && [...a.captures].sort().join() === [...b.captures].sort().join();

export default function App() {
  const g = useGame();
  const [mode, setMode] = useState<Mode>('hvc');
  const [humanColor, setHumanColor] = useState<Player>(BLACK);
  const [sims, setSims] = useState<Record<Player, number>>({ [BLACK]: 5000, [WHITE]: 5000 } as Record<Player, number>);
  const [paused, setPaused] = useState(false);
  const [stepPending, setStepPending] = useState(false);
  const [delayMs, setDelayMs] = useState(400);
  const [userFlip, setUserFlip] = useState(false);
  const [showNumbers, setShowNumbers] = useState(true);
  const [aiInfo, setAiInfo] = useState<AiInfo | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hoverMove, setHoverMove] = useState<Move | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { game, legalMoves, result } = g;
  const ongoing = result.kind === 'ongoing';
  const isHumanTurn = mode === 'hvc' && game.turn === humanColor && ongoing;
  const aiActive = ongoing && !isHumanTurn && (mode === 'hvc' || !paused || stepPending);

  // A new position clears the selection and any message.
  useEffect(() => {
    setSelection(null);
    setNotice(null);
  }, [game]);

  const onAiMove = useCallback(
    (move: Move, info: AiInfo) => {
      g.play(move);
      setAiInfo(info);
      setHoverMove(null);
      setStepPending(false);
    },
    [g.play],
  );

  const ai = useAi({
    game,
    active: aiActive,
    iterations: sims[game.turn],
    // Give the human's move animation time to finish before the AI replies.
    delayMs: mode === 'cvc' ? delayMs : 300,
    onMove: onAiMove,
  });

  // Moves still possible for the current selection.
  const candidates = useMemo(
    () => (selection ? legalMoves.filter((m) => m.from === selection.from && startsWith(m.path, selection.partial)) : []),
    [selection, legalMoves],
  );
  const targets = new Set(candidates.map(moveDestination));
  const steps = new Set(
    candidates.filter((m) => m.path.length > selection!.partial.length + 1).map((m) => m.path[selection!.partial.length]),
  );
  for (const t of targets) steps.delete(t);
  const movable = new Set(isHumanTurn && !selection ? legalMoves.map((m) => m.from) : []);

  function onSquareClick(sq: number) {
    if (!isHumanTurn) return;
    setNotice(null);

    if (selection) {
      // A click on a final destination plays the move if it is unambiguous.
      const finals = candidates.filter((m) => moveDestination(m) === sq);
      if (finals.length > 0 && finals.every((m) => sameCaptures(m, finals[0]))) {
        g.play(finals[0]);
        return;
      }
      // Otherwise, follow a jump route one landing square at a time.
      const k = selection.partial.length;
      const next = candidates.filter((m) => m.path[k] === sq);
      if (next.length > 0) {
        setSelection({ from: selection.from, partial: [...selection.partial, sq] });
        return;
      }
      if (finals.length > 1) {
        setNotice('Several jump routes end here. Click the landing squares one at a time.');
        return;
      }
    }

    const piece = game.board[sq];
    if (piece * game.turn > 0) {
      if (legalMoves.some((m) => m.from === sq)) {
        setSelection({ from: sq, partial: [] });
      } else {
        setSelection(null);
        setNotice(legalMoves[0]?.captures.length ? 'A capture is available, and captures are mandatory.' : 'That piece cannot move.');
      }
      return;
    }
    setSelection(null);
  }

  function undo() {
    setAiInfo(null);
    if (mode === 'cvc') {
      setPaused(true);
      g.undo(1);
    } else {
      // Go back to the human's turn: undo the AI's reply and the human's move.
      g.undo(game.turn === humanColor ? 2 : 1);
    }
  }

  function newGame() {
    g.reset();
    setAiInfo(null);
    setHoverMove(null);
  }

  const flipped = (mode === 'hvc' && humanColor === BLACK) !== userFlip;

  return (
    <div className="app">
      <header>
        <h1>Monte Carlo Checkers</h1>
        <p className="muted">
          The computer explores the game tree with Monte Carlo Tree Search (UCB1), focusing playouts on the most
          promising moves.
        </p>
      </header>
      <main>
        <div className="board-wrap">
          <StatusBar
            result={result}
            turn={game.turn}
            isHumanTurn={isHumanTurn}
            thinking={ai.thinking}
            progress={ai.progress}
            paused={mode === 'cvc' && paused}
            notice={notice}
          />
          <Board
            board={game.board}
            flipped={flipped}
            selected={selection?.from ?? null}
            targets={targets}
            steps={steps}
            movable={movable}
            last={g.last}
            animKey={game.ply}
            hoverMove={hoverMove}
            showNumbers={showNumbers}
            onSquareClick={onSquareClick}
          />
        </div>
        <aside>
          <Controls
            mode={mode}
            humanColor={humanColor}
            sims={sims}
            paused={paused}
            delayMs={delayMs}
            showNumbers={showNumbers}
            canUndo={g.history.length > 0}
            onMode={(m) => {
              setMode(m);
              setPaused(false);
            }}
            onHumanColor={setHumanColor}
            onSims={(p, n) => setSims((s) => ({ ...s, [p]: n }))}
            onPaused={setPaused}
            onStep={() => setStepPending(true)}
            onDelay={setDelayMs}
            onShowNumbers={setShowNumbers}
            onFlip={() => setUserFlip((f) => !f)}
            onNewGame={newGame}
            onUndo={undo}
          />
          <MoveStats info={aiInfo} onHover={setHoverMove} />
          <MoveList moves={g.moves} />
        </aside>
      </main>
    </div>
  );
}
