import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  railToPoint,
  formatRailValue,
  parseRailValue,
  evaluateFormulaTemplate,
  mergeBosoSystems,
  flattenBosoSystem,
  validateBosoDoc,
  validateBosoSystem,
  validateBosoExample,
  validateCourse,
  validateLesson,
  updateStreak,
  streakSummary,
  nextCountdownStep,
  createNotebookSet,
  createNotebookEntry,
  entryMatchesQuery,
  atEp,
  formulaText,
  isPlayable,
  tableLevels,
} from "../ui/boso-model.mjs";
import { simulatePhysicsShot } from "../physics/engine.mjs";
import { replayPhysicsShot } from "../physics/engine.mjs";
import { assertPlayableLayout } from "../physics/coach.mjs";
import { cueRoute, measureRoute } from "../physics/route.mjs";
import { caromResult, CURRENT_SHOT, WORLD_PHYSICS } from "../ui/replay-model.mjs";
import { validateSystem } from "../app.js";
import { createAppServer } from "../server.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bosoDoc = JSON.parse(
  await readFile(new URL("../data/boso.json", import.meta.url), "utf8"),
);

test("boso.json passes schema validation", () =>
  assert.deepEqual(validateBosoDoc(bosoDoc), []));

test("boso systems pass legacy validateSystem after flatten", () =>
  bosoDoc.systems.forEach((system) =>
    assert.deepEqual(validateSystem(flattenBosoSystem(system)), []),
  ));

test("railToPoint maps all four rails", () => {
  assert.deepEqual(railToPoint("long-top", 4), { x: 50, y: 0 });
  assert.deepEqual(railToPoint("long-bottom", 8), { x: 100, y: 100 });
  assert.deepEqual(railToPoint("short-left", 2), { x: 0, y: 50 });
  assert.deepEqual(railToPoint("short-right", 1), { x: 100, y: 25 });
});

test("railToPoint clamps and rejects unknown rails", () => {
  assert.deepEqual(railToPoint("long-top", 99), { x: 100, y: 0 });
  assert.deepEqual(railToPoint("long-top", -3), { x: 0, y: 0 });
  assert.equal(railToPoint("diagonal", 2), null);
  assert.equal(railToPoint("long-top", "x"), null);
});

test("rail value format round-trips halves and quarters", () => {
  assert.equal(formatRailValue(6.5), "6½");
  assert.equal(formatRailValue(0.25), "¼");
  assert.equal(formatRailValue(8), "8");
  assert.equal(parseRailValue("6½"), 6.5);
  assert.equal(parseRailValue("6.5"), 6.5);
  assert.equal(parseRailValue("6,5"), 6.5);
  assert.equal(parseRailValue("7¾"), 7.75);
  assert.equal(parseRailValue("abc"), null);
});

test("evaluateFormulaTemplate solves 0-3-6 in every direction", () => {
  const t0 = [
    { kind: "value", roleId: "startPoint" },
    { kind: "operator", op: "−" },
    { kind: "value", roleId: "aimPoint" },
    { kind: "operator", op: "=" },
    { kind: "value", roleId: "arrivalPoint" },
  ];
  assert.deepEqual(
    evaluateFormulaTemplate(t0, { startPoint: "5", aimPoint: "4" }),
    { ok: true, result: 1, solved: "arrivalPoint" },
  );
  assert.deepEqual(
    evaluateFormulaTemplate(t0, { startPoint: "5", arrivalPoint: "1" }),
    { ok: true, result: 4, solved: "aimPoint" },
  );
  assert.equal(
    evaluateFormulaTemplate(t0, {
      startPoint: "5",
      aimPoint: "4",
      arrivalPoint: "1",
    }).result,
    1,
  );
});

test("evaluateFormulaTemplate handles totals and halves", () => {
  const t50 = [
    { kind: "value", roleId: "startPoint" },
    { kind: "operator", op: "+" },
    { kind: "value", roleId: "arrivalPoint" },
    { kind: "operator", op: "=" },
    { kind: "value", roleId: "tong", value: "50" },
  ];
  assert.equal(
    evaluateFormulaTemplate(t50, { startPoint: "25", arrivalPoint: "25" }).ok,
    true,
  );
  const tHalf = [
    { kind: "value", roleId: "startPoint" },
    { kind: "operator", op: "×" },
    { kind: "value", roleId: "heso", value: "2" },
    { kind: "operator", op: "=" },
    { kind: "value", roleId: "aimPoint" },
  ];
  const solvedHalf = evaluateFormulaTemplate(tHalf, { startPoint: "6½" });
  assert.equal(solvedHalf.ok, true);
  assert.equal(solvedHalf.result, 13);
});

test("evaluateFormulaTemplate solves the unknown at any position", () => {
  const minus = [
    { kind: "value", roleId: "start" },
    { kind: "operator", op: "−" },
    { kind: "value", roleId: "aim" },
    { kind: "operator", op: "=" },
    { kind: "value", roleId: "arrival" },
  ];
  // Bản cũ trả 20 ở đây vì đảo dấu sai khi ẩn số đứng đầu.
  assert.deepEqual(evaluateFormulaTemplate(minus, { aim: 30, arrival: 20 }), {
    ok: true,
    result: 50,
    solved: "start",
  });
  const mixed = [
    { kind: "value", roleId: "a" },
    { kind: "operator", op: "×" },
    { kind: "value", value: "2" },
    { kind: "operator", op: "+" },
    { kind: "value", roleId: "b" },
    { kind: "operator", op: "=" },
    { kind: "value", roleId: "c" },
  ];
  assert.equal(evaluateFormulaTemplate(mixed, { a: 5, b: 3 }).result, 13);
  assert.equal(evaluateFormulaTemplate(mixed, { b: 3, c: 13 }).result, 5);
  assert.equal(evaluateFormulaTemplate(mixed, { a: 5, c: 13 }).result, 3);
});

test("evaluateFormulaTemplate rejects two missing values, bad ops and division by zero", () => {
  const value = (roleId) => ({ kind: "value", roleId });
  const op = (sign) => ({ kind: "operator", op: sign });
  assert.match(
    evaluateFormulaTemplate([value("a"), op("+"), value("b"), op("="), value("c")], { c: 1 }).error,
    /2 giá trị/,
  );
  assert.equal(
    evaluateFormulaTemplate([value("a"), op("^"), value("b")], { a: 1, b: 1 }).ok,
    false,
  );
  assert.equal(
    evaluateFormulaTemplate([value("a"), op("+"), value("b")], { a: 1, b: 1 }).ok,
    false,
  );
  assert.equal(
    evaluateFormulaTemplate([value("a"), op("×"), value("b"), op("="), value("c")], { a: 0, c: 4 }).ok,
    false,
  );
});

test("mergeBosoSystems dedupes ids and appends new systems", () => {
  const existing = [{ id: "plus-one" }, { id: "boso-0-3-6" }];
  const merged = mergeBosoSystems(existing, bosoDoc.systems);
  assert.ok(merged.every((system) => !["plus-one", "boso-0-3-6"].includes(system.id)));
  assert.equal(merged.length, bosoDoc.systems.length - 1);
});

test("validateBosoSystem rejects broken systems", () => {
  assert.ok(validateBosoSystem({ id: "x" }).length >= 3);
  assert.ok(
    validateBosoSystem({
      id: "ok-id",
      version: "1.0.0",
      name: "x",
      railLabels: [{ rail: "diagonal", position: 2, value: "3", roleId: "aimPoint" }],
      formulaTemplate: [{ kind: "value", roleId: "aimPoint" }],
    }).length > 0,
  );
});

test("validateBosoExample rejects out-of-bounds balls", () => {
  assert.ok(
    validateBosoExample({
      id: "e1",
      balls: { cue: { x: 120, y: 5 }, one: { x: 5, y: 5 }, two: { x: 5, y: 5 } },
    }).length > 0,
  );
  assert.ok(
    validateBosoExample({
      id: "e2",
      balls: { cue: { x: 5, y: 5 }, one: { x: 25, y: 5 } },
    }).length === 0,
  );
});

test("validateLesson rejects unknown categories and blocks", () => {
  assert.ok(validateLesson({ id: "l", category: "Sáng tác", title: "x", blocks: [] }).length > 0);
  assert.ok(
    validateLesson({
      id: "l",
      category: "Tips",
      title: "x",
      blocks: [{ kind: "video" }],
    }).length > 0,
  );
  assert.deepEqual(
    validateLesson({
      id: "l",
      category: "Tips",
      title: "x",
      blocks: [{ kind: "text", body: "hi" }],
    }),
    [],
  );
});

test("streak increments on consecutive days and resets after a gap", () => {
  let streak = { current: 0, best: 0, lastDay: null };
  streak = updateStreak(streak, "2026-11-24");
  assert.equal(streak.current, 1);
  streak = updateStreak(streak, "2026-11-25");
  assert.equal(streak.current, 2);
  streak = updateStreak(streak, "2026-11-25");
  assert.equal(streak.current, 2);
  streak = updateStreak(streak, "2026-11-28");
  assert.equal(streak.current, 1);
  assert.equal(streak.best, 2);
});

test("streakSummary reports todayDone and stale streaks as zero", () => {
  assert.deepEqual(streakSummary(null, "2026-11-25"), {
    current: 0,
    best: 0,
    todayDone: false,
  });
  const active = { current: 3, best: 5, lastDay: "2026-11-25" };
  const summary = streakSummary(active, "2026-11-25");
  assert.equal(summary.current, 3);
  assert.equal(summary.todayDone, true);
  assert.equal(streakSummary(active, "2026-11-28").current, 0);
});

test("nextCountdownStep maps time to 3-2-1", () => {
  assert.equal(nextCountdownStep(2500), 3);
  assert.equal(nextCountdownStep(1500), 2);
  assert.equal(nextCountdownStep(500), 1);
  assert.equal(nextCountdownStep(0), null);
});

test("notebook helpers produce plain JSON shapes", () => {
  const set = createNotebookSet("Bộ của tôi");
  assert.ok(set.id.startsWith("set-"));
  assert.deepEqual(JSON.parse(JSON.stringify(set)), set);
  const entry = createNotebookEntry({
    name: "Thế mỏng",
    setId: set.id,
    tags: ["mỏng", " 3 băng "],
    note: "ghi chú",
    balls: { cue: { x: 18, y: 52 }, one: { x: 70, y: 34 }, two: { x: 82, y: 70 } },
    shot: { force: 60 },
  });
  assert.equal(entry.tags.length, 2);
  assert.equal(entry.shot.force, 60);
  assert.ok(entry.id.startsWith("entry-"));
  assert.ok(entryMatchesQuery(entry, "mỏng"));
  assert.ok(entryMatchesQuery(entry, "3 băng"));
  assert.ok(!entryMatchesQuery(entry, "xoáy"));
});

const runExample = (example) =>
  simulatePhysicsShot(
    structuredClone({
      balls: example.balls,
      ...CURRENT_SHOT,
      ...example.shot,
      ...WORLD_PHYSICS,
    }),
  );
const usable = bosoDoc.systems.filter(isPlayable);

test("every boso example scores deterministically under CURRENT_SHOT", () => {
  assert.ok(usable.length >= 4);
  for (const system of usable) {
    assert.ok(system.examples.length >= 8, system.id);
    for (const example of system.examples) {
      const first = runExample(example);
      assert.equal(
        JSON.stringify(runExample(example).final),
        JSON.stringify(first.final),
        `${example.id} final differs`,
      );
      assert.equal(
        JSON.stringify(replayPhysicsShot(first).final),
        JSON.stringify(first.final),
        `${example.id} replay mismatch`,
      );
      const carom = caromResult(first.events);
      assert.equal(carom.scored, example.expected.scored, `${example.id} scored`);
      assert.equal(carom.cushions, example.expected.cushions, `${example.id} cushions`);
    }
  }
});

test("every boso example really follows its system: equation, route, spin, no kiss", () => {
  for (const system of usable)
    for (const example of system.examples) {
      const { start, aim, arrival } = example.numbers;
      const own = atEp(system, example.shot.english);
      const solved = evaluateFormulaTemplate(own.formulaTemplate, { start, aim });
      assert.ok(Math.abs(solved.result - arrival) < 1e-9, `${example.id}: phép tính sai`);
      assert.ok(
        tableLevels(system).includes(Math.abs(example.shot.english)),
        `${example.id}: ép phê ngoài mức của bàn mô phỏng`,
      );
      assert.ok(example.name.startsWith(formulaText(own, example.numbers)), example.id);
      const route = cueRoute(runExample(example));
      assert.equal(route.kiss, false, `${example.id}: có đá bi`);
      const measured = measureRoute(system, route);
      assert.ok(measured, `${example.id}: sai thứ tự băng`);
      assert.equal(measured.orientation, example.orientation, example.id);
      assert.equal(measured.spinOk, true, `${example.id}: ép phê không thuận`);
      const { aim: unit, fit } = system.tolerance;
      const off = (key, limit) =>
        assert.ok(
          Math.abs(measured[key] - example.numbers[key]) <= limit,
          `${example.id}: ${key} mô phỏng ${measured[key]}, thẻ ghi ${example.numbers[key]}`,
        );
      off("start", unit);
      off("aim", unit);
      off("arrival", fit);
    }
});

test("free layouts score with the shot written on their card", () => {
  assert.ok(bosoDoc.layouts.length >= 5);
  for (const layout of bosoDoc.layouts) {
    assert.doesNotThrow(() => assertPlayableLayout(layout.balls), layout.id);
    const shot = runExample(layout);
    const carom = caromResult(shot.events);
    assert.equal(carom.scored, true, layout.id);
    assert.equal(carom.cushions, layout.expected.cushions, layout.id);
    assert.match(layout.notes, new RegExp(`Lực ${layout.shot.force}`));
  }
});

test("systems without a source are drafts and carry no examples", () => {
  for (const system of bosoDoc.systems)
    if (!system.sources?.length)
      assert.equal(system.examples?.length || 0, 0, system.id);
  for (const system of bosoDoc.systems.filter((item) => item.scales))
    assert.ok(system.sources.length, system.id);
});

test("validateBosoDoc catches missing sources, broken scales and incomplete lessons", () => {
  const broken = structuredClone(bosoDoc);
  broken.schemaVersion = 1;
  broken.systems[0].scales.aim[0].read = "đoán";
  broken.systems[0].route = ["long-top"];
  broken.systems[0].tolerance = {};
  broken.systems[0].corrections[0].points = [[50, 0], [40, 2]];
  broken.courses[0].sources = [];
  broken.courses[0].lessons[0].compute = [];
  broken.courses[0].lessons[1].play = [99];
  const text = validateBosoDoc(broken).join("\n");
  for (const expected of [
    /schemaVersion phải là 2/,
    /thiếu cách đọc/,
    /hai tới bốn băng/,
    /mức sai số/,
    /mốc tăng dần/,
    /Thiếu nguồn/,
    /thiếu câu tính/,
    /thế bi 99 không tồn tại/,
  ])
    assert.match(text, expected);
  assert.deepEqual(validateBosoDoc(null), ["File boso không hợp lệ"]);
});

test("the Bộ 50 course has six complete lessons with correct answers", () => {
  const [course] = bosoDoc.courses;
  assert.equal(course.lessons.length, 6);
  const system = bosoDoc.systems.find((item) => item.id === course.systemId);
  assert.deepEqual(validateCourse(course, system), []);
  // Mỗi bài có thế đánh thử không lặp trong cùng bài.
  for (const lesson of course.lessons)
    assert.equal(new Set(lesson.play).size, lesson.play.length, lesson.id);
});

test("boso examples do not overlap balls or leave the table", () => {
  for (const system of bosoDoc.systems)
    for (const example of system.examples || []) {
      assert.deepEqual(validateBosoExample(example), []);
      assert.doesNotThrow(() => assertPlayableLayout(example.balls), example.id);
    }
});

test("profile API round-trips notebook and gamification", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "3c-boso-test-"));
  let server = createAppServer({ storageDirectory: directory });
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const url = () => `http://127.0.0.1:${server.address().port}/api/profile`;
  const profile = await (await fetch(url())).json();
  profile.notebook = {
    sets: [createNotebookSet("Bộ số của tôi")],
    entries: [
      createNotebookEntry({
        name: "Thế mỏng",
        setId: "set-1",
        tags: ["mỏng"],
        balls: { cue: { x: 18, y: 52 }, one: { x: 70, y: 34 }, two: { x: 82, y: 70 } },
      }),
    ],
  };
  profile.gamification = {
    streak: { current: 2, best: 5, lastDay: "2026-11-25" },
    countdown: false,
    counters: { shots: 10, scores: 4, examplesPlayed: 2, lessonsDone: 1 },
  };
  const saved = await fetch(url(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  assert.equal(saved.status, 200);
  await new Promise((resolve) => server.close(resolve));
  server = createAppServer({ storageDirectory: directory });
  await new Promise((resolve) => server.listen(0, resolve));
  const loaded = await (await fetch(url())).json();
  assert.equal(loaded.notebook.entries[0].name, "Thế mỏng");
  assert.equal(loaded.gamification.streak.best, 5);
});

test("profile PUT without new fields still succeeds", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "3c-boso-compat-"));
  const server = createAppServer({ storageDirectory: directory });
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const url = () => `http://127.0.0.1:${server.address().port}/api/profile`;
  const response = await fetch(url(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bookmarks: [], progress: {}, attempts: [], shots: [] }),
  });
  assert.equal(response.status, 200);
});
