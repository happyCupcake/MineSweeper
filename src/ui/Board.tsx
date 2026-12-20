import { useRef, useState } from 'preact/hooks';
import { neighbors } from '../engine/board';
import { FLAGGED, HIDDEN, REVEALED, type Game } from '../engine/game';

interface Props {
  game: Game;
  cellSize: number;
  /** Per-cell animation delay (ms) for the latest reveal — makes flood fills ripple outward. */
  delays: Map<number, number>;
  flagMode: boolean;
  onReveal: (i: number) => void;
  onFlag: (i: number) => void;
}

const LONG_PRESS_MS = 350;

export function Board({ game, cellSize, delays, flagMode, onReveal, onFlag }: Props) {
  const { width, height } = game.config;
  const [pressed, setPressed] = useState<Set<number>>(new Set());
  const timer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const pointerType = useRef('mouse');
  const over = game.status === 'won' || game.status === 'lost';

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  // Pressing a number highlights its hidden neighbors, so the rules teach themselves.
  const highlight = (i: number) => {
    if (game.cells[i] === REVEALED && (game.counts?.[i] ?? 0) > 0) {
      setPressed(new Set(neighbors(i, width, height).filter((n) => game.cells[n] === HIDDEN)));
    } else if (game.cells[i] === HIDDEN) {
      setPressed(new Set([i]));
    }
  };

  const onPointerDown = (e: PointerEvent, i: number) => {
    pointerType.current = e.pointerType;
    if (over) return;
    if (e.button === 1) e.preventDefault();
    if (e.button === 2) return; // handled by contextmenu
    longPressed.current = false;
    highlight(i);
    if (e.pointerType !== 'mouse') {
      clearTimer();
      timer.current = window.setTimeout(() => {
        longPressed.current = true;
        setPressed(new Set());
        if (game.cells[i] !== REVEALED) {
          navigator.vibrate?.(15);
          onFlag(i);
        }
      }, LONG_PRESS_MS);
    }
  };

  const onPointerUp = (e: PointerEvent, i: number) => {
    clearTimer();
    setPressed(new Set());
    if (over || e.button === 2 || longPressed.current) return;
    // Revealing a revealed number chords; flag mode flips tap into flagging on hidden cells.
    if (flagMode && game.cells[i] !== REVEALED) onFlag(i);
    else onReveal(i);
  };

  const cancel = () => {
    clearTimer();
    setPressed(new Set());
  };

  const cells = [];
  for (let i = 0; i < width * height; i++) {
    const state = game.cells[i];
    const isMine = !!game.mines?.[i];
    const count = game.counts?.[i] ?? 0;
    let cls = 'cell';
    let content: string = '';
    let label = '';

    if (state === REVEALED) {
      cls += ` open n${count}`;
      content = count > 0 ? String(count) : '';
      label = count > 0 ? `${count}` : 'empty';
    } else if (game.status === 'lost' && isMine && state !== FLAGGED) {
      cls += i === game.exploded ? ' mine exploded' : ' mine';
      content = '✹';
      label = 'mine';
    } else if (state === FLAGGED) {
      const wrong = game.status === 'lost' && !isMine;
      cls += wrong ? ' flag wrong' : ' flag';
      content = wrong ? '✕' : '⚑';
      label = wrong ? 'wrong flag' : 'flagged';
    } else {
      cls += ' hidden';
      label = 'hidden';
      if (pressed.has(i)) cls += ' pressed';
    }

    const delay = delays.get(i);
    const r = Math.floor(i / width);
    const c = i % width;
    cells.push(
      <button
        key={i}
        class={cls}
        style={delay !== undefined ? { animationDelay: `${delay}ms` } : undefined}
        aria-label={`Row ${r + 1}, column ${c + 1}: ${label}`}
        onPointerDown={(e) => onPointerDown(e, i)}
        onPointerUp={(e) => onPointerUp(e, i)}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => {
          e.preventDefault();
          // Touch long-press also fires contextmenu on some phones; the timer already flagged.
          if (!over && pointerType.current === 'mouse') onFlag(i);
        }}
      >
        {content}
      </button>,
    );
  }

  return (
    <div
      class={`board ${game.status}`}
      role="grid"
      aria-label="Minesweeper board"
      style={{ gridTemplateColumns: `repeat(${width}, ${cellSize}px)`, '--cell': `${cellSize}px` }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {cells}
    </div>
  );
}
