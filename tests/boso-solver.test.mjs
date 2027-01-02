import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  DIAMOND_INSET,
  ORIENTATIONS,
  arrivalPoint,
  aimAt,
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
import { measure } from "../scripts/calibrate-systems.mjs";
import { cueRoute, measureRoute, runShot } from "../physics/route.mjs";
import {
  aimFor,
  atEp,
  correctionAt,
  epChoices,
  formulaText,
  isPlayable,
  placeLevels,
  predict,
  roundNumbers,
  tableLevels,
  validateBosoDoc,
} from "../ui/boso-model.mjs";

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

const byId = (id) => systems.find((system) => system.id === id);

test("every worked example printed in the sources comes out of the formula", () => {
  // [ép phê, điểm đầu, điểm đánh, điểm trúng], chép từ hình trong nguồn.
  const printed = {
    "tuzul-ngan": [
      [3, 15, 20, 10],
      [1, 15, 18, 2],
      [1, 20, 15, 10],
      [2, 20, 25, 5],
      [3, 6, 17, 4],
      [3, 24, 24, 15],
      [1, 23, 25, 3],
      [2, 24, 18, 16],
      [3, 26, 31, 10],
      [2, 28, 35, 3],
      [1, 32, 30, 7],
    ],
    "tuzul-goc": [
      [1, 12, 11, 6],
      [2, 20, 20, 10],
      [3, 15, 27, 3],
    ],
    "tuzul-khong-ep": [
      [0, 40, 25, 10],
      [0, 36, 15, 14],
      [0, 20, 14, 4],
      [0, 15, 4.5, 7],
      [0, 34, 22, 8],
    ],
    "tuzul-khong-ep-goc": [
      [0, 20, 5, 10],
      [0, 16, 10, 4],
      [0, 10, 7, 2],
    ],
    "tuzul-hai-lan": [
      [3, 12, 11, 7],
      [2, 10, 5, 5],
      [3, 20, 5, 5],
    ],
    "a-bang-dai": [[4, 5, 30, 6]],
    "nhan-khong-ep": [[0, 3, 21, 7]],
    "ba-bang-con": [[0, 4, 3, 1]],
    "tuzul-mol": [
      [3, 0, 0, 25],
      [3, 7.5, 22.5, 10],
      [3, 20, 30, 15],
      [3, 25, 15, 35],
      [3, -5, 10, 10],
    ],
    "boso-0-3-6": [[0, 6, 4, 2]],
    "ngan-hai-dai": [
      [0, 2, 8, 4],
      [1, 2, 12, 4],
      [2, 2, 16, 4],
      [3, 2, 20, 4],
      [4, 2, 24, 4],
      [0, 3, 10.5, 3.5],
    ],
    "dai-hai-ngan": [[0, 2, 8, 4]],
    "tuzul-doi-goc": [
      [3, 7, 6, 2],
      [3, 5, 2, 8],
      [3, 7, 5, 3],
      [2, 8, 0, 2],
    ],
    "bo-50-bon-bang": [
      [2, 35, 2, 30],
      [2, 70, 45, 30],
    ],
    "he-3-6-9": [
      [0, 26, 5, 8],
      [0, 14, 4, 6],
      [0, 33, 5, 9],
      [0, 32, 8.75, 6],
      [0, 40, 6, 9],
    ],
  };
  for (const [id, rows] of Object.entries(printed))
    for (const [ep, start, aim, arrival] of rows) {
      const system = atEp(byId(id), ep);
      near(predict(system, start, aim), arrival, 1e-9, `${id} ${start}`);
      near(aimFor(system, start, arrival), aim, 1e-9, `${id} ${start}`);
      for (const [role, value] of Object.entries({ start, aim, arrival }))
        assert.ok(positionOf(system.scales[role], value), `${id}: ${value}`);
    }
});

test("scales sit where the sources print them", () => {
  const at = (id, role, value) => positionOf(byId(id).scales[role], value);
  // Tüzül cả bàn: sang băng dài thì góc là 23 rồi 24, 26 … 32, 35, 38.
  for (const [value, position] of [
    [23, 0],
    [24, 1],
    [30, 4],
    [32, 5],
    [35, 6],
    [38, 7],
  ])
    near(at("tuzul-ngan", "start", value).position, position, 1e-9);
  assert.equal(at("tuzul-ngan", "start", 20).rail, "short-left");
  assert.equal(at("tuzul-ngan", "start", 30).rail, "long-top");
  assert.equal(at("tuzul-ngan", "start", 21.5), null);
  near(at("tuzul-ngan", "aim", 40).position, 0, 1e-9);
  near(at("tuzul-goc", "aim", 20).position, 7, 1e-9);
  near(at("tuzul-khong-ep", "aim", 20).position, 3, 1e-9);
  near(at("tuzul-hai-lan", "aim", 20).position, 4, 1e-9);
  // Bộ nhân: số Bộ 50 chia 10 ở điểm đầu; điểm trúng 10 nằm ở góc dưới.
  near(at("a-bang-dai", "start", 5).position, 0, 1e-9);
  near(at("a-bang-dai", "arrival", 10).position, 4, 1e-9);
  near(at("nhan-khong-ep", "arrival", 7).position, 2, 1e-9);
  near(at("ba-bang-con", "aim", 2).position, 7, 1e-9);
  // MOL: điểm đầu âm nằm trên băng ngắn phía mình.
  assert.equal(at("tuzul-mol", "start", -5).rail, "short-left");
  near(at("tuzul-mol", "start", 17.5).position, 4, 1e-9);
  near(at("boso-0-3-6", "aim", 0).position, 2, 1e-9);
  near(at("ngan-hai-dai", "arrival", 4).position, 6, 1e-9);
  near(at("bo-50-bon-bang", "arrival", 50).position, 2, 1e-9);
  near(at("he-3-6-9", "arrival", 9).position, 1, 1e-9);
  // Góc bàn có hai số khác nhau thì hai nhãn không chồng lên nhau.
  const labels = scaleLabels(byId("tuzul-ngan")).filter(
    (label) => label.role === "start",
  );
  const place = new Set(labels.map((l) => `${l.point.x},${l.point.y}`));
  assert.equal(place.size, labels.length);
});

test("the value of english belongs to the equation, level by level", () => {
  const system = byId("tuzul-ngan");
  const numbers = { start: 18, aim: 20, arrival: 8 };
  assert.equal(formulaText(atEp(system, 2), numbers), "18 + 10 − 20 = 8");
  assert.equal(formulaText(atEp(system, -2), numbers), "18 + 10 − 20 = 8");
  assert.equal(atEp(system, 2), atEp(system, 2));
  // Ngoài khoảng của sách thì dừng ở mức gần nhất, không tự suy thêm.
  assert.equal(atEp(system, 4), atEp(system, 3));
  assert.equal(atEp(BO_50, 3), BO_50);
  assert.equal(predict(system, 18, 20), null);
  assert.equal(
    formulaText(byId("tuzul-khong-ep"), { start: 40, aim: 25, arrival: 10 }),
    "40 − 25 = 10 × 1,5",
  );
  const levels = (read) =>
    Object.fromEntries(
      systems.filter((s) => s.scales).map((s) => [s.id, read(s)]),
    );
  assert.deepEqual(levels(epChoices), {
    "bo-50": [1, 2, 3, 4],
    "plus-system": [1, 2, 3, 4],
    "tuzul-ngan": [1, 2, 3],
    "tuzul-goc": [1, 2, 3],
    "tuzul-khong-ep": [0],
    "tuzul-khong-ep-goc": [0],
    "tuzul-hai-lan": [2, 3],
    "a-bang-dai": [3, 4],
    "nhan-khong-ep": [0],
    "ba-bang-con": [0],
    "tuzul-mol": [3],
    "boso-0-3-6": [0],
    "ngan-hai-dai": [0, 1, 2, 3, 4],
    "dai-hai-ngan": [0],
    "tuzul-doi-goc": [2, 3],
    "bo-50-bon-bang": [2, 3],
    "he-3-6-9": [0],
  });
  assert.deepEqual(tableLevels(BO_50), [2]);
  assert.deepEqual(placeLevels(BO_50), [1, 2, 3, 4]);
  assert.deepEqual(placeLevels(byId("tuzul-goc")), [1, 2]);
});

test("equations bracket sums before a product and negative terms", () => {
  const text = (id, ep, numbers) => formulaText(atEp(byId(id), ep), numbers);
  const shot = (start, aim, arrival) => ({ start, aim, arrival });
  assert.equal(text("ngan-hai-dai", 1, shot(2, 12, 4)), "(2 + 1) × 4 = 12");
  assert.equal(text("he-3-6-9", 0, shot(14, 4, 6)), "(14 − 6) ÷ 2 = 4");
  assert.equal(text("he-3-6-9", 0, shot(26, 5, 8)), "26 ÷ 2 − 8 = 5");
  assert.equal(
    text("he-3-6-9", 0, shot(32, 8.75, 6)),
    "32 ÷ 2 − 6 − 1,25 = 8,75",
  );
  assert.equal(
    text("bo-50-bon-bang", 2, shot(70, 45, 30)),
    "70 − 45 − (−5) = 30",
  );
  assert.equal(text("tuzul-mol", 3, shot(-5, 10, 10)), "−5 + 25 − 10 = 10");
});

test("the 3-6-9 formula changes with the start, and has gaps it admits", () => {
  const system = byId("he-3-6-9");
  // Hai công thức gặp nhau ở điểm đầu 20 thì dùng công thức của khoảng 20–30.
  near(predict(system, 20, 4), 6, 1e-9);
  near(predict(system, 30, 9), 6, 1e-9);
  // Điểm đầu 33: đánh 6 thì về 9,25 hoặc 8, không số nào nằm đúng khoảng của nó.
  assert.equal(predict(system, 33, 5.5), 8.5);
  assert.equal(predict(system, 33, 6.5), null);
  // Điểm đầu đọc từ góc bàn nên không đổi khi đổi điểm đánh.
  const origin = { x: 76, y: 80 };
  const [a, b] = [3, 8].map((aim) => aimAt({ system, origin, aim }));
  near(a.start, b.start, 1e-9);
  const solved = solveSystem({ system, origin, arrival: 6 });
  assert.ok(solved.ok);
  near(predict(system, solved.start, solved.aim), 6, 1e-6);
  // Đường kẻ từ góc qua bi chủ tới điểm đầu, để người học thấy cách đọc.
  const { from, to } = solved.guide;
  assert.ok(from.x > 100 && from.y < 0 && to.y > 100);
  const at = from.x + ((to.x - from.x) * (origin.y - from.y)) / (to.y - from.y);
  near(at, origin.x, 1e-6);
});

test("rounded numbers still satisfy the formula", () => {
  const check = (id, ep, measured, unit, expected) => {
    const system = atEp(byId(id), ep);
    const numbers = roundNumbers(system, measured, unit);
    assert.deepEqual(numbers, expected, id);
    near(predict(system, numbers.start, numbers.aim), numbers.arrival, 1e-9);
  };
  check("a-bang-dai", 4, { start: 4.1, aim: 24.3 }, 0.5, {
    start: 4,
    aim: 24,
    arrival: 6,
  });
  check("ba-bang-con", 0, { start: 4.4, aim: 3.1 }, 0.5, {
    start: 4.5,
    aim: 3,
    arrival: 1.5,
  });
  check("bo-50", 2, { start: 49.8, aim: 30.2 }, 1, {
    start: 50,
    aim: 30,
    arrival: 20,
  });
});

test("arrival is read on the last rail of the route, second to fourth", () => {
  const rails = (id) => byId(id).route.length;
  assert.equal(rails("a-bang-dai"), 2);
  assert.equal(rails("bo-50-bon-bang"), 4);
  const system = atEp(byId("a-bang-dai"), 4);
  const cue = onRay(system, 5, 30, 0.2);
  const solved = solveSystem({ system, origin: cue, arrival: 6 });
  const shot = {
    force: 60,
    english: 4,
    targetBall: "one",
    cutAngle: 0,
    aimPoint: solved.aimPoint,
  };
  const route = cueRoute(runShot({ cue, one: { x: 1.6, y: 3.2 } }, shot));
  const measured = measureRoute(system, route);
  near(measured.start, 5, 0.05);
  near(measured.aim, 30, 0.3);
  near(measured.arrival, 6, system.tolerance.near);
  // Bộ dành cho cú a băng bỏ qua đường chạm bi trước; bộ không ép phê bỏ qua
  // cú có ép phê.
  const ball = { ...route, leg: { ...route.leg, ballFirst: 1 } };
  assert.equal(measureRoute(system, ball), null);
  assert.equal(measureRoute(byId("ba-bang-con"), route), null);
});

test("one more level of english moves the aim by its value, in every orientation", () => {
  for (const id of ["tuzul-ngan", "tuzul-goc"]) {
    const arrival = 5;
    const aims = [1, 2, 3].map((ep) => {
      const system = atEp(byId(id), ep);
      const own = ORIENTATIONS.map((orientation) => {
        const origin = flipPoint(onRay(system, 15, 18, 0.3), orientation);
        assert.equal(
          suggestOrientation(system, origin, arrival).id,
          orientation.id,
        );
        const solved = solveSystem({ system, origin, arrival, orientation });
        assert.ok(solved.ok, `${id} ${ep} ${orientation.id}`);
        near(predict(system, solved.start, solved.aim), arrival, 1e-6);
        const flips = orientation.flipX !== orientation.flipY;
        assert.equal(solved.spinSide, flips ? -1 : 1);
        return solved.aim;
      });
      for (const aim of own) near(aim, own[0], 1e-6, `${id} ${ep}`);
      return own[0];
    });
    assert.ok(aims[1] - aims[0] > 2 && aims[2] - aims[1] > 2, `${aims}`);
  }
});

test("only systems the engine can follow go on the simulated table", () => {
  for (const system of systems.filter((item) => item.scales)) {
    const playable = isPlayable(system);
    const [low, high] = system.conditions.ep;
    const levels = playable
      ? tableLevels(system)
      : Array.from({ length: high - low + 1 }, (_, i) => low + i);
    for (const ep of levels) {
      const { fit, near: close } = measure(system, ep);
      const good = fit >= 0.4 && close >= 0.75;
      assert.equal(good, playable, `${system.id} ${ep} EP: ${fit}, ${close}`);
    }
  }
});

test("systems kept off the table say so and carry no layouts", () => {
  const doc = {
    schemaVersion: 2,
    systems: structuredClone(systems.filter((item) => item.scales)),
  };
  assert.deepEqual(validateBosoDoc(doc), []);
  const pick = (id) => doc.systems.find((item) => item.id === id);
  pick("tuzul-khong-ep").examples = structuredClone(BO_50.examples.slice(0, 1));
  delete pick("tuzul-ngan").spinValue;
  pick("tuzul-goc").tableEp = [2, 1];
  const text = validateBosoDoc(doc).join("\n");
  assert.match(text, /tuzul-khong-ep: Bộ chưa mô phỏng được/);
  assert.match(text, /tuzul-ngan: Công thức và giá trị ép phê/);
  assert.match(text, /tuzul-goc: Mức ép phê trên bàn mô phỏng/);
  const apart = systems.filter((s) => s.simulated === false);
  assert.equal(apart.length, 9);
  for (const system of apart)
    assert.match(system.sourceNote, /mô phỏng/, system.id);
});
