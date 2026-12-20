import { describe, expect, it } from 'vitest';
import { computeCounts, neighbors, placeMines } from './board';
import { chord, FLAGGED, HIDDEN, newGame, REVEALED, reveal, toggleFlag, type Game } from './game';
import { mulberry32 } from './rng';

/** Parse rows of characters ('*' = mine) into a flat mine array. */
function parse(rows: string[]): { mines: Uint8Array; width: number; height: number } {
  const width = rows[0].length;
  const mines = new Uint8Array(width * rows.length);
  rows.forEach((row, r) => [...row].forEach((ch, c) => (mines[r * width + c] = ch === '*' ? 1 : 0)));
  return { mines, width, height: rows.length };
}

/** A game with a fixed, hand-made mine layout (bypasses random placement). */
function fixedGame(rows: string[]): Game {
  const { mines, width, height } = parse(rows);
  const g = newGame({ width, height, mines: mines.reduce((a, b) => a + b, 0) }, 1);
  g.mines = mines;
  g.counts = computeCounts(mines, width, height);
  g.status = 'playing';
  return g;
}

describe('computeCounts', () => {
  // Golden test ported from java/MrinaliMinesweeper.java testMineSweeper().
  it('matches the original Java test board', () => {
    const { mines, width, height } = parse([
      '00*00000*',
      '000000000',
      '*0*000000',
      '0000000*0',
      '000*00000',
      '00*000000',
      '0*0*0*000',
      '000000000',
      '000000000',
    ]);
    const expected = [
      '01*1000 1*'.replace(' ', ''),
      '132200011',
      '*2*100111',
      '1222101*1',
      '012*10111',
      '12*331100',
      '1*3*2*100',
      '112121100',
      '000000000',
    ];
    const counts = computeCounts(mines, width, height);
    const got = [];
    for (let r = 0; r < height; r++) {
      let row = '';
      for (let c = 0; c < width; c++) {
        const v = counts[r * width + c];
        row += v < 0 ? '*' : String(v);
      }
      got.push(row);
    }
    expect(got).toEqual(expected);
  });
});

describe('neighbors', () => {
  it('handles corners, edges and the middle', () => {
    expect(neighbors(0, 3, 3).sort()).toEqual([1, 3, 4]);
    expect(neighbors(4, 3, 3)).toHaveLength(8);
    expect(neighbors(1, 3, 3)).toHaveLength(5);
  });
});

describe('placeMines', () => {
  it('places exactly the requested number and keeps the first click area clear', () => {
    const rand = mulberry32(42);
    for (let t = 0; t < 200; t++) {
      const width = 5 + Math.floor(rand() * 26);
      const height = 5 + Math.floor(rand() * 20);
      const mines = 1 + Math.floor(rand() * (width * height - 10));
      const safe = Math.floor(rand() * width * height);
      const m = placeMines({ width, height, mines }, t, safe);
      expect(m.reduce((a, b) => a + b, 0)).toBe(mines);
      expect(m[safe]).toBe(0);
      for (const n of neighbors(safe, width, height)) expect(m[n]).toBe(0);
    }
  });

  it('is deterministic for a seed', () => {
    const cfg = { width: 16, height: 16, mines: 40 };
    expect(placeMines(cfg, 7, 0)).toEqual(placeMines(cfg, 7, 0));
    expect(placeMines(cfg, 7, 0)).not.toEqual(placeMines(cfg, 8, 0));
  });

  it('still works when the board is too dense for a 3×3 safe area', () => {
    const m = placeMines({ width: 3, height: 3, mines: 8 }, 1, 4);
    expect(m[4]).toBe(0);
    expect(m.reduce((a, b) => a + b, 0)).toBe(8);
  });
});

describe('game', () => {
  it('first click is always safe and opens an area', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { game } = reveal(newGame({ width: 9, height: 9, mines: 10 }, seed), 40);
      expect(game.status === 'playing' || game.status === 'won').toBe(true);
      expect(game.counts![40]).toBe(0);
      expect(game.revealed).toBeGreaterThan(1);
    }
  });

  it('flood fill opens the connected zero region plus its border, in click order', () => {
    const g = fixedGame(['....*', '.....', '.....', '*....']);
    const { game, events } = reveal(g, 0);
    const opened = (events[0] as { cells: number[] }).cells;
    expect(opened[0]).toBe(0);
    expect(game.cells[4]).not.toBe(REVEALED); // mine never opened
    expect(game.cells[15]).not.toBe(REVEALED);
    expect(game.status).toBe('won'); // every safe cell connected here
  });

  it('flood fill never opens a mine and handles a 200×200 board without recursion limits', () => {
    const { game } = reveal(newGame({ width: 200, height: 200, mines: 1 }, 3), 0);
    expect(game.status).toBe('won');
    expect(game.revealed).toBe(200 * 200 - 1);
  });

  it('revealing a mine loses and reports every mine', () => {
    const g = fixedGame(['*..', '...', '..*']);
    const { game, events } = reveal(g, 0);
    expect(game.status).toBe('lost');
    expect(game.exploded).toBe(0);
    expect(events.at(-1)).toEqual({ type: 'boom', cell: 0, mines: [0, 8] });
    expect(reveal(game, 4).game).toBe(game); // no moves after game over
  });

  it('win auto-flags remaining mines', () => {
    const g = fixedGame(['*.', '..']);
    let r = reveal(g, 1);
    r = reveal(r.game, 2);
    r = reveal(r.game, 3);
    expect(r.game.status).toBe('won');
    expect(r.game.cells[0]).toBe(FLAGGED);
    expect(r.events.at(-1)).toEqual({ type: 'win', mines: [0] });
  });

  it('flags toggle, block reveals, and are counted', () => {
    const g = fixedGame(['*..', '...', '...']);
    let r = toggleFlag(g, 0);
    expect(r.game.flags).toBe(1);
    expect(reveal(r.game, 0).game.status).toBe('playing');
    r = toggleFlag(r.game, 0);
    expect(r.game.flags).toBe(0);
    expect(r.game.cells[0]).toBe(HIDDEN);
  });

  it('chording opens neighbors when flags match the number', () => {
    const g = fixedGame(['*..', '...', '...', '..*']);
    let r = reveal(g, 4); // the "1" in the middle of row 1
    expect(r.game.cells[4]).toBe(REVEALED);
    r = toggleFlag(r.game, 0);
    r = chord(r.game, 4);
    expect(r.game.cells[1]).toBe(REVEALED);
    expect(r.game.cells[8]).toBe(REVEALED);
  });

  it('chording with a wrong flag explodes', () => {
    const g = fixedGame(['*..', '...', '...']);
    let r = reveal(g, 4);
    r = toggleFlag(r.game, 1); // wrong cell
    r = chord(r.game, 4);
    expect(r.game.status).toBe('lost');
  });

  it('clicking a revealed number without enough flags does nothing', () => {
    const g = fixedGame(['*..', '...', '...']);
    const r = reveal(g, 4);
    expect(chord(r.game, 4).game).toBe(r.game);
  });

  it('clamps impossible configs', () => {
    const g = newGame({ width: 3, height: 3, mines: 50 }, 1);
    expect(g.config.mines).toBe(8);
  });
});
