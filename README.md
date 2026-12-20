# MineSweeper

Minesweeper you can play in the browser: safe first click, one-tap difficulty switching,
mouse, touch, and keyboard controls.

**▶ Play: https://happycupcake.github.io/MineSweeper/**

## How to play

| | Mouse | Touch | Keyboard |
|---|---|---|---|
| Dig | Click | Tap | — |
| Flag | Right-click | Long-press, or switch to ⚑ Flag mode | `F` toggles flag mode |
| Clear around a number | Click the number when its flags are placed | Tap the number | — |
| Difficulty | Easy / Medium / Hard / Custom tabs | same | `1` `2` `3` |
| New game / retry same board | 🙂 button / banner | same | `N` / `R` |

Your first click is always safe and always opens an area. Your difficulty choice is remembered.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173/MineSweeper/
npm test           # engine unit tests (Vitest)
npm run build      # typecheck + production build into dist/
npm run e2e        # browser smoke test against `npm run preview` (needs Chrome)
```

- `src/engine/` — pure game logic, no DOM: board generation, flood fill, chording, win/lose.
- `src/ui/` — Preact UI.
- `java/` — the original text-based Java version this game grew from.

See [DESIGN.md](DESIGN.md) for the full plan (graphics, saved sessions, no-guess boards, hints, PWA).

## License

Apache-2.0
