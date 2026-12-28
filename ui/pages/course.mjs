/** Giáo trình năm bước: hiểu, xem, tính, đánh thử, ghi kết quả. */
import { interpolateShot } from "../replay-model.mjs";
import { runShot, cueRoute } from "../../physics/route.mjs";
import { animateShot } from "../table-view.mjs";
import { createAttempt } from "../skill-model.mjs";
import {
  badgeHtml,
  bindVideos,
  equationHtml,
  exampleTable,
  legendHtml,
  sourcesHtml,
  videoHtml,
  videosFor,
} from "./shared.mjs";

const courseOf = (ctx) => ctx.state.content.courses[0];
const systemOf = (ctx) =>
  ctx.state.content.systems.find((s) => s.id === courseOf(ctx)?.systemId);
const view = (ctx, lessonId) => {
  const all = (ctx.state.courseView ||= {});
  return (all[lessonId] ||= { answers: {}, example: 0, reveal: false });
};
const lessonDone = (lesson, state) =>
  lesson.compute.every((q, i) => state.answers[i]?.ok) && state.recorded;

function listHtml(ctx) {
  const course = courseOf(ctx);
  const { progress } = ctx.state;
  const done = course.lessons.filter((l) => progress[l.id]).length;
  return `<section class="page-head"><h1>${ctx.escape(course.title)}</h1><p>Sáu bài, mỗi bài đi đủ năm bước: hiểu, xem, tính, đánh thử, ghi kết quả. Bạn đã xong ${done}/${course.lessons.length} bài.</p>${badgeHtml(ctx, course)}</section>
<ol class="lesson-path">${course.lessons
    .map(
      (lesson) =>
        `<li class="${progress[lesson.id] ? "is-done" : ""}"><a href="#course/${lesson.id}"><b>${ctx.escape(lesson.title)}</b><span>${ctx.escape(lesson.goal)}</span><em>${progress[lesson.id] ? "Đã xong" : "Chưa học"}</em></a></li>`,
    )
    .join("")}</ol>${sourcesHtml(ctx, course)}`;
}

function lessonHtml(ctx, lesson) {
  const course = courseOf(ctx),
    system = systemOf(ctx),
    state = view(ctx, lesson.id);
  const examples = lesson.play.map((index) => system.examples[index]);
  const example = examples[state.example];
  const videos = videosFor(ctx, lesson.id);
  const index = course.lessons.indexOf(lesson);
  const next = course.lessons[index + 1];
  const step = (title, body, id) =>
    `<section class="lesson-step" id="buoc-${id}"><h2>${title}</h2>${body}</section>`;
  return `<p class="crumb"><a href="#course">Giáo trình Bộ 50</a> · Bài ${index + 1}/${course.lessons.length}</p>
<section class="page-head"><h1>${ctx.escape(lesson.title)}</h1><p>${ctx.escape(lesson.goal)}</p></section>
${step("Hiểu", lesson.learn.map((b) => `<h3>${ctx.escape(b.heading)}</h3><p>${ctx.escape(b.body)}</p>`).join(""), "hieu")}
${step("Xem", videos.length ? videos.map((v) => videoHtml(ctx, v, v.youtubeId === lesson.videoId ? lesson.marker || 0 : 0)).join("") : videoHtml(ctx, null), "xem")}
${step(
  "Tính",
  `<ol class="compute">${lesson.compute
    .map((q, i) => {
      const a = state.answers[i];
      return `<li><form data-compute="${i}"><label for="tinh-${i}">${ctx.escape(q.ask)}</label><div><input id="tinh-${i}" name="value" type="number" step="0.5" inputmode="decimal" required value="${a ? a.value : ""}"/><button class="button ghost">Kiểm tra</button></div><p role="status" class="${a ? (a.ok ? "is-ok" : "is-wrong") : ""}">${a ? (a.ok ? "Đúng." : `Chưa đúng. ${ctx.escape(q.hint || "Thử tính lại theo công thức.")}`) : ""}</p></form></li>`;
    })
    .join("")}</ol>`,
  "tinh",
)}
${step(
  "Đánh thử",
  `${
    examples.length > 1
      ? `<div class="tabs" role="group" aria-label="Chọn thế bi">${examples.map((_, i) => `<button type="button" data-example-tab="${i}" class="${i === state.example ? "active" : ""}" aria-pressed="${i === state.example}">Thế ${i + 1}</button>`).join("")}</div>`
      : ""
  }<div class="lesson-table">${exampleTable(system, example, { id: "lessonTable", reveal: state.reveal })}${legendHtml()}</div>
${state.reveal ? `${equationHtml(system, example.numbers, example.shot.english)}<p>${ctx.escape(example.notes)}</p>` : '<p class="hint">Tự đọc ba số trên bàn trước, rồi mới xem đáp án.</p>'}
<div class="actions"><button type="button" class="button ghost" id="lessonReveal">${state.reveal ? "Ẩn đáp án" : "Xem đáp án"}</button><button type="button" class="button" id="lessonPlay">Chạy bi</button><button type="button" class="button ghost" id="lessonPractice">Đánh trên Bàn 3D</button></div><p id="lessonStatus" role="status"></p>`,
  "danh",
)}
${step(
  "Ghi kết quả",
  `<p>${ctx.escape(lesson.record)}</p><form id="lessonRecord" class="inline-form"><label>Tập ở đâu<select name="source"><option value="sim">Mô phỏng trong app</option><option value="table">Bàn thật</option></select></label><label>Số cú đạt<input name="passed" type="number" min="0" max="50" required value="0"/></label><label>Tổng số cú<input name="total" type="number" min="1" max="50" required value="10"/></label><button class="button">Lưu kết quả</button></form>${state.recorded ? `<p role="status" class="is-ok">Đã lưu ${state.recorded}.</p>` : ""}`,
  "ghi",
)}
<div class="actions">${ctx.state.progress[lesson.id] ? `<span class="status-badge is-reviewed">Đã xong bài này</span>` : '<p class="hint">Bài hoàn thành khi trả lời đúng mọi câu tính và lưu ít nhất một kết quả.</p>'}${next ? `<a class="button ghost" href="#course/${next.id}">Bài tiếp: ${ctx.escape(next.title)}</a>` : ""}</div>`;
}

export function render(ctx, param) {
  const course = courseOf(ctx);
  if (!course) return '<p class="empty-note">Chưa tải được giáo trình.</p>';
  const lesson = course.lessons.find((l) => l.id === param);
  return lesson ? lessonHtml(ctx, lesson) : listHtml(ctx);
}
export function bind(ctx, param) {
  const lesson = courseOf(ctx)?.lessons.find((l) => l.id === param);
  if (!lesson) return;
  const system = systemOf(ctx),
    state = view(ctx, lesson.id);
  const example = () => system.examples[lesson.play[state.example]];
  const finish = () => {
    if (!ctx.state.progress[lesson.id] && lessonDone(lesson, state)) {
      ctx.completeLesson(lesson.id);
      ctx.toast(`Xong bài ${lesson.title}`);
    }
  };
  document.querySelectorAll("[data-compute]").forEach((form) =>
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const i = Number(form.dataset.compute);
      const question = lesson.compute[i];
      const value = Number(new FormData(form).get("value"));
      const ok = Math.abs(value - question.answer) < 0.01;
      // Chỉ lần trả lời đầu tiên được tính vào điểm kỹ năng.
      if (!state.answers[i])
        ctx.recordAttempt(
          createAttempt({
            kind: "lesson",
            skill: lesson.skill,
            drillId: lesson.id,
            systemId: system.id,
            score: ok ? 100 : 0,
            metrics: { question: i, value },
          }),
        );
      state.answers[i] = { value, ok };
      finish();
      ctx.rerender();
      document.querySelector(`[data-compute="${i}"] input`)?.focus();
    }),
  );
  document.querySelectorAll("[data-example-tab]").forEach((button) =>
    button.addEventListener("click", () => {
      Object.assign(state, {
        example: Number(button.dataset.exampleTab),
        reveal: false,
      });
      ctx.rerender();
    }),
  );
  document.querySelector("#lessonReveal").onclick = () => {
    state.reveal = !state.reveal;
    ctx.rerender();
  };
  let stop = null;
  document.querySelector("#lessonPlay").onclick = () => {
    stop?.();
    const { balls, shot } = example();
    const result = runShot(balls, shot, ctx.tableProfile());
    const status = document.querySelector("#lessonStatus");
    status.textContent = "Bi đang chạy…";
    stop = animateShot(
      document.querySelector("#lessonTable"),
      result,
      interpolateShot,
      () => {
        const route = cueRoute(result);
        status.textContent = `${route.scored ? "Có điểm" : "Chưa có điểm"} trong mô phỏng, bi chủ chạm ${route.steps.filter((s) => s.kind === "rail").length} băng.`;
      },
    );
  };
  document.querySelector("#lessonPractice").onclick = () =>
    ctx.openExample(system, example());
  bindVideos(document, (youtubeId, seconds) => {
    const marker = videosFor(ctx, lesson.id)
      .find((v) => v.youtubeId === youtubeId)
      ?.markers.find((m) => m.seconds === seconds);
    const at = system.examples.findIndex((e) => e.id === marker?.exampleId);
    const tab = lesson.play.indexOf(at);
    if (tab < 0) return;
    // Đặt thế luyện của mốc này lên bàn mà không dựng lại trang, để video chạy tiếp.
    Object.assign(state, { example: tab, reveal: false });
    document.querySelector("#lessonTable").outerHTML = exampleTable(
      system,
      example(),
      { id: "lessonTable", reveal: false },
    );
    document.querySelector("#lessonStatus").textContent =
      `Bàn đang đặt thế ${tab + 1}, thế luyện cho đoạn "${marker.label}".`;
  });
  document
    .querySelector("#lessonRecord")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target));
      const total = Number(data.total),
        passed = Math.min(total, Number(data.passed));
      ctx.recordAttempt(
        createAttempt({
          kind: "practice",
          skill: "aim",
          drillId: lesson.id,
          systemId: system.id,
          score: (passed / total) * 100,
          metrics: { passed, total },
          source: data.source,
        }),
      );
      state.recorded = `${passed}/${total} cú`;
      finish();
      ctx.rerender();
    });
}
