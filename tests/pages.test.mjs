import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SYSTEMS } from "../app.js";
import {
  calibrationSummary,
  performanceSummary,
  validateSystem,
} from "../app.js";
import * as calculator from "../ui/pages/calculator.mjs";
import * as course from "../ui/pages/course.mjs";
import * as learn from "../ui/pages/learn.mjs";
import * as manage from "../ui/pages/manage.mjs";
import * as progress from "../ui/pages/progress.mjs";
import * as quizPage from "../ui/pages/quiz.mjs";
import * as technique from "../ui/pages/technique.mjs";
import { equationHtml, shownNumbers, videosFor } from "../ui/pages/shared.mjs";
import { cuePath } from "../ui/table-view.mjs";
import { runShot } from "../physics/route.mjs";
import { isPlayable, validateBosoSystem } from "../ui/boso-model.mjs";
import { approveContent } from "../ui/content-model.mjs";
import { solveSystem } from "../ui/boso-solver.mjs";
import { emptyProfile } from "../ui/profile-model.mjs";
import { createAttempt } from "../ui/skill-model.mjs";

const read = async (name) =>
  JSON.parse(
    await readFile(new URL(`../data/${name}`, import.meta.url), "utf8"),
  );
const boso = await read("boso.json");
const videos = (await read("videos.json")).videos;
const techniques = (await read("technique.json")).items;
const quizItems = (await read("quiz.json")).items;
const escape = (value) =>
  String(value).replace(
    /[&<>'"]/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[
        c
      ],
  );

/** Bối cảnh giống app.js nhưng không có DOM; ghi lại những gì được lưu. */
function makeContext(patch = {}) {
  const log = { attempts: [], saves: 0 };
  const state = {
    ...emptyProfile(),
    balls: structuredClone(quizItems[0].balls),
    content: {
      ...structuredClone(boso),
      videos,
      technique: techniques,
      quiz: quizItems,
    },
    calc: calculator.calcState(),
    quiz: null,
    formulaValues: {},
    ...patch,
  };
  const systems = () => [...state.content.systems, ...SYSTEMS];
  return {
    log,
    state,
    escape,
    systems,
    selectedSystem: () =>
      systems().find((s) => s.id === state.selectedSystemId) || systems()[0],
    tableProfile: () => "tournament",
    recordAttempt: (attempt) => log.attempts.push(attempt),
    save: () => log.saves++,
  };
}
/** HTML không được lộ giá trị hỏng ra màn hình. */
const clean = (html, name) => {
  assert.equal(typeof html, "string", name);
  assert.doesNotMatch(html, /undefined|NaN|\[object Object\]/, name);
  return html;
};
const empty = () => ({
  content: {
    systems: [],
    lessons: [],
    courses: [],
    layouts: [],
    videos: [],
    technique: [],
    quiz: [],
  },
});

test("every page renders with full content and before content has loaded", () => {
  const pages = [
    [calculator, [undefined]],
    [course, [undefined, ...boso.courses[0].lessons.map((l) => l.id)]],
    [learn, [undefined]],
    [quizPage, [undefined, "on-lai"]],
    [
      technique,
      [undefined, "ra-co", "thang-luc", "ep-phe", "tu-the", "video", "la"],
    ],
    [manage, [undefined, "duyet", "dap-an", "video", "bo-so"]],
  ];
  for (const [page, params] of pages)
    for (const param of params) {
      clean(page.render(makeContext(), param), `có nội dung: ${param}`);
      clean(page.render(makeContext(empty()), param), `chưa tải: ${param}`);
    }
  const summary = performanceSummary([]),
    calibration = calibrationSummary([]);
  for (const ctx of [makeContext(), makeContext(empty())]) {
    clean(progress.homeHtml(ctx), "trang chủ");
    clean(progress.analyticsHtml(ctx, { summary, calibration }), "tiến độ");
  }
});

test("every system opens in the systems page, drafts carry a warning", () => {
  const ctx = makeContext();
  const { known, drafts } = learn.groupSystems(ctx);
  assert.deepEqual(
    known.map((s) => s.id),
    [
      "bo-50",
      "plus-system",
      "tuzul-ngan",
      "tuzul-goc",
      "tuzul-khong-ep",
      "tuzul-khong-ep-goc",
      "tuzul-hai-lan",
      "a-bang-dai",
      "nhan-khong-ep",
      "ba-bang-con",
      "tuzul-mol",
      "boso-0-3-6",
      "ngan-hai-dai",
      "dai-hai-ngan",
      "tuzul-doi-goc",
      "bo-50-bon-bang",
      "he-3-6-9",
    ],
  );
  assert.ok(drafts.some((s) => s.id === "boso-corner"));
  for (const system of ctx.systems()) {
    ctx.state.selectedSystemId = system.id;
    const html = clean(learn.render(ctx), system.id);
    assert.equal(
      /Chưa tìm được tài liệu/.test(html),
      drafts.includes(system),
      system.id,
    );
  }
});

test("user text is escaped wherever it is shown", () => {
  const evil = '<img src=x onerror="alert(1)">';
  const ctx = makeContext({
    trainingTarget: evil,
    tableOffsets: [{ name: evil, systemId: "bo-50", shots: [] }],
    customVideos: [
      {
        youtubeId: "UXb-RGK8bZU",
        title: evil,
        channel: evil,
        lessonId: "bo-50-bai-5",
        markers: [{ seconds: 1, label: evil }],
        checkedAt: "2026-12-26",
      },
    ],
  });
  ctx.state.calc.tableName = evil;
  const pages = [
    calculator.render(ctx),
    course.render(ctx, "bo-50-bai-5"),
    manage.render(ctx, "video"),
    progress.analyticsHtml(ctx, {
      summary: performanceSummary([]),
      calibration: calibrationSummary([]),
    }),
  ];
  for (const html of pages) {
    assert.ok(!html.includes("<img"));
    assert.ok(html.includes("&lt;img"));
  }
});

test("calculator shows the three numbers and explains an unsolvable position", () => {
  const ctx = makeContext();
  const html = calculator.render(ctx);
  for (const role of ["start", "aim", "arrival"])
    assert.match(html, new RegExp(`class="eq-so tv-${role}"`));
  assert.match(html, /id="calcSimulate">/);
  ctx.state.calc.balls.cue = { x: 97, y: 4 };
  ctx.state.calc.orientation = "goc";
  ctx.state.calc.arrival = 60;
  const failed = calculator.render(ctx);
  assert.match(failed, /Chưa tính được/);
  assert.match(failed, /id="calcSimulate" disabled/);
});

test("calculator solves the default ball-first position of every table system", () => {
  for (const { id, railOnly } of boso.systems.filter(isPlayable)) {
    const ctx = makeContext({ calc: calculator.calcState(id) });
    ctx.state.calc.mode = "ball";
    const html = clean(calculator.render(ctx), id);
    assert.doesNotMatch(html, /Chưa tính được/, id);
    assert.match(html, railOnly ? /Đánh thẳng vào băng/ : /Chạm bi vàng/, id);
  }
});

test("trying a calculated rail-first shot is never blocked by a parked ball", () => {
  let checked = 0;
  for (const { id } of boso.systems.filter(isPlayable)) {
    const ctx = makeContext({ calc: calculator.calcState(id) });
    const { calc } = ctx.state;
    const start = { ...calc.balls.cue };
    const { near } = boso.systems.find((s) => s.id === id).tolerance;
    for (const [dx, dy] of [
      [0, 0],
      [6, -4],
      [10, -10],
      [-4, -6],
      [4, 2],
    ]) {
      calc.balls.cue = { x: start.x + dx, y: start.y + dy };
      const { measured, path } = calculator.simulate(ctx);
      assert.ok(measured, `${id} ${dx},${dy}: không đủ ba băng`);
      assert.ok(
        Math.abs(measured.arrival - calc.arrival) <= near,
        `${id} ${dx},${dy}: bi về ${measured.arrival}, cần ${calc.arrival}`,
      );
      assert.ok(path.length > 5);
      checked++;
    }
  }
  assert.equal(checked, 40);
});

test("the equation on screen always adds up after rounding", () => {
  const plus = boso.systems.find((s) => s.id === "plus-system");
  assert.deepEqual(
    shownNumbers(plus, { start: 3.55, aim: 3.45, arrival: 7 }, false),
    { start: 3.6, aim: 3.4, arrival: 7 },
  );
  assert.deepEqual(
    shownNumbers(boso.systems[0], { start: 41.6, aim: 11.6, arrival: 30 }),
    { start: 42, aim: 12, arrival: 30 },
  );
  // Có bù sai số thì phép tính không còn tròn, giữ số thật.
  const corrected = { start: 70.2, aim: 25.2, arrival: 50 };
  assert.deepEqual(shownNumbers(boso.systems[0], corrected, -5), corrected);
});

test("equations show every term of the formula, spoken in the same order", () => {
  const by = (id) => boso.systems.find((s) => s.id === id);
  const spoken = (id, numbers, ep) =>
    clean(equationHtml(by(id), numbers, ep), id).match(
      /aria-label="([^"]+)"/,
    )[1];
  assert.equal(
    spoken("bo-50", { start: 50, aim: 30, arrival: 20 }, 2),
    "50 − 30 bằng 20",
  );
  assert.equal(
    spoken("tuzul-ngan", { start: 18, aim: 18, arrival: 5 }, -1),
    "18 + 5 − 18 bằng 5",
  );
  assert.equal(
    spoken("tuzul-khong-ep", { start: 40, aim: 25, arrival: 10 }),
    "40 − 25 bằng 10 × 1,5",
  );
  assert.match(
    equationHtml(by("tuzul-hai-lan"), { start: 12, aim: 11, arrival: 7 }, 3),
    /is-fixed"><b>30<\/b><small>Ép phê 3 EP/,
  );
  // Ngoặc, số âm và các số phụ cũng hiện đúng chỗ, có tên.
  assert.equal(
    spoken("ngan-hai-dai", { start: 2, aim: 12, arrival: 4 }, 1),
    "( 2 + 1 ) × 4 bằng 12",
  );
  const four = equationHtml(
    by("bo-50-bon-bang"),
    { start: 70, aim: 45, arrival: 30 },
    2,
  );
  assert.match(four, /<b>\(−5\)<\/b><small>Số bù/);
  const mol = equationHtml(
    by("tuzul-mol"),
    { start: 20, aim: 30, arrival: 15 },
    3,
  );
  assert.match(mol, /<b>25<\/b><small>Giá trị bàn/);
});

test("a system the engine cannot follow is offered for numbers only", () => {
  for (const system of boso.systems.filter((s) => s.simulated === false)) {
    const { id } = system;
    const ctx = makeContext({ calc: calculator.calcState(id) });
    // Chuyển từ bộ khác sang khi đang ở kiểu chạm bi trước cũng không hỏng.
    ctx.state.calc.mode = "ball";
    const html = clean(calculator.render(ctx), id);
    assert.doesNotMatch(html, /Chưa tính được/, id);
    assert.doesNotMatch(html, /calcSimulate|calcPractice|calcMode/, id);
    assert.match(html, /Số tính theo sách/, id);
    const rail = ["hai", "ba", "tư"][system.route.length - 2];
    assert.match(html, new RegExp(`băng thứ ${rail}`), id);
    ctx.state.selectedSystemId = id;
    const page = clean(learn.render(ctx), id);
    assert.match(page, /chỉ dùng để tính số/, id);
    assert.doesNotMatch(page, new RegExp(`#ban/${id}"`), id);
    ctx.state.quiz = {
      items: quizItems.slice(0, 1),
      index: 0,
      replies: [],
      shown: false,
    };
    assert.ok(!quizPage.render(ctx).includes(`value="${id}"`), id);
    assert.ok(!manage.render(ctx, "dap-an").includes(`value="${id}"`), id);
  }
  // Bộ không ép phê thì không hỏi ép phê; bộ Tüzül hiện giá trị từng mức.
  const levels = (id) =>
    calculator.render(makeContext({ calc: calculator.calcState(id) }));
  assert.doesNotMatch(levels("tuzul-khong-ep"), /id="calcEp"/);
  assert.match(levels("tuzul-khong-ep"), /Không ép phê/);
  assert.match(levels("tuzul-hai-lan"), /3 EP, tính 30/);
  assert.match(levels("tuzul-goc"), /1 EP, tính 5/);
  assert.match(levels("bo-50"), />4 EP</);
  // Bộ chỉ dành cho cú a băng thì không hỏi chạm bi trước.
  assert.doesNotMatch(levels("a-bang-dai"), /calcMode/);
  assert.match(levels("a-bang-dai"), /calcSimulate/);
  assert.match(levels("ba-bang-con"), /calcMode/);
  assert.match(levels("ba-bang-con"), /Không ép phê, đánh giữa bi/);
  assert.match(levels("he-3-6-9"), /class="tv-ke"/);
  assert.doesNotMatch(levels("bo-50"), /class="tv-ke"/);
});

test("table offset tells the right way to move the aim", () => {
  const shot = { start: 3, aim: 3, expected: 6, actual: 7 };
  const shots = Array.from({ length: 5 }, () => shot);
  const note = (id) => {
    const ctx = makeContext({
      calc: { ...calculator.calcState(id), tableName: "Bàn 3" },
      tableOffsets: [{ name: "Bàn 3", systemId: id, shots }],
    });
    return calculator.render(ctx).match(/chạy dài 1: (\S+) điểm đánh/)[1];
  };
  // Bàn chạy dài: bộ trừ phải đánh số lớn hơn, bộ cộng phải đánh số nhỏ hơn.
  assert.equal(note("bo-50"), "tăng");
  assert.equal(note("tuzul-goc"), "tăng");
  assert.equal(note("plus-system"), "giảm");
  // Bộ nhân: điểm trúng lớn lên theo điểm đánh, nên bàn chạy dài thì đánh nhỏ.
  assert.equal(note("a-bang-dai"), "giảm");
});

test("reference shots group by table and system", () => {
  const shot = { start: 50, aim: 30, expected: 20, actual: 23 };
  const add = (tables, name, systemId = "bo-50") =>
    calculator.addReferenceShot(tables, { name, systemId, shot });
  const one = add([], "Bàn 3");
  const two = add(one, "Bàn 3");
  assert.equal(one[0].shots.length, 1, "không sửa mảng cũ");
  assert.equal(two[0].shots.length, 2);
  assert.equal(add(two, "Bàn 3", "plus-system").length, 2);
  // Đủ 5 cú thì trang hiện độ lệch và phép tính được bù.
  let tables = [];
  for (let i = 0; i < 5; i++) tables = add(tables, "Bàn 3");
  const ctx = makeContext({ tableOffsets: tables });
  ctx.state.calc.tableName = "Bàn 3";
  assert.match(calculator.render(ctx), /dài hơn 3/);
  assert.match(calculator.render(ctx), /tăng điểm đánh/);
});

test("lessons keep the answer hidden until asked, and embed the right video", () => {
  const ctx = makeContext();
  const lesson = boso.courses[0].lessons[2];
  const hidden = course.render(ctx, lesson.id);
  assert.match(hidden, /Tự đọc ba số/);
  assert.doesNotMatch(hidden, /class="equation"/);
  assert.match(hidden, new RegExp(`embed/${lesson.videoId}`));
  ctx.state.courseView[lesson.id].reveal = true;
  assert.match(course.render(ctx, lesson.id), /class="equation"/);
  // Bài chưa có video thật thì nói thẳng, không nhét link tìm kiếm.
  ctx.state.content.videos = [];
  assert.equal(videosFor(ctx, "bo-50-bai-5").length, 0);
  const without = course.render(ctx, "bo-50-bai-5");
  assert.match(without, /Chưa có video cho bài này/);
  assert.doesNotMatch(without, /youtube\.com\/results/);
});

test("examples are found by id across systems and free layouts", () => {
  const ctx = makeContext();
  assert.equal(learn.findExample(ctx, "bo-50-vd3").system.id, "bo-50");
  assert.equal(learn.findExample(ctx, "the-tu-do-1").system, null);
  assert.equal(learn.findExample(ctx, "khong-co"), null);
  clean(learn.exampleCard(ctx, null, boso.layouts[0]), "thế tự do");
});

test("a quiz round has ten different layouts and mixes the answers", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 20; round++) {
    const drawn = quizPage.drawQuiz(quizItems, quizPage.ROUND, random);
    assert.equal(drawn.length, 10);
    assert.equal(new Set(drawn.map((i) => i.id)).size, 10);
    // Tám bộ trên bàn và "không bộ nào" đều có mặt trong mỗi lượt.
    assert.equal(new Set(drawn.map((i) => i.answer.systemId)).size, 9);
  }
  assert.equal(quizPage.drawQuiz(quizItems.slice(0, 4)).length, 4);
});

test("a quiz reply records two skills and schedules a review when wrong", () => {
  const item = quizItems.find((i) => i.answer.systemId === "bo-50");
  const none = quizItems.find((i) => i.answer.systemId === null);
  const begin = (list) =>
    makeContext({ quiz: { items: list, index: 0, replies: [], shown: false } });

  const right = begin([item]);
  quizPage.submitReply(right, {
    systemId: "bo-50",
    aim: item.answer.numbers.aim,
  });
  assert.deepEqual(
    right.log.attempts.map((a) => [a.skill, a.score]),
    [
      ["read", 100],
      ["calculate", 100],
    ],
  );
  assert.equal(right.state.reviewQueue.length, 0);
  assert.ok(right.log.saves);
  clean(quizPage.render(right), "đáp án");
  right.state.quiz.index = 1;
  assert.match(quizPage.render(right), /Chọn đúng bộ 1\/1/);

  const wrong = begin([item]);
  quizPage.submitReply(wrong, { systemId: "bo-50", aim: 0 });
  assert.equal(wrong.state.reviewQueue[0].itemId, item.id);

  const free = begin([none]);
  quizPage.submitReply(free, { systemId: "chua-chon", timeout: true });
  assert.deepEqual(
    free.log.attempts.map((a) => [a.skill, a.score]),
    [["read", 0]],
  );
  assert.match(quizPage.render(free), /Hết giờ/);
  free.state.quiz.index = 1;
  clean(quizPage.render(free), "tổng kết");
});

test("the drawn path reaches the cushion at every bounce", () => {
  const { balls, shot } = boso.systems[0].examples[0];
  const result = runShot(balls, shot);
  const path = cuePath(result);
  const bounces = result.events.filter(
    (e) => e.type === "cushion" && e.ball === 0,
  );
  assert.ok(bounces.length >= 3);
  for (const { at } of bounces)
    assert.ok(path.some((p) => p.x === at.x && p.y === at.y));
  assert.equal(path.length, result.frames.length + bounces.length + 2);
});

test("force comparison keeps the aim and only changes the force", () => {
  const { balls, shot } = quizItems[0];
  const rows = technique.compareForces(balls, shot, "tournament");
  assert.deepEqual(
    rows.map((row) => row.force),
    technique.FORCES,
  );
  for (const row of rows) {
    assert.ok(row.path.length > 5);
    assert.deepEqual(row.path[0], rows[0].path[0]);
  }
  assert.ok(rows[2].cushions >= rows[0].cushions);
});

test("technique page says the simulation cannot tell strokes apart", () => {
  const html = technique.render(makeContext(), "ra-co");
  assert.match(html, /chưa mô phỏng được khác biệt/);
  assert.equal(html.match(/data-checklist=/g).length, 5);
  assert.equal(
    technique.render(makeContext(), "tu-the").match(/data-checklist=/g).length,
    6,
  );
});

test("a saved ladder result shows its trend", () => {
  const ctx = makeContext({
    attempts: [
      createAttempt({
        kind: "ladder",
        skill: "force",
        score: 75,
        metrics: { target: 2, offset: 0.125, spread: 0.05, bias: 0.125 },
      }),
    ],
  });
  const html = technique.render(ctx, "thang-luc");
  assert.match(html, /Hay mạnh tay/);
  assert.match(html, /1 nút/);
});

test("progress page lists real numbers after results are saved", () => {
  const attempts = Array.from({ length: 5 }, () =>
    createAttempt({ kind: "x", skill: "read", score: 40, source: "table" }),
  );
  const ctx = makeContext({ attempts });
  const html = progress.analyticsHtml(ctx, {
    summary: performanceSummary(attempts),
    calibration: calibrationSummary([]),
  });
  assert.match(html, /Dựa trên 5 kết quả/);
  assert.match(html, /0 mô phỏng, 5 bàn thật/);
  assert.equal(progress.planFor(ctx)[0].id, "ky-nang-read");
});

test("video markers parse minutes, hours and linked examples", () => {
  assert.deepEqual(
    manage.parseMarkers(
      "0:47 Công thức @bo-50-vd3\n\n1:02:05 Phần hai\n 2:58 Sai số ",
    ),
    [
      { seconds: 47, label: "Công thức", exampleId: "bo-50-vd3" },
      { seconds: 3725, label: "Phần hai" },
      { seconds: 178, label: "Sai số" },
    ],
  );
  assert.throws(() => manage.parseMarkers("phút 2 công thức"), /sai định dạng/);
  assert.throws(() => manage.parseMarkers("1:75 sai giây"), /sai định dạng/);
});

const form = {
  name: "Bộ 50 của Đạt",
  description: "",
  op: "−",
  rail1: "long-top",
  rail2: "short-right",
  rail3: "long-bottom",
  "start-rail": "long-bottom",
  "start-read": "ray",
  "start-from": "0",
  "start-to": "6",
  "start-value": "50",
  "start-step": "-5",
  "aim-rail": "long-top",
  "aim-read": "ray",
  "aim-from": "8",
  "aim-to": "1",
  "aim-value": "0",
  "aim-step": "10",
  "arrival-rail": "long-bottom",
  "arrival-read": "edge",
  "arrival-from": "8",
  "arrival-to": "1",
  "arrival-value": "0",
  "arrival-step": "10",
  runningSide: "right",
  sourceTitle: "",
  sourceUrl: "",
};
test("a system built from the form is valid and gives the same answer as Bộ 50", () => {
  const system = manage.buildSystem(form);
  assert.equal(system.id, "bo-50-cua-dat");
  assert.deepEqual(validateBosoSystem(system), []);
  const input = { origin: { x: 21, y: 77 }, arrival: 20 };
  const own = solveSystem({ ...input, system });
  const stock = solveSystem({ ...input, system: boso.systems[0] });
  assert.ok(Math.abs(own.aim - stock.aim) < 1e-9);
  // Chưa có nguồn thì đứng ở nhóm chưa kiểm chứng.
  const ctx = makeContext();
  ctx.state.content.systems.push(system);
  assert.ok(learn.groupSystems(ctx).drafts.includes(system));
  ctx.state.calc = calculator.calcState(system.id);
  clean(calculator.render(ctx), "máy tính với bộ tự thêm");
  const wrong = manage.buildSystem({ ...form, "aim-from": "12" });
  assert.match(validateBosoSystem(wrong).join(), /vượt ngoài/);
  assert.ok(
    validateBosoSystem(manage.buildSystem({ ...form, "aim-step": "abc" }))
      .length,
  );
});

test("coach labels keep the app numbers or recompute them", () => {
  const item = quizItems.find((i) => i.answer.systemId === "bo-50");
  const { systems } = boso;
  const build = (data) =>
    manage.buildLabel(item, systems, { by: "Tư", arrival: NaN, ...data });
  assert.match(build({ by: " ", systemId: "none" }).error, /tên người gắn/);
  assert.equal(build({ systemId: "none" }).label.systemId, null);
  assert.deepEqual(
    build({ systemId: "bo-50" }).label.numbers,
    item.answer.numbers,
  );
  // Khác bộ mà bỏ trống điểm trúng: lưu bộ số, không báo lỗi làm lộ đáp án app.
  const systemOnly = build({ systemId: "plus-system" }).label;
  assert.equal(systemOnly.systemId, "plus-system");
  assert.equal(systemOnly.numbers, null);
  const other = build({ systemId: "bo-50", arrival: 15 });
  assert.equal(other.label.numbers.arrival, 15);
  assert.ok(
    Math.abs(other.label.numbers.start - other.label.numbers.aim - 15) < 1e-6,
  );
});

test("a coach label on a ball-first layout starts from the contact point", () => {
  const ballFirst = quizItems.filter(
    (i) => i.answer.systemId && !i.shot.aimPoint,
  );
  assert.ok(ballFirst.length >= 10);
  for (const item of ballFirst.slice(0, 8)) {
    const { numbers, systemId } = item.answer;
    // Nhích điểm trúng một chút để app phải tính lại thay vì chép số cũ.
    const { label, error } = manage.buildLabel(item, boso.systems, {
      by: "Tư",
      systemId,
      arrival: numbers.arrival + 0.001,
    });
    assert.equal(error, undefined, item.id);
    assert.ok(Math.abs(label.numbers.aim - numbers.aim) < 1, item.id);
  }
});

test("the label form hides the app answer until the coach has saved one", () => {
  const ctx = makeContext();
  const item = quizItems.findIndex((i) => i.answer.systemId === "bo-50");
  manage.render(ctx, "dap-an");
  ctx.state.manage.quizIndex = item;
  const blind = manage.render(ctx, "dap-an");
  assert.doesNotMatch(blind, /App trả lời/);
  assert.match(blind, /<option value="">Chọn bộ số<\/option>/);
  assert.doesNotMatch(blind, / selected/);
  assert.match(blind, /name="arrival"[^>]*value=""/);
  ctx.state.quizLabels = {
    [quizItems[item].id]: manage.buildLabel(quizItems[item], boso.systems, {
      by: "Tư",
      systemId: "plus-system",
      arrival: NaN,
    }).label,
  };
  const labeled = manage.render(ctx, "dap-an");
  assert.match(labeled, /App trả lời: Bộ/);
  assert.match(labeled, /value="plus-system" selected/);
});

test("a system-only label is graded on the system alone", () => {
  const item = quizItems.find((i) => i.answer.systemId === "bo-50");
  const { label } = manage.buildLabel(item, boso.systems, {
    by: "Tư",
    systemId: "plus-system",
    arrival: NaN,
  });
  const ctx = makeContext({ quizLabels: { [item.id]: label } });
  ctx.state.quiz = { items: [item], index: 0, replies: [], shown: false };
  quizPage.submitReply(ctx, { systemId: "plus-system" });
  const [reply] = ctx.state.quiz.replies;
  assert.deepEqual([reply.grade.systemOk, reply.grade.numberOk], [true, null]);
  assert.match(quizPage.render(ctx), /huấn luyện viên xác nhận/);
  ctx.state.quiz.index = 1;
  assert.match(quizPage.render(ctx), /Chọn đúng bộ 1\/1/);
});

test("posture page compares self rating with the coach rating item by item", () => {
  const item = techniques.find((t) => t.kind === "posture");
  const rate = (by, items) =>
    createAttempt({
      kind: "checklist",
      skill: "posture",
      drillId: item.id,
      score: 100,
      metrics: {
        passed: items.length,
        total: item.checklist.length,
        items,
        by,
      },
      source: "table",
    });
  const page = (attempts) =>
    technique.render(makeContext({ attempts }), "tu-the");
  assert.match(page([rate("self", [0, 1])]), /Chưa so bài nào/);
  const same = page([rate("self", [0, 1]), rate("coach", [0, 1])]);
  assert.match(same, /Đã so 1\/6 bài, lệch nhiều nhất 0 mục/);
  // Cùng tổng 1 mục nhưng khác mục thì vẫn là lệch 2.
  const crossed = page([rate("self", [0]), rate("coach", [1])]);
  assert.match(crossed, /class="is-wrong">Hai bên lệch 2 mục/);
});

test("the review list covers systems, course and technique, and counts approvals", () => {
  const ctx = makeContext();
  const list = manage.reviewables(ctx);
  assert.equal(
    list.length,
    boso.systems.length + boso.courses.length + techniques.length,
  );
  assert.match(manage.render(ctx, "duyet"), /Đã duyệt 0\//);
  ctx.state.contentReviews = approveContent({}, list[0].item, "Anh Tư");
  const html = manage.render(ctx, "duyet");
  assert.match(html, /Đã duyệt 1\//);
  assert.match(html, /Đã duyệt bởi Anh Tư/);
});

test("the app only uses relative urls, so it runs under a sub-path", async () => {
  for (const name of ["app.js", "index.html", "ui/game3d.mjs"]) {
    const source = await readFile(
      new URL(`../${name}`, import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(source, /fetch\(\s*["'`]\//, name);
    assert.doesNotMatch(source, /["'`]\/(api|data|ui|physics)\//, name);
    assert.doesNotMatch(source, /(src|href)="\//, name);
  }
});

test("the old search-page videos and unsourced duplicate systems are gone", async () => {
  const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /youtube\.com\/results/);
  for (const id of ["corner-50", "plus-two"])
    assert.ok(!SYSTEMS.some((system) => system.id === id), id);
  for (const system of SYSTEMS) assert.deepEqual(validateSystem(system), []);
});

test("saving a shot result is not blocked by the notebook form nested inside it", async () => {
  const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
  const from = source.indexOf('id="shotResultForm"');
  const to = source.indexOf('<form id="notebookQuickSave"');
  assert.ok(from > 0 && to > from);
  // Form lồng nhau bị trình duyệt gộp làm một, ô tên bắt buộc chặn nút lưu.
  assert.ok(source.slice(from, to).includes("</form>"));
});

test("every lesson and every stroke has at least one real video", () => {
  const ctx = makeContext();
  const strokes = techniques.filter((item) => item.kind === "stroke");
  for (const { id } of [...boso.courses[0].lessons, ...strokes])
    assert.ok(videosFor(ctx, id).length >= 1, id);
  const html = clean(technique.render(ctx, "ra-co"), "ra cơ");
  assert.doesNotMatch(html, /Chưa có video/);
  // Video tiếng nước ngoài phải ghi rõ để người học biết trước khi mở.
  assert.match(html, /Tiếng Hàn, bàn 3 băng/);
});
