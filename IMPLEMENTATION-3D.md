# 3C interactive 3D implementation

## Verified in this iteration

- Local Three.js dependency, WebGL scene, blue cloth, solid rails, four-rail diamonds.
- Three sphere meshes with dots, lighting and shadows; cue and ghost ball.
- Player, top, orbit and follow cameras.
- Raycast target selection feeds cutAngle into the actual simulation.
- Three-ball replay with interpolated positions, pause, seek and playback speeds.
- Build includes physics, UI and the required Three.js modules.
- Unit coverage for world mapping, interpolation and contact-dependent deterministic replay.

## Implementation and verification status

- Rectangular collision geometry, friction radius and cushion spin transfer are implemented and covered by bounds/replay/radius tests.
- Lock → execute → 3D completion → save was verified in an isolated browser session on port 4175. API returned one saved shot with physicsReplay, physicsSummary and tableAspect=2. Restart persistence is covered by an isolated integration test.
- 2D arrangement observer is implemented; dragging synchronization was verified through matching DOM/scene arrangement telemetry (see evidence below).
- Cue strike animation, raycast spin selection and contact presets are implemented. Target-ball click changed contact from 50° to 6° in top view. Camera-relative spin direction was corrected; cue-ball click still needs runtime verification.
- Event navigation was verified in-browser at 5.79s (seek 72.4%). Environment presets and optional synthesized sound are implemented; sound/flash still need runtime verification.
- Pinch gesture, WebGL restoration and graphics quality selection are implemented. Context loss/restoration and 2D execution fallback were verified through UI. Physical touch gesture remains unverified.
- Mobile viewport and module graph checks pass; physical mobile FPS benchmark remains unverified.
- ESLint runs across source; TypeScript checks the replay model; Prettier checks UI modules and the 3D tests.
- Repository currently has no Git baseline; final diff audit still needs a baseline or direct file review.

Use localhost (npm start) to run ES modules; opening index.html through file:// is not a reliable deployment path.

Latest verified checks: 46/46 full tests, ESLint, TypeScript for ui/replay-model.mjs, Prettier and build with 8-module graph verification. No Git repository exists at the project root.

## Browser responsive evidence

- 390px viewport: document width 390px, canvas width 314px, no horizontal overflow.
- 320px viewport: document width 320px, canvas width 244px, no horizontal overflow.
- Replay reached 100% on the responsive layout; browser error/warning log was empty.
- Scene FPS counter reported approximately 120 on the development desktop. This is not a physical mobile-device benchmark.
- Viewport override was reset after verification.
- WebGL context-loss diagnostic: shoot disabled and 2D fallback message appeared; restoring context re-enabled shoot and showed ready status (verified through UI on port 4175).
- Expanded view initially remained constrained by card backdrop-filter. Fixed the containing block; verified 1256px scene width at 1280px viewport (12px margins).
- After locking and losing WebGL, the shared execute button starts the 2D fallback rather than the unavailable renderer (verified through UI).
- Contact selection 50° → lock → unlock preserved 50°, re-enabled shot controls, and confirmed the contact slider was removed.
- HUD showed the current target, practice turn 1 and 30-second timer after starting a session. Force meter displayed 5/20.

## Explicit remaining acceptance evidence

User has now confirmed smoothness (“xác nhận mượt”) following the device acceptance request. Contact-flash visual review and the requirement-by-requirement audit are recorded below and in ACCEPTANCE-3D.md. No instrumented mobile FPS result or independent physical pinch measurement is claimed.

Final automated rerun after user acceptance passed: 46 tests, configured lint/typecheck/format and build. See ACCEPTANCE-3D.md for validation scope and limitations.

## Replay regression audit — 2026-10-27

- Event review now pins a visible impact highlight at the selected event. Cue/ghost/spin aiming aids hide during replay review and restore on Reset. Top-view event seek at 5.79s verified the collision highlight without the cue obscuring the balls; screenshot /private/tmp/3c-impact-review.jpg inspected, browser log empty.
- Consolidated requirement-by-requirement acceptance audit: ACCEPTANCE-3D.md. Physical iPhone/iPad results are still pending.

- Input audit: simulation timing now rejects zero/negative/non-finite timestep, invalid frame stride and unbounded step/time budgets before entering the loop. Non-finite shot parameters and ball positions also fail immediately. Regression tests cover malformed saved replay data; full suite now 46 tests.
- Direct source audit performed for engine, golden scenarios, replay model, scene lifecycle, app integration, build graph and persistence integration. Golden cases establish deterministic qualitative scenarios, not measured real-table calibration. Typecheck intentionally covers only the replay model; this does not establish full-project static typing.

- 2D fallback now interpolates using elapsed simulation time instead of stepping one sampled frame every 70ms. Replay controls appear when playback starts; 0.5×/1× change actual elapsed playback, seeking updates the playback clock, and detached playback timers stop.
- Browser evidence with deliberately lost WebGL: execute → 100% → Save enabled, one collision/zero cushions, no errors/warnings. After reload: controls appeared on execute; 0.5× changed status to actual half-speed playback; seek to 90% progressed to 91%.

- Saved-history replay is now accessible through Xem lại 3D on each replay-capable history entry. Restoring clones the saved physics configuration, reconstructs frames/events and supports existing speed, seek and event controls. Historical playback does not report a new practice result; Reset returns to the draft arrangement. Locked practice configurations require unlocking before opening history.
- Browser proof: Xem lại 3D → Tiếp tục → replay reached 1000/1000, history remained one entry → Reset returned timeline to zero and re-enabled contact/power; error/warning log empty.
- New regression test compares restored frames/events with the original simulation and verifies storage remains unchanged even if restored data is modified. Latest suite: 45/45 tests plus lint, configured typecheck/format and build pass.

- Table visual review: widened four wooden rail tops, raised diamond sights above the wood, and added procedural floor planks. The playing surface, cushion inner edges and physics dimensions remain unchanged. Expanded orbit camera screenshot verified blue cloth, three balls, cue, wooden rails and diamond sights: /private/tmp/3c-table-wood-diamonds.jpg; browser error/warning log empty.

- Lifecycle review: rebuilding a preview invalidates the previous simulation result and disables saving until execution completes again. Browser verification: locked shot completed → save enabled; Reset → save disabled and explicit re-execution message.
- Preview resets the seek slider to zero, disables resume and rebuilds event buttons from the new simulation. Browser verification: seek to 500/1000 → Reset → initial timeline and disabled resume; no error/warning logs.
- Locked shots and active simulation now reject dragging the 2D arrangement. Contact presets also disable while locked/running.

- Visual follow-up: predicted trajectories are now off by default with an explicit checkbox to show/hide them. The on-table force control is vertical and interactive, mirrors the setup force input, and disables during a shot or when locked.
- Browser verification on isolated port 4175: changed on-table force 5 → 12 and setup output became 12/20; route checkbox toggled on/off; sound enabled; replay reached 1000/1000. Diagnostic soundEvents=2 matched the two event buttons (collision 2.73s, cushion 4.49s); browser error/warning log was empty. This confirms audio scheduling, not measured speaker output.
- Saved expanded replay screenshot: /private/tmp/3c-3d-replay-proof.jpg. Physical touch/performance and remaining source/visual acceptance work are still open.

- Follow-up source review found inconsistent table selection: 3D ignored the saved physics preset while 2D read mutable global state. Both now receive an explicit preset, captured when the shot is locked and persisted with replay data. Regression coverage compares both modes for tournament, club and training and verifies their results differ.
- The legacy 2D target click previously changed only the obsolete aim value. It now computes a direction-aware cut angle, updates the actual shot draft and refreshes the scene; locked shots reject this edit. Tests cover thick/center, opposite sides and thin-cut bounds.
- Latest check after these follow-ups: 44/44 tests, lint, configured typecheck/format and build pass.

- Fixed impact feedback selecting the cue ball for object-ball cushion contacts. The event's ball index now determines the flash location; unit coverage includes both object balls and cue collisions.
- Fixed 2D replay sampling dropping the final physics frame. A regression test compares the final displayed frame with the unsampled simulation endpoint.
- After these fixes: 42/42 tests pass; lint, replay-model typecheck, configured format check and production build pass. The built module graph contains 8 modules.
- Physical-device touch/performance verification, saved visual baseline and the remaining direct source audit are still open; these results do not establish full completion.

Cue-ball spin click was subsequently verified in expanded top view: click produced english=3 and vertical=2, and the corresponding 2D controls/marker updated. Fixed the discovered force-label regression (/10 → /20) and aligned the 2D vertical marker direction with 3D.

2D drag synchronization was verified via diagnostic DOM telemetry: cue moved from (18,52) to (25.895787,57.456278), and the Three.js scene arrangement matched the updated 2D ball style. The recomputed collision marker moved from 5.79s to 4.85s.
