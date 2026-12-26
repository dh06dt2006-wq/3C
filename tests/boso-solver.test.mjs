import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  DIAMOND_INSET,
  ORIENTATIONS,
  arrivalPoint,
  correctionAt,
  flipPoint,
  flipRail,
  matchOrientation,
  orientationById,
  positionOf,
  railPointAt,
  readNumbers,
  runningSide,
  scaleLabels,
  scaleRange,
  solveSystem,
  suggestOrientation,
  valueAt,
} from "../ui/boso-solver.mjs";
import {
  BO_50,
  GRIDS,
  deviation,
  evaluateGrid,
} from "../scripts/calibrate-50.mjs";
import { cueRoute, measureRoute, runShot } from "../physics/route.mjs";

const { systems } = JSON.parse(
  await readFile(new URL("../data/boso.json", import.meta.url), "utf8"),
);
const PLUS = systems.find((system) => system.id === "plus-system");
const near = (actual, expected, gap, label = "") =>
  assert.ok(
    Math.abs(actual - expected) <= gap,
    `${label} ${actual} khác ${expected}`,
  );
/** Điểm trên tia start→aim, cách điểm đầu một đoạn `t` (hướng chuẩn). */
const onRay = (system, start, aim, t = 0.25) => {
  const [a, b] = [
    ["start", start],
    ["aim", aim],
  ].map(([role, value]) => {
    const at = positionOf(system.scales[role], value);
    return railPointAt(at.rail, at.position, at.read);
  });
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
};

test("scale values round-trip through rail positions, half points included", () => {
  for (const system of [BO_50, PLUS])
    for (const role of ["start", "aim", "arrival"]) {
      const [low, high] = scaleRange(system.scales[role]);
      for (let value = low; value <= high; value += (high - low) / 28) {
        const at = positionOf(system.scales[role], value);
        near(
          valueAt(system.scales[role], at.rail, at.position),
          value,
          1e-9,
          `${system.id} ${role}`,
        );
      }
    }
  assert.equal(positionOf(BO_50.scales.aim, 15).position, 6.5);
  assert.equal(positionOf(BO_50.scales.aim, 900), null);
});

test("diamonds sit behind the cushion edge; arrival reads at the edge", () => {
  const ray = railPointAt("long-top", 4, "ray"),
    edge = railPointAt("long-top", 4, "edge");
  near(edge.x, 50, 1e-9);
  near(edge.y, 0, 1e-9);
  near(ray.y, (-DIAMOND_INSET / 1.42) * 100, 1e-9);
  assert.equal(railPointAt("diagonal", 1), null);
});

test("flipping twice returns the same point and rail", () => {
  for (const orientation of ORIENTATIONS) {
    const p = { x: 12.5, y: 80 };
    assert.deepEqual(flipPoint(flipPoint(p, orientation), orientation), p);
    for (const rail of ["long-top", "long-bottom", "short-left", "short-right"])
      assert.equal(flipRail(flipRail(rail, orientation), orientation), rail);
  }
  assert.equal(orientationById("khong-co").id, "goc");
});

test("Bộ 50: start 50 and arrival 20 means aim 30, in all four orientations", () => {
  const cue = onRay(BO_50, 50, 30);
  for (const orientation of ORIENTATIONS) {
    const solved = solveSystem({
      system: BO_50,
      origin: flipPoint(cue, orientation),
      arrival: 20,
      orientation,
    });
    assert.equal(solved.ok, true, orientation.id);
    near(solved.start, 50, 1e-6, orientation.id);
    near(solved.aim, 30, 1e-6, orientation.id);
    assert.equal(solved.orientation, orientation.id);
    // Lật một chiều thì đổi bên ép phê, lật hai chiều thì trở lại.
    const flips = Number(orientation.flipX) + Number(orientation.flipY);
    assert.equal(solved.spinSide, flips === 1 ? -1 : 1, orientation.id);
    assert.deepEqual(solved.arrivalPoint, arrivalPoint(BO_50, 20, orientation));
  }
});

test("the starting number is read from the cue line, not from where the ball sits", () => {
  // Cùng một tia, bi chủ gần hay xa điểm đầu vẫn ra cùng ba số.
  for (const t of [0.1, 0.3, 0.6]) {
    const solved = solveSystem({
      system: BO_50,
      origin: onRay(BO_50, 45, 20, t),
      arrival: 25,
    });
    near(solved.start, 45, 1e-6);
    near(solved.aim, 20, 1e-6);
  }
});

test("Plus System adds instead of subtracting", () => {
  const solved = solveSystem({
    system: PLUS,
    origin: onRay(PLUS, 4, 3),
    arrival: 7,
  });
  near(solved.start, 4, 1e-6);
  near(solved.aim, 3, 1e-6);
  assert.equal(solved.spinSide, -1);
});

test("correction table shifts the aim by the published amount", () => {
  const table = BO_50.corrections[0];
  assert.equal(correctionAt(table, 70), -5);
  assert.equal(correctionAt(table, 40), 2);
  assert.equal(correctionAt(table, 32.5), 3.5);
  assert.equal(correctionAt(table, 5), 6);
  assert.equal(correctionAt(table, 200), -9);
  assert.equal(correctionAt(null, 70), 0);
  const aim = (start, plain, arrival, options) => {
    const solved = solveSystem({
      system: BO_50,
      // Đặt bi chủ sát điểm đầu để đổi điểm đánh gần như không đổi điểm đầu.
      origin: onRay(BO_50, start, plain, 0.075),
      arrival,
      ...options,
    });
    assert.equal(solved.ok, true);
    // Phép tính trên chính các số trả về phải khớp tuyệt đối.
    near(
      solved.start -
        solved.aim +
        (options?.tableOffset || 0) -
        solved.correction,
      arrival,
      1e-6,
    );
    return solved.aim;
  };
  near(aim(70, 25, 50, { useCorrection: true }), 25, 0.6);
  near(aim(40, 18, 20, { useCorrection: true }), 18, 0.6);
  near(aim(50, 33, 20, { tableOffset: 3 }), 33, 0.6);
});

test("solver explains why it cannot answer", () => {
  const origin = { x: 20, y: 80 };
  assert.match(
    solveSystem({ system: { name: "x" }, origin, arrival: 20 }).reason,
    /chưa có thang số/,
  );
  assert.match(
    solveSystem({ system: BO_50, origin, arrival: 300 }).reason,
    /0–70/,
  );
  assert.match(
    solveSystem({ system: BO_50, origin, arrival: Number.NaN }).reason,
    /trong khoảng/,
  );
  assert.match(
    solveSystem({ system: BO_50, origin: { x: 96, y: 5 }, arrival: 60 }).reason,
    /không có tia nào/i,
  );
});

test("solver marks starts outside 35–50 as non-standard", () => {
  const solve = (start, aim) =>
    solveSystem({
      system: BO_50,
      origin: onRay(BO_50, start, aim, 0.08),
      arrival: start - aim,
    });
  assert.equal(solve(45, 20).standard, true);
  assert.equal(solve(65, 25).standard, false);
});

test("orientation follows the corner nearest the cue ball", () => {
  for (const orientation of ORIENTATIONS)
    assert.equal(
      suggestOrientation(
        BO_50,
        flipPoint(onRay(BO_50, 45, 20, 0.2), orientation),
        25,
      ).id,
      orientation.id,
    );
  assert.equal(
    matchOrientation(BO_50, ["long-bottom", "short-left", "long-top"]).id,
    "cheo",
  );
  assert.equal(matchOrientation(BO_50, ["long-top", "long-bottom"]), null);
  assert.equal(
    matchOrientation(BO_50, ["short-left", "short-right", "long-top"]),
    null,
  );
});

test("runningSide is zero for a system played without english", () => {
  assert.equal(runningSide({ conditions: {} }, ORIENTATIONS[0]), 0);
});

test("scale labels cover every diamond of every scale in the chosen orientation", () => {
  const labels = scaleLabels(BO_50, orientationById("ngang"));
  const aims = labels.filter((label) => label.role === "aim");
  assert.deepEqual(
    aims.map((label) => label.value),
    [0, 10, 20, 30, 40, 50, 60, 70],
  );
  assert.ok(aims.every((label) => label.rail === "long-top"));
  // Hướng ngang: số 0 nằm ở góc trái thay vì góc phải.
  assert.ok(aims[0].point.x < 0 && aims.at(-1).point.x > 80);
});

test("numbers read back from a simulated route match the numbers solved for", () => {
  const cue = onRay(BO_50, 45, 25, 0.2);
  for (const orientation of ORIENTATIONS) {
    const origin = flipPoint(cue, orientation);
    const solved = solveSystem({
      system: BO_50,
      origin,
      arrival: 20,
      orientation,
    });
    const shot = runShot(
      {
        cue: origin,
        one: flipPoint({ x: 1.5, y: 4 }, orientation),
        two: flipPoint({ x: 1.5, y: 9 }, orientation),
      },
      {
        force: 60,
        english: solved.spinSide * 2,
        targetBall: "one",
        aimPoint: solved.aimPoint,
      },
    );
    const measured = measureRoute(BO_50, cueRoute(shot));
    assert.equal(measured.orientation, orientation.id);
    assert.equal(measured.spinOk, true);
    near(measured.start, solved.start, 1.2, orientation.id);
    near(measured.aim, solved.aim, 1.2, orientation.id);
    near(measured.arrival, 20, 3, orientation.id);
  }
});

test("readNumbers returns null when the route leaves the scales", () => {
  assert.equal(
    readNumbers(BO_50, ORIENTATIONS[0], { x: 50, y: 50 }, [
      { x: 2, y: 2 },
      { x: 98, y: 50 },
      { x: 99, y: 98 },
    ]),
    null,
  );
});

test("engine agrees with the Bộ 50 formula inside the agreed limits", () => {
  const standard = evaluateGrid(GRIDS.standard);
  assert.equal(standard.missed, 0);
  assert.ok(standard.count >= 12, `chỉ có ${standard.count} cặp số`);
  assert.ok(standard.max <= 2, `lệch lớn nhất ${standard.max}`);
  // Các cặp không dùng khi chỉnh hệ số, để biết là không khớp vẹt.
  const holdout = evaluateGrid(GRIDS.holdout);
  assert.equal(holdout.missed, 0);
  assert.ok(holdout.max <= 2, `lệch lớn nhất ${holdout.max}`);
  const extended = evaluateGrid(GRIDS.extended);
  assert.ok(extended.max <= 4, `lệch lớn nhất ${extended.max}`);
  // 70 − 60 quá đứng: bi về băng dài trước khi tới băng ngắn, không thành bộ.
  assert.deepEqual(
    GRIDS.extended.filter((pair) => deviation(pair) === null),
    [{ start: 70, aim: 60, arrival: 10 }],
  );
});

test("solving one position is fast enough to follow a dragged ball", () => {
  const origin = onRay(BO_50, 45, 20);
  const begin = performance.now();
  for (let i = 0; i < 200; i++)
    solveSystem({ system: BO_50, origin, arrival: 10 + (i % 30) });
  assert.ok((performance.now() - begin) / 200 < 16);
});
