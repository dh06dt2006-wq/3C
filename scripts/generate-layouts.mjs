/**
 * Sinh thế bi cho data/boso.json (ví dụ) và data/quiz.json (luyện mắt).
 * Mỗi thế được engine kiểm chứng: đúng thứ tự băng, đúng số của bộ số, ghi
 * điểm và không đá bi. Chạy lại sau khi hiệu chỉnh engine: node scripts/generate-layouts.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { ORIENTATIONS } from "../ui/boso-solver.mjs";
import { apart, layoutMaker, tidy, verify } from "../physics/layouts.mjs";
import { cueRoute, runShot } from "../physics/route.mjs";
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
const { between, railFirst, ballFirst } = layoutMaker(random);
const r1 = (v) => Math.round(v * 10) / 10;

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
