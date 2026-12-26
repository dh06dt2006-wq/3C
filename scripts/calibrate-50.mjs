/**
 * So điểm trúng của engine với công thức Bộ 50 trên ba nhóm cặp số.
 *   node scripts/calibrate-50.mjs            in kết quả hiện tại
 *   node scripts/calibrate-50.mjs --search   dò hệ số băng và xoáy tốt nhất
 * Khi có số đo bàn thật, sửa DIAMOND_INSET hoặc REFERENCE rồi chạy lại.
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { TABLE_PROFILES_V6 } from "../physics/engine.mjs";
import { cueRoute, measureRoute, runShot } from "../physics/route.mjs";
import { positionOf, railPointAt, solveSystem } from "../ui/boso-solver.mjs";

const doc = JSON.parse(
  await readFile(new URL("../data/boso.json", import.meta.url), "utf8"),
);
export const BO_50 = doc.systems.find((system) => system.id === "bo-50");
export const REFERENCE = { force: 60, english: 2 };
const pairs = (starts, arrivals) =>
  starts.flatMap((start) =>
    arrivals
      .map((arrival) => ({ start, aim: start - arrival, arrival }))
      .filter(({ aim }) => aim >= 5 && aim <= 60),
  );
export const GRIDS = {
  standard: pairs([35, 40, 45, 50], [10, 20, 30, 40]),
  holdout: pairs([37.5, 42.5, 47.5], [15, 25, 35]),
  extended: pairs([60, 70], [10, 20, 30, 40]),
};

/** Đánh đúng tia start→aim khi không có bi nào cản; trả độ lệch điểm trúng. */
export function deviation({ start, aim, arrival }, options = {}) {
  const { force, english, profile } = {
    ...REFERENCE,
    profile: "tournament",
    ...options,
  };
  const from = positionOf(BO_50.scales.start, start),
    to = positionOf(BO_50.scales.aim, aim);
  const a = railPointAt(from.rail, from.position),
    b = railPointAt(to.rail, to.position);
  const at = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  let t = 0.15;
  while (at(t).x < 3 || at(t).y > 94) t += 0.01;
  const cue = at(t);
  const solved = solveSystem({ system: BO_50, origin: cue, arrival });
  if (!solved.ok) return null;
  const shot = runShot(
    { cue, one: { x: 1.5, y: 4 }, two: { x: 1.5, y: 9 } },
    { force, english, targetBall: "one", aimPoint: solved.aimPoint },
    profile,
  );
  const measured = measureRoute(BO_50, cueRoute(shot));
  return measured?.arrival === undefined ? null : measured.arrival - arrival;
}
export function evaluateGrid(grid, options) {
  const gaps = grid.map((pair) => deviation(pair, options));
  const valid = gaps.filter((gap) => gap !== null);
  return {
    count: grid.length,
    missed: gaps.length - valid.length,
    rms: Math.sqrt(valid.reduce((sum, g) => sum + g * g, 0) / valid.length),
    max: Math.max(...valid.map(Math.abs)),
  };
}

const show = (name, r) =>
  console.log(
    `${name.padEnd(10)} lệch hiệu dụng ${r.rms.toFixed(2)} · lớn nhất ${r.max.toFixed(2)} · không đủ ba băng ${r.missed}/${r.count}`,
  );
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  for (const [name, grid] of Object.entries(GRIDS))
    show(name, evaluateGrid(grid));
  if (process.argv.includes("--search")) {
    const found = [];
    for (const cushionRestitution of [0.81, 0.82, 0.83, 0.84, 0.85])
      for (const spinDecay of [0.05, 0.1, 0.15, 0.2])
        for (const force of [55, 60, 65]) {
          const profile = {
            ...TABLE_PROFILES_V6.tournament,
            cushionRestitution,
            spinDecay,
          };
          const standard = evaluateGrid(GRIDS.standard, { profile, force });
          if (!standard.missed)
            found.push({ cushionRestitution, spinDecay, force, standard });
        }
    found.sort((a, b) => a.standard.max - b.standard.max);
    for (const { standard, ...values } of found.slice(0, 5))
      show(JSON.stringify(values), standard);
  }
}
