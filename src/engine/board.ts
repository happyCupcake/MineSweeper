import { mulberry32 } from './rng';

export interface Config {
  width: number;
  height: number;
  mines: number;
}

/** Cells are stored row-major: index = row * width + col. */
export function neighbors(index: number, width: number, height: number): number[] {
  const r = Math.floor(index / width);
  const c = index % width;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < height && nc >= 0 && nc < width) out.push(nr * width + nc);
    }
  }
  return out;
}

/** Number of neighboring mines for every cell (-1 for a mine). Port of the Java addMineCount/countMines. */
export function computeCounts(mines: Uint8Array, width: number, height: number): Int8Array {
  const counts = new Int8Array(width * height);
  for (let i = 0; i < counts.length; i++) {
    if (mines[i]) {
      counts[i] = -1;
      continue;
    }
    let n = 0;
    for (const j of neighbors(i, width, height)) n += mines[j];
    counts[i] = n;
  }
  return counts;
}

/** Largest mine count that still leaves room for a safe 3×3 opening. */
export function maxMines(width: number, height: number): number {
  return Math.max(1, width * height - 9);
}

/**
 * Place exactly `config.mines` mines, never on `safeIndex` and — when the board has room —
 * never on its neighbors, so the first click always opens an area.
 */
export function placeMines(config: Config, seed: number, safeIndex: number): Uint8Array {
  const { width, height } = config;
  const total = width * height;
  const mines = Math.min(config.mines, total - 1);
  const rand = mulberry32(seed);

  const safe = new Set([safeIndex]);
  if (total - 9 >= mines) for (const n of neighbors(safeIndex, width, height)) safe.add(n);

  const candidates: number[] = [];
  for (let i = 0; i < total; i++) if (!safe.has(i)) candidates.push(i);

  // Partial Fisher–Yates: the first `mines` entries become a uniform random sample.
  for (let i = 0; i < mines; i++) {
    const j = i + Math.floor(rand() * (candidates.length - i));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const out = new Uint8Array(total);
  for (let i = 0; i < mines; i++) out[candidates[i]] = 1;
  return out;
}
