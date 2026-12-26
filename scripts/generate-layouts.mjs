/**
 * Sinh thế bi cho data/boso.json (ví dụ) và data/quiz.json (luyện mắt).
 * Mỗi thế được engine kiểm chứng: đúng thứ tự băng, đúng số của bộ số, ghi
 * điểm và không đá bi. Chạy lại sau khi hiệu chỉnh engine: node scripts/generate-layouts.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import {
  ORIENTATIONS,
  flipPoint,
  positionOf,
  railPointAt,
  solveSystem,
} from "../ui/boso-solver.mjs";
import {
  cueRoute,
  measureRoute,
  runShot,
  solveBallFirst,
} from "../physics/route.mjs";
import {
  advisePosition,
  classifyShot,
  systemCandidates,
} from "../physics/system-advisor.mjs";

const bosoPath = new URL("../data/boso.json", import.meta.url);
const quizPath = new URL("../data/quiz.json", import.meta.url);
const doc = JSON.parse(await readFile(bosoPath, "utf8"));
const systems = Object.fromEntries(doc.systems.map((s) => [s.id, s]));

let seed = 20261226;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + (b - a) * random();
const pick = (list) => list[Math.floor(random() * list.length)];
const r1 = (v) => Math.round(v * 10) / 10;
const tidy = (p) => ({ x: r1(p.x), y: r1(p.y) });
const cm = (a, b) => Math.hypot((a.x - b.x) * 2.84, (a.y - b.y) * 1.42);
const inside = (p) => p.x > 2.5 && p.x < 97.5 && p.y > 5 && p.y < 95;
const apart = (balls, gap = 11) =>
  cm(balls.cue, balls.one) > gap &&
  cm(balls.cue, balls.two) > gap &&
  cm(balls.one, balls.two) > gap;
const FAR = { one: { x: 97, y: 6 }, two: { x: 97, y: 16 } };

/** Các điểm trên đường bi chủ sau lần chạm băng thứ ba. */
function tail(shot) {
  const third = shot.events.filter(
    (e) => e.type === "cushion" && e.ball === 0,
  )[2];
  if (!third) return [];
  return shot.frames
    .filter((f) => f.time > third.time + 0.15)
    .map((f) => ({ x: f.x, y: f.y }));
}
/** Dời điểm ngắm dọc theo băng của nó, không ra ngoài bàn. */
const slide = (p, d) => {
  const long = p.y === 0 || p.y === 100;
  const clamp = (v) => Math.max(0, Math.min(100, v));
  return long ? { ...p, x: clamp(p.x + d) } : { ...p, y: clamp(p.y + d * 2) };
};
/** Kiểm lại một thế đã làm tròn; trả bản ghi hoặc null. */
function verify(system, balls, shot, orientation) {
  const result = runShot(balls, shot);
  const route = cueRoute(result);
  if (!result.settled || !route.scored || route.kiss) return null;
  const measured = measureRoute(system, route);
  if (
    !measured ||
    measured.residual === null ||
    !measured.spinOk ||
    measured.orientation !== orientation.id
  )
    return null;
  const unit = system.decimals ? 0.5 : 1;
  const start = Math.round(measured.start / unit) * unit,
    aim = Math.round(measured.aim / unit) * unit;
  const plus = system.formulaTemplate[1].op === "+";
  const arrival = plus ? start + aim : start - aim;
  const { aim: aimLimit, fit } = system.tolerance;
  if (
    Math.abs(measured.start - start) > aimLimit ||
    Math.abs(measured.aim - aim) > aimLimit ||
    Math.abs(measured.arrival - arrival) > fit
  )
    return null;
  // Bền với sai lệch nhỏ: ít nhất 2/4 phép thử vẫn ghi điểm.
  const nudges = [
    { force: shot.force - 3 },
    { force: shot.force + 3 },
    ...[-0.7, 0.7].map((d) =>
      shot.aimPoint
        ? { aimPoint: slide(shot.aimPoint, d) }
        : { cutAngle: shot.cutAngle + d },
    ),
  ];
  const stable = nudges.filter(
    (n) => cueRoute(runShot(balls, { ...shot, ...n })).scored,
  ).length;
  if (stable < 2) return null;
  return {
    numbers: { start, aim, arrival },
    cushions: route.steps.filter((s) => s.kind === "rail").length,
  };
}

function railFirst(system, orientation) {
  const start = pick(system.id === "bo-50" ? [40, 45, 50, 60] : [3, 4, 5]);
  const aim = pick(system.id === "bo-50" ? [10, 15, 20, 25, 30] : [2, 3, 4]);
  const from = positionOf(system.scales.start, start),
    to = positionOf(system.scales.aim, aim);
  const a = railPointAt(from.rail, from.position),
    b = railPointAt(to.rail, to.position);
  const t = between(0.15, 0.6);
  const cue = tidy({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  if (!inside(cue)) return null;
  const arrival = system.id === "bo-50" ? start - aim : start + aim;
  const solved = solveSystem({ system, origin: cue, arrival });
  if (!solved.ok) return null;
  const shot = {
    targetBall: "one",
    cutAngle: 0,
    force: system.conditions.force + 5,
    english: solved.spinSide * 2,
    vertical: 0,
    delivery: "Vừa",
    aimPoint: { x: r1(solved.aimPoint.x), y: r1(solved.aimPoint.y) },
  };
  const path = tail(runShot({ cue, ...FAR }, shot));
  if (path.length < 12) return null;
  for (let k = 0; k < 14; k++) {
    const i = Math.floor(between(3, path.length * 0.55));
    const one = tidy({
      x: path[i].x + between(-1.6, 1.6),
      y: path[i].y + between(-3.2, 3.2),
    });
    const two = tidy({
      x: one.x + between(-14, 14),
      y: one.y + between(-26, 26),
    });
    const balls = { cue, one, two };
    if (!inside(one) || !inside(two) || !apart(balls)) continue;
    const checked = verify(system, balls, shot, ORIENTATIONS[0]);
    if (checked) return mirror({ balls, shot, ...checked }, orientation);
  }
  return null;
}
function ballFirst(system, orientation) {
  const bo50 = system.id === "bo-50";
  const one = tidy(
    bo50
      ? { x: between(10, 40), y: between(35, 78) }
      : { x: between(40, 80), y: between(35, 80) },
  );
  const cue = tidy({
    x: one.x - between(-2, 14),
    y: one.y + between(10, 40),
  });
  if (!inside(cue) || cm(cue, one) < 12) return null;
  const arrival = bo50 ? pick([10, 20, 30, 40]) : pick([5, 6, 7]);
  const solved = solveBallFirst({
    system,
    balls: { cue, one, two: FAR.one },
    arrival,
    orientation: ORIENTATIONS[0],
    force: 75,
    ep: 2,
    spinSide: system.conditions.runningSide === "right" ? 1 : -1,
  });
  if (!solved.ok || solved.kiss) return null;
  const shot = {
    targetBall: "one",
    cutAngle: r1(solved.config.cutAngle),
    force: 75,
    english: solved.config.english,
    vertical: 0,
    delivery: "Vừa",
    aimPoint: null,
  };
  const path = tail(solved.shot);
  if (path.length < 6) return null;
  for (let k = 0; k < 10; k++) {
    const i = Math.floor(between(1, path.length * 0.7));
    const two = tidy({
      x: path[i].x + between(-1.2, 1.2),
      y: path[i].y + between(-2.4, 2.4),
    });
    const balls = { cue, one, two };
    if (!inside(two) || !apart(balls)) continue;
    const checked = verify(system, balls, shot, ORIENTATIONS[0]);
    if (checked) return mirror({ balls, shot, ...checked }, orientation);
  }
  return null;
}
/** Lật thế bi sang hướng khác; lật một trục thì đổi bên ép phê và góc cắt. */
function mirror(item, orientation) {
  const odd = orientation.flipX !== orientation.flipY;
  const flip = (p) => tidy(flipPoint(p, orientation));
  return {
    ...item,
    orientation: orientation.id,
    balls: Object.fromEntries(
      Object.entries(item.balls).map(([id, p]) => [id, flip(p)]),
    ),
    shot: {
      ...item.shot,
      english: odd ? -item.shot.english : item.shot.english,
      cutAngle: odd ? -item.shot.cutAngle || 0 : item.shot.cutAngle,
      aimPoint: item.shot.aimPoint && flip(item.shot.aimPoint),
    },
  };
}

function collect(system, count) {
  const found = [],
    seen = new Map();
  for (let guard = 0; found.length < count && guard < 20000; guard++) {
    // Xen kẽ hai kiểu, không để kiểu nào chiếm quá 65%.
    const rails = found.filter((item) => item.shot.aimPoint).length;
    const cap = Math.ceil(count * 0.65);
    const wantRail =
      rails >= cap ? false : found.length - rails >= cap || guard % 2 === 0;
    const orientation =
      ORIENTATIONS[found.length % 4 === 3 ? 3 : (found.length >> 1) % 3];
    const item = (wantRail ? railFirst : ballFirst)(system, orientation);
    if (!item) continue;
    const key = Object.values(item.numbers).join("-");
    if ((seen.get(key) || 0) >= 2) continue;
    if (!verify(system, item.balls, item.shot, orientation)) continue;
    seen.set(key, (seen.get(key) || 0) + 1);
    found.push(item);
    console.log(`  ${system.id}: ${found.length}/${count} (thử ${guard + 1})`);
  }
  if (found.length < count)
    throw new Error(`${system.id}: chỉ tìm được ${found.length}/${count}`);
  return found;
}
const vi = (value) => String(value).replace(".", ",");
const formula = (system, n) =>
  `${vi(n.start)} ${system.formulaTemplate[1].op} ${vi(n.aim)} = ${vi(n.arrival)}`;
const describe = (item) =>
  item.shot.aimPoint ? "đánh băng trước" : "chạm bi vàng trước";

function toExample(system, item, index) {
  return {
    id: `${system.id}-vd${index + 1}`,
    name: `${formula(system, item.numbers)} · ${describe(item)}`,
    notes: `Điểm đầu ${vi(item.numbers.start)}, đánh vào ${vi(item.numbers.aim)}, bi về ${vi(item.numbers.arrival)}. Ép phê thuận ${Math.abs(item.shot.english)} EP, lực ${item.shot.force}.`,
    orientation: item.orientation,
    balls: item.balls,
    numbers: item.numbers,
    shot: item.shot,
    expected: { scored: true, cushions: item.cushions },
  };
}
function noSystemLayouts(count) {
  const usable = doc.systems.filter((s) => s.scales);
  const dense = systemCandidates(usable).flatMap((c) =>
    c.aimPoint
      ? [c]
      : [
          c,
          { ...c, cutAngle: Math.min(71, c.cutAngle + 1.2) },
          { ...c, english: c.english * 1.5 },
        ],
  );
  const list = [];
  while (list.length < count) {
    const balls = {
      cue: tidy({ x: between(8, 92), y: between(12, 88) }),
      one: tidy({ x: between(8, 92), y: between(12, 88) }),
      two: tidy({ x: between(8, 92), y: between(12, 88) }),
    };
    if (!apart(balls, 25)) continue;
    const advice = advisePosition({ balls, systems: usable });
    const top = advice.options[0];
    if (!top || advice.systemCount || top.kissRisk || top.robust < 2) continue;
    const hidden = dense.some((config) => {
      const route = cueRoute(runShot(balls, config));
      return route.scored && classifyShot(route, usable).verdict !== "none";
    });
    if (hidden) continue;
    list.push({ balls, shot: top.shot, why: top.reasons.at(-1) });
    console.log(`  không bộ số: ${list.length}/${count}`);
  }
  return list;
}

/** Thế tự do giữ nguyên vị trí bi, chỉ tìm lại cú đánh bằng engine hiện tại. */
function refreshLayout(layout) {
  const { options } = advisePosition({
    balls: layout.balls,
    systems: doc.systems,
  });
  const option = options.find((item) => !item.kissRisk) || options[0];
  if (!option) throw new Error(`${layout.id}: không còn cú ghi điểm`);
  const { targetBall, cutAngle, force, english, vertical, delivery, aimPoint } =
    option.shot;
  const shot = {
    targetBall,
    cutAngle: r1(cutAngle),
    force,
    english,
    vertical,
    delivery,
    aimPoint: aimPoint && tidy(aimPoint),
  };
  const route = cueRoute(runShot(layout.balls, shot));
  if (!route.scored) throw new Error(`${layout.id}: làm tròn xong thì trượt`);
  const [first, spin, ...rest] = option.reasons;
  return {
    ...layout,
    name: first
      .replace("Chạm bi vàng trước, rồi", "Bi vàng trước,")
      .replace("Chạm bi đỏ trước, rồi", "Bi đỏ trước,"),
    notes: `${[spin, ...rest].join(". ")}. Lực ${force}.`,
    shot,
    expected: {
      scored: true,
      cushions: route.steps.filter((s) => s.kind === "rail").length,
    },
  };
}
doc.layouts = doc.layouts.map(refreshLayout);
if (process.argv.includes("--layouts")) {
  await writeFile(bosoPath, JSON.stringify(doc, null, 2) + "\n");
  console.log(`Đã dựng lại ${doc.layouts.length} thế tự do`);
  process.exit(0);
}

const bo50 = collect(systems["bo-50"], 14 + 22);
const plus = collect(systems["plus-system"], 8 + 14);
systems["bo-50"].examples = bo50
  .slice(0, 14)
  .map((item, i) => toExample(systems["bo-50"], item, i));
systems["plus-system"].examples = plus
  .slice(0, 8)
  .map((item, i) => toExample(systems["plus-system"], item, i));
const quiz = [
  ...bo50.slice(14).map((item) => ({ systemId: "bo-50", ...item })),
  ...plus.slice(8).map((item) => ({ systemId: "plus-system", ...item })),
  ...noSystemLayouts(14).map((item) => ({ systemId: null, ...item })),
].map((item, index) => ({
  id: `the-${String(index + 1).padStart(2, "0")}`,
  balls: item.balls,
  shot: item.shot,
  answer: {
    systemId: item.systemId,
    numbers: item.numbers || null,
    orientation: item.orientation || null,
    why:
      item.why ||
      `${formula(systems[item.systemId], item.numbers)}, ${describe(item)}, ép phê thuận`,
  },
  // Đáp án do engine dựng. Huấn luyện viên xác nhận trong trang Quản trị.
  labeledBy: null,
  labeledAt: null,
}));
await writeFile(bosoPath, JSON.stringify(doc, null, 2) + "\n");
await writeFile(
  quizPath,
  JSON.stringify({ schemaVersion: 1, items: quiz }, null, 1) + "\n",
);
console.log(
  `Bộ 50: ${systems["bo-50"].examples.length} ví dụ, Plus: ${systems["plus-system"].examples.length} ví dụ, luyện mắt: ${quiz.length} thế`,
);
