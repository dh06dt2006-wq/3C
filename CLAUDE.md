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
node --test --test-name-pattern "<name>" tests/game3d.test.mjs   # single test (inferred)
npm run lint               # eslint — correctness rules only, no style rules
npm run typecheck          # tsc — intentionally covers ONLY ui/replay-model.mjs
npm run format:check       # prettier — only ui/, 3 of 4 test files, coach.mjs, verify-build.mjs
npm run build              # copy to dist/ + verify the production module graph
```

`NODE_ENV=test` is required in test runs — without it `server.mjs` binds port 4173 at import time.

## Architecture

Three layers, one engine:

- **`physics/engine.mjs`** — the single deterministic planar physics simulation. Everything (3D scene, 2D fallback, tactical coach, replay) must route shots through `simulatePhysicsShot`; never re-implement trajectory math elsewhere.
- **`app.js`** (~2400 lines) — the whole SPA: hash-based router (`#home`, `#table`, `#library`, `#practice`, `#review`, `#analytics`, `#admin`), state, 2D canvas fallback, persistence. It runs **headless in tests**: every DOM access is guarded by `typeof document`, and tests import its functions directly (`SYSTEMS`, `validateSystem`, `scoreAttempt`, `simulateShot`, …). Keep those guards intact.
- **`ui/game3d.mjs`** — Three.js scene mounted into `#table` by `mountGame3D`; `ui/coach-worker.mjs` runs `physics/coach.mjs` analysis in a Web Worker.

### Physics versioning (critical invariant)

Each shot simulation runs under a `physicsVersion` (1–5). Version 5 is current (`CURRENT_SHOT` in `ui/replay-model.mjs`: version 5, powerScale 100, SI meters via `metersPerUnit`, `runToRest`). Saved replays store their version and **older replays must keep replaying under the old model** — the engine branches on version inside `computeCueStrike`/`applySurfaceFriction`/collision resolvers. Any behavior change means a new version + a new branch, never editing an existing version's behavior. Determinism is enforced by tests that require `JSON.stringify(replay) === JSON.stringify(original)`.

### Shared contract

`ui/replay-model.mjs` is the pure, typechecked contract between UI and physics: world dimensions (2.84 × 1.42 m table), unit conversion, aim/contact geometry, `CURRENT_SHOT`, scoring rules (`caromResult`: both object balls hit + ≥3 cue-ball cushions). Extend the contract here rather than passing raw numbers between `app.js` and `game3d.mjs`.

### Tactical coach

`physics/coach.mjs` does bounded local search (no LLM/API): enumerates ~1440 shot configs, keeps only shots the engine confirms as scoring (both balls, ≥3 cushions before the second contact), ranks by heuristic stability. Runs in a Web Worker with progress/cancel; see `TACTICAL-COACH.md`.

### Bộ số (diamond systems)

`ui/boso-model.mjs` is the pure model for rail-addressed number systems (`data/boso.json`, fetched at boot and validated by `validateBosoDoc` before merging into `SYSTEMS`): rail labels with roles (startPoint/aimPoint/arrivalPoint), formula templates solved by `evaluateFormulaTemplate` (one unknown per equation, e.g. `start − aim = arrival`), and worked examples whose `expected` scoring result is pinned by tests via `simulatePhysicsShot` determinism — a failing example breaks the test suite. User-saved positions live in the notebook (`state.notebook`, synced via profile) and gamification (streak, countdown) in `state.gamification`; see `BOSO-SYSTEMS.md`.

### Persistence

Dual-layer: `localStorage` keys `3c-*` plus `PUT /api/profile` to `data/profile.json` (notebook and gamification included); coach-created systems go to `data/systems.json` via `POST /api/systems`; boso content is read-only from `data/boso.json`. `server.mjs` is static files + those two endpoints; `createAppServer({storageDirectory})` lets tests isolate storage in a tmpdir. There is no DB or migration.

### Build

`scripts/build.mjs` is a plain recursive copy into `dist/` (plus Three.js from node_modules). `scripts/verify-build.mjs` walks every import from `dist/app.js` and `dist/ui/coach-worker.mjs` and fails if any module is missing or escapes `dist/` — new source files are picked up automatically, but bare imports fail the build.

## Conventions

- Tests run under `node:test` + `node:assert/strict` in `tests/`; they import modules directly (no browser). `tests/server.test.mjs` starts real HTTP servers on port 0 with a tmpdir.
- Feature work is documented in top-level `*.md` files (e.g. `SPIN-PHYSICS.md`, `DIRECT-CONTACT.md`, `TACTICAL-COACH.md` — newest last), each recording what changed, the physics basis, limits, and verification evidence (test counts, browser logs, `docs/qa/` screenshots). Update the relevant doc when changing a feature.
- The engine is a simplified coaching model, **not** calibrated to a real table; docs state limits explicitly (no squirt/swerve/massé/3D cushion deformation). Don't claim real-world accuracy in code comments or docs.
- ESLint intentionally has no style rules; Prettier covers only part of the tree; typecheck covers only `ui/replay-model.mjs` (JSDoc types). Don't widen these gates casually.
- Current suite: 95 tests. Run `npm test && npm run lint && npm run typecheck && npm run format:check && npm run build` before claiming a change is done.
