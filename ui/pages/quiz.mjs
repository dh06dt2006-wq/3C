/** Luyện mắt: 10 thế, 20 giây mỗi thế, chấm riêng chọn bộ và tính số. */
import { isPlayable } from "../boso-model.mjs";
import { gradeQuiz, quizAnswer, quizTolerance } from "../content-model.mjs";
import { orientationById, scaleLabels } from "../boso-solver.mjs";
import { tableSvg } from "../table-view.mjs";
import {
  createAttempt,
  dueReviews,
  localDay,
  scheduleReview,
} from "../skill-model.mjs";
import { equationHtml, numberMarks, vi } from "./shared.mjs";

export const ROUND = 10;
export const SECONDS = 20;

/** Rút đề: ưu tiên trộn đủ loại đáp án, không lặp thế trong một lượt. */
export function drawQuiz(items, count = ROUND, random = Math.random) {
  const shuffle = (list) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const groups = new Map();
  for (const item of shuffle(items)) {
    const key = item.answer.systemId || "none";
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  const picked = [];
  while (picked.length < Math.min(count, items.length))
    for (const group of groups.values())
      if (group.length && picked.length < count) picked.push(group.pop());
  return shuffle(picked);
}
/** Chỉ hỏi các bộ có nguồn; bộ tự thêm chưa kiểm chứng không làm phương án. */
const systemsOf = (ctx) =>
  ctx.state.content.systems.filter(
    (system) => isPlayable(system) && system.sources?.length,
  );

function start(ctx, items) {
  ctx.state.quiz = {
    items,
    index: 0,
    replies: [],
    choice: undefined,
    shown: false,
    deadline: Date.now() + SECONDS * 1000,
  };
}
export function submitReply(ctx, reply) {
  const { quiz } = ctx.state;
  const item = quiz.items[quiz.index];
  const grade = gradeQuiz(item, reply, systemsOf(ctx), ctx.state.quizLabels);
  const base = {
    kind: "quiz",
    drillId: item.id,
    systemId: grade.answer.systemId,
  };
  ctx.recordAttempt(
    createAttempt({
      ...base,
      skill: "read",
      score: grade.systemOk ? 100 : 0,
      metrics: { timeout: Boolean(reply.timeout) },
    }),
  );
  if (grade.numberOk !== null)
    ctx.recordAttempt(
      createAttempt({
        ...base,
        skill: "calculate",
        score: grade.numberOk ? 100 : 0,
        metrics: { aim: reply.aim ?? null },
      }),
    );
  const correct = grade.systemOk && grade.numberOk !== false;
  ctx.state.reviewQueue = scheduleReview(
    ctx.state.reviewQueue,
    item.id,
    correct,
    localDay(),
  );
  ctx.save();
  quiz.replies.push({ item, reply, grade, correct });
  quiz.shown = true;
}

function questionTable(ctx, item, answer) {
  const system = systemsOf(ctx).find((s) => s.id === answer?.systemId);
  const orientation = orientationById(answer?.orientation);
  const marks =
    system && answer.numbers
      ? numberMarks(system, answer.numbers, orientation)
      : [];
  return tableSvg({
    balls: item.balls,
    labels: system ? scaleLabels(system, orientation) : [],
    marks,
    ray: marks.length ? { from: marks[0].point, to: marks[1].point } : null,
    title: "Thế bi cần đọc",
  });
}
/** Ép phê nằm trong đề, vì có bộ số tính khác nhau theo từng mức ép phê. */
const firstContact = ({ shot }) =>
  `${shot.aimPoint ? "Đánh băng trước" : `Chạm bi ${shot.targetBall === "two" ? "đỏ" : "vàng"} trước`} · ${shot.english ? `ép phê ${vi(Math.abs(shot.english), 1)} EP` : "không ép phê"}`;
const nameOf = (ctx, id) =>
  systemsOf(ctx).find((s) => s.id === id)?.name || "Không bộ nào";

/** Các thế đã tới ngày ôn. */
function dueItems({ content, reviewQueue }) {
  const ids = new Set(dueReviews(reviewQueue, localDay()).map((i) => i.itemId));
  return content.quiz.filter((item) => ids.has(item.id));
}
function introHtml(ctx) {
  const { content, quizLabels } = ctx.state;
  const due = dueItems(ctx.state);
  const labeled = content.quiz.filter((i) => quizLabels[i.id]).length;
  return `<div class="quiz-intro">${tableSvg({ balls: content.quiz[0].balls, title: "Một thế trong kho" })}<div><section class="page-head"><h1>Thế này dùng bộ nào?</h1><p>${ROUND} thế, mỗi thế ${SECONDS} giây. Chọn bộ số, rồi ước lượng điểm đánh. App chấm riêng hai phần.</p></section>
<div class="actions"><button type="button" class="button" id="quizStart">Bắt đầu ${ROUND} thế</button>${due.length ? `<button type="button" class="button ghost" id="quizReview">Ôn ${due.length} thế từng sai</button>` : ""}</div>
<p class="hint">Kho có ${content.quiz.length} thế. ${labeled ? `Huấn luyện viên đã xác nhận ${labeled} thế; phần còn lại` : "Đáp án"} do mô phỏng của app dựng, chưa có huấn luyện viên xác nhận.</p></div></div>`;
}
function questionHtml(ctx) {
  const { quiz } = ctx.state;
  const item = quiz.items[quiz.index];
  const last = quiz.replies.at(-1);
  if (quiz.shown) {
    const { grade, reply } = last;
    const { answer, system } = grade;
    return `<section class="quiz"><p class="crumb">Thế ${quiz.index + 1}/${quiz.items.length} · ${firstContact(item)}</p>${questionTable(ctx, item, answer)}
<div class="quiz-result" role="status"><p class="${grade.systemOk ? "is-ok" : "is-wrong"}">${reply.timeout ? "Hết giờ. " : ""}${grade.systemOk ? "Chọn đúng" : "Chưa đúng, đáp án là"}: ${ctx.escape(nameOf(ctx, answer.systemId))}</p>${grade.numberOk === null ? "" : `<p class="${grade.numberOk ? "is-ok" : "is-wrong"}">${grade.numberOk ? "Tính số đúng" : "Tính số chưa đúng"}${Number.isFinite(reply.aim) ? `: bạn chọn ${vi(reply.aim, 1)}` : ""}. Đáp án ${vi(answer.numbers.aim, system.decimals)}, cho phép lệch ${vi(quizTolerance(system), 1)}.</p>`}${system && answer.numbers ? equationHtml(system, answer.numbers, item.shot.english) : ""}<p>${ctx.escape(answer.why || "")}</p>${answer.byCoach ? '<span class="status-badge is-reviewed">Bộ số do huấn luyện viên xác nhận</span>' : ""}</div>
<div class="actions"><button type="button" class="button" id="quizNext">${quiz.index + 1 < quiz.items.length ? "Thế tiếp" : "Xem tổng kết"}</button><button type="button" class="button ghost" id="quizTry">Đánh thử thế này</button></div></section>`;
  }
  const chosen = systemsOf(ctx).find((s) => s.id === quiz.choice);
  return `<section class="quiz"><p class="crumb">Thế ${quiz.index + 1}/${quiz.items.length} · ${firstContact(item)} <output id="quizClock" class="quiz-clock" aria-hidden="true">${SECONDS}s</output></p>${questionTable(ctx, item)}
<form id="quizForm"><fieldset><legend>Bộ số nào hợp thế này?</legend>${[
    ...systemsOf(ctx).map((s) => [s.id, s.name]),
    ["none", "Không bộ nào"],
  ]
    .map(
      ([id, name]) =>
        `<label class="choice"><input type="radio" name="system" value="${id}" required${quiz.choice === id ? " checked" : ""}/> ${ctx.escape(name)}</label>`,
    )
    .join(
      "",
    )}</fieldset><label id="quizAim"${chosen ? "" : " hidden"}>Điểm đánh<input name="aim" type="number" step="0.5" inputmode="decimal" value="${quiz.aim ?? ""}"/></label><button class="button">Trả lời</button></form></section>`;
}
function summaryHtml(ctx) {
  const { replies } = ctx.state.quiz;
  const read = replies.filter((r) => r.grade.systemOk).length;
  const numbered = replies.filter((r) => r.grade.numberOk !== null);
  const wrong = replies.filter((r) => !r.correct);
  return `<section class="page-head"><h1>Chọn đúng bộ ${read}/${replies.length}</h1><p>Tính số đúng ${numbered.filter((r) => r.grade.numberOk).length}/${numbered.length} thế có bộ số. ${wrong.length ? `${wrong.length} thế sai sẽ được nhắc ôn từ ngày mai.` : "Không có thế nào phải ôn lại."}</p></section>
${wrong.length ? `<h2>Xem lại câu sai</h2><div class="grid cards">${wrong.map(({ item, reply, grade }) => `<article class="card">${questionTable(ctx, item, grade.answer)}<h3>${ctx.escape(nameOf(ctx, grade.answer.systemId))}</h3><p>Bạn chọn: ${reply.timeout ? "hết giờ" : ctx.escape(nameOf(ctx, reply.systemId))}${Number.isFinite(reply.aim) ? `, điểm đánh ${vi(reply.aim, 1)}` : ""}</p><p>${ctx.escape(grade.answer.why || "")}</p></article>`).join("")}</div>` : ""}
<div class="actions"><button type="button" class="button" id="quizStart">Làm lượt mới</button></div>`;
}

export function render(ctx) {
  const { quiz, content } = ctx.state;
  if (!content.quiz.length)
    return '<p class="empty-note">Chưa tải được kho thế bi.</p>';
  if (!quiz) return introHtml(ctx);
  return quiz.index >= quiz.items.length ? summaryHtml(ctx) : questionHtml(ctx);
}
export function bind(ctx, param) {
  const { state } = ctx;
  const click = (id, handler) =>
    document.querySelector(id)?.addEventListener("click", handler);
  const begin = (items) => {
    start(ctx, items);
    ctx.rerender();
  };
  const due = () => dueItems(state).slice(0, ROUND);
  click("#quizStart", () => begin(drawQuiz(state.content.quiz)));
  click("#quizReview", () => begin(due()));
  if (param === "on-lai" && !state.quiz && due().length) return begin(due());
  const { quiz } = state;
  if (!quiz) return;
  click("#quizNext", () => {
    Object.assign(quiz, {
      index: quiz.index + 1,
      shown: false,
      choice: undefined,
      aim: undefined,
      deadline: Date.now() + SECONDS * 1000,
    });
    ctx.rerender();
  });
  click("#quizTry", () => {
    const item = quiz.items[quiz.index];
    const answer = quizAnswer(item, state.quizLabels);
    const system = systemsOf(ctx).find((s) => s.id === answer.systemId);
    if (system) ctx.openExample(system, { ...item, ...answer });
    else ctx.openInPractice({ balls: item.balls, shot: item.shot });
  });
  const form = document.querySelector("#quizForm");
  if (!form) return;
  const reply = (extra = {}) => {
    const data = new FormData(form);
    const system = data.get("system");
    const aim = data.get("aim");
    submitReply(ctx, {
      systemId: system === "none" || !system ? null : system,
      aim: aim === null || aim === "" ? undefined : Number(aim),
      ...extra,
    });
    ctx.rerender();
  };
  form.addEventListener("change", (event) => {
    if (event.target.name !== "system") return;
    quiz.choice = event.target.value;
    document.querySelector("#quizAim").hidden = quiz.choice === "none";
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    reply();
  });
  const output = document.querySelector("#quizClock");
  const timer = setInterval(() => {
    if (!form.isConnected) return clearInterval(timer);
    const left = Math.ceil((quiz.deadline - Date.now()) / 1000);
    output.textContent = `${Math.max(0, left)}s`;
    output.classList.toggle("is-low", left <= 5);
    if (left > 0) return;
    clearInterval(timer);
    // Hết giờ mà chưa chọn thì tính là sai, kể cả khi đáp án là "không bộ nào".
    reply({
      timeout: true,
      ...(quiz.choice ? {} : { systemId: "chua-chon" }),
    });
  }, 250);
}
