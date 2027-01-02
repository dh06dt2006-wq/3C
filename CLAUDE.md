# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"3C Coach" — a carom billiards coaching app for Vietnamese players. No framework: vanilla ES modules, a tiny Node HTTP server, Three.js for the 3D scene, `node:test` for tests. All UI text and most feature docs are in Vietnamese. The git repository is `https://github.com/dh06dt2006-wq/3C` (public), default branch `main`; history starts at the initial import, so earlier changes are only recorded in the feature docs. `data/profile.json`, `data/systems.json` and `dist/` are gitignored — never commit them.

## Commands

```bash
npm install
npm start                  # node server.mjs, serves :4173 (ES modules require HTTP — never file://)
npm test                   # NODE_ENV=test node --test tests/*.test.mjs
npm run test:golden        # physics engine golden scenarios only
npm run calibrate:all      # every number system vs the engine (decides `simulated` / `tableEp`)
npm run calibrate          # engine v6 vs the Bộ 50 formula (add `-- --search` to sweep coefficients)
node scripts/generate-layouts.mjs   # rebuild examples + quiz after an engine change (~10 min)
node --test --test-name-pattern "<name>" tests/game3d.test.mjs   # single test (inferred)
npm run check:videos       # asks YouTube whether data/videos.json still plays (needs network, not part of build)
npm run lint               # eslint — correctness rules only, no style rules
npm run typecheck          # tsc — intentionally covers ONLY ui/replay-model.mjs
npm run format:check       # prettier — ui/, most test files, newer physics/scripts files; NOT engine.mjs or app.js
npm run build              # copy to dist/ + verify the production module graph
```

`NODE_ENV=test` is required in test runs — without it `server.mjs` binds port 4173 at import time. The server listens on `127.0.0.1` only; use `HOST=0.0.0.0 npm start` to reach it from a phone.

## Architecture

Three layers, one engine:

- **`physics/engine.mjs`** — the single deterministic planar physics simulation. Everything (3D scene, 2D fallback, tactical coach, replay) must route shots through `simulatePhysicsShot`; never re-implement trajectory math elsewhere.
- **`app.js`** (~2100 lines) — SPA shell: hash router (`PAGES`; `#page/param`), state, 2D canvas fallback, persistence, practice/library/review/profile pages. It runs **headless in tests**: every DOM access is guarded by `typeof document`, and tests import its functions directly (`SYSTEMS`, `validateSystem`, `scoreAttempt`, `simulateShot`, …). Keep those guards intact.
- **`ui/pages/*.mjs`** — the learning pages (course, learn, calculator, quiz, technique, progress, manage, table3d). Each exports `render(ctx, param)` → HTML string (must work without a DOM, tests call it) and `bind(ctx, param)`, which may return a cleanup function that `app.js` runs before the next render. `ctx` is built in `app.js`. Escape all user/content text with `ctx.escape`.
- **`ui/pages/table3d.mjs`** (`#ban`, "Bàn 3D") — number-system drills on the 3D table: `ui/drill-model.mjs` (pure: aim number → shot, grading, random layouts), `ui/table-scene.mjs` (Three.js stage), `ui/table-mesh.mjs` (table, balls, cue; shared with `ui/game3d.mjs`), `ui/soft-renderer.mjs` (`createRenderer`: WebGL, or a Canvas 2D painter of the same Three.js scene when there is no GPU — new meshes added to either scene must also look right there, test with `?3d=nhe`). See `TABLE-3D.md`.
- **`ui/game3d.mjs`** — free-play Three.js scene (`#practice`, "Đánh tự do") mounted into `#table` by `mountGame3D`; `ui/coach-worker.mjs` runs `physics/coach.mjs` and `physics/system-advisor.mjs` in a Web Worker.

### Online: lesson, match, race

`#dau` (`ui/pages/duel.mjs`) and `#lop` (`ui/pages/lesson.mjs`), see `ONLINE.md`. The room server is a dumb relay plus one shared document with a revision number: `relay/room.mjs` (`Room`) is the core, hosted by `relay/worker.mjs` on Cloudflare Durable Objects and by `rooms.mjs` under `npm start`. Game rules live in the client as pure reducers (`ui/match-model.mjs`, `ui/race-model.mjs`, `ui/lesson-model.mjs`) passed to `RoomClient.update(run)`; `run` may be re-run on a newer document, so it must guard itself (turn, round) and never contain randomness. Only shots travel, each machine simulates them. Anything from the other machine must pass `isMatch`/`isRace`/`isLesson` before rendering and go through `ctx.escape`. `data/online.json` holds the public room server address (empty = none yet). Free aiming (`ui/aim-model.mjs`, `ui/aim-board.mjs`) is shared by the match and the lesson's free board; `ui/stage.mjs` is the shared 3D stage (also used by `table3d.mjs`); `physics/bot.mjs` is the computer opponent.

### App frame and CSS

`ui/shell.mjs` owns navigation: `SECTIONS` (6 groups → sub-pages) renders the dock (`#dock`) and the sub-page bar with search (`#bar`); `app.js` `drawShell` redraws both when the hash changes. A new page needs an entry in `PAGES` **and** in `SECTIONS` (or `PARENTS`) — a test enforces it. CSS is mobile-first: `style.css` (fonts, tokens, shell, shared components, pages living in `app.js`), `ui/learning.css`, `ui/game3d.css`, `ui/table3d.css`, `ui/online.css`. Desktop starts at 1021px; short landscape phones reuse the side dock. Anything sticky at the bottom must sit at `bottom: var(--dock)`. Use the colour tokens in `:root`; 2D and 3D tables share the same blue cloth. See `INTERFACE.md`.

### Physics versioning (critical invariant)

Each shot simulation runs under a `physicsVersion` (1–6). Version 6 is current (`CURRENT_SHOT` in `ui/replay-model.mjs`: version 6, powerScale 100, SI meters via `metersPerUnit`, `runToRest`). Saved replays store their version and **older replays must keep replaying under the old model** — the engine branches on version inside `computeCueStrike`/`applySurfaceFriction`/collision resolvers. Any behavior change means a new version + a new branch, never editing an existing version's behavior. Version 6 resolves collisions at the exact contact time, uses `TABLE_PROFILES_V6`, and its events carry `at` (0–100 coords) and `running` (1/0/−1 english); see `PHYSICS-V6.md`. `tests/fixtures/legacy-physics.json` pins versions 1–5. Determinism is enforced by tests that require `JSON.stringify(replay) === JSON.stringify(original)`.

### Shared contract

`ui/replay-model.mjs` is the pure, typechecked contract between UI and physics: world dimensions (2.84 × 1.42 m table), unit conversion, aim/contact geometry, `CURRENT_SHOT`, scoring rules (`caromResult`: both object balls hit + ≥3 cue-ball cushions). Extend the contract here rather than passing raw numbers between `app.js` and `game3d.mjs`.

### Tactical coach

`physics/coach.mjs` does bounded local search (no LLM/API): enumerates ~1440 shot configs, keeps only shots the engine confirms as scoring (both balls, ≥3 cushions before the second contact), ranks by heuristic stability. `physics/route.mjs` reads a simulated shot as rails/english/kiss and compares it with a number system; `physics/system-advisor.mjs` uses it to answer "which system fits this layout" (≤3 options with reasons). See `TACTICAL-COACH.md` and `LEARNING.md`.

### Bộ số (diamond systems)

`data/boso.json` is `schemaVersion: 2`, validated by `validateBosoDoc` (`ui/boso-model.mjs`). A computable system declares `scales` for start/aim/arrival in ONE orientation; `ui/boso-solver.mjs` flips the table for the other three and solves cue ball → aim. A system whose equation contains the value of english declares `spinValue` and a `spin` token; `atEp(system, ep)` (`ui/boso-model.mjs`) fills it in — `measureRoute`, `solveBallFirst`, `placeDrill` and the drill model do this themselves, but callers of `solveSystem`/`aimAt`/`predict` must pass the filled system. `arrival` is read on the LAST rail of `route` (2–4 rails). Optional per-system fields: `formulas` (equation changes by start/arrival range; `predict` may return null in the gaps), `startTable` (extra number looked up by start), `startCorner` (start read along corner → cue ball), `railOnly` (source only covers cushion-first shots), `aimStep`/`aimSlack`/`unit`. Always get numbers through `predict`/`aimFor`/`roundNumbers`/`equationTerms`, never by evaluating `formulaTemplate` directly. `simulated: false` marks a sourced system the engine cannot follow: it stays in `#learn` and `#calc` and must be filtered with `isPlayable` everywhere else; a test compares the flag with `npm run calibrate:all`. `read: "ray"` values are read at diamond centres (`DIAMOND_INSET`, 9 cm behind the cushion edge — an assumption, but 7.8–10 cm moves the aim number by ≤ 0.22; see `PHYSICS-V6.md`), `read: "edge"` at the cushion edge. Examples, free layouts and `data/quiz.json` are generated (`physics/layouts.mjs`, also used live by `#ban`) and pinned by tests (scores, rail order, english side, numbers, no kiss) — a failing example breaks the suite; regenerate instead of hand-editing. See `BOSO-SYSTEMS.md`.

### Content status

Never mark content as coach-reviewed in the repo: `contentStatus` is draft (no sources) → sourced → reviewed, and "reviewed" only comes from the user approving it in `#admin` (stored in the profile with a content fingerprint). Do not add systems, correction values, videos or quiz labels without a real source; YouTube search-page links fail the build.

### Persistence

`ui/profile-model.mjs` owns the profile shape (`PROFILE_VERSION` 2, `PROFILE_KEYS`, migration, validation, export/import); add new persisted fields there. Dual-layer: `localStorage` keys `3c-*` plus `PUT /api/profile` to `data/profile.json`; coach-created systems go to `data/systems.json` via `POST /api/systems`; boso content is read-only from `data/boso.json`. `server.mjs` serves an explicit allowlist (`publicPath`) + those two endpoints — a new top-level file or `data/*.json` must be added there; `createAppServer({storageDirectory})` lets tests isolate storage in a tmpdir. There is no DB or migration. On a static host (GitHub Pages) `api/profile` 404s, `hasServer` becomes false and everything stays in `localStorage`; coach-created systems then live in the profile's `customSystems`.

### Build

`scripts/build.mjs` is a plain recursive copy into `dist/` (plus Three.js from node_modules). `scripts/verify-build.mjs` walks every import from `dist/app.js` and `dist/ui/coach-worker.mjs` and fails if any module is missing or escapes `dist/` — new source files are picked up automatically, but bare imports fail the build. `.github/workflows/pages.yml` runs the full gate on every push to `main` and deploys `dist/` to GitHub Pages under `/3C/` — keep every URL in the app relative (a test enforces it).

## Conventions

- Tests run under `node:test` + `node:assert/strict` in `tests/`; they import modules directly (no browser). `tests/server.test.mjs` starts real HTTP servers on port 0 with a tmpdir; `tests/rooms.test.mjs` runs two room clients over real WebSockets.
- Feature work is documented in top-level `*.md` files (e.g. `SPIN-PHYSICS.md`, `DIRECT-CONTACT.md`, `TACTICAL-COACH.md` — newest last), each recording what changed, the physics basis, limits, and verification evidence (test counts, browser logs, `docs/qa/` screenshots). Update the relevant doc when changing a feature.
- The engine is a simplified coaching model, **not** calibrated to a real table; docs state limits explicitly (no squirt/swerve/massé/3D cushion deformation). Don't claim real-world accuracy in code comments or docs.
- ESLint intentionally has no style rules; Prettier covers only part of the tree; typecheck covers only `ui/replay-model.mjs` (JSDoc types). Don't widen these gates casually.
- Current suite: 297 tests. Run `npm test && npm run lint && npm run typecheck && npm run format:check && npm run build` before claiming a change is done.
