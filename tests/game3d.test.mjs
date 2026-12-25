import test from "node:test";
import { simulateShot } from "../app.js";
import {
  CURRENT_SHOT,
  nextShotBalls,
  horizontalAimAngle,
  surfaceContactAngle,
  ballControlSpin,
  ballControlCut,
  cameraDamping,
  cameraPitch,
  MAX_CUT_ANGLE,
  contactDescription,
  cushionAimPoint,
  aimGeometry,
} from "../ui/replay-model.mjs";
import { ballSurfacePixels } from "../ui/ball-surface.mjs";
test("physical rolling deceleration has the same SI stopping distance across coordinate scales", () => {
  for (const metersPerUnit of [1, 1.42, 2]) {
    let velocity = { x: 1 / metersPerUnit, y: 0 },
      rolling = { ...velocity },
      distance = 0,
      time = 0;
    const dt = 1 / 240;
    while (velocity.x > 0 && time < 10) {
      const before = velocity.x;
      const next = applySurfaceFriction({
        velocity,
        rolling,
        dt,
        physicsVersion: 2,
        metersPerUnit,
        spin: 5,
      });
      velocity = next.velocity;
      rolling = next.rolling;
      distance += ((before + velocity.x) / 2) * dt * metersPerUnit;
      time += dt;
    }
    assert.ok(Math.abs(time - 8) < 0.01);
    assert.ok(Math.abs(distance - 4) < 0.002);
  }
});
test("sliding center-ball strike transitions to natural roll without mixing in side spin", () => {
  const metersPerUnit = 1.42,
    dt = 2 / (7 * 0.18 * 9.81);
  const input = {
    velocity: { x: 1 / metersPerUnit, y: 0 },
    rolling: { x: 0, y: 0 },
    dt,
    physicsVersion: 2,
    metersPerUnit,
  };
  const result = applySurfaceFriction(input);
  assert.ok(Math.abs(result.velocity.x * metersPerUnit - 5 / 7) < 1e-10);
  assert.ok(Math.abs(result.rolling.x - result.velocity.x) < 1e-10);
  assert.deepEqual(
    applySurfaceFriction({ ...input, spin: 5 }).velocity,
    result.velocity,
  );
});
test("force 41 no longer produces the legacy multi-rail marathon in the reference layout", () => {
  const input = {
    balls: {
      cue: { x: 18, y: 52 },
      one: { x: 70, y: 34 },
      two: { x: 82, y: 70 },
    },
    cutAngle: 30,
    force: 41,
    ...CURRENT_SHOT,
    physicsVersion: 2,
    ...WORLD_PHYSICS,
  };
  const shot = simulatePhysicsShot(input);
  const cueDistance = (result) =>
    result.frames
      .slice(1)
      .reduce(
        (sum, frame, index) =>
          sum +
          Math.hypot(
            ((frame.x - result.frames[index].x) / 100) * 2.84,
            ((frame.y - result.frames[index].y) / 100) * 1.42,
          ),
        0,
      );
  assert.ok(cueDistance(shot) > 1.5 && cueDistance(shot) < 2.2);
  assert.ok(shot.durationMs < 7000);
  assert.ok(
    shot.events.filter((event) => event.type === "cushion").length <= 2,
  );
  const hard = simulatePhysicsShot({ ...input, force: 100 });
  assert.ok(cueDistance(hard) > cueDistance(shot) * 2);
  const legacy = simulatePhysicsShot({ ...input, physicsVersion: 1 });
  assert.ok(legacy.durationMs > 30000);
  assert.ok(
    legacy.events.filter((event) => event.type === "cushion").length >= 6,
  );
  const oldConfig = { ...legacy.replay };
  delete oldConfig.physicsVersion;
  delete oldConfig.metersPerUnit;
  assert.deepEqual(
    replayPhysicsShot({ replay: oldConfig }).final,
    legacy.final,
  );
  assert.equal(shot.replay.physicsVersion, 2);
});
test("calibrated force curve stays monotonic and zero force has zero velocity", () => {
  let previous = 0;
  for (let force = 1; force <= 100; force++) {
    const speed =
      computeCueStrike({ force, ...CURRENT_SHOT }).velocity.x * 1.42;
    assert.ok(speed > previous);
    previous = speed;
  }
  assert.equal(computeCueStrike({ force: 0, ...CURRENT_SHOT }).velocity.x, 0);
  const medium =
    computeCueStrike({ force: 41, ...CURRENT_SHOT }).velocity.x * 1.42;
  assert.ok(medium > 1.6 && medium < 1.8);
  assert.ok(previous > 4.2 && previous < 4.3);
});
test("horizontal aiming uses displacement from the selected target and preserves its anchor", () => {
  assert.equal(horizontalAimAngle(0, 100, 600), 20);
  assert.equal(horizontalAimAngle(0, -100, 600), -20);
  assert.equal(horizontalAimAngle(15, 0, 600), 15);
  assert.equal(horizontalAimAngle(15, 50, 600), 25);
  assert.equal(horizontalAimAngle(0, 10000, 320), MAX_CUT_ANGLE);
  assert.equal(horizontalAimAngle(0, -10000, 320), -MAX_CUT_ANGLE);
});
test("ball pigment has four spherical spots and a seamless opaque base", () => {
  const pixels = ballSurfacePixels(0xfff8e7);
  const pixel = (x, y) =>
    Array.from(pixels.slice((y * 512 + x) * 4, (y * 512 + x) * 4 + 4));
  const red = [181, 32, 42, 255];
  assert.deepEqual(pixel(0, 128), red);
  assert.deepEqual(pixel(511, 128), red);
  assert.deepEqual(pixel(256, 128), red);
  assert.deepEqual(pixel(128, 128), red);
  assert.deepEqual(pixel(256, 255), red);
  assert.deepEqual(pixel(384, 128), [255, 248, 231, 255]);
  assert.deepEqual(pixel(256, 0), [255, 248, 231, 255]);
  assert.deepEqual(pixel(64, 128), [255, 248, 231, 255]);
});
test("2D fallback and 3D use the same force-100 target and resting endpoint", () => {
  const input = {
    balls: {
      cue: { x: 18, y: 52 },
      one: { x: 70, y: 34 },
      two: { x: 82, y: 70 },
    },
    force: 100,
    targetBall: "two",
    cutAngle: 30,
    ...CURRENT_SHOT,
  };
  const fallback = simulateShot(input),
    scene = simulatePhysicsShot({ ...input, ...WORLD_PHYSICS });
  assert.equal(fallback.settled, true);
  assert.deepEqual(fallback.final, scene.final);
  assert.deepEqual(fallback.replay, scene.replay);
});
test("power 100 reaches the selected colored ball and runs to rest without truncation", () => {
  const balls = {
    cue: { x: 20, y: 50 },
    one: { x: 50, y: 30 },
    two: { x: 50, y: 70 },
  };
  for (const targetBall of ["one", "two"]) {
    const shot = simulatePhysicsShot({
      balls,
      force: 100,
      targetBall,
      ...CURRENT_SHOT,
      ...WORLD_PHYSICS,
    });
    assert.deepEqual(
      shot.events.find((event) => event.type === "collision").balls,
      [0, targetBall === "one" ? 1 : 2],
    );
    assert.equal(shot.settled, true);
    assert.ok(shot.durationMs > 0);
    const legacy = simulatePhysicsShot({ ...shot.replay, physicsVersion: 1 });
    assert.ok(legacy.durationMs > 8000);
    assert.equal(legacy.settled, true);
    assert.ok(shot.finalSpeeds.every((speed) => speed < shot.replay.stopSpeed));
    for (const frame of shot.frames)
      for (const [x, y] of [
        [frame.x, frame.y],
        [frame.oneX, frame.oneY],
        [frame.twoX, frame.twoY],
      ]) {
        assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100);
      }
    assert.deepEqual(replayPhysicsShot(shot).final, shot.final);
    const next = nextShotBalls(shot);
    assert.deepEqual(next, shot.final);
    next.cue.x = 99;
    assert.notDeepEqual(next, shot.final);
  }
});
test("safety budget does not report a moving shot as settled", () => {
  const shot = simulatePhysicsShot({
    balls: { cue: { x: 20, y: 50 }, one: { x: 60, y: 50 } },
    force: 100,
    ...CURRENT_SHOT,
    ...WORLD_PHYSICS,
    maxSeconds: 0.1,
  });
  assert.equal(shot.termination, "budget");
  assert.equal(shot.settled, false);
  assert.throws(() => nextShotBalls(shot), /chưa dừng/);
});
test("maximum force and spin settle safely across both targets, cut sides and table presets", () => {
  for (const tableProfile of ["tournament", "club", "training"])
    for (const targetBall of ["one", "two"])
      for (const cutAngle of [-60, 0, 60]) {
        const shot = simulatePhysicsShot({
          balls: {
            cue: { x: 18, y: 52 },
            one: { x: 70, y: 34 },
            two: { x: 82, y: 70 },
          },
          force: 100,
          english: 5,
          vertical: -5,
          delivery: "Xuyên cơ",
          tableProfile,
          targetBall,
          cutAngle,
          ...CURRENT_SHOT,
          ...WORLD_PHYSICS,
        });
        assert.equal(shot.settled, true);
        assert.ok(shot.finalSpeeds.every((speed) => speed < 0.004));
        assert.ok(
          shot.events.some(
            (event) =>
              event.type === "collision" &&
              event.balls.includes(0) &&
              event.balls.includes(targetBall === "one" ? 1 : 2),
          ),
        );
      }
});
test("high-speed collision substeps prevent tunnelling at coarse display timestep", () => {
  const shot = simulatePhysicsShot({
    balls: {
      cue: { x: 20, y: 50 },
      one: { x: 35, y: 50 },
      two: { x: 65, y: 50 },
    },
    force: 100,
    ...CURRENT_SHOT,
    ...WORLD_PHYSICS,
    timestep: 1 / 30,
  });
  assert.ok(
    shot.events.some(
      (event) => event.type === "collision" && event.balls.includes(1),
    ),
  );
  assert.ok(
    shot.events.some(
      (event) => event.type === "collision" && event.balls.includes(2),
    ),
  );
  assert.equal(shot.settled, true);
});
import { restoreSavedReplay } from "../ui/game3d.mjs";
test("saved replay restores original events and positions without mutating storage", () => {
  const original = simulatePhysicsShot({
    balls: {
      cue: { x: 20, y: 50 },
      one: { x: 45, y: 50 },
      two: { x: 75, y: 60 },
    },
    force: 12,
    cutAngle: -25,
    english: 3,
    tableProfile: "club",
    ...WORLD_PHYSICS,
  });
  const saved = JSON.parse(JSON.stringify(original.replay));
  const before = structuredClone(saved);
  const restored = restoreSavedReplay(saved);
  assert.deepEqual(restored.events, original.events);
  assert.deepEqual(restored.frames, original.frames);
  assert.deepEqual(saved, before);
  restored.replay.balls.cue.x = 99;
  assert.deepEqual(saved, before);
  assert.throws(() => restoreSavedReplay({}), /thiếu vị trí bi/);
});
test("corrupted replay timing fails before entering the simulation loop", () => {
  const input = { balls: { cue: { x: 20, y: 50 }, one: { x: 50, y: 50 } } };
  for (const invalid of [
    { timestep: 0 },
    { timestep: -1 },
    { timestep: Infinity },
    { maxSeconds: Infinity },
    { maxSeconds: 121 },
    { maxSteps: 120001 },
    { maxSteps: -1 },
    { frameStride: 0 },
    { stopSpeed: NaN },
  ])
    assert.throws(() => restoreSavedReplay({ ...input, ...invalid }), /timing/);
  assert.throws(
    () => restoreSavedReplay({ ...input, force: NaN }),
    /parameters/,
  );
  assert.throws(
    () =>
      restoreSavedReplay({
        balls: { cue: { x: NaN, y: 50 }, one: { x: 50, y: 50 } },
      }),
    /positions/,
  );
});
test("2D and 3D honor each explicitly selected physics table preset", () => {
  const balls = {
    cue: { x: 20, y: 50 },
    one: { x: 45, y: 50 },
    two: { x: 75, y: 60 },
  };
  const results = [];
  for (const tableProfile of ["tournament", "club", "training"]) {
    const input = { balls, force: 12, english: 3, cutAngle: 20, tableProfile };
    const fallback = simulateShot(input);
    const scene = simulatePhysicsShot({ ...input, ...WORLD_PHYSICS });
    assert.deepEqual(fallback.final, scene.final);
    assert.equal(fallback.replay.tableProfile, tableProfile);
    results.push(scene.final);
  }
  assert.notDeepEqual(results[0], results[1]);
  assert.notDeepEqual(results[1], results[2]);
});
test("2D fallback uses the same geometry and selected cut as 3D physics", () => {
  const input = {
    balls: {
      cue: { x: 20, y: 50 },
      one: { x: 45, y: 50 },
      two: { x: 75, y: 60 },
    },
    force: 10,
    cutAngle: 35,
  };
  assert.deepEqual(
    simulateShot(input).final,
    simulatePhysicsShot({ ...input, ...WORLD_PHYSICS }).final,
  );
});
import {
  caromResult,
  impactBallIndex,
  contactAngleFromOffset,
} from "../ui/replay-model.mjs";
test("contact click follows shot direction and clamps thin cuts", () => {
  const cue = { x: 20, y: 50 },
    target = { x: 50, y: 50 };
  assert.equal(contactAngleFromOffset(cue, target, 0, 0), 0);
  assert.ok(Math.abs(contactAngleFromOffset(cue, target, 0, 0.5) - 30) < 1e-10);
  assert.ok(
    Math.abs(contactAngleFromOffset(cue, target, 0, -0.5) + 30) < 1e-10,
  );
  assert.equal(contactAngleFromOffset(cue, target, 0, 2), MAX_CUT_ANGLE);
  assert.ok(
    Math.abs(contactAngleFromOffset({ x: 50, y: 20 }, target, 0.5, 0) + 30) <
      1e-10,
  );
});
test("impact feedback identifies object-ball cushions and cue collisions", () => {
  assert.equal(impactBallIndex({ ball: 2 }), 2);
  assert.equal(impactBallIndex({ ball: 1 }), 1);
  assert.equal(impactBallIndex({ balls: [0, 2] }), 0);
});
test("2D replay preserves the final physics frame after sampling", () => {
  const input = {
    balls: {
      cue: { x: 20, y: 50 },
      one: { x: 45, y: 50 },
      two: { x: 75, y: 60 },
    },
    force: 10,
    cutAngle: 35,
  };
  const physics = simulatePhysicsShot({ ...input, ...WORLD_PHYSICS });
  assert.deepEqual(simulateShot(input).frames.at(-1), physics.frames.at(-1));
});
test("3C score requires cue-ball cushions before contact with second target", () => {
  const first = { type: "collision", time: 1, balls: [0, 1] };
  const rails = [2, 3, 4].map((time) => ({ type: "cushion", time, ball: 0 }));
  const last = { type: "collision", time: 5, balls: [0, 2] };
  assert.equal(caromResult([first, ...rails, last]).scored, true);
  assert.equal(
    caromResult([first, ...rails.map((event) => ({ ...event, ball: 1 })), last])
      .scored,
    false,
  );
  assert.equal(
    caromResult([first, { ...last, time: 1.5 }, ...rails]).scored,
    false,
  );
  assert.equal(
    caromResult([first, ...rails, { ...last, balls: [1, 2] }]).scored,
    false,
  );
});
import assert from "node:assert/strict";
import {
  toWorld,
  TABLE_WORLD,
  WORLD_PHYSICS,
  interpolateShot,
  replayEvents,
  SCENE_PRESETS,
  spinFromContact,
} from "../ui/game3d.mjs";
import {
  simulatePhysicsShot,
  replayPhysicsShot,
  applySurfaceFriction,
  resolveCushionCollision,
  computeCueStrike,
} from "../physics/engine.mjs";
test("power scale 100 is monotonic and old replay power keeps its original meaning", () => {
  let previous = 0;
  for (let force = 1; force <= 100; force++) {
    const strike = computeCueStrike({ force, powerScale: 100 });
    assert.ok(strike.velocity.x > previous);
    previous = strike.velocity.x;
  }
  assert.equal(
    computeCueStrike({ force: 5 }).velocity.x,
    (0.08 + 5 * 0.028) * 0.92,
  );
  assert.ok(previous > computeCueStrike({ force: 20 }).velocity.x);
});
test("consecutive shots start at all three preceding resting positions", () => {
  let balls = {
    cue: { x: 18, y: 52 },
    one: { x: 70, y: 34 },
    two: { x: 82, y: 70 },
  };
  for (const [index, force] of [30, 70, 100].entries()) {
    const shot = simulatePhysicsShot({
      balls,
      force,
      targetBall: index % 2 ? "two" : "one",
      ...CURRENT_SHOT,
      ...WORLD_PHYSICS,
    });
    assert.equal(shot.settled, true);
    const initial = shot.frames[0];
    assert.equal(initial.x, balls.cue.x);
    assert.equal(initial.oneX, balls.one.x);
    assert.equal(initial.twoY, balls.two.y);
    balls = nextShotBalls(shot);
  }
});
test("replay starts at exact arrangement and ends at final physics position", () => {
  const balls = {
    cue: { x: 20, y: 50 },
    one: { x: 45, y: 50 },
    two: { x: 75, y: 60 },
  };
  const result = simulatePhysicsShot({
    balls,
    force: 12,
    maxSteps: 19,
    frameStride: 4,
    ...WORLD_PHYSICS,
  });
  const first = result.frames[0],
    last = result.frames.at(-1);
  assert.equal(first.time, 0);
  assert.equal(first.x, balls.cue.x);
  assert.equal(first.twoY, balls.two.y);
  assert.equal(last.x, result.final.cue.x);
  assert.equal(last.oneY, result.final.one.y);
  assert.equal(last.twoX, result.final.two.x);
  for (let i = 1; i < result.frames.length; i++)
    assert.ok(result.frames[i].time > result.frames[i - 1].time);
});
test("ghost ball touches target at two radii across cut angles", () => {
  const target = { x: 60, y: 50 },
    world = toWorld(target);
  for (const angle of [-50, 0, 50]) {
    const aim = aimGeometry({ x: 20, y: 50 }, target, angle);
    assert.ok(
      Math.abs(
        Math.hypot(aim.ghost.x - world.x, aim.ghost.z - world.z) -
          TABLE_WORLD.radius * 2,
      ) < 1e-12,
    );
    assert.ok(
      Math.abs(
        Math.hypot(aim.contact.x - world.x, aim.contact.z - world.z) -
          TABLE_WORLD.radius,
      ) < 1e-12,
    );
  }
});
test("cloth slip and cushion spin transfer respect configured ball radius", () => {
  const small = applySurfaceFriction({
    velocity: { x: 0.1, y: 0 },
    spin: 2,
    ballRadius: 0.02,
  });
  const large = applySurfaceFriction({
    velocity: { x: 0.1, y: 0 },
    spin: 2,
    ballRadius: 0.04,
  });
  assert.ok(small.slip > large.slip);
  const ball = () => ({ v: { x: -0.2, y: 0.1 }, spin: 0 });
  const a = resolveCushionCollision(ball(), {
    axis: "x",
    side: "min",
    ballRadius: 0.02,
  });
  const b = resolveCushionCollision(ball(), {
    axis: "x",
    side: "min",
    ballRadius: 0.04,
  });
  assert.ok(Math.abs(a.spinTransfer - b.spinTransfer * 2) < 1e-12);
});
test("cue contact maps top/bottom and left/right to bounded spin", () => {
  assert.deepEqual(spinFromContact(-1, 1), { english: -5, vertical: 5 });
  assert.deepEqual(spinFromContact(2, -2), { english: 5, vertical: -5 });
  assert.deepEqual(spinFromContact(0, 0), { english: 0, vertical: 0 });
});
test("scene presets do not change replay physics", () => {
  const input = {
    balls: {
      cue: { x: 20, y: 50 },
      one: { x: 45, y: 50 },
      two: { x: 75, y: 50 },
    },
    force: 10,
    ...WORLD_PHYSICS,
  };
  const expected = simulatePhysicsShot(input).final;
  for (const preset of Object.values(SCENE_PRESETS)) {
    assert.ok(preset.light > 0);
    assert.deepEqual(simulatePhysicsShot(input).final, expected);
  }
});
test("rectangular simulation stays inside physical rails and replays its geometry", () => {
  const result = simulatePhysicsShot({
    balls: {
      cue: { x: 20, y: 50 },
      one: { x: 45, y: 50 },
      two: { x: 75, y: 50 },
    },
    force: 20,
    ...WORLD_PHYSICS,
  });
  assert.ok(result.events.some((event) => event.type === "collision"));
  for (const point of Object.values(result.final)) {
    const p = toWorld(point);
    assert.ok(
      Math.abs(p.x) <= TABLE_WORLD.length / 2 - TABLE_WORLD.radius + 1e-9,
    );
    assert.ok(
      Math.abs(p.z) <= TABLE_WORLD.width / 2 - TABLE_WORLD.radius + 1e-9,
    );
  }
  assert.deepEqual(replayPhysicsShot(result).final, result.final);
  assert.throws(
    () => simulatePhysicsShot({ balls: {}, tableAspect: 0 }),
    RangeError,
  );
});
test("event navigation preserves event time and identifies participating balls", () => {
  assert.deepEqual(
    replayEvents({
      events: [
        { type: "collision", time: 0.6, balls: [0, 2] },
        { type: "cushion", time: 1.4, axis: "x" },
      ],
    }),
    [
      { time: 0.6, label: "Bi chủ → Bi đỏ" },
      { time: 1.4, label: "Chạm băng ngắn" },
    ],
  );
  assert.deepEqual(replayEvents(null), []);
});
test("world mapping preserves a 2:1 playing surface and ball height", () => {
  assert.equal(TABLE_WORLD.length / TABLE_WORLD.width, 2);
  assert.deepEqual(toWorld({ x: 50, y: 50 }), {
    x: 0,
    y: TABLE_WORLD.radius,
    z: 0,
  });
  assert.equal(toWorld({ x: 100, y: 100 }).x, TABLE_WORLD.length / 2);
});
test("replay interpolates both endpoints without changing physics frames", () => {
  const frames = [
    { time: 0, x: 0, y: 0, oneX: 10, oneY: 10, twoX: 20, twoY: 20 },
    { time: 1, x: 10, y: 10, oneX: 20, oneY: 20, twoX: 30, twoY: 30 },
  ];
  assert.equal(interpolateShot(frames, 0.5).x, 5);
  assert.equal(interpolateShot(frames, 0.5).twoX, 25);
  assert.equal(frames[0].x, 0);
  assert.deepEqual(interpolateShot(frames, 2), frames[1]);
});
test("selected contact changes actual simulation and survives deterministic replay", () => {
  const input = {
    balls: {
      cue: { x: 20, y: 50 },
      one: { x: 50, y: 50 },
      two: { x: 80, y: 60 },
    },
    force: 10,
  };
  const straight = simulatePhysicsShot(input),
    cut = simulatePhysicsShot({ ...input, cutAngle: 35 });
  assert.notDeepEqual(straight.final, cut.final);
  assert.ok(cut.events.some((event) => event.type === "collision"));
  assert.deepEqual(replayPhysicsShot(cut).final, cut.final);
});

test("direct surface selection matches the contact geometry in every table direction", () => {
  for (const target of [
    { x: 75, y: 50 },
    { x: 50, y: 80 },
    { x: 20, y: 30 },
  ]) {
    const cue = { x: 50, y: 50 };
    for (const angle of [-60, -30, 0, 30, 60]) {
      const point = aimGeometry(cue, target, angle).contact;
      const hit = {
        x: (point.x / TABLE_WORLD.length + 0.5) * 100,
        y: (point.z / TABLE_WORLD.width + 0.5) * 100,
      };
      assert.ok(Math.abs(surfaceContactAngle(cue, target, hit) - angle) < 1e-8);
    }
  }
});
test("first cushion selection rejects cloth center and projects all four rails", () => {
  assert.equal(cushionAimPoint({ x: 50, y: 50 }), null);
  assert.equal(cushionAimPoint({ x: 150, y: 50 }), null);
  for (const hit of [
    { x: 0, y: 40 },
    { x: 100, y: 40 },
    { x: 40, y: 0 },
    { x: 40, y: 100 },
  ]) {
    const point = cushionAimPoint(hit);
    assert.ok(
      point && point.x > 0 && point.x < 100 && point.y > 0 && point.y < 100,
    );
  }
});
test("cushion-first shot hits the selected rail before any ball and survives replay", () => {
  const balls = {
    cue: { x: 25, y: 50 },
    one: { x: 75, y: 70 },
    two: { x: 85, y: 80 },
  };
  for (const hit of [
    { x: 0, y: 40 },
    { x: 100, y: 40 },
    { x: 40, y: 0 },
    { x: 40, y: 100 },
  ]) {
    const aimPoint = cushionAimPoint(hit);
    const shot = simulatePhysicsShot({
      balls,
      aimPoint,
      force: 100,
      ...CURRENT_SHOT,
      ...WORLD_PHYSICS,
    });
    assert.equal(shot.events[0].type, "cushion");
    assert.equal(shot.events[0].ball, 0);
    const event = shot.events[0];
    assert.equal(event.axis, hit.x === 0 || hit.x === 100 ? "x" : "y");
    assert.equal(event.side, hit.x === 0 || hit.y === 0 ? "min" : "max");
    assert.deepEqual(replayPhysicsShot(shot).final, shot.final);
    const next = simulatePhysicsShot({
      balls: nextShotBalls(shot),
      force: 25,
      ...CURRENT_SHOT,
      ...WORLD_PHYSICS,
    });
    assert.equal(next.frames[0].x, shot.final.cue.x);
    assert.equal(next.frames[0].oneY, shot.final.one.y);
  }
  assert.throws(
    () => simulatePhysicsShot({ balls, aimPoint: { x: NaN, y: 0 } }),
    RangeError,
  );
});

test("ball controls map center, follow, retro and cut independently", () => {
  assert.deepEqual(ballControlSpin(0, 0), { english: 0, vertical: 0 });
  assert.deepEqual(ballControlSpin(0, -1), { english: 0, vertical: 5 });
  assert.deepEqual(ballControlSpin(0, 1), { english: 0, vertical: -5 });
  assert.deepEqual(ballControlSpin(1, 0), { english: 5, vertical: 0 });
  assert.equal(ballControlCut(0), 0);
  assert.ok(ballControlCut(-0.5) > 29.9);
  assert.ok(ballControlCut(0.5) < -29.9);
  const old =
    computeCueStrike({ force: 50, ...CURRENT_SHOT, physicsVersion: 2 }).velocity
      .x * 1.42;
  const current =
    computeCueStrike({ force: 50, ...CURRENT_SHOT }).velocity.x * 1.42;
  assert.ok(current > old && current > 2 && current < 2.1);
  const medium = simulatePhysicsShot({
    balls: {
      cue: { x: 18, y: 52 },
      one: { x: 70, y: 34 },
      two: { x: 82, y: 70 },
    },
    cutAngle: 30,
    force: 41,
    ...CURRENT_SHOT,
    ...WORLD_PHYSICS,
  });
  assert.ok(medium.settled && medium.durationMs < 10000);
  assert.ok(
    medium.events.filter((e) => e.type === "cushion" && e.ball === 0).length <=
      3,
  );
  assert.deepEqual(replayPhysicsShot(medium).final, medium.final);
});

test("side spin changes rail rebound in opposite directions with passive contact energy", () => {
  const rebound = (spin) => {
    const ball = { v: { x: 1, y: 0 }, spin, rolling: { x: 1, y: 0 } };
    const before =
      0.5 * (ball.v.x ** 2 + ball.v.y ** 2) + 0.2 * (0.03 * spin) ** 2;
    resolveCushionCollision(ball, {
      axis: "x",
      side: "max",
      ballRadius: 0.03,
      physicsVersion: 4,
      metersPerUnit: 1,
    });
    const after =
      0.5 * (ball.v.x ** 2 + ball.v.y ** 2) + 0.2 * (0.03 * ball.spin) ** 2;
    assert.ok(after <= before + 1e-10);
    return ball;
  };
  const left = rebound(-30),
    center = rebound(0),
    right = rebound(30);
  assert.equal(center.v.y, 0);
  assert.ok(left.v.y > 0);
  assert.ok(right.v.y < 0);
  assert.ok(Math.abs(left.v.y + right.v.y) < 1e-10);
});
test("side spin alone does not curve a level rolling ball on open cloth", () => {
  const base = {
    velocity: { x: 1, y: 0.2 },
    rolling: { x: 1, y: 0.2 },
    physicsVersion: 4,
    dt: 0.1,
  };
  assert.deepEqual(
    applySurfaceFriction({ ...base, spin: 80 }).velocity,
    applySurfaceFriction({ ...base, spin: -80 }).velocity,
  );
});
test("left center right inputs produce distinct paths after the first rail and replay exactly", () => {
  const input = {
    balls: {
      cue: { x: 50, y: 45 },
      one: { x: 85, y: 80 },
      two: { x: 90, y: 90 },
    },
    aimPoint: cushionAimPoint({ x: 100, y: 45 }),
    force: 70,
    ...CURRENT_SHOT,
    ...WORLD_PHYSICS,
  };
  const shots = [-5, 0, 5].map((english) =>
    simulatePhysicsShot({ ...input, english }),
  );
  for (const shot of shots) {
    assert.equal(shot.events[0].type, "cushion");
    assert.equal(shot.events[0].ball, 0);
    assert.equal(shot.settled, true);
    assert.deepEqual(replayPhysicsShot(shot).frames, shot.frames);
  }
  assert.ok(Math.abs(shots[0].final.cue.y - shots[2].final.cue.y) > 5);
  assert.notDeepEqual(shots[0].final, shots[1].final);
  const old = simulatePhysicsShot({ ...input, physicsVersion: 3, english: 5 });
  assert.deepEqual(replayPhysicsShot(old).frames, old.frames);
});
test("close straight follow and draw carry the cue forward and back after impact", () => {
  const input = {
    balls: {
      cue: { x: 30, y: 50 },
      one: { x: 35, y: 50 },
      two: { x: 85, y: 85 },
    },
    force: 50,
    ...CURRENT_SHOT,
    ...WORLD_PHYSICS,
  };
  const draw = simulatePhysicsShot({ ...input, vertical: -5 }),
    follow = simulatePhysicsShot({ ...input, vertical: 5 });
  for (const shot of [draw, follow])
    assert.equal(shot.events[0].type, "collision");
  const at = (shot, t) =>
    interpolateShot(shot.frames, shot.events[0].time + t).x;
  assert.ok(at(draw, 0.25) < at(draw, 0));
  assert.ok(at(follow, 0.25) > at(follow, 0));
});

test("camera damping converges equally at 30 60 and 120fps without overshoot", () => {
  for (const fps of [30, 60, 120]) {
    let x = 0;
    for (let i = 0; i < fps; i++) {
      const next = x + (1 - x) * cameraDamping(1 / fps);
      assert.ok(next >= x && next <= 1);
      x = next;
    }
    assert.ok(Math.abs(x - (1 - Math.exp(-14))) < 1e-10);
  }
  assert.equal(cameraDamping(0), 0);
  assert.equal(cameraDamping(NaN), 0);
  assert.equal(cameraDamping(0.016, true), 1);
  assert.equal(cameraPitch(-5), 0.18);
  assert.equal(cameraPitch(5), 1.4);
});

test("thin contact reaches exactly five percent on either side", () => {
  for (const sign of [-1, 1]) {
    const angle = ballControlCut(sign);
    assert.ok(Math.abs(Math.abs(angle) - MAX_CUT_ANGLE) < 1e-10);
    assert.match(contactDescription(angle), /^5%/);
    const cue = { x: 20, y: 50 },
      target = { x: 75, y: 50 },
      point = aimGeometry(cue, target, angle).contact;
    const hit = {
      x: (point.x / TABLE_WORLD.length + 0.5) * 100,
      y: (point.z / TABLE_WORLD.width + 0.5) * 100,
    };
    assert.ok(Math.abs(surfaceContactAngle(cue, target, hit) - angle) < 1e-8);
  }
});
test("new power is exactly ten percent above version four for every force and delivery", () => {
  for (const delivery of ["Mềm", "Vừa", "Xuyên cơ"])
    for (const force of [0, 1, 25, 50, 70, 100]) {
      const old = computeCueStrike({
        force,
        delivery,
        ...CURRENT_SHOT,
        physicsVersion: 4,
      }).velocity.x;
      const current = computeCueStrike({ force, delivery, ...CURRENT_SHOT })
        .velocity.x;
      assert.ok(Math.abs(current - old * 1.1) < 1e-12);
    }
});
