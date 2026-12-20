# MineSweeper — Web Edition: Design Doc

Status: **Accepted (decisions in §10)** · Author: Mrinali Jain (happyCupcake)

## 1. Goal

Turn this repo's text-based Java Minesweeper into the best-feeling Minesweeper
you can play in a browser: beautiful, instant to start, easy for beginners,
deep for experts, and it never loses your game.

**Success looks like:**
- Open a URL → playing in under 2 seconds, no install, no account.
- Close the tab mid-game, come back tomorrow → same board, same timer.
- A first-timer never loses to a pure 50/50 guess (optional "no-guess" boards).
- It looks and sounds good enough that people screenshot it.
- Works with mouse, touch, and keyboard; 60 fps on a mid-range phone.

**Non-goals (v1):** online multiplayer, user accounts/servers, leaderboards
across players, monetization.

## 2. What exists today

| File | What it does | Keep? |
|---|---|---|
| `MrinaliMinesweeper.java` | Board generation: places `k` mines, counts neighbors; has a unit test vs. a known board | Logic ported to TypeScript; Java kept |
| `expand.java` | Recursive flood-fill that opens all connected `0` cells | Ported (iterative, so huge boards can't blow the stack) |
| `MyGame.java` | Console game loop (Scanner input) | Kept as-is under `java/` |

Known issues in the Java version (fixed in the port, not in Java):
win check is wrong (`opened || mine` per cell sets win on first open),
first click can hit a mine, loop condition `!win || !lose` never exits on loss.

**Repo layout (decided, §10):** one repo.
Java moves to `java/` untouched; the web app lives at the root. The history
then tells the story: AP-exam console game → full web game.

## 3. Stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** | Type safety for the game engine; same language for UI and logic |
| Build | **Vite** | Instant dev server, static build, zero config for Pages |
| Board rendering | **PixiJS v8 (WebGL)** | GPU sprites + particles + filters (glow, bloom, shockwaves) at 60 fps even on 100×100 boards; DOM/CSS chokes on thousands of animated cells |
| UI chrome (menus, HUD, dialogs) | **Preact + CSS** | Tiny (4 KB), React-like; menus are text/forms, which DOM does best |
| Animation | Pixi ticker + small tween helper | No heavy dependency |
| Sound | **Web Audio API** (synthesized + a few small samples) | Low latency, no library needed |
| Persistence | **IndexedDB** (via `idb-keyval`) + `localStorage` for settings | Survives reloads; stores full game snapshots and history |
| Offline/install | **PWA** (service worker, manifest) | Play on a plane; "Add to Home Screen" |
| Tests | **Vitest** (engine), **Playwright** (smoke e2e) | Engine is pure functions — easy to test exhaustively |
| Hosting | **GitHub Pages** via GitHub Actions | Free, public URL, deploy on merge to `main` |

Alternatives considered: plain DOM/CSS grid (simplest, great a11y, but
weak at particle effects and large boards); Phaser (full game engine — more
than we need, bigger bundle); React+Canvas2D (fine, but no GPU effects).
PixiJS + Preact gives "wow" graphics where it matters and plain HTML everywhere else.

## 4. Architecture

```
 ┌──────────── Browser ────────────────────────────────────────┐
 │  Preact UI (menus, HUD, settings, stats dialogs)           │
 │        │ actions                     ▲ state               │
 │        ▼                             │                     │
 │  Game Store (single source of truth, event log)            │
 │        │ pure calls                  │ snapshots           │
 │        ▼                             ▼                     │
 │  Engine (pure TS, no DOM)     Persistence (IndexedDB)      │
 │   board gen · reveal · chord · win/lose · solver · RNG     │
 │        ▲                                                   │
 │        │ render state + events (reveal, boom, win)         │
 │  Renderer (PixiJS) — board, animations, particles, theme   │
 │  Input layer — mouse / touch gestures / keyboard → actions │
 │  A11y layer — hidden ARIA grid mirroring the board         │
 └────────────────────────────────────────────────────────────┘
```

- **Engine is pure and deterministic.** `(state, action) → newState + events`.
  Seeded RNG means any board can be recreated from `{seed, w, h, mines}` —
  this powers resume, replays, daily challenge, and sharing.
- **Renderer only reads state and plays events.** It never decides game
  rules. Swapping themes or even renderers doesn't touch game logic.
- **Every action is logged.** The log + seed *is* the save file
  (tiny, and gives free undo/replay).

## 5. Gameplay features

Core
- Classic presets: Beginner 9×9/10, Intermediate 16×16/40, Expert 30×16/99, Custom.
- **Safe first click** that always opens an area (first cell and its neighbors are mine-free).
- Left-click reveal, right-click flag, **chording** (click a satisfied number to open neighbors),
  optional `?` marks.
- Timer, mine counter, 3BV/efficiency stats on win.

Easy to play
- **No-guess mode:** boards are generated and checked with a solver so every game is
  solvable by logic alone.
- **Hint button:** solver highlights a provably safe cell and explains *why*
  ("this 1 already touches a flag, so these are safe").
- **Forgiving mode (casual):** hitting a mine offers "undo last move" instead of game over.
- Interactive 60-second tutorial for first-time players.

Touch & keyboard
- Tap = reveal, long-press = flag (haptic buzz), or a flag/dig mode toggle.
- Pinch-zoom and pan on large boards.
- Full keyboard: arrows/WASD move, Space reveal, F flag, D chord.

## 6. Graphics & feel ("awesomistic")

- **Themes:** Neon (default — glowing grid on dark, synthwave colors), Classic
  (pixel-perfect Windows 95 homage), Candy (soft pastel, bouncy), Space (stars, planets as mines).
- **Reveal cascade:** flood-fill opens as a ripple wave outward from the click, not all at once.
- **Explosion:** screen shake + shockwave filter + particle debris; other mines detonate in a chain.
- **Win:** confetti burst, board glows, stats card slides in.
- Juicy micro-interactions: cells press down, flags plant with a bounce, numbers pop in.
- Sound design per theme; mute toggle; respects `prefers-reduced-motion` (no shake/particles).
- Light & dark variants; high-contrast + color-blind-safe number palette option.

## 7. Sessions & persistence

| What | Where | When saved |
|---|---|---|
| Current game (seed + action log + elapsed time) | IndexedDB | Every action, and on tab hide |
| Settings (theme, sound, difficulty, controls) | localStorage | On change |
| Stats: games, wins, streaks, best times per difficulty | IndexedDB | On game end |
| Game history (last 100, replayable) | IndexedDB | On game end |

- Reload or come back later → "Continue game?" restores the exact board and timer
  (timer pauses while the tab is hidden).
- Export/import save as a JSON file (move to another browser).
- No accounts in v1; everything stays in the player's browser.

## 8. Phased delivery (one PR each)

| PR | Name | Delivers | Playable after? |
|---|---|---|---|
| 0 | **Design doc** | This file | — |
| 1 | **Foundation** | Vite+TS scaffold, Java → `java/`, pure engine (gen, safe first click, reveal, iterative flood-fill, chord, flag, win/lose, seeded RNG) with Vitest tests ported from the Java test board, simple DOM board, CI, GitHub Pages deploy | ✅ basic, live URL |
| 2 | **Graphics** | PixiJS renderer, Neon theme, ripple reveal, explosion + confetti, sounds, HUD/menus in Preact | ✅ looks awesome |
| 3 | **Sessions** | IndexedDB autosave/resume, settings, stats & best times, history, export/import | ✅ never lose a game |
| 4 | **Easy mode** | Solver, no-guess boards, hints with explanations, forgiving undo, tutorial | ✅ beginner friendly |
| 5 | **Everywhere** | Touch gestures, pinch-zoom, keyboard nav, ARIA grid, PWA offline/install, perf pass on phones | ✅ mobile + a11y |
| 6 | **Extras** | More themes, daily seeded challenge, share result (emoji grid / link), replay viewer | ✅ |

Each PR is reviewable on its own, leaves `main` playable, and deploys to Pages on merge.

## 9. Testing

- Engine: unit tests for every rule + property tests (random boards: mine count exact,
  numbers correct, flood-fill never opens a mine, first click always safe).
- Solver: generated no-guess boards must be solved by the solver from the first click.
- Port the Java `testMineSweeper` 9×9 board as a golden test.
- Playwright smoke: load page, play a seeded board to a win, reload → resumes.
- Manual checklist per PR: Chrome, Firefox, Safari iOS, Android Chrome.

## 10. Decisions (formerly open questions)

1. **One repo.** Java moves to `java/` untouched; the web app lives at the root.
   One repo keeps the history and the story in one place.
2. **Name: keep "MineSweeper".** It's what people search for and instantly understand;
   personality comes from the visuals, not a new name.
3. **Default theme: Neon**, with Classic one tap away in the top bar. First impression
   should be "wow"; players who want the familiar look switch once and it's remembered.
4. **No-guess is ON by default at every difficulty**, shown as a visible toggle
   ("🧠 Logic only") next to the difficulty picker. Losing to a coin flip is the #1
   frustration for beginners *and* experts; purists can turn it off.

## 11. Intuitive for beginners *and* experts

One UI, no modes to configure before playing. The game adapts to how you play.

**Changing difficulty is one tap, always visible**
- A segmented control in the top bar: `Easy · Medium · Hard · Custom`. Tap → new board
  instantly. If a game is in progress with moves made, the current game is auto-saved
  to "paused games" instead of nagging with a confirm dialog — nothing is ever lost.
- **Custom** opens an inline panel with three sliders (width, height, mine density %) and a
  live mini-preview of the board size; density shows a label (Relaxed → Brutal).
- Keyboard: `1`/`2`/`3` switch difficulty, `N` new game, `R` restart same board.
- After 3 wins in a row, a gentle chip suggests "Ready for Medium? →" (dismissible, never auto-switches).

**Beginners get guidance without clutter**
- First visit: Easy board, short coach marks (tap to dig, long-press/right-click to flag) —
  skippable, shown once.
- Safe first click, no-guess boards, Hint button, and "undo the mine" in Easy by default.
- Numbers briefly highlight their neighbors on hover/press so the rules teach themselves.

**Experts get speed and depth**
- Chording on left-click of a satisfied number (also middle-click / both buttons).
- Hints and undo are off at Hard by default; using them marks the game "assisted" so
  best times stay honest.
- Stats panel: best times, 3BV/s, efficiency, win streaks per difficulty.
- "Speed" animation setting: effects shortened to near-zero so input is never waiting on visuals.

**Rule of thumb for every feature:** visible by default only if a first-timer needs it;
otherwise one tap away. No setting is required to start playing.
