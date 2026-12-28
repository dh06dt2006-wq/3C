/**
 * So công thức của từng bộ số với engine: đánh thẳng từng cặp số khi không có
 * bi nào cản, rồi đo bi chủ về lệch bao nhiêu. Bộ mà gần như không cặp số nào
 * về trong mức `fit` thì để `simulated: false` trong data/boso.json, tức chỉ
 * dùng để tính số; `tableEp` ghi các mức ép phê mà mô phỏng chạy được.
 *   node scripts/calibrate-systems.mjs
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { cueRoute, runShot } from "../physics/route.mjs";
import { atEp } from "../ui/boso-model.mjs";
import {
  aimAt,
  positionOf,
  railPointAt,
  scaleRange,
  valueAt,
} from "../ui/boso-solver.mjs";

const inside = (p) => p.x > 3 && p.x < 97 && p.y > 5 && p.y < 95;
/** Điểm trúng đo được: lần chạm băng đầu tiên trên băng của thang điểm trúng. */
function landing(system, rails) {
  const { arrival } = system.scales;
  const step = rails
    .slice(system.route.length - 1)
    .find((item) => item.rail === arrival[0].rail);
  if (!step) return null;
  const along = arrival[0].rail.startsWith("long")
    ? (step.at.x / 100) * 8
    : (step.at.y / 100) * 4;
  return valueAt(arrival, step.rail, along);
}

/** Các băng bi chủ chạm khi bi vàng được gác ở chỗ không cản đường. */
function railsAlone(cue, shot) {
  for (const x of [1.6, 98.4])
    for (const y of [3.2, 50, 96.8]) {
      if (Math.hypot((x - cue.x) * 2, y - cue.y) < 12) continue;
      const { steps, leg } = cueRoute(runShot({ cue, one: { x, y } }, shot));
      if (!steps.slice(0, 5).some((step) => step.kind === "ball"))
        return leg?.rails || [];
    }
  return [];
}
/** Độ lệch điểm trúng của một cặp số, null khi bi không đi đúng đường băng. */
export function deviation(base, { start, arrival, ep }) {
  const system = atEp(base, ep);
  const [low, high] = scaleRange(system.scales.aim);
  const from = positionOf(system.scales.start, start);
  if (!from) return undefined;
  const a = railPointAt(from.rail, from.position);
  // Điểm đánh khớp công thức cho đúng cặp điểm đầu, điểm trúng này.
  let best = null;
  for (let aim = low; aim <= high + 1e-9; aim += 0.5) {
    const to = positionOf(system.scales.aim, aim);
    const b = railPointAt(to.rail, to.position);
    const at = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    let t = 0.12;
    while (!inside(at(t)) && t < 0.6) t += 0.01;
    const read = aimAt({ system, origin: at(t), aim });
    const gap = read && Math.abs(read.arrival - arrival);
    if (read && (!best || gap < best.gap)) best = { gap, read, cue: at(t) };
  }
  if (!best || best.gap > 0.6) return undefined;
  const rails = railsAlone(best.cue, {
    force: system.conditions.force,
    english: ep * (system.conditions.runningSide === "left" ? -1 : 1),
    targetBall: "one",
    cutAngle: 0,
    vertical: system.conditions.vertical || 0,
    aimPoint: best.read.aimPoint,
  });
  const ok = system.route.every((rail, i) => rails[i]?.rail === rail);
  const value = ok ? landing(system, rails) : null;
  return value === null ? null : value - best.read.arrival;
}

/** Quét điểm đầu trong vùng chuẩn và điểm trúng ở nửa dễ đánh của thang. */
export function measure(system, ep) {
  const [low, high] = system.conditions.standardStart;
  const [zero, top] = scaleRange(system.scales.arrival);
  const spread = (a, b, count) =>
    Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1));
  const gaps = [];
  for (const start of spread(low, high, 5))
    for (const arrival of spread(
      zero + (top - zero) * 0.1,
      zero + (top - zero) * 0.6,
      5,
    )) {
      const gap = deviation(system, { start, arrival, ep });
      if (gap !== undefined) gaps.push(gap);
    }
  const valid = gaps.filter((gap) => gap !== null);
  const mean = valid.reduce((sum, gap) => sum + gap, 0) / valid.length;
  const share = (limit) =>
    valid.filter((gap) => Math.abs(gap) <= limit).length / gaps.length;
  return {
    fit: share(system.tolerance.fit),
    near: share(system.tolerance.near),
    count: gaps.length,
    missed: gaps.length - valid.length,
    mean,
    rms: Math.sqrt(valid.reduce((sum, g) => sum + g * g, 0) / valid.length),
    max: Math.max(...valid.map(Math.abs)),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const doc = JSON.parse(
    await readFile(new URL("../data/boso.json", import.meta.url), "utf8"),
  );
  for (const system of doc.systems.filter((s) => s.scales)) {
    const [low, high] = system.conditions.ep;
    for (let ep = low; ep <= high; ep++) {
      const r = measure(system, ep);
      const percent = (value) => `${Math.round(value * 100)}%`;
      console.log(
        `${system.name} · ${ep} EP${system.simulated === false ? " (chỉ tính số)" : ""}: khớp ${percent(r.fit)}, gần đúng ${percent(r.near)}, lệch trung bình ${r.mean.toFixed(2)}, hiệu dụng ${r.rms.toFixed(2)}, lớn nhất ${r.max.toFixed(2)}, sai đường băng ${r.missed}/${r.count}`,
      );
    }
  }
}
