import type { Config } from '../engine/board';

export type Level = 'easy' | 'medium' | 'hard' | 'custom';

export const PRESETS: Record<Exclude<Level, 'custom'>, Config & { label: string }> = {
  easy: { label: 'Easy', width: 9, height: 9, mines: 10 },
  medium: { label: 'Medium', width: 16, height: 16, mines: 40 },
  hard: { label: 'Hard', width: 30, height: 16, mines: 99 },
};

export interface Custom {
  width: number;
  height: number;
  density: number; // percent of cells that are mines
}

export const DEFAULT_CUSTOM: Custom = { width: 20, height: 12, density: 16 };

export const LIMITS = {
  width: [5, 50],
  height: [5, 30],
  density: [8, 30],
} as const;

export function customConfig(c: Custom): Config {
  return { width: c.width, height: c.height, mines: Math.max(1, Math.round((c.width * c.height * c.density) / 100)) };
}

export function densityLabel(pct: number): string {
  if (pct < 12) return 'Relaxed';
  if (pct < 16) return 'Classic';
  if (pct < 20) return 'Spicy';
  if (pct < 25) return 'Brutal';
  return 'Insane';
}

export function configFor(level: Level, custom: Custom): Config {
  return level === 'custom' ? customConfig(custom) : PRESETS[level];
}

// Remembered per browser (full sessions arrive in PR 3). Storage can be unavailable — never fail.
const KEY = 'minesweeper.difficulty.v1';

export function loadDifficulty(): { level: Level; custom: Custom } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw);
      if (['easy', 'medium', 'hard', 'custom'].includes(v.level)) {
        return { level: v.level, custom: { ...DEFAULT_CUSTOM, ...v.custom } };
      }
    }
  } catch {
    /* ignore */
  }
  return { level: 'easy', custom: DEFAULT_CUSTOM };
}

export function saveDifficulty(level: Level, custom: Custom): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ level, custom }));
  } catch {
    /* ignore */
  }
}
