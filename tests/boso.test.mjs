import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  railToPoint,
  formatRailValue,
  parseRailValue,
  evaluateFormulaTemplate,
  aimPointFromLabels,
  mergeBosoSystems,
  flattenBosoSystem,
  validateBosoDoc,
  validateBosoSystem,
  validateBosoExample,
  validateLesson,
  updateStreak,
  streakSummary,
  nextCountdownStep,
  createNotebookSet,
  createNotebookEntry,
  entryMatchesQuery,
} from "../ui/boso-model.mjs";
import { simulatePhysicsShot } from "../physics/engine.mjs";
import { replayPhysicsShot } from "../physics/engine.mjs";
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

test("evaluateFormulaTemplate rejects two missing values and bad ops", () => {
  const t = [
    { kind: "value", roleId: "a" },
    { kind: "operator", op: "+" },
    { kind: "value", roleId: "b" },
  ];
  assert.equal(evaluateFormulaTemplate(t, {}).ok, false);
  assert.equal(
    evaluateFormulaTemplate(
      [{ kind: "value", roleId: "a" }, { kind: "operator", op: "^" }],
      { a: "1" },
    ).ok,
    false,
  );
});

test("aimPointFromLabels resolves role+value to a coordinate", () => {
  const system = bosoDoc.systems[0];
  const point = aimPointFromLabels(system.railLabels, "aimPoint", "4");
  assert.deepEqual(point, { x: 100, y: 50 });
  assert.equal(aimPointFromLabels(system.railLabels, "aimPoint", "99"), null);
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
      balls: { cue: { x: 5, y: 5 }, one: { x: 5, y: 5 } },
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

test("every boso example scores deterministically under CURRENT_SHOT", () => {
  const examples = bosoDoc.systems.flatMap((system) => system.examples || []);
  assert.ok(examples.length >= 5);
  for (const example of examples) {
    // shot.side (boso scale) maps to engine english.
    const { side, ...rest } = example.shot;
    const options = {
      balls: structuredClone(example.balls),
      ...rest,
      english: side,
      aimPoint: example.aimPoint,
      ...CURRENT_SHOT,
      ...WORLD_PHYSICS,
    };
    const first = simulatePhysicsShot(structuredClone(options));
    const second = simulatePhysicsShot(structuredClone(options));
    assert.equal(
      JSON.stringify(first.events),
      JSON.stringify(second.events),
      `${example.id} events differ`,
    );
    assert.equal(
      JSON.stringify(first.final),
      JSON.stringify(second.final),
      `${example.id} final differs`,
    );
    const replay = replayPhysicsShot(first);
    assert.equal(
      JSON.stringify(replay.final),
      JSON.stringify(first.final),
      `${example.id} replay mismatch`,
    );
    const carom = caromResult(first.events);
    assert.equal(
      carom.scored,
      example.expected.scored,
      `${example.id} scored mismatch`,
    );
    assert.equal(
      carom.cushions,
      example.expected.cushions,
      `${example.id} cushion count mismatch`,
    );
  }
});

test("boso examples do not overlap balls or leave the table", () => {
  for (const system of bosoDoc.systems)
    for (const example of system.examples || [])
      assert.deepEqual(validateBosoExample(example), []);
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
