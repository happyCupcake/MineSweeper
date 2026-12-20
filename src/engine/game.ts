import { computeCounts, neighbors, placeMines, type Config } from './board';

export const HIDDEN = 0;
export const REVEALED = 1;
export const FLAGGED = 2;

export type Status = 'ready' | 'playing' | 'won' | 'lost';

export interface Game {
  config: Config;
  seed: number;
  /** null until the first reveal, so the first click can always be safe. */
  mines: Uint8Array | null;
  counts: Int8Array | null;
  cells: Uint8Array; // HIDDEN | REVEALED | FLAGGED
  status: Status;
  revealed: number;
  flags: number;
  /** Mine the player clicked on (lost games only). */
  exploded: number | null;
}

/** Events let the renderer animate what happened without re-deriving rules. */
export type GameEvent =
  | { type: 'reveal'; cells: number[] } // in flood order (distance from click) for ripple animations
  | { type: 'flag'; cell: number; on: boolean }
  | { type: 'boom'; cell: number; mines: number[] }
  | { type: 'win'; mines: number[] };

export interface Result {
  game: Game;
  events: GameEvent[];
}

export function newGame(input: Config, seed: number): Game {
  const width = Math.max(2, Math.floor(input.width));
  const height = Math.max(2, Math.floor(input.height));
  const mines = Math.min(Math.max(1, Math.floor(input.mines)), width * height - 1);
  const config = { width, height, mines };
  return {
    config,
    seed,
    mines: null,
    counts: null,
    cells: new Uint8Array(config.width * config.height),
    status: 'ready',
    revealed: 0,
    flags: 0,
    exploded: null,
  };
}

const isOver = (g: Game) => g.status === 'won' || g.status === 'lost';

function clone(g: Game): Game {
  return { ...g, cells: g.cells.slice() };
}

function mineList(g: Game): number[] {
  const out: number[] = [];
  g.mines!.forEach((m, i) => m && out.push(i));
  return out;
}

/** Reveal a hidden cell. On a revealed number, chord instead. */
export function reveal(game: Game, index: number): Result {
  if (isOver(game)) return { game, events: [] };
  if (game.cells[index] === REVEALED) return chord(game, index);
  if (game.cells[index] === FLAGGED) return { game, events: [] };

  let g = clone(game);
  if (!g.mines) {
    g.mines = placeMines(g.config, g.seed, index);
    g.counts = computeCounts(g.mines, g.config.width, g.config.height);
    g.status = 'playing';
  }
  return openCells(g, [index]);
}

/**
 * Open several cells at once (the clicked cell, or a number's neighbors when chording).
 * Zero cells flood outward breadth-first — an iterative version of the Java Expandfunc.calc,
 * so huge boards can't overflow the call stack.
 */
function openCells(g: Game, start: number[]): Result {
  const { width, height } = g.config;
  const opened: number[] = [];
  const queue: number[] = [];

  for (const s of start) {
    if (g.cells[s] !== HIDDEN) continue;
    if (g.mines![s]) return lose(g, s, opened);
    g.cells[s] = REVEALED;
    opened.push(s);
    queue.push(s);
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    if (g.counts![i] !== 0) continue;
    for (const n of neighbors(i, width, height)) {
      if (g.cells[n] !== HIDDEN) continue;
      g.cells[n] = REVEALED;
      opened.push(n);
      queue.push(n);
    }
  }
  g.revealed += opened.length;

  const events: GameEvent[] = opened.length ? [{ type: 'reveal', cells: opened }] : [];
  if (g.revealed === width * height - g.config.mines) {
    g.status = 'won';
    const mines = mineList(g);
    for (const m of mines) g.cells[m] = FLAGGED; // auto-flag the rest on a win
    g.flags = mines.length;
    events.push({ type: 'win', mines });
  }
  return { game: g, events };
}

function lose(g: Game, cell: number, opened: number[]): Result {
  g.revealed += opened.length;
  g.status = 'lost';
  g.exploded = cell;
  const events: GameEvent[] = [];
  if (opened.length) events.push({ type: 'reveal', cells: opened });
  events.push({ type: 'boom', cell, mines: mineList(g) });
  return { game: g, events };
}

/** Clicking a revealed number whose flags are all placed opens its other neighbors. */
export function chord(game: Game, index: number): Result {
  if (game.status !== 'playing' || game.cells[index] !== REVEALED) return { game, events: [] };
  const { width, height } = game.config;
  const around = neighbors(index, width, height);
  const flagged = around.filter((n) => game.cells[n] === FLAGGED).length;
  const hidden = around.filter((n) => game.cells[n] === HIDDEN);
  if (game.counts![index] <= 0 || flagged !== game.counts![index] || hidden.length === 0) {
    return { game, events: [] };
  }
  return openCells(clone(game), hidden);
}

export function toggleFlag(game: Game, index: number): Result {
  if (isOver(game) || game.cells[index] === REVEALED) return { game, events: [] };
  const g = clone(game);
  const on = g.cells[index] === HIDDEN;
  g.cells[index] = on ? FLAGGED : HIDDEN;
  g.flags += on ? 1 : -1;
  return { game: g, events: [{ type: 'flag', cell: index, on }] };
}
