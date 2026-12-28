/**
 * Sinh thế bi cho data/boso.json (ví dụ) và data/quiz.json (luyện mắt).
 * Mỗi thế được engine kiểm chứng: đúng thứ tự băng, đúng số của bộ số, ghi
 * điểm và không đá bi. Chạy lại sau khi hiệu chỉnh engine: node scripts/generate-layouts.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import { atEp, formulaText, isPlayable } from "../ui/boso-model.mjs";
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

/** Mỗi bộ thêm sau dùng hạt giống riêng, nên thế của các bộ trước không đổi. */
const seeded = (seed) => () =>
  (seed = (seed * 16807) % 2147483647) / 2147483647;
const first = layoutMaker(seeded(20261226));
const { between } = first;
const r1 = (v) => Math.round(v * 10) / 10;

function collect(system, count, { railFirst, ballFirst } = first) {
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
const formula = (system, item) =>
  formulaText(atEp(system, item.shot.english), item.numbers);
const describe = (item) =>
  item.shot.aimPoint ? "đánh băng trước" : "chạm bi vàng trước";

function toExample(system, item, index) {
  return {
    id: `${system.id}-vd${index + 1}`,
    name: `${formula(system, item)} · ${describe(item)}`,
    notes: `Điểm đầu ${vi(item.numbers.start)}, đánh vào ${vi(item.numbers.aim)}, bi về ${vi(item.numbers.arrival)}. Ép phê thuận ${Math.abs(item.shot.english)} EP, lực ${item.shot.force}.`,
    orientation: item.orientation,
    balls: item.balls,
    numbers: item.numbers,
    shot: item.shot,
    expected: { scored: true, cushions: item.cushions },
  };
}
/** Cú ghi điểm tốt nhất của một thế không hợp bộ số nào, hoặc null. */
function offSystem(balls, usable, dense) {
  // Chỉ cần một cú theo bộ số mà ghi điểm là loại, nên thử phần này trước.
  for (const config of dense) {
    const route = cueRoute(runShot(balls, config));
    if (route.scored && classifyShot(route, usable).verdict !== "none")
      return null;
  }
  const advice = advisePosition({ balls, systems: usable });
  const top = advice.options[0];
  return !top || advice.systemCount || top.kissRisk || top.robust < 2
    ? null
    : { balls, shot: top.shot, why: top.reasons.at(-1) };
}
/** Giữ các thế đang có nếu vẫn không hợp bộ nào, thiếu thì bốc thêm. */
function noSystemLayouts(count, known) {
  const usable = doc.systems.filter(isPlayable);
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
  const add = (balls, id) => {
    const item = apart(balls, 25) && offSystem(balls, usable, dense);
    if (!item) return;
    list.push({ id, ...item });
    console.log(`  không bộ số: ${list.length}/${count}`);
  };
  for (const { id, balls } of known) add(balls, id);
  console.log(`  giữ được ${list.length}/${known.length} thế không bộ số cũ`);
  while (list.length < count)
    add({
      cue: tidy({ x: between(8, 92), y: between(12, 88) }),
      one: tidy({ x: between(8, 92), y: between(12, 88) }),
      two: tidy({ x: between(8, 92), y: between(12, 88) }),
    });
  return list.slice(0, count);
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

/**
 * Chia kho của một bộ thêm sau: thế mẫu có cả hai kiểu cú, đánh băng trước đứng
 * đầu vì không phải lo độ dày; phần còn lại để luyện mắt.
 */
function split(items, shown) {
  const rails = items
    .filter((item) => item.shot.aimPoint)
    .slice(0, Math.round(shown * 0.4));
  const balls = items
    .filter((item) => !item.shot.aimPoint)
    .slice(0, shown - rails.length);
  const chosen = [...rails, ...balls];
  if (!rails.length || chosen.length < shown)
    throw new Error("Thiếu một kiểu cú trong kho thế mẫu");
  return [chosen, items.filter((item) => !chosen.includes(item))];
}
/** [bộ số, số thế mẫu, số thế luyện mắt, hạt giống riêng] */
const PLAN = [
  ["bo-50", 14, 22],
  ["plus-system", 8, 14],
  ["tuzul-ngan", 10, 10, 20261228],
  ["tuzul-goc", 10, 10, 20261229],
];
const quizOf = {};
const oldNone = JSON.parse(await readFile(quizPath, "utf8")).items.filter(
  (item) => item.answer.systemId === null,
);
let none;
for (const [id, shown, asked, seed] of PLAN) {
  // Kho "không bộ số" bốc tiếp hạt giống chung, ngay sau hai bộ đầu.
  if (seed) none ??= noSystemLayouts(14, oldNone);
  const maker = seed ? layoutMaker(seeded(seed)) : first;
  const items = collect(systems[id], shown + asked, maker);
  const [examples, rest] = seed
    ? split(items, shown)
    : [items.slice(0, shown), items.slice(shown)];
  systems[id].examples = examples.map((item, i) =>
    toExample(systems[id], item, i),
  );
  quizOf[id] = rest.map((item) => ({ systemId: id, ...item }));
}
/**
 * Kết quả ôn tập và đáp án của huấn luyện viên lưu theo mã thế, nên mã không
 * bao giờ chuyển sang thế khác: thế không bộ số giữ mã cũ, thế mới lấy mã sau.
 */
const code = (n) => `the-${String(n).padStart(2, "0")}`;
const numbered = (items, from) =>
  items.map((item, i) => ({ ...item, id: code(from + i) }));
const coded = [
  ...numbered([...quizOf["bo-50"], ...quizOf["plus-system"]], 1),
  ...numbered([...quizOf["tuzul-ngan"], ...quizOf["tuzul-goc"]], 51),
];
let last = Math.max(
  ...[...coded, ...none.filter((item) => item.id)].map((item) =>
    Number(item.id.slice(4)),
  ),
);
for (const item of none)
  coded.push({ ...item, id: item.id || code(++last), systemId: null });
coded.sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4)));
const quiz = coded.map((item) => ({
  id: item.id,
  balls: item.balls,
  shot: item.shot,
  answer: {
    systemId: item.systemId,
    numbers: item.numbers || null,
    orientation: item.orientation || null,
    why:
      item.why ||
      `${formula(systems[item.systemId], item)}, ${describe(item)}, ép phê thuận`,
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
  `${PLAN.map(([id, shown]) => `${systems[id].name}: ${shown} ví dụ`).join(", ")}; luyện mắt: ${quiz.length} thế`,
);
