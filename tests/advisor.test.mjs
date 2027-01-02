import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  cueRoute,
  describeRails,
  measureRoute,
  runShot,
  solveBallFirst,
} from "../physics/route.mjs";
import {
  advisePosition,
  classifyShot,
  systemCandidates,
} from "../physics/system-advisor.mjs";
import { gradeChoice, guideFor } from "../ui/advisor-panel.mjs";
import { atEp, isPlayable, predict } from "../ui/boso-model.mjs";
import { ORIENTATIONS, orientationById } from "../ui/boso-solver.mjs";
import { CURRENT_SHOT, caromResult } from "../ui/replay-model.mjs";

const read = async (name) =>
  JSON.parse(
    await readFile(new URL(`../data/${name}`, import.meta.url), "utf8"),
  );
const { systems } = await read("boso.json");
const quiz = await read("quiz.json");
const usable = systems.filter(isPlayable);
const BO_50 = usable.find((system) => system.id === "bo-50");
const byId = (list, id) => list.find((item) => item.id === id);

const at = { x: 50, y: 50 };
const cushion = (side, axis, running = 1, point = at) => ({
  type: "cushion",
  ball: 0,
  axis,
  side,
  at: point,
  time: 0,
  running,
});
const hit = (...balls) => ({ type: "collision", balls, at, time: 0 });
const fake = (...events) => ({ events, replay: { balls: { cue: at } } });

test("cueRoute separates ball-first from cushion-first routes", () => {
  const cushionFirst = cueRoute(
    fake(
      cushion("min", "y"),
      cushion("max", "x"),
      cushion("max", "y"),
      hit(0, 1),
      hit(0, 2),
    ),
  );
  assert.equal(cushionFirst.leg.ballFirst, null);
  assert.deepEqual(
    cushionFirst.leg.rails.map((step) => step.rail),
    ["long-top", "short-right", "long-bottom"],
  );
  assert.equal(cushionFirst.scored, true);
  assert.equal(cushionFirst.kiss, false);

  const ballFirst = cueRoute(
    fake(
      hit(0, 2),
      cushion("min", "x"),
      cushion("min", "y"),
      cushion("max", "x"),
      hit(0, 1),
    ),
  );
  assert.equal(ballFirst.leg.ballFirst, 2);
  assert.deepEqual(
    ballFirst.leg.rails.map((step) => step.rail),
    ["short-left", "long-top", "short-right"],
  );
});

test("cueRoute reports a kiss when object balls meet or the cue ball hits one twice", () => {
  const rails = [cushion("min", "y"), cushion("max", "x"), cushion("max", "y")];
  assert.equal(
    cueRoute(fake(hit(0, 1), hit(1, 2), ...rails, hit(0, 2))).kiss,
    true,
  );
  assert.equal(
    cueRoute(fake(hit(0, 1), ...rails, hit(0, 1), hit(0, 2))).kiss,
    true,
  );
  assert.equal(cueRoute(fake(hit(0, 1), ...rails, hit(0, 2))).kiss, false);
  // Sau khi đã ghi điểm thì hai bi chạm nhau không còn là nguy cơ.
  assert.equal(
    cueRoute(fake(hit(0, 1), ...rails, hit(0, 2), hit(1, 2))).kiss,
    false,
  );
  assert.equal(cueRoute(fake()).leg, null);
});

test("describeRails speaks in long and short rails", () => {
  assert.equal(
    describeRails(["long-top", "short-right", { rail: "long-bottom" }]),
    "băng dài → băng ngắn → băng dài",
  );
});

test("classifyShot explains the reason when no system applies", () => {
  const zigzag = cueRoute(
    fake(
      cushion("min", "y"),
      cushion("max", "y"),
      cushion("min", "y"),
      hit(0, 1),
    ),
  );
  assert.match(classifyShot(zigzag, usable).why, /Thứ tự băng/);
  const example = BO_50.examples[0];
  const route = cueRoute(runShot(example.balls, example.shot));
  assert.equal(classifyShot(route, usable).verdict, "fit");
  assert.equal(classifyShot(route, usable).systemId, "bo-50");
  // Cùng đường băng nhưng xoáy ngược thì công thức không còn áp dụng.
  const reversed = structuredClone(route);
  reversed.leg.rails[0].running = -1;
  assert.match(classifyShot(reversed, usable).why, /không có ép phê thuận/);
  assert.equal(measureRoute({ name: "nháp" }, route), null);
});

test("solveBallFirst finds the thickness that sends the cue ball along the ray", () => {
  const example = BO_50.examples.find((item) => /bi vàng/.test(item.name));
  const orientation = orientationById(example.orientation);
  const result = solveBallFirst({
    system: BO_50,
    balls: example.balls,
    arrival: example.numbers.arrival,
    orientation,
    force: example.shot.force,
    spinSide: Math.sign(example.shot.english) || 1,
  });
  assert.equal(result.ok, true, result.reason);
  assert.ok(Math.abs(result.aimGap) <= BO_50.tolerance.aim);
  assert.ok(
    Math.abs(result.measured.arrival - example.numbers.arrival) <=
      BO_50.tolerance.near,
  );
  const blocked = solveBallFirst({
    system: BO_50,
    balls: {
      cue: { x: 50, y: 50 },
      one: { x: 94, y: 6 },
      two: { x: 6, y: 6 },
    },
    arrival: 70,
    orientation: ORIENTATIONS[0],
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /độ dày/);
  // Điểm trúng ngoài tầm: nói luôn khoảng tới được.
  const far = solveBallFirst({
    system: BO_50,
    balls: example.balls,
    arrival: 70,
    orientation,
    spinSide: Math.sign(example.shot.english) || 1,
  });
  assert.equal(far.ok, false);
  assert.match(far.reason, /trong khoảng \d+–\d+/);
});

test("advisor returns at most three scoring options with reasons", () => {
  const example = BO_50.examples[0];
  const progress = [];
  const result = advisePosition({
    balls: example.balls,
    systems,
    onProgress: (step) => progress.push(step.checked),
  });
  assert.ok(result.options.length >= 1 && result.options.length <= 3);
  assert.equal(result.options[0].verdict, "fit");
  const own = result.options.find((option) => option.systemId === "bo-50");
  assert.equal(own?.verdict, "fit");
  for (const option of result.options) {
    assert.ok(option.reasons.length >= 2);
    assert.ok(option.robust >= 0 && option.robust <= 4);
    if (option.verdict === "fit") {
      const [low, high] = byId(usable, option.systemId).conditions.ep;
      const ep = Math.abs(option.shot.english);
      assert.ok(ep >= low && ep <= high, "hợp bộ số thì ép phê đúng mức");
    }
    if (option.numbers) {
      // Phép tính hiện trên màn hình phải cộng trừ đúng.
      const system = byId(usable, option.systemId);
      const { start, aim, arrival } = option.numbers;
      const filled = atEp(system, option.shot.english);
      assert.ok(Math.abs(predict(filled, start, aim) - arrival) < 1e-9);
    }
    const shot = runShot(example.balls, option.shot);
    assert.equal(caromResult(shot.events).scored, true);
  }
  // Tiến độ chỉ tăng để thanh tiến độ không giật lùi.
  assert.ok(progress.length > 10);
  assert.ok(progress.every((n, i) => !i || n >= progress[i - 1]));
  assert.ok(gradeChoice("bo-50", result));
  assert.equal(gradeChoice("none", result), false);
  const guide = guideFor(BO_50, own);
  assert.deepEqual(
    guide.marks.map((mark) => mark.role),
    ["start", "aim", "arrival"],
  );
  assert.equal(guideFor(null, result.options[0]), null);
});

test("advisor recognises the new table systems at their own english", () => {
  for (const id of [
    "tuzul-ngan",
    "tuzul-goc",
    "a-bang-dai",
    "nhan-khong-ep",
    "ba-bang-con",
    "tuzul-mol",
  ]) {
    const system = byId(usable, id);
    for (const example of system.examples) {
      const route = cueRoute(runShot(example.balls, example.shot));
      const match = classifyShot(route, [system]);
      assert.equal(match.verdict, "fit", example.id);
      assert.equal(match.orientation, example.orientation, example.id);
      const { start, aim, arrival } = match.numbers;
      const filled = atEp(system, example.shot.english);
      const gap = Math.abs(predict(filled, start, aim) - arrival);
      assert.ok(gap < 1e-6, example.id);
    }
    const first =
      system.examples.find((e) => !e.shot.aimPoint) || system.examples[0];
    const { options } = advisePosition({
      balls: first.balls,
      systems,
      candidates: [{ ...CURRENT_SHOT, ...first.shot }],
    });
    assert.ok(options.length, id);
    assert.notEqual(options[0].verdict, "none", id);
  }
  // Bộ chỉ tính số không bao giờ được gợi ý.
  const names = systems.filter((s) => s.scales && !isPlayable(s));
  assert.equal(names.length, 9);
  assert.ok(names.every((s) => !usable.includes(s)));
});

test("a system is only compared with shots at its own english", () => {
  const system = byId(usable, "a-bang-dai");
  const example = system.examples.find((e) => Math.abs(e.shot.english) === 4);
  const read = (english) =>
    classifyShot(
      cueRoute(runShot(example.balls, { ...example.shot, english })),
      [system],
    );
  assert.equal(read(example.shot.english).verdict, "fit");
  const weak = read(example.shot.english / 2);
  assert.equal(weak.verdict, "none");
  assert.match(weak.why, /A băng chạm dài nhưng bộ đó không tính cho cú 2 EP/);
});

test("advisor says no system when every scoring shot misses the formulas", () => {
  const item = quiz.items.find((entry) => entry.answer.systemId === null);
  const result = advisePosition({
    balls: item.balls,
    systems,
    candidates: [item.shot],
  });
  assert.equal(result.systemCount, 0);
  assert.equal(result.options[0].verdict, "none");
  assert.match(result.options[0].reasons.at(-1), /theo cảm giác/);
  assert.equal(gradeChoice("none", result), true);
  assert.equal(gradeChoice("bo-50", result), false);
});

test("advisor returns no options when nothing scores and rejects bad layouts", () => {
  const item = byId(quiz.items, quiz.items[0].id);
  const weak = { ...item.shot, force: 5 };
  assert.deepEqual(
    advisePosition({ balls: item.balls, systems, candidates: [weak] }).options,
    [],
  );
  assert.throws(
    () =>
      advisePosition({
        balls: { ...item.balls, one: item.balls.cue },
        systems,
      }),
    /chồng lên nhau/,
  );
});

test("sweep covers both sides, both object balls and all four rails", () => {
  const list = systemCandidates(usable);
  assert.ok(list.length > 1500 && list.length < 2000, `${list.length}`);
  assert.deepEqual(
    [...new Set(list.map((c) => c.english))].sort((a, b) => a - b),
    [-4, -3, -2, -1, 0, 1, 2, 3, 4],
  );
  // Chỉ có bộ 2 EP nhắm băng dài thì không phí lượt thử vào mức khác.
  const alone = systemCandidates([BO_50]);
  assert.deepEqual([...new Set(alone.map((c) => Math.abs(c.english)))], [2]);
  assert.ok(
    alone.every((c) => !c.aimPoint || c.aimPoint.y < 4 || c.aimPoint.y > 96),
  );
  // Bộ chỉ dành cho cú a băng thì không thử chạm bi trước.
  const railOnly = systemCandidates([byId(usable, "a-bang-dai")]);
  assert.ok(railOnly.length && railOnly.every((c) => c.aimPoint));
  assert.ok(list.some((c) => c.targetBall === "two"));
  for (const [axis, value] of [
    ["x", 0],
    ["x", 100],
    ["y", 0],
    ["y", 100],
  ])
    assert.ok(
      list.some((c) => c.aimPoint && Math.abs(c.aimPoint[axis] - value) < 4),
      `${axis}=${value}`,
    );
});

test("quiz answers are what the engine actually produces", () => {
  assert.equal(quiz.items.length, 104);
  const ids = quiz.items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  // Mỗi thế chỉ có một mã, không hỏi lại cùng một thế dưới mã khác.
  const layouts = new Set(quiz.items.map((i) => JSON.stringify(i.balls)));
  assert.equal(layouts.size, quiz.items.length);
  for (const item of quiz.items) {
    const route = cueRoute(runShot(item.balls, item.shot));
    assert.equal(route.scored, true, item.id);
    assert.equal(route.kiss, false, item.id);
    const match = classifyShot(route, usable);
    assert.equal(match.systemId ?? null, item.answer.systemId, item.id);
    if (item.answer.systemId)
      assert.equal(match.orientation, item.answer.orientation, item.id);
  }
});
