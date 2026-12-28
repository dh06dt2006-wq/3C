/** Quản trị nội dung: duyệt bài, gắn đáp án, thêm video, thêm bộ số. */
import {
  RAILS,
  atEp,
  isPlayable,
  parseRailValue,
  validateBosoSystem,
} from "../boso-model.mjs";
import {
  approveContent,
  clock,
  coachAgreement,
  contentStatus,
  validateVideo,
  youtubeIdFrom,
} from "../content-model.mjs";
import {
  orientationById,
  runningSide,
  scaleLabels,
  solveSystem,
  suggestOrientation,
} from "../boso-solver.mjs";
import { localDay } from "../skill-model.mjs";
import { solveBallFirst } from "../../physics/route.mjs";
import { tableSvg } from "../table-view.mjs";
import { badgeHtml, numberMarks, vi } from "./shared.mjs";

const TABS = [
  ["duyet", "Duyệt nội dung"],
  ["dap-an", "Đáp án luyện mắt"],
  ["video", "Video"],
  ["bo-so", "Thêm bộ số"],
];
const RAIL_LABELS = {
  "long-top": "Dài trên",
  "long-bottom": "Dài dưới",
  "short-left": "Ngắn trái",
  "short-right": "Ngắn phải",
};
const view = (ctx) =>
  (ctx.state.manage ||= { reviewer: "", quizIndex: 0, errors: [] });

export function reviewables(ctx) {
  const { systems, courses, technique } = ctx.state.content;
  return [
    ...systems.map((item) => ({ item, type: "Bộ số", name: item.name })),
    ...courses.map((item) => ({ item, type: "Giáo trình", name: item.title })),
    ...technique.map((item) => ({
      item,
      type: item.kind === "stroke" ? "Ra cơ" : "Tư thế",
      name: item.name,
    })),
  ];
}
function reviewHtml(ctx) {
  const list = reviewables(ctx);
  const reviews = ctx.state.contentReviews;
  const done = list.filter(
    ({ item }) => contentStatus(item, reviews) === "reviewed",
  ).length;
  return `<section class="card"><h2>Huấn luyện viên duyệt nội dung</h2><p>Đã duyệt ${done}/${list.length} mục. Sửa một nội dung đã duyệt thì mục đó tự quay về "Có nguồn, chờ duyệt".</p><label>Tên người duyệt<input id="reviewer" value="${ctx.escape(view(ctx).reviewer)}" placeholder="Họ tên huấn luyện viên"/></label>
<table class="data-table"><thead><tr><th>Loại</th><th>Nội dung</th><th>Trạng thái</th><th></th></tr></thead><tbody>${list
    .map(({ item, type, name }) => {
      const status = contentStatus(item, reviews);
      return `<tr><td>${type}</td><td>${ctx.escape(name)}</td><td>${badgeHtml(ctx, item)}</td><td>${status === "sourced" ? `<button type="button" class="text-button" data-approve="${item.id}">Duyệt</button>` : status === "reviewed" ? `<button type="button" class="text-button" data-revoke="${item.id}">Bỏ duyệt</button>` : "Cần nguồn"}</td></tr>`;
    })
    .join("")}</tbody></table></section>`;
}

function labelHtml(ctx) {
  const { quiz, systems } = ctx.state.content;
  const v = view(ctx);
  const item = quiz[v.quizIndex];
  if (!item) return '<p class="empty-note">Chưa tải được kho thế bi.</p>';
  const labels = ctx.state.quizLabels;
  const label = labels[item.id];
  // Chưa gắn thì giấu câu trả lời của app, nếu không tỷ lệ trùng ý vô nghĩa.
  const answer = label ? { ...item.answer, ...label } : {};
  const usable = systems.filter(isPlayable);
  const system = usable.find((s) => s.id === answer.systemId);
  const orientation = orientationById(answer.orientation);
  const agree = coachAgreement(quiz, labels);
  return `<section class="card"><h2>Gắn đáp án của huấn luyện viên</h2><p>Đã gắn ${agree.labeled}/${agree.total} thế. ${agree.rate === null ? "Tỷ lệ trùng ý với app hiện sau thế đầu tiên." : `App trùng ý ${agree.same}/${agree.labeled} thế (${Math.round(agree.rate * 100)}%). Mốc cần đạt là 80% trên 50 thế.`}</p>
${tableSvg({ balls: item.balls, labels: system ? scaleLabels(system, orientation) : [], marks: system && answer.numbers ? numberMarks(system, answer.numbers, orientation) : [], title: `Thế ${item.id}` })}
<p><b>Thế ${v.quizIndex + 1}/${quiz.length}.</b> ${item.shot.aimPoint ? "Đánh băng trước" : "Chạm bi vàng trước"}. ${label ? `Đã gắn bởi ${ctx.escape(label.labeledBy)}. App trả lời: ${ctx.escape(usable.find((s) => s.id === item.answer.systemId)?.name || "Không bộ nào")}${item.answer.numbers ? `, đánh vào ${vi(item.answer.numbers.aim, 1)}` : ""}.` : "Chưa có đáp án của huấn luyện viên. Câu trả lời của app được giấu tới khi bạn lưu."}</p>
<form id="labelForm" class="inline-form"><label>Tên người gắn<input name="by" required value="${ctx.escape(v.reviewer)}"/></label><label>Bộ số đúng<select name="systemId" required>${label ? "" : '<option value="">Chọn bộ số</option>'}${[...usable.map((s) => [s.id, s.name]), ["none", "Không bộ nào"]].map(([id, name]) => `<option value="${id}"${label && (answer.systemId || "none") === id ? " selected" : ""}>${ctx.escape(name)}</option>`).join("")}</select></label><label>Điểm trúng, nếu có<input name="arrival" type="number" step="0.5" value="${answer.numbers?.arrival ?? ""}"/></label><button class="button">Lưu và sang thế sau</button></form>
<div class="actions"><button type="button" class="button ghost" data-quiz-step="-1">Thế trước</button><button type="button" class="button ghost" data-quiz-step="1">Thế sau</button></div><p id="labelStatus" role="status"></p></section>`;
}
/**
 * Đáp án của huấn luyện viên; giữ số của app khi cùng bộ và cùng điểm trúng.
 * Bỏ trống điểm trúng mà khác bộ với app thì chỉ lưu bộ số, không có phần số.
 */
export function buildLabel(item, systems, { by, systemId, arrival }) {
  const stamp = { labeledBy: by.trim(), labeledAt: localDay() };
  if (!stamp.labeledBy) return { error: "Cần tên người gắn đáp án" };
  if (systemId === "none")
    return { label: { ...stamp, systemId: null, numbers: null } };
  const { answer } = item;
  const system = atEp(
    systems.find((s) => s.id === systemId),
    item.shot.english,
  );
  if (
    answer.systemId === systemId &&
    (!Number.isFinite(arrival) || arrival === answer.numbers.arrival)
  )
    return { label: { ...stamp, systemId, numbers: answer.numbers } };
  const why = `Đáp án của ${stamp.labeledBy}`;
  if (!Number.isFinite(arrival))
    return { label: { ...stamp, systemId, numbers: null, why } };
  // Chạm bi trước thì số tính từ chỗ chạm bi, không phải từ vị trí bi chủ.
  const { shot, balls } = item;
  const origin = shot.aimPoint ? balls.cue : balls[shot.targetBall];
  const orientation =
    answer.systemId === systemId
      ? orientationById(answer.orientation)
      : suggestOrientation(system, origin, arrival);
  const input = { system, arrival, orientation };
  const solved = shot.aimPoint
    ? solveSystem({ ...input, origin })
    : solveBallFirst({
        ...input,
        balls,
        targetBall: shot.targetBall,
        force: shot.force,
        ep: Math.abs(shot.english) || 2,
        spinSide: runningSide(system, orientation) || 1,
      });
  if (!solved.ok) return { error: solved.reason };
  const { start, aim } = solved.solution || solved;
  return {
    label: {
      ...stamp,
      systemId,
      orientation: orientation.id,
      numbers: { start, aim, arrival },
      why,
    },
  };
}

function videoTargets(ctx) {
  const { courses, technique } = ctx.state.content;
  return [
    ...courses.flatMap((c) =>
      c.lessons.map((l) => [l.id, `Bộ 50: ${l.title}`]),
    ),
    ...technique.map((t) => [
      t.id,
      `${t.kind === "stroke" ? "Ra cơ" : "Tư thế"}: ${t.name}`,
    ]),
  ];
}
function videoAdminHtml(ctx) {
  const targets = new Map(videoTargets(ctx));
  const { customVideos, content } = ctx.state;
  return `<section class="card"><h2>Gắn video vào bài</h2><p>Dán link YouTube của đúng một video. Mỗi mốc ghi một dòng, ví dụ <code>1:22 Vị trí và công thức</code>. Thêm <code>@bo-50-vd3</code> ở cuối dòng để đặt sẵn thế bi đó khi bấm mốc.</p>
<form id="videoForm" class="stack-form"><label>Bài học<select name="lessonId">${[...targets].map(([id, name]) => `<option value="${id}">${ctx.escape(name)}</option>`).join("")}</select></label><label>Link YouTube<input name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…"/></label><label>Tên video<input name="title" required/></label><label>Tên kênh<input name="channel"/></label><label>Mốc thời gian<textarea name="markers" rows="4"></textarea></label><button class="button">Thêm video</button></form><p id="videoStatus" role="status" class="is-wrong">${view(ctx).errors.map(ctx.escape).join(". ")}</p></section>
${customVideos.length ? `<section class="card"><h2>Video bạn đã thêm</h2><ul class="plain-list">${customVideos.map((v, i) => `<li>${ctx.escape(v.title)} · ${ctx.escape(targets.get(v.lessonId) || v.lessonId)}, ${v.markers.length} mốc <button type="button" class="text-button" data-remove-video="${i}">Gỡ</button></li>`).join("")}</ul></section>` : ""}
<section class="card"><h2>Video có sẵn</h2><ul class="plain-list">${content.videos.map((v) => `<li><a href="https://www.youtube.com/watch?v=${v.youtubeId}" target="_blank" rel="noreferrer">${ctx.escape(v.title)}</a> · ${ctx.escape(v.channel)}, kiểm tra ngày ${v.checkedAt.split("-").reverse().join("/")}${v.markers.length ? `, mốc ${v.markers.map((m) => clock(m.seconds)).join(", ")}` : ""}</li>`).join("")}</ul></section>`;
}
/** "1:22 Nội dung @bo-50-vd3" mỗi dòng → danh sách mốc. */
export function parseMarkers(text) {
  return text
    .split("\n")
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const match = row.match(
        /^(?:(\d+):)?(\d{1,3}):([0-5]\d)\s+(.+?)(?:\s+@([\w-]+))?$/,
      );
      if (!match) throw new Error(`Mốc sai định dạng: ${row}`);
      const [, h = 0, m, s, label, exampleId] = match;
      return {
        seconds: Number(h) * 3600 + Number(m) * 60 + Number(s),
        label,
        ...(exampleId ? { exampleId } : {}),
      };
    });
}

const scaleFields = (role, name, rail) => {
  const options = Object.keys(RAILS)
    .map(
      (id) =>
        `<option value="${id}"${id === rail ? " selected" : ""}>${RAIL_LABELS[id]}</option>`,
    )
    .join("");
  const field = (key, label, value) =>
    `<label>${label}<input name="${role}-${key}" type="number" step="0.5" required value="${value}"/></label>`;
  return `<fieldset class="scale-fields"><legend>${name}</legend><label>Băng<select name="${role}-rail">${options}</select></label>${field("from", "Từ nút", role === "start" ? 0 : 8)}${field("to", "Tới nút", role === "start" ? 6 : 1)}${field("value", "Số ở nút đầu", role === "start" ? 50 : 0)}${field("step", "Mỗi nút cộng", role === "start" ? -5 : 10)}<label>Đọc tại<select name="${role}-read"><option value="ray">Tâm nút, theo tia</option><option value="edge"${role === "arrival" ? " selected" : ""}>Mép băng</option></select></label></fieldset>`;
};
function systemFormHtml(ctx) {
  const rails = (name, chosen) =>
    `<label>${name}<select name="${chosen}">${Object.entries(RAIL_LABELS)
      .map(
        ([id, text]) =>
          `<option value="${id}"${{ rail1: "long-top", rail2: "short-right", rail3: "long-bottom" }[chosen] === id ? " selected" : ""}>${text}</option>`,
      )
      .join("")}</select></label>`;
  return `<section class="card"><h2>Thêm bộ số</h2><p>Mô tả ở hướng xuất phát từ phía dưới bên trái; app tự lật cho ba hướng còn lại. Băng dài đánh nút 0–8 từ trái sang phải, băng ngắn 0–4 từ trên xuống. Không có nguồn thì bộ số chỉ lưu ở trạng thái chưa kiểm chứng.</p>
<form id="systemForm" class="stack-form"><label>Tên bộ số<input name="name" required/></label><label>Mô tả<textarea name="description" rows="2"></textarea></label><fieldset><legend>Thứ tự ba băng</legend>${rails("Băng 1", "rail1")}${rails("Băng 2", "rail2")}${rails("Băng 3", "rail3")}</fieldset>
<label>Công thức<select name="op"><option value="−">Điểm đầu − điểm đánh = điểm trúng</option><option value="+">Điểm đầu + điểm đánh = điểm trúng</option></select></label>
${scaleFields("start", "Thang điểm đầu", "long-bottom")}${scaleFields("aim", "Thang điểm đánh", "long-top")}${scaleFields("arrival", "Thang điểm trúng", "long-bottom")}
<label>Ép phê thuận là bên<select name="runningSide"><option value="right">Phải</option><option value="left">Trái</option></select></label>
<label>Tên nguồn<input name="sourceTitle"/></label><label>Đường dẫn nguồn<input name="sourceUrl" type="url"/></label><button class="button">Kiểm tra và lưu</button></form><p id="systemStatus" role="status"></p></section>`;
}
/** Dựng bộ số từ form, dùng chung bộ kiểm với data/boso.json. */
export function buildSystem(data) {
  const slug = data.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const scale = (role) => [
    {
      rail: data[`${role}-rail`],
      read: data[`${role}-read`],
      ...Object.fromEntries(
        ["from", "to", "value", "step"].map((key) => [
          key,
          parseRailValue(String(data[`${role}-${key}`] ?? "")),
        ]),
      ),
    },
  ];
  const unit = Math.abs(scale("aim")[0].step) >= 5 ? 1 : 0.2;
  const value = (roleId) => ({ kind: "value", roleId });
  const operator = (op) => ({ kind: "operator", op });
  return {
    id: slug,
    version: "1.0.0",
    name: data.name.trim(),
    category: "Tự thêm",
    difficulty: "Tùy chỉnh",
    description: data.description?.trim() || "",
    rule: `Điểm đầu ${data.op} điểm đánh = điểm trúng`,
    sources:
      data.sourceTitle?.trim() && data.sourceUrl?.trim()
        ? [{ title: data.sourceTitle.trim(), url: data.sourceUrl.trim() }]
        : [],
    route: [data.rail1, data.rail2, data.rail3],
    conditions: {
      spin: "running",
      runningSide: data.runningSide,
      ep: [2, 3],
      force: 60,
      notes: ["Ép phê thuận 2–3 EP"],
    },
    tolerance: { aim: unit, fit: unit * 2, near: unit * 4 },
    decimals: unit === 1 ? 0 : 1,
    scales: {
      start: scale("start"),
      aim: scale("aim"),
      arrival: scale("arrival"),
    },
    formulaTemplate: [
      value("start"),
      operator(data.op),
      value("aim"),
      operator("="),
      value("arrival"),
    ],
  };
}

const VIEWS = {
  duyet: reviewHtml,
  "dap-an": labelHtml,
  video: videoAdminHtml,
  "bo-so": systemFormHtml,
};
export function render(ctx, param) {
  const tab = VIEWS[param] ? param : "duyet";
  return `<section class="page-head"><h1>Quản trị nội dung</h1><p>Dành cho huấn luyện viên và người soạn bài. Mọi thay đổi lưu trên máy này.</p></section><div class="tabs">${TABS.map(([id, name]) => `<a href="#admin/${id}" class="${id === tab ? "active" : ""}"${id === tab ? ' aria-current="page"' : ""}>${name}</a>`).join("")}</div>${VIEWS[tab](ctx)}`;
}
export function bind(ctx) {
  const { state } = ctx;
  const v = view(ctx);
  const on = (selector, event, handler) =>
    document.querySelector(selector)?.addEventListener(event, handler);
  on("#reviewer", "input", (event) => (v.reviewer = event.target.value));
  document.querySelectorAll("[data-approve]").forEach((button) =>
    button.addEventListener("click", () => {
      const { item } = reviewables(ctx).find(
        (r) => r.item.id === button.dataset.approve,
      );
      try {
        state.contentReviews = approveContent(
          state.contentReviews,
          item,
          v.reviewer,
        );
      } catch (error) {
        ctx.toast(error.message);
        return document.querySelector("#reviewer").focus();
      }
      ctx.save();
      ctx.rerender();
    }),
  );
  document.querySelectorAll("[data-revoke]").forEach((button) =>
    button.addEventListener("click", () => {
      const { [button.dataset.revoke]: _, ...rest } = state.contentReviews;
      state.contentReviews = rest;
      ctx.save();
      ctx.rerender();
    }),
  );
  const move = (step) => {
    const { length } = state.content.quiz;
    v.quizIndex = (v.quizIndex + step + length) % length;
    ctx.rerender();
  };
  document
    .querySelectorAll("[data-quiz-step]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        move(Number(button.dataset.quizStep)),
      ),
    );
  on("#labelForm", "submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    const item = state.content.quiz[v.quizIndex];
    const { label, error } = buildLabel(
      item,
      state.content.systems.filter(isPlayable),
      {
        by: data.by,
        systemId: data.systemId,
        arrival: data.arrival === "" ? NaN : Number(data.arrival),
      },
    );
    if (error) {
      document.querySelector("#labelStatus").textContent = error;
      return;
    }
    v.reviewer = data.by;
    state.quizLabels = { ...state.quizLabels, [item.id]: label };
    ctx.save();
    move(1);
  });
  on("#videoForm", "submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    try {
      const video = {
        youtubeId: youtubeIdFrom(data.url.trim()),
        title: data.title.trim(),
        channel: data.channel.trim(),
        lessonId: data.lessonId,
        markers: parseMarkers(data.markers),
        checkedAt: localDay(),
      };
      v.errors = video.youtubeId
        ? validateVideo(video)
        : ["Cần link tới đúng một video YouTube, không phải trang tìm kiếm"];
      if (!v.errors.length) {
        state.customVideos = [...state.customVideos, video];
        ctx.save();
        ctx.toast("Đã thêm video vào bài");
      }
    } catch (error) {
      v.errors = [error.message];
    }
    if (v.errors.length)
      document.querySelector("#videoStatus").textContent = v.errors.join(". ");
    else ctx.rerender();
  });
  document.querySelectorAll("[data-remove-video]").forEach((button) =>
    button.addEventListener("click", () => {
      state.customVideos = state.customVideos.filter(
        (_, i) => i !== Number(button.dataset.removeVideo),
      );
      ctx.save();
      ctx.rerender();
    }),
  );
  on("#systemForm", "submit", async (event) => {
    event.preventDefault();
    const status = document.querySelector("#systemStatus");
    const system = buildSystem(Object.fromEntries(new FormData(event.target)));
    const errors = validateBosoSystem(system);
    if (ctx.systems().some((s) => s.id === system.id))
      errors.push("Đã có bộ số trùng tên");
    if (errors.length) {
      status.textContent = [...new Set(errors)].join(". ");
      return;
    }
    const saved = await ctx.saveSystem(system);
    if (saved.errors) status.textContent = saved.errors.join(". ");
    else {
      ctx.toast(`Đã lưu ${system.name}`);
      ctx.openSystem(system.id);
    }
  });
}
