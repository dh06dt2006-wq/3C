/** Trang Bộ số: bộ có nguồn đứng trước, bộ chưa kiểm chứng tách riêng. */
import {
  evaluateFormulaTemplate,
  formatRailValue,
  isPlayable,
} from "../boso-model.mjs";
import { contentStatus } from "../content-model.mjs";
import { caromResult, interpolateShot } from "../replay-model.mjs";
import { runShot } from "../../physics/route.mjs";
import { animateShot, tableSvg } from "../table-view.mjs";
import {
  badgeHtml,
  bindVideos,
  exampleTable,
  legendHtml,
  sourcesHtml,
  videoHtml,
} from "./shared.mjs";

const LEGACY_ROLES = {
  startPoint: "Xuất phát",
  aimPoint: "Ngắm",
  arrivalPoint: "Đến",
};
export function groupSystems(ctx) {
  const all = ctx.systems();
  const known = all.filter(
    (s) => contentStatus(s, ctx.state.contentReviews) !== "draft",
  );
  return { known, drafts: all.filter((s) => !known.includes(s)) };
}

/** Thẻ thế bi: xem bi chạy ngay tại chỗ hoặc mở ra bàn 3D. */
export function exampleCard(ctx, system, example, named = true) {
  const table = system
    ? exampleTable(system, example)
    : tableSvg({ balls: example.balls, title: `Thế bi ${example.name}` });
  return `<article class="card example-card" data-example="${example.id}">${table}${named ? `<p class="eyebrow">${ctx.escape(system?.name || "Thế tự do")}</p>` : ""}<h3>${ctx.escape(example.name)}</h3><p>${ctx.escape(example.notes || "")}</p><p class="example-status" role="status"></p><div class="actions"><button type="button" data-play-example="${example.id}" class="button ghost">Xem bi chạy</button><button type="button" data-load-example="${example.id}" class="text-button">Đánh trên Bàn 3D</button></div></article>`;
}
export function findExample(ctx, id) {
  const { systems, layouts } = ctx.state.content;
  for (const system of systems) {
    const example = system.examples?.find((e) => e.id === id);
    if (example) return { system, example };
  }
  const example = layouts.find((e) => e.id === id);
  return example ? { system: null, example } : null;
}
export function bindExamples(ctx) {
  document.querySelectorAll("[data-play-example]").forEach((button) => {
    let stop = null;
    button.onclick = () => {
      stop?.();
      const { example } = findExample(ctx, button.dataset.playExample);
      const card = button.closest("[data-example]");
      const status = card.querySelector(".example-status");
      const shot = runShot(example.balls, example.shot);
      status.textContent = "Bi đang chạy…";
      stop = animateShot(
        card.querySelector("svg.tv"),
        shot,
        interpolateShot,
        () => {
          const result = caromResult(shot.events);
          status.textContent = result.scored
            ? `Có điểm trong mô phỏng, ${result.cushions} băng.`
            : "Bi đã dừng, chưa có điểm.";
          ctx.countExample();
        },
      );
    };
  });
  document.querySelectorAll("[data-load-example]").forEach((button) => {
    button.onclick = () => {
      const { system, example } = findExample(ctx, button.dataset.loadExample);
      ctx.openExample(system, example);
    };
  });
}

function systemButton(ctx, system, active) {
  return `<button type="button" data-system="${system.id}" class="system ${active ? "active" : ""}"${active ? ' aria-current="true"' : ""}><span>${ctx.escape(system.difficulty || "")}</span><b>${ctx.escape(system.name)}</b><small>${ctx.escape(system.category || "")}</small></button>`;
}
function draftFormula(ctx, system) {
  if (!system.formulaTemplate) return "";
  const values = ctx.state.formulaValues[system.id] || {};
  const tokens = system.formulaTemplate.map((token) => {
    if (token.kind === "operator")
      return `<span class="formula-op">${token.op}</span>`;
    const fixed = token.value !== undefined;
    const name = LEGACY_ROLES[token.roleId] || token.roleId;
    return `<label class="formula-value"><input data-formula="${system.id}" data-role="${token.roleId}" value="${ctx.escape(String(fixed ? token.value : (values[token.roleId] ?? "")))}"${fixed ? " readonly" : ""} inputmode="decimal" aria-label="${ctx.escape(name)}"/>${fixed ? "" : `<small>${ctx.escape(name)}</small>`}</label>`;
  });
  const result = evaluateFormulaTemplate(system.formulaTemplate, values);
  return `<div class="formula-strip"><div class="formula-tokens">${tokens.join("")}</div><div class="formula-result" role="status">${result.ok ? `= <b>${formatRailValue(result.result)}</b>` : ctx.escape(result.error)}</div></div>`;
}
/** Vài thế đầu hiện sẵn, phần còn lại mở khi cần để trang không dài lê thê. */
const SHOWN_EXAMPLES = 4;
function examplesHtml(ctx, system) {
  const cards = system.examples.map((e) => exampleCard(ctx, system, e, false));
  const rest = cards.slice(SHOWN_EXAMPLES);
  return `<div class="grid cards">${cards.slice(0, SHOWN_EXAMPLES).join("")}</div>${rest.length ? `<details class="more-examples"><summary>Xem thêm ${rest.length} thế</summary><div class="grid cards">${rest.join("")}</div></details>` : ""}`;
}
function detailHtml(ctx, system) {
  const { state } = ctx;
  const lesson =
    typeof system.lesson === "object" && system.lesson ? system.lesson : system;
  const saved = state.bookmarks.includes(system.id);
  const part = (title, body) =>
    body
      ? `<section><h3>${title}</h3><p>${ctx.escape(body)}</p></section>`
      : "";
  const videos = state.content.videos.filter((v) => v.systemId === system.id);
  const status = contentStatus(system, state.contentReviews);
  return `<div class="detail-head"><div><h2>${ctx.escape(system.name)}</h2><p class="detail-subtitle">${ctx.escape(system.description || system.notes || "")}</p>${badgeHtml(ctx, system)}</div><button type="button" data-bookmark="${system.id}" class="bookmark" aria-pressed="${saved}">${saved ? "★ Đã lưu" : "☆ Lưu"}</button></div>
${status === "draft" ? '<p class="calc-note is-warning">Chưa tìm được tài liệu xác nhận bộ này. Chỉ nên đọc để tham khảo, đừng dùng để ngắm ngoài bàn.</p>' : ""}
${system.scales && !isPlayable(system) ? '<p class="calc-note">Bộ này chỉ dùng để tính số. Bàn mô phỏng của app chưa chạy đúng đường này nên không có thế mẫu và bài tập trên Bàn 3D.</p>' : ""}
${system.rule ? `<p class="formula">${ctx.escape(system.rule)}</p>` : ""}
${system.scales ? `<div class="actions">${isPlayable(system) ? `<a class="button" href="#ban/${system.id}">Luyện trên Bàn 3D</a>` : ""}<button type="button" class="button${isPlayable(system) ? " ghost" : ""}" data-open-calc="${system.id}">Mở máy tính</button>${state.content.courses.some((c) => c.systemId === system.id) ? '<a class="button ghost" href="#course">Học theo giáo trình</a>' : ""}</div>` : draftFormula(ctx, system)}
${system.conditions?.notes ? `<h3>Khi nào dùng</h3><ul>${system.conditions.notes.map((n) => `<li>${ctx.escape(n)}</li>`).join("")}</ul>` : ""}
<div class="lesson-grid">${part("Đọc hệ thống", lesson.theory)}${part("Trước khi vào cơ", lesson.setup)}${part("Thực hiện", lesson.execution)}${part("Lực", system.force)}${part("Sai số thường gặp", lesson.errors)}${part("Bài tập", lesson.drill)}</div>
${system.examples?.length ? `<h3>Thế bi mẫu</h3>${legendHtml()}${examplesHtml(ctx, system)}` : ""}
${videos.length ? `<h3>Video</h3><div class="grid cards video-grid">${videos.map((v) => videoHtml(ctx, v)).join("")}</div>` : '<p class="empty-note">Chưa có video cho bộ này.</p>'}
${sourcesHtml(ctx, system)}
<div class="actions"><button type="button" data-complete="${system.id}" class="button ghost">${state.progress[system.id] ? "Đã học" : "Đánh dấu đã học"}</button></div>`;
}
function lessonHtml(ctx, lesson) {
  const done = ctx.state.progress[lesson.id];
  const blocks = lesson.blocks
    .map((block) => {
      if (block.kind === "text")
        return `<section class="lesson-text"><h3>${ctx.escape(block.heading || "")}</h3><p>${ctx.escape(block.body || "")}</p></section>`;
      if (block.kind === "diagram")
        return `<figure>${tableSvg({ balls: block.balls, title: block.caption || "Hình thế bi" })}<figcaption>${ctx.escape(block.caption || "")}</figcaption></figure>`;
      return `<aside class="callout ${block.variant === "warning" ? "warning" : "tip"}">${ctx.escape(block.body || "")}</aside>`;
    })
    .join("");
  return `<details class="card lesson-entry"><summary><b>${ctx.escape(lesson.title)}</b><span>${ctx.escape(lesson.summary || "")}</span></summary>${blocks}<button type="button" data-complete="${lesson.id}" class="text-button">${done ? "Đã học" : "Đánh dấu đã học"}</button></details>`;
}
export function render(ctx) {
  const { known, drafts } = groupSystems(ctx);
  const selected = ctx.selectedSystem();
  const button = (s) => systemButton(ctx, s, s.id === selected.id);
  // Bộ tập được trên bàn đứng trước; hai nhóm sau gập lại cho danh sách ngắn.
  const folded = (title, list) =>
    list.length
      ? `<details${list.includes(selected) ? " open" : ""}><summary>${title} (${list.length})</summary><div class="system-group">${list.map(button).join("")}</div></details>`
      : "";
  const playable = known.filter(isPlayable),
    numbers = known.filter((s) => !isPlayable(s));
  return `<section class="page-head"><h1>Tính đường bi bằng số</h1><p>Các bộ đầu có thế mẫu để tập trên bàn. Các bộ khác để riêng, chỉ dùng tính số hoặc tham khảo.</p></section>
<div class="learn-layout"><aside class="system-list">${known.length ? `<b>Tập được trên Bàn 3D</b>${playable.map(button).join("")}` : '<p class="empty-note">Đang tải bộ số có nguồn…</p>'}${folded("Chỉ tính số", numbers)}${folded("Chưa kiểm chứng", drafts)}</aside><article class="system-detail">${detailHtml(ctx, selected)}</article></div>
${ctx.state.content.lessons.length ? `<section class="lessons-section"><h2>Đọc thêm</h2>${ctx.state.content.lessons.map((l) => lessonHtml(ctx, l)).join("")}</section>` : ""}`;
}
export function bind(ctx) {
  bindExamples(ctx);
  bindVideos(document);
  document.querySelectorAll("[data-open-calc]").forEach((button) => {
    button.onclick = () => ctx.openCalculator(button.dataset.openCalc);
  });
  document.querySelectorAll("[data-formula]").forEach((input) =>
    input.addEventListener("change", () => {
      const { formula, role } = input.dataset;
      (ctx.state.formulaValues[formula] ||= {})[role] = input.value.trim();
      ctx.rerender();
    }),
  );
}
