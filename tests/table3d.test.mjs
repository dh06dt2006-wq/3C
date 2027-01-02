import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  FREE,
  aimDrill,
  aimRange,
  aimStep,
  aimTolerance,
  canPlace,
  drillsOf,
  firstAim,
  freeControl,
  freeShot,
  isRailFirst,
  judgeDrill,
  placeDrill,
  playDrill,
  randomDrill,
  turnDrill,
  turnedDrill,
} from "../ui/drill-model.mjs";
import {
  ORIENTATIONS,
  aimAt,
  numberNear,
  orientationById,
  railPointAt,
  readAim,
  solveSystem,
} from "../ui/boso-solver.mjs";
import { atEp, isPlayable, predict } from "../ui/boso-model.mjs";
import * as table3d from "../ui/pages/table3d.mjs";
import { diamondPoints } from "../ui/table-mesh.mjs";
import { cuePath, timedCuePath } from "../ui/table-view.mjs";
import { DIAMOND_INSET } from "../ui/boso-solver.mjs";
import { emptyProfile } from "../ui/profile-model.mjs";
import { createAttempt, dailyPlan } from "../ui/skill-model.mjs";

const boso = JSON.parse(
  await readFile(new URL("../data/boso.json", import.meta.url), "utf8"),
);
const systems = boso.systems.filter(isPlayable);
const byId = (id) => systems.find((system) => system.id === id);
const every = (run) => {
  for (const system of systems)
    for (const drill of drillsOf(boso, system.id)) run(drill, system);
};
/** Số giả ngẫu nhiên cố định, để bài kiểm chạy giống nhau mọi lần. */
const seeded = (seed) => () =>
  (seed = (seed * 16807) % 2147483647) / 2147483647;

function makeContext(patch = {}) {
  const state = {
    ...emptyProfile(),
    content: structuredClone(boso),
    ...patch,
  };
  return {
    state,
    escape: (value) => String(value).replace(/</g, "&lt;"),
    systems: () => state.content.systems,
  };
}
const clean = (html, name) => {
  assert.equal(typeof html, "string", name);
  assert.doesNotMatch(html, /undefined|NaN|\[object Object\]/, name);
  return html;
};

test("the right number always plays the verified sample shot and scores", () => {
  every((drill, system) => {
    const answer = aimDrill(drill, system, drill.numbers.aim);
    assert.ok(answer.ok, drill.id);
    assert.deepEqual(answer.shot, drill.shot, drill.id);
    const result = judgeDrill(
      drill,
      system,
      drill.numbers.aim,
      playDrill(drill, answer.shot),
    );
    assert.ok(result.scored && result.correct && !result.kiss, drill.id);
    assert.ok(result.cushions >= 3, drill.id);
    assert.ok(Number.isFinite(result.decidedAt) && result.decidedAt > 0);
  });
});

test("a wrong number is marked wrong and lands away from the target", () => {
  const system = byId("bo-50");
  for (const drill of drillsOf(boso, "bo-50").filter(isRailFirst)) {
    const [low, high] = aimRange(drill, system);
    const aim =
      drill.numbers.aim + 12 <= high
        ? drill.numbers.aim + 12
        : Math.max(low, drill.numbers.aim - 12);
    const { shot, arrival } = aimDrill(drill, system, aim);
    const result = judgeDrill(drill, system, aim, playDrill(drill, shot));
    assert.equal(result.correct, false, drill.id);
    assert.equal(result.off, aim - drill.numbers.aim);
    // Đường bi thật sự đi theo số đã chọn chứ không chỉ báo sai.
    assert.ok(Math.abs(arrival - drill.numbers.arrival) > 8, drill.id);
    if (result.arrival !== null)
      assert.ok(Math.abs(result.arrival - arrival) < 5, drill.id);
  }
});

test("small misses inside the tolerance still count, larger ones do not", () => {
  const system = byId("bo-50");
  const [drill] = drillsOf(boso, "bo-50");
  const judge = (off) => {
    const aim = drill.numbers.aim + off;
    const { shot } = aimDrill(drill, system, aim);
    return judgeDrill(drill, system, aim, playDrill(drill, shot)).correct;
  };
  assert.equal(judge(aimTolerance(system)), true);
  assert.equal(judge(-aimTolerance(system)), true);
  assert.equal(judge(aimTolerance(system) + 1), false);
});

test("every selectable number gives a shot, and the range holds the answer", () => {
  every((drill, system) => {
    const [low, high] = aimRange(drill, system);
    assert.ok(low <= drill.numbers.aim && drill.numbers.aim <= high, drill.id);
    const first = firstAim(drill, system);
    assert.ok(first >= low && first <= high, drill.id);
    // Con trỏ ban đầu không được đứng sẵn ở đáp án.
    assert.ok(
      Math.abs(first - drill.numbers.aim) > aimTolerance(system),
      drill.id,
    );
    const middle = (low + high) / 2;
    for (const aim of [low, middle, high]) {
      const step = aimStep(system);
      const chosen = aimDrill(drill, system, Math.round(aim / step) * step);
      assert.ok(chosen.ok, `${drill.id} ${aim}`);
    }
  });
});

test("aimAt is the inverse of the solver, readAim reads the number back", () => {
  every((drill, base) => {
    if (!isRailFirst(drill)) return;
    const system = atEp(base, drill.shot.english);
    const orientation = orientationById(drill.orientation);
    const origin = drill.balls.cue;
    const { arrival } = drill.numbers;
    const solved = solveSystem({ system, origin, arrival, orientation });
    assert.ok(solved.ok, drill.id);
    const back = aimAt({ system, origin, aim: solved.aim, orientation });
    assert.ok(Math.abs(back.arrival - arrival) < 0.05, drill.id);
    assert.ok(Math.abs(back.start - solved.start) < 0.05, drill.id);
    const read = readAim(system, orientation, origin, back.aimPoint);
    assert.ok(Math.abs(read.aim - solved.aim) < 0.05, drill.id);
    assert.ok(Math.abs(read.start - solved.start) < 0.05, drill.id);
  });
});

test("dragging the mark along the rail snaps to the nearest number", () => {
  const { scales } = byId("bo-50");
  const [segment] = scales.aim;
  for (const orientation of ORIENTATIONS) {
    const exact = railPointAt(
      segment.rail,
      segment.from + Math.sign(segment.to - segment.from) * 2,
      segment.read,
    );
    const point = {
      x: orientation.flipX ? 100 - exact.x : exact.x,
      y: orientation.flipY ? 100 - exact.y : exact.y,
    };
    const near = numberNear(scales.aim, orientation, point, 1);
    assert.equal(near.value, segment.value + 2 * segment.step);
    assert.ok(near.distance < 0.001);
    // Kéo lệch vào lòng bàn vẫn ra số gần nhất.
    const off = { x: point.x, y: point.y < 50 ? 12 : 88 };
    assert.ok(
      Math.abs(numberNear(scales.aim, orientation, off, 1).value - near.value) <
        3,
    );
  }
});

test("a drill turned to another corner still scores with the same numbers", () => {
  every((drill, system) => {
    for (const orientation of ORIENTATIONS) {
      if (orientation.id === drill.orientation) continue;
      const turned = turnDrill(drill, orientation);
      assert.equal(turned.id, null);
      assert.deepEqual(turned.numbers, drill.numbers);
      const { shot } = aimDrill(turned, system, turned.numbers.aim);
      const result = judgeDrill(
        turned,
        system,
        turned.numbers.aim,
        playDrill(turned, shot),
      );
      assert.ok(
        result.scored && result.correct,
        `${drill.id} ${orientation.id}`,
      );
    }
  });
});

test("random layouts are verified by the engine before they are shown", () => {
  const system = byId("bo-50");
  const random = seeded(7);
  let found = 0;
  for (let i = 0; i < 40 && found < 3; i++) {
    const drill = randomDrill(system, { random, tries: 1 });
    if (!drill) continue;
    found++;
    assert.equal(drill.id, null);
    assert.ok(canPlace(drill.balls));
    const { start, aim, arrival } = drill.numbers;
    assert.ok(Math.abs(start - aim - arrival) < 1e-9);
    assert.ok(
      judgeDrill(drill, system, aim, playDrill(drill, drill.shot)).scored,
    );
  }
  assert.equal(found, 3);
  // Bộ khó bày thế thì lấy thế mẫu lật sang góc khác.
  const drills = drillsOf(boso, "plus-system");
  const spare = turnedDrill(drills, { random });
  assert.ok(
    !drills.some(
      (d) => d.orientation === spare.orientation && d.balls === spare.balls,
    ),
  );
  assert.equal(spare.systemId, "plus-system");
});

test("the panel says what each level of english is worth, only for systems on the table", () => {
  const ctx = makeContext();
  const html = clean(table3d.render(ctx, "tuzul-goc"), "Tüzül ¼ bàn");
  const [drill] = drillsOf(boso, "tuzul-goc");
  const ep = Math.abs(drill.shot.english);
  assert.match(html, new RegExp(`${ep} EP, tính ${ep * 5}<`));
  assert.match(html, /<option value="tuzul-ngan"/);
  for (const system of boso.systems.filter((s) => !isPlayable(s)))
    assert.ok(!html.includes(`value="${system.id}"`), system.id);
  // Địa chỉ của bộ chỉ tính số không làm hỏng trang.
  clean(table3d.render(makeContext(), "tuzul-hai-lan"), "bộ không có bàn");
});

test("hand placing keeps to the english levels the table can follow", () => {
  const ctx = makeContext();
  table3d.render(ctx, "tu-dat");
  ctx.state.ban.place.ep = 4;
  ctx.state.ban.place.moved = true;
  ctx.state.ban.systemId = "tuzul-ngan";
  ctx.state.ban.placed = { ok: false, reason: null, numbers: null };
  const html = clean(table3d.render(ctx, "tu-dat"), "tự đặt bi");
  assert.equal(ctx.state.ban.place.ep, 1);
  // Chỉ có một mức thì không bắt chọn, mức đó ghi ngay dưới phép tính.
  assert.doesNotMatch(html, /id="banEp"/);
  assert.match(html, /Ép phê phải 1 EP, tính 5/);
  Object.assign(ctx.state.ban, { systemId: "tuzul-goc" });
  ctx.state.ban.placed = { ok: false, reason: null, numbers: null };
  const quarter = clean(table3d.render(ctx, "tu-dat"), "¼ bàn");
  assert.match(quarter, /<option value="2">2 EP/);
  // Thêm một mức ép phê thì điểm đánh tăng đúng phần giá trị của mức đó.
  const [drill] = drillsOf(boso, "tuzul-goc").filter(isRailFirst);
  const aimAtLevel = (ep) =>
    placeDrill({
      system: byId("tuzul-goc"),
      balls: drill.balls,
      arrival: drill.numbers.arrival,
      ep,
    }).numbers.aim;
  assert.ok(aimAtLevel(2) - aimAtLevel(1) > 2);
});

test("placing the balls by hand gives numbers, a shot, or a reason", () => {
  every((drill, system) => {
    const placed = placeDrill({
      system,
      balls: drill.balls,
      arrival: drill.numbers.arrival,
      first: isRailFirst(drill) ? "rail" : "one",
      ep: Math.abs(drill.shot.english),
    });
    assert.ok(placed.ok, drill.id);
    const { start, aim, arrival } = placed.numbers;
    assert.equal(arrival, drill.numbers.arrival);
    const own = atEp(system, drill.shot.english);
    assert.ok(Math.abs(predict(own, start, aim) - arrival) < 0.02, drill.id);
  });
  const stuck = placeDrill({
    system: byId("bo-50"),
    balls: {
      cue: { x: 20, y: 80 },
      one: { x: 22, y: 20 },
      two: { x: 90, y: 90 },
    },
    arrival: 70,
    first: "one",
  });
  assert.equal(stuck.ok, false);
  assert.ok(stuck.reason.length > 10);
  assert.equal(
    canPlace({
      cue: { x: 50, y: 50 },
      one: { x: 51, y: 50 },
      two: { x: 9, y: 9 },
    }),
    false,
  );
});

test("free layouts are controlled by thickness or by the rail contact", () => {
  const drills = drillsOf(boso, FREE);
  assert.equal(drills.length, boso.layouts.length);
  const kinds = new Set();
  for (const drill of drills) {
    const control = freeControl(drill);
    kinds.add(control.kind);
    const [low, high] = control.range;
    for (const value of [low, control.first, high]) {
      const shot = playDrill(drill, freeShot(drill, value));
      assert.ok(shot.frames.length > 1, drill.id);
    }
    const sample = playDrill(drill, drill.shot);
    const result = judgeDrill(drill, null, null, sample);
    assert.ok(result.scored && result.correct, drill.id);
    assert.equal(result.arrival, null);
  }
  assert.deepEqual([...kinds].sort(), ["cut", "rail"]);
});

test("the cue path keeps its times so the trail can grow with the ball", () => {
  const [drill] = drillsOf(boso, "bo-50");
  const shot = playDrill(drill, drill.shot);
  const timed = timedCuePath(shot);
  for (let i = 1; i < timed.length; i++)
    assert.ok(timed[i].time >= timed[i - 1].time);
  assert.deepEqual(
    cuePath(shot),
    timed.map(({ x, y }) => ({ x, y })),
  );
  assert.ok(timedCuePath(shot, 0.5).at(-1).time <= 0.5);
});

test("the 3D rails carry one diamond per scale mark, set back like the numbers", () => {
  const points = diamondPoints();
  assert.equal(points.length, 7 * 2 + 3 * 2);
  for (const [x, z] of points)
    assert.ok(
      Math.abs(Math.abs(x) - 1.42 - DIAMOND_INSET) < 1e-9 ||
        Math.abs(Math.abs(z) - 0.71 - DIAMOND_INSET) < 1e-9,
    );
});

test("the page renders every mode, and before content has loaded", () => {
  const params = [
    undefined,
    ...systems.map((s) => s.id),
    FREE,
    "ngau-nhien",
    "tu-dat",
    "bo-50-vd3",
    "the-tu-do-5",
    "khong-co",
    "the",
  ];
  for (const param of params) {
    const html = clean(table3d.render(makeContext(), param), String(param));
    assert.match(html, /id="banCanvas"/);
    const early = makeContext({
      content: { systems: [], lessons: [], courses: [], layouts: [] },
    });
    assert.match(table3d.render(early, param), /Chưa tải được/);
  }
});

test("an address opens the right drill, and leaving keeps the place", () => {
  const ctx = makeContext();
  assert.match(table3d.render(ctx, "plus-system-vd2"), /Thế 2\/8/);
  assert.equal(ctx.state.ban.systemId, "plus-system");
  ctx.state.ban.aim = 4;
  // Quay lại bằng mục Bàn 3D trên thanh điều hướng thì giữ thế đang tập.
  assert.match(table3d.render(ctx, undefined), /Thế 2\/8/);
  assert.equal(ctx.state.ban.aim, 4);
  assert.match(table3d.render(ctx, "the-tu-do-2"), /Thế 2\/5/);
  assert.equal(ctx.state.ban.systemId, FREE);
  assert.doesNotMatch(table3d.render(ctx, "the-tu-do-2"), /data-help/);
});

test("the answer stays hidden until the shot has been played", () => {
  const ctx = makeContext();
  table3d.render(ctx, "bo-50-vd1");
  const v = ctx.state.ban;
  const { numbers } = v.drill;
  const roles = () => table3d.tableModel(ctx).marks.map((m) => m.role);
  const shownAim = () =>
    table3d.tableModel(ctx).marks.find((m) => m.role === "aim")?.value;
  // Hiện số: thấy điểm mình chọn và đích, không thấy điểm đầu.
  assert.deepEqual(roles(), ["aim", "arrival"]);
  assert.equal(shownAim(), v.aim);
  assert.notEqual(shownAim(), numbers.aim);
  assert.ok(table3d.tableModel(ctx).ray);
  assert.doesNotMatch(table3d.panelHtml(ctx), /class="equation/);
  v.help = "khong";
  const blind = table3d.tableModel(ctx);
  assert.deepEqual([blind.labels, blind.marks, blind.ray], [[], [], null]);
  assert.equal(blind.aimable, false);
  v.help = "tinh";
  assert.deepEqual(roles(), ["start", "aim", "arrival"]);
  assert.equal(shownAim(), v.aim);
  // Đánh xong thì bàn hiện đường đúng dù đang ở mức nào.
  v.help = "khong";
  v.phase = "xong";
  v.result = judgeDrill(
    v.drill,
    byId("bo-50"),
    v.aim,
    playDrill(v.drill, v.drill.shot),
  );
  assert.equal(shownAim(), numbers.aim);
  assert.match(clean(table3d.panelHtml(ctx), "kết quả"), /Chưa đúng số/);
});

test("a layout from the eye quiz opens on the table with its numbers", async () => {
  const quiz = JSON.parse(
    await readFile(new URL("../data/quiz.json", import.meta.url), "utf8"),
  ).items;
  const item = quiz.find(
    (q) => q.answer?.systemId === "bo-50" || q.systemId === "bo-50",
  );
  assert.ok(item);
  const ctx = makeContext();
  table3d.openDrill(ctx.state, byId("bo-50"), { ...item, ...item.answer });
  const html = clean(table3d.render(ctx, "the"), "câu luyện mắt");
  assert.match(html, /Thế đang mở/);
  assert.deepEqual(ctx.state.ban.drill.balls, item.balls);
});

test("hand-placed balls start from a playable layout for both kinds of shot", () => {
  for (const system of systems)
    for (const first of system.railOnly ? ["rail"] : ["rail", "one"]) {
      const ctx = makeContext();
      ctx.state.ban = table3d.tableState(system.id);
      ctx.state.ban.place.first = first;
      clean(table3d.render(ctx, "tu-dat"), system.id);
      const { placed } = ctx.state.ban;
      assert.ok(placed.ok, `${system.id} ${first}`);
      assert.equal(Boolean(placed.shot.aimPoint), first === "rail");
      const model = table3d.tableModel(ctx);
      assert.deepEqual(model.movable, ["cue", "one", "two"]);
      assert.equal(model.marks.length, 3);
    }
  // Đang chọn "chạm bi vàng trước" mà sang bộ chỉ có cú a băng thì về băng trước.
  const ctx = makeContext();
  ctx.state.ban = table3d.tableState("ba-bang-con");
  ctx.state.ban.place.first = "one";
  table3d.render(ctx, "ba-bang-con");
  const html = clean(table3d.render(ctx, "a-bang-dai"), "a băng");
  assert.match(html, /ở băng thứ hai/);
  assert.equal(ctx.state.ban.place.first, "rail");
  ctx.state.ban.param = undefined;
  assert.doesNotMatch(table3d.render(ctx, "tu-dat"), /data-first/);
});

test("a system the coach just added works without any sample layout", () => {
  const content = structuredClone(boso);
  content.systems.push({
    ...structuredClone(byId("bo-50")),
    id: "bo-rieng",
    name: "Bộ <riêng>",
    examples: [],
  });
  for (const mode of ["mau", "ngau-nhien", "tu-dat"]) {
    const ctx = makeContext({ content });
    ctx.state.ban = { ...table3d.tableState("bo-rieng"), mode };
    const html = clean(table3d.render(ctx, "bo-rieng"), mode);
    assert.match(html, /chưa có thế mẫu/);
    assert.doesNotMatch(html, /<riêng>/);
    Object.assign(ctx.state.ban, { mode, param: undefined });
    clean(table3d.render(ctx, mode === "mau" ? undefined : mode), mode);
    const model = table3d.tableModel(ctx);
    assert.equal(Boolean(model), mode === "tu-dat");
  }
});

test("weak number reading sends the learner to the 3D table", () => {
  const attempts = Array.from({ length: 6 }, (_, i) =>
    createAttempt({
      kind: "ban3d",
      skill: "calculate",
      drillId: `bo-50-vd${i + 1}`,
      systemId: "bo-50",
      score: 0,
      metrics: { aim: 30, off: 5, scored: false },
    }),
  );
  const plan = dailyPlan({
    attempts,
    queue: [],
    progress: {},
    lessons: [],
    day: "2026-12-27",
  });
  assert.ok(plan.some((item) => item.href === "#ban"));
});

test("the result scrolls out from under the pinned table and button bar", () => {
  const phone = { stage: 439, side: false, bar: 60, height: 844 };
  const at = (top, bottom, patch) =>
    table3d.revealOffset({ box: { top, bottom }, ...phone, ...patch });
  // Đang nằm dưới bàn: cuộn ngược lên.
  assert.equal(at(330, 500), 330 - 451);
  // Đã thấy trọn thì đứng yên.
  assert.equal(at(460, 700), 0);
  // Khuất dưới thanh nút: cuộn vừa đủ, và không đẩy tiêu đề chui vào bàn.
  assert.equal(at(600, 790), 790 - 772);
  assert.equal(at(470, 1200), 470 - 451);
  // Bàn nằm cạnh bảng thì không tính chiều cao của bàn.
  assert.equal(at(100, 300, { side: true, bar: 0 }), 0);
});
