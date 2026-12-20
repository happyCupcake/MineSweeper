import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { maxMines } from '../engine/board';
import { newGame, reveal, toggleFlag, type Game, type Result } from '../engine/game';
import { randomSeed } from '../engine/rng';
import { Board } from './Board';
import {
  configFor,
  densityLabel,
  LIMITS,
  loadDifficulty,
  PRESETS,
  saveDifficulty,
  type Custom,
  type Level,
} from './difficulty';

const LEVELS: Level[] = ['easy', 'medium', 'hard', 'custom'];
const RIPPLE_MS = 18; // delay per flood step
const RIPPLE_MAX_MS = 450;

function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Fit the board to the window; large boards scroll instead of shrinking below a tappable size. */
function useCellSize(width: number, height: number): number {
  const calc = () => {
    // Subtract page gutters, board padding/border and the 2px gaps between cells.
    const w = (window.innerWidth - 32 - 8 - 18 - 2 * (width - 1)) / width;
    const h = (window.innerHeight - 200 - 18 - 2 * (height - 1)) / height;
    return Math.max(26, Math.min(44, Math.floor(Math.min(w, h))));
  };
  const [size, setSize] = useState(calc);
  useEffect(() => {
    const on = () => setSize(calc());
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [width, height]);
  return size;
}

export function App() {
  const initial = useMemo(loadDifficulty, []);
  const [level, setLevel] = useState<Level>(initial.level);
  const [custom, setCustom] = useState<Custom>(initial.custom);
  const [game, setGame] = useState<Game>(() => newGame(configFor(initial.level, initial.custom), randomSeed()));
  const [delays, setDelays] = useState<Map<number, number>>(new Map());
  const [flagMode, setFlagMode] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const cellSize = useCellSize(game.config.width, game.config.height);

  const start = useCallback((g: Game) => {
    setGame(g);
    setDelays(new Map());
    setStartedAt(null);
    setEndedAt(null);
  }, []);

  const switchTo = useCallback(
    (l: Level, c: Custom = custom) => {
      setLevel(l);
      setCustom(c);
      saveDifficulty(l, c);
      start(newGame(configFor(l, c), randomSeed()));
    },
    [custom, start],
  );

  const apply = useCallback(
    ({ game: g, events }: Result) => {
      if (g === game) return;
      if (game.status === 'ready' && g.status !== 'ready') setStartedAt(Date.now());
      if (g.status === 'won' || g.status === 'lost') setEndedAt(Date.now());
      const reveal = events.find((e) => e.type === 'reveal');
      if (reveal && reveal.type === 'reveal') {
        // BFS order ≈ distance from the click: stagger in waves for a ripple.
        const d = new Map<number, number>();
        const step = Math.max(1, Math.ceil(reveal.cells.length / (RIPPLE_MAX_MS / RIPPLE_MS)));
        reveal.cells.forEach((cell, k) => d.set(cell, Math.floor(k / step) * RIPPLE_MS));
        setDelays(d);
      }
      setGame(g);
    },
    [game],
  );

  // Timer
  useEffect(() => {
    if (startedAt === null || endedAt !== null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt, endedAt]);

  // Keyboard shortcuts: 1/2/3 difficulty, N new game, R restart same board, F flag mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === '1') switchTo('easy');
      else if (k === '2') switchTo('medium');
      else if (k === '3') switchTo('hard');
      else if (k === 'n') start(newGame(game.config, randomSeed()));
      else if (k === 'r') start(newGame(game.config, game.seed));
      else if (k === 'f') setFlagMode((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, switchTo, start]);

  const elapsed = startedAt === null ? 0 : (endedAt ?? now) - startedAt;
  const minesLeft = game.config.mines - game.flags;
  const face = game.status === 'won' ? '😎' : game.status === 'lost' ? '😵' : '🙂';

  const setCustomField = (field: keyof Custom, value: number) => {
    const next = { ...custom, [field]: value };
    switchTo('custom', next);
  };
  const customMines = configFor('custom', custom).mines;

  return (
    <main class="app">
      <header class="topbar">
        <h1>
          Mine<span>Sweeper</span>
        </h1>
        <nav class="levels" role="tablist" aria-label="Difficulty">
          {LEVELS.map((l, k) => (
            <button
              key={l}
              role="tab"
              aria-selected={level === l}
              class={level === l ? 'active' : ''}
              title={k < 3 ? `Shortcut: ${k + 1}` : undefined}
              onClick={() => switchTo(l)}
            >
              {l === 'custom' ? 'Custom' : PRESETS[l].label}
            </button>
          ))}
        </nav>
      </header>

      {level === 'custom' && (
        <section class="custom" aria-label="Custom board">
          <label>
            Width <b>{custom.width}</b>
            <input
              type="range"
              min={LIMITS.width[0]}
              max={LIMITS.width[1]}
              value={custom.width}
              onChange={(e) => setCustomField('width', +(e.target as HTMLInputElement).value)}
            />
          </label>
          <label>
            Height <b>{custom.height}</b>
            <input
              type="range"
              min={LIMITS.height[0]}
              max={LIMITS.height[1]}
              value={custom.height}
              onChange={(e) => setCustomField('height', +(e.target as HTMLInputElement).value)}
            />
          </label>
          <label>
            Mines <b>{Math.min(customMines, maxMines(custom.width, custom.height))}</b>
            <span class="density">{densityLabel(custom.density)}</span>
            <input
              type="range"
              min={LIMITS.density[0]}
              max={LIMITS.density[1]}
              value={custom.density}
              onChange={(e) => setCustomField('density', +(e.target as HTMLInputElement).value)}
            />
          </label>
        </section>
      )}

      <section class="hud" aria-live="polite">
        <div class="counter" title="Mines left">
          <span aria-hidden="true">✹</span> {minesLeft}
        </div>
        <button class="face" onClick={() => start(newGame(game.config, randomSeed()))} title="New game (N)">
          {face}
        </button>
        <div class="counter" title="Time">
          ⏱ {formatTime(elapsed)}
        </div>
        <button
          class={`mode ${flagMode ? 'on' : ''}`}
          aria-pressed={flagMode}
          onClick={() => setFlagMode((v) => !v)}
          title="Tap mode: dig or flag (F)"
        >
          {flagMode ? '⚑ Flag' : '⛏ Dig'}
        </button>
      </section>

      <div class="board-wrap">
        <Board
          game={game}
          cellSize={cellSize}
          delays={delays}
          flagMode={flagMode}
          onReveal={(i) => apply(reveal(game, i))}
          onFlag={(i) => apply(toggleFlag(game, i))}
        />
      </div>

      {(game.status === 'won' || game.status === 'lost') && (
        <div class={`banner ${game.status}`} role="status">
          <strong>{game.status === 'won' ? `Cleared in ${formatTime(elapsed)}!` : 'Boom!'}</strong>
          <div class="banner-actions">
            <button onClick={() => start(newGame(game.config, randomSeed()))}>New game</button>
            {game.status === 'lost' && (
              <button class="ghost" onClick={() => start(newGame(game.config, game.seed))}>
                Retry this board
              </button>
            )}
          </div>
        </div>
      )}

      <footer class="help">
        Click to dig · Right-click or long-press to flag · Click a number to clear around it ·
        Keys: <kbd>1</kbd>
        <kbd>2</kbd>
        <kbd>3</kbd> level, <kbd>N</kbd> new, <kbd>R</kbd> retry, <kbd>F</kbd> flag mode
      </footer>
    </main>
  );
}
