# 3D Coach acceptance audit — 2026-10-27

Status: implementation and desktop verification complete. User confirmed “xác nhận mượt” after the iPhone/iPad acceptance request. This records qualitative user acceptance of smoothness; it is not an instrumented FPS measurement or a separate assertion about every touch gesture.

| Planned phase | Implementation | Authoritative verification |
| --- | --- | --- |
| 1. Table and environment | Three.js WebGL, 2.84 × 1.42 m cloth, 61.5 mm balls, wood rails, four-rail sights, shadows, floor | Geometry/model tests; expanded orbit screenshot `/private/tmp/3c-table-wood-diamonds.jpg` inspected visually |
| 2. Camera and aiming | Player/top/orbit/follow views, raycast target cut, ghost/contact marker, optional trajectories | Browser target click changed cut 50° → 6°; ghost/contact radius tests; route toggle tested |
| 3. Spin and stroke | Cue-ball spin click, vertical on-table force, delivery selection, cue pullback/strike, locked controls | Browser cue click produced English 3/vertical 2; force 5 → 12 mirrored setup; locked contact/power disabled |
| 4. Three-ball movement | Rectangular fixed-step physics, cloth friction, spin decay, ball/cushion impulses, interpolated render, sound and impact | Golden and physics tests; replay endpoints/determinism; browser execution to 100%; two scheduled sounds; pinned event flash screenshot `/private/tmp/3c-impact-review.jpg` inspected |
| 5. Practice workflow | Turn/target/session HUD; lock → execute → assess → save; result invalidation; unlock; 2D fallback | Browser save enabled only after completion; Reset disabled save; isolated API persistence/restart test; WebGL loss → functional 2D replay |
| 6. Replay and finish | Saved-history replay, slow speeds, seek, event list, visual/quality presets, context restoration, responsive layout | History replay reached 100%, Reset restored draft; 2D half-speed/seek tested; 320/390px no-overflow desktop checks; user confirmed smoothness after the device acceptance request |

## Automated checks

- `npm test`: 46/46 tests pass, including golden scenarios, regression tests and isolated HTTP persistence/restart integration.
- `npm run lint`: passes configured correctness rules across source.
- `npm run typecheck`: passes strict checking for `ui/replay-model.mjs`; other application modules are not covered by this gate.
- `npm run format:check`: passes for configured UI, 3D tests and build verifier.
- `npm run build`: passes; all eight production module dependencies resolve inside dist.

## Final source review

Reviewed scene construction, aiming/replay state, resource disposal, frame mapping/interpolation, rectangular physics and event identity, app callbacks and locked configuration, persistence integration, build copying and module verification. Corrected issues are recorded in IMPLEMENTATION-3D.md. No Git metadata or prior baseline exists in this project; review was direct source inspection, not a Git diff.

## User acceptance

User selected iPhone/iPad and subsequently replied “xác nhận mượt”. The smoothness acceptance is recorded without inferring a measured FPS, device model or independently verified touch-gesture result. Desktop viewport and interaction evidence remains listed above. No numerical hardware performance threshold was specified in the user's definition of done.

Final automated rerun after user acceptance: all 46 tests, configured lint, typecheck, formatting and production build passed.

## Limits

The engine is a simplified planar coaching model rendered in 3D. Tests prove its deterministic behavior and specified invariants, not measured accuracy against a real billiards table. Procedural visuals follow the reference's layout and materials without copying its assets. Open through HTTP; file:// is not a supported module deployment path.
