import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  PHYSICS_VERSIONS,
  TABLE_PROFILES,
  TABLE_PROFILES_V6,
  replayPhysicsShot,
  simulatePhysicsShot,
} from "../physics/engine.mjs";
import { CURRENT_SHOT, WORLD_PHYSICS } from "../ui/replay-model.mjs";
import { legacyCases, summarizeShot } from "./fixtures/legacy-cases.mjs";

const legacy = JSON.parse(
  await readFile(new URL("./fixtures/legacy-physics.json", import.meta.url)),
);
const close = (actual, expected, label) => {
  if (typeof expected === "number")
    return assert.ok(
      Math.abs(actual - expected) <= 2e-6,
      `${label}: ${actual} khác ${expected}`,
    );
  if (expected && typeof expected === "object") {
    assert.deepEqual(Object.keys(actual), Object.keys(expected), label);
    for (const key of Object.keys(expected))
      close(actual[key], expected[key], `${label}.${key}`);
    return;
  }
  assert.equal(actual, expected, label);
};

test("saved shots from physics versions 1-5 replay exactly as before", () => {
  let checked = 0;
  for (const version of [1, 2, 3, 4, 5])
    for (const { id, input } of legacyCases(version)) {
      const key = `v${version}-${id}`;
      close(
        summarizeShot(simulatePhysicsShot({ ...input, ...WORLD_PHYSICS })),
        legacy[key],
        key,
      );
      checked++;
    }
  assert.equal(checked, Object.keys(legacy).length);
});

const balls = {
  cue: { x: 18, y: 52 },
  one: { x: 70, y: 34 },
  two: { x: 82, y: 70 },
};
test("version 6 is current, deterministic and replayable", () => {
  assert.equal(CURRENT_SHOT.physicsVersion, 6);
  assert.deepEqual(PHYSICS_VERSIONS, [1, 2, 3, 4, 5, 6]);
  const shot = simulatePhysicsShot({
    balls,
    force: 60,
    english: 2,
    aimPoint: { x: 45, y: 0 },
    ...CURRENT_SHOT,
    ...WORLD_PHYSICS,
  });
  assert.equal(JSON.stringify(replayPhysicsShot(shot)), JSON.stringify(shot));
});

test("version 6 events carry position and spin direction, older versions do not", () => {
  const run = (physicsVersion, english) =>
    simulatePhysicsShot({
      balls,
      force: 60,
      english,
      aimPoint: { x: 45, y: 0 },
      ...CURRENT_SHOT,
      physicsVersion,
      ...WORLD_PHYSICS,
    }).events.find((event) => event.type === "cushion");
  const right = run(6, 3),
    left = run(6, -3);
  assert.ok(right.at.y < 5 && right.at.x > 40 && right.at.x < 46);
  // Bi đi lên và sang phải: ép phê phải là thuận, trái là ngược.
  assert.equal(right.running, 1);
  assert.equal(left.running, -1);
  assert.equal(run(6, 0).running, 0);
  assert.equal("at" in run(5, 3), false);
  assert.equal("running" in run(5, 3), false);
});

test("version 6 profiles are separate from the legacy table profiles", () => {
  assert.equal(TABLE_PROFILES.tournament.spinDecay, 0.9);
  assert.equal(TABLE_PROFILES.tournament.cushionRestitution, 0.88);
  for (const key of Object.keys(TABLE_PROFILES)) {
    assert.equal(TABLE_PROFILES_V6[key].name, TABLE_PROFILES[key].name);
    assert.ok(TABLE_PROFILES_V6[key].spinDecay < TABLE_PROFILES[key].spinDecay);
  }
  assert.ok(
    TABLE_PROFILES_V6.tournament.cushionRestitution >
      TABLE_PROFILES_V6.club.cushionRestitution,
  );
});

test("version 6 resolves contact at the exact touch, so thickness acts smoothly", () => {
  const layout = {
    cue: { x: 30.7, y: 36.4 },
    one: { x: 30.2, y: 47.9 },
    two: { x: 18.1, y: 93 },
  };
  const run = (physicsVersion, cutAngle) =>
    simulatePhysicsShot({
      balls: layout,
      force: 75,
      english: -2,
      targetBall: "one",
      cutAngle,
      ...CURRENT_SHOT,
      physicsVersion,
      ...WORLD_PHYSICS,
    });
  const steps = [];
  for (let cut = 24; cut <= 46; cut += 1) {
    const { events } = run(6, cut);
    const touch = events.find((event) => event.type === "collision");
    const gap = Math.hypot(
      (touch.at.x - layout.one.x) * 2,
      touch.at.y - layout.one.y,
    );
    assert.ok(
      Math.abs(gap - WORLD_PHYSICS.ballRadius * 200) < 1e-4,
      `cắt ${cut}°: tâm hai bi cách ${gap}`,
    );
    const firstRail = events.find((e) => e.type === "cushion" && e.ball === 0);
    steps.push(firstRail.at.x);
  }
  // Mỗi độ cắt dời điểm chạm băng một đoạn đều, không nhảy bậc.
  const moves = steps.slice(1).map((x, i) => steps[i] - x);
  assert.ok(moves.every((move) => move > 0));
  assert.ok(Math.max(...moves) < 2 * Math.min(...moves), moves.join(" "));
});

test("version 6 rejects unknown physics versions", () => {
  assert.throws(
    () => simulatePhysicsShot({ balls, physicsVersion: 7 }),
    RangeError,
  );
});
