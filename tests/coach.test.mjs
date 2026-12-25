import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzePosition,
  positionKey,
  shotCandidates,
  isScoringShot,
  explainTechnique,
} from "../physics/coach.mjs";
import { simulatePhysicsShot } from "../physics/engine.mjs";
import { CURRENT_SHOT, WORLD_PHYSICS } from "../ui/replay-model.mjs";
const balls = {
  cue: { x: 18, y: 52 },
  one: { x: 70, y: 34 },
  two: { x: 82, y: 70 },
};
test("coach finds scoring alternatives and validates the proposed continuation from the actual final layout", () => {
  const snapshot = structuredClone(balls),
    progress = [];
  const result = analyzePosition({
    balls,
    onProgress: (p) => progress.push(p),
  });
  assert.ok(result.options.length >= 2 && result.options.length <= 3);
  assert.ok(result.scoringCount >= result.options.length);
  assert.deepEqual(balls, snapshot);
  assert.equal(progress.at(-1).checked, result.checked);
  for (const option of result.options) {
    const shot = simulatePhysicsShot({
      balls,
      ...option.config,
      ...WORLD_PHYSICS,
      maxSeconds: 30,
      frameStride: 12,
    });
    assert.ok(isScoringShot(shot));
    assert.deepEqual(shot.final, option.final);
    assert.ok(option.robust >= 0 && option.robust <= 4);
    assert.deepEqual(option.explanation, explainTechnique(option.config, shot));
    assert.match(option.explanation.technique, /ra cơ vừa/);
    assert.match(option.explanation.system, /chưa đối chiếu/);
    if (
      shot.events.some((event) => event.type === "cushion" && event.ball === 0)
    )
      assert.match(
        option.explanation.diamond,
        /mốc khoảng [0-9]+\.[0-9] diamond/,
      );
    if (option.next.found) {
      const next = simulatePhysicsShot({
        balls: shot.final,
        ...option.next.config,
        ...WORLD_PHYSICS,
      });
      assert.ok(isScoringShot(next));
      assert.deepEqual(next.final, option.next.final);
    }
  }
  assert.ok(result.options.some((o) => o.next.found));
});
test("coach never presents a miss or unfinished shot as a scoring solution", () => {
  const result = analyzePosition({
    balls,
    candidates: [
      {
        ...CURRENT_SHOT,
        force: 1,
        targetBall: "one",
        cutAngle: 0,
        english: 0,
        vertical: 0,
        delivery: "Vừa",
      },
    ],
  });
  assert.equal(result.options.length, 0);
  assert.equal(result.scoringCount, 0);
  assert.equal(
    isScoringShot({
      settled: false,
      events: [
        { type: "cushion", ball: 0 },
        { type: "cushion", ball: 0 },
        { type: "cushion", ball: 0 },
        { type: "collision", balls: [0, 1] },
        { type: "collision", balls: [0, 2] },
      ],
    }),
    false,
  );
});
test("coach context includes the layout and cloth profile and rejects invalid layouts", () => {
  assert.notEqual(
    positionKey(balls),
    positionKey({ ...balls, cue: { x: 20, y: 50 } }),
  );
  assert.notEqual(positionKey(balls), positionKey(balls, "club"));
  assert.throws(() =>
    analyzePosition({ balls: { ...balls, cue: { x: NaN, y: 2 } } }),
  );
  assert.throws(() =>
    analyzePosition({ balls: { cue: balls.cue, one: balls.one } }),
  );
  assert.throws(() => analyzePosition({ balls: { ...balls, two: balls.one } }));
  const candidates = shotCandidates();
  assert.ok(candidates.some((c) => c.targetBall === "two"));
  assert.ok(candidates.some((c) => c.aimPoint));
});

test("technique explanation follows contact, spin and delivery without claiming an unverified system", () => {
  const shot = { events: [], frames: [] };
  const direct = explainTechnique(
    {
      targetBall: "two",
      cutAngle: -60,
      english: 4,
      vertical: -3,
      delivery: "Xuyên cơ",
      aimPoint: null,
    },
    shot,
  );
  assert.match(direct.technique, /Chạm mỏng bên trái bi đỏ/);
  assert.match(direct.technique, /ép phê phải; retro; ra cơ xuyên cơ/);
  assert.equal(direct.diamond, null);
  assert.doesNotMatch(direct.system, /Plus One|Góc 50|Song song/);
  const rail = explainTechnique(
    {
      targetBall: "one",
      cutAngle: 0,
      english: 0,
      vertical: 0,
      delivery: "Mềm",
      aimPoint: { x: 50, y: 0 },
    },
    {
      events: [{ type: "cushion", ball: 0, axis: "y", time: 1 }],
      frames: [{ time: 1, x: 50, y: 0 }],
    },
  );
  assert.match(rail.technique, /Đánh băng trước/);
  assert.match(rail.diamond, /mốc khoảng 4\.0 diamond/);
});
