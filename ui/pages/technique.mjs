/** Phát lực và tư thế: bài ra cơ, thang lực, ép phê, checklist, video tự quay. */
import { runShot } from "../../physics/route.mjs";
import { cuePath, tableSvg } from "../table-view.mjs";
import {
  MAX_CHECK_GAP,
  checklistGap,
  createAttempt,
  ladderStats,
} from "../skill-model.mjs";
import { embedUrl } from "../content-model.mjs";
import { followArt, postureArt, tipArt } from "./technique-art.mjs";
import {
  badgeHtml,
  bindVideos,
  sourcesHtml,
  vi,
  videoHtml,
  videosFor,
} from "./shared.mjs";

const TABS = [
  ["ra-co", "Ra cơ"],
  ["thang-luc", "Thang lực"],
  ["ep-phe", "Ép phê và lực"],
  ["tu-the", "Tư thế"],
  ["video", "Xem lại mình"],
];
export const FORCES = [45, 65, 85];
export const LADDER = [1, 2, 3, 4];
export const LADDER_SHOTS = 5;
const itemsOf = (ctx, kind) =>
  ctx.state.content.technique.filter((item) => item.kind === kind);
const view = (ctx) =>
  (ctx.state.technique ||= {
    checks: {},
    ladder: { target: 1, stops: {} },
    ep: 2,
    vertical: 0,
    compared: null,
  });

function checklistHtml(ctx, item) {
  const { self, coach, gap } = checklistGap(ctx.state.attempts, item.id);
  const line = (saved, who) =>
    saved
      ? `<p class="hint">${who}: ${saved.metrics.passed}/${saved.metrics.total} mục, ngày ${saved.day.split("-").reverse().join("/")}.</p>`
      : "";
  return `<form class="checklist" data-checklist="${item.id}"><fieldset><legend>Chấm sau khi tập</legend>${item.checklist
    .map(
      (text, i) =>
        `<label class="choice"><input type="checkbox" name="muc" value="${i}"/> ${ctx.escape(text)}</label>`,
    )
    .join(
      "",
    )}</fieldset><div class="checklist-by"><label>Người chấm<select name="by"><option value="self">Tự chấm</option><option value="coach">Huấn luyện viên chấm</option></select></label><label>Tập ở đâu<select name="source"><option value="table">Bàn thật</option><option value="sim">Tập khô, không có bàn</option></select></label></div><button class="button ghost">Lưu kết quả</button>${line(self, "Tự chấm gần nhất")}${line(coach, "Huấn luyện viên chấm")}${gap === null ? "" : `<p class="${gap > MAX_CHECK_GAP ? "is-wrong" : "is-ok"}">${gap ? `Hai bên lệch ${gap} mục.` : "Hai bên chấm giống nhau."}</p>`}</form>`;
}
const videoBlock = (ctx, item) => {
  const videos = videosFor(ctx, item.id);
  return videos.length
    ? `<details class="tech-video"><summary>Xem video${videos.length > 1 ? ` (${videos.length})` : ""}</summary>${videos.map((v) => videoHtml(ctx, v)).join("")}</details>`
    : `<p class="empty-note">Chưa có video cho bài này. Bạn có thể gắn video trong trang <a href="#admin">Quản trị</a>.</p>`;
};

function strokesHtml(ctx) {
  return `<p class="calc-note">Bàn mô phỏng của app chỉ thay đổi được lực, chưa mô phỏng được khác biệt giữa các kiểu ra cơ. Phần này cần tập trên bàn thật.</p>
<div class="tech-list">${itemsOf(ctx, "stroke")
    .map(
      (item) =>
        `<article class="card" id="${item.id}"><div class="tech-head"><h2>${ctx.escape(item.name)}</h2>${badgeHtml(ctx, item)}</div>${followArt(item.follow)}<dl><dt>Đặc điểm</dt><dd>${ctx.escape(item.feature)}</dd><dt>Dùng khi</dt><dd>${ctx.escape(item.use)}</dd><dt>Bài tập</dt><dd>${ctx.escape(item.drill)}</dd></dl>${videoBlock(ctx, item)}${checklistHtml(ctx, item)}${sourcesHtml(ctx, item)}</article>`,
    )
    .join("")}</div>`;
}
/** Người học tự chấm có sát huấn luyện viên không, tính trên mọi bài tư thế. */
function gapHtml(ctx) {
  const items = itemsOf(ctx, "posture");
  const gaps = items
    .map((item) => checklistGap(ctx.state.attempts, item.id).gap)
    .filter((gap) => gap !== null);
  return `<p class="calc-note">Nhờ huấn luyện viên chấm cùng lượt tập, mỗi người chấm riêng, để biết bạn tự chấm có sát không. ${gaps.length ? `Đã so ${gaps.length}/${items.length} bài, lệch nhiều nhất ${Math.max(...gaps)} mục.` : "Chưa so bài nào."} Mốc cần đạt là lệch tối đa ${MAX_CHECK_GAP} mục mỗi bài.</p>`;
}
function postureHtml(ctx) {
  return `${gapHtml(ctx)}<div class="tech-list">${itemsOf(ctx, "posture")
    .map(
      (item) =>
        `<article class="card" id="${item.id}"><div class="tech-head"><h2>${ctx.escape(item.name)}</h2>${badgeHtml(ctx, item)}</div><div class="right-wrong"><figure class="is-right">${postureArt(item.art, true)}<figcaption><b>Đúng.</b> ${ctx.escape(item.right)}</figcaption></figure><figure class="is-false">${postureArt(item.art, false)}<figcaption><b>Sai.</b> ${ctx.escape(item.wrong)}</figcaption></figure></div><dl><dt>Tự kiểm tra</dt><dd>${ctx.escape(item.test)}</dd></dl>${videoBlock(ctx, item)}${checklistHtml(ctx, item)}${sourcesHtml(ctx, item)}</article>`,
    )
    .join("")}</div>`;
}

function ladderHtml(ctx) {
  const { ladder } = view(ctx);
  const rows = LADDER.map((target) => {
    const last = ctx.state.attempts
      .filter((a) => a.kind === "ladder" && a.metrics.target === target)
      .at(-1);
    return { target, last };
  });
  const stops = ladder.stops[ladder.target] || [];
  return `<section class="card"><h2>Đánh bi chủ đi đúng số lượt bàn</h2><p>Đặt bi chủ sát băng ngắn, đánh dọc bàn. Một lượt là đi hết chiều dài bàn, tức 8 nút. Mỗi mức đánh ${LADDER_SHOTS} cú, nhập nơi bi dừng.</p>
<div class="tabs" role="group" aria-label="Mục tiêu">${LADDER.map((t) => `<button type="button" data-ladder="${t}" class="${t === ladder.target ? "active" : ""}" aria-pressed="${t === ladder.target}">${t} lượt</button>`).join("")}</div>
<form id="ladderForm" class="ladder-form">${Array.from({ length: LADDER_SHOTS }, (_, i) => `<fieldset><legend>Cú ${i + 1}</legend><label>Lượt đủ<input name="full${i}" type="number" min="0" max="8" required value="${stops[i] ? Math.floor(stops[i]) : ladder.target}"/></label><label>và nút<input name="part${i}" type="number" min="0" max="7.5" step="0.5" required value="${stops[i] ? (stops[i] % 1) * 8 : 0}"/></label></fieldset>`).join("")}<label>Tập ở đâu<select name="source"><option value="table">Bàn thật</option><option value="sim">Mô phỏng trong app</option></select></label><button class="button">Tính độ đều</button></form></section>
<section class="card"><h2>Kết quả từng mức</h2><table class="data-table"><thead><tr><th>Mục tiêu</th><th>Lệch trung bình</th><th>Độ đều</th><th>Xu hướng</th></tr></thead><tbody>${rows
    .map(({ target, last }) =>
      last
        ? `<tr><td>${target} lượt</td><td>${vi(last.metrics.offset * 8, 1)} nút</td><td>±${vi(last.metrics.spread * 8, 1)} nút</td><td>${Math.abs(last.metrics.bias) < 0.03 ? "Vừa" : last.metrics.bias > 0 ? "Hay mạnh tay" : "Hay nhẹ tay"}</td></tr>`
        : `<tr><td>${target} lượt</td><td colspan="3">Chưa tập mức này</td></tr>`,
    )
    .join("")}</tbody></table></section>`;
}

function spinHtml(ctx) {
  const v = view(ctx);
  const name =
    v.ep === 0
      ? "Không ép phê"
      : `${Math.abs(v.ep)} EP ${v.ep < 0 ? "trái" : "phải"}`;
  const compared = v.compared;
  return `<section class="card spin-card"><div>${tipArt(v.ep, v.vertical)}</div><div><h2>${name}${v.vertical ? `, ${v.vertical > 0 ? "đầu bi" : "retro"} ${Math.abs(v.vertical)}` : ""}</h2><p>Nhìn từ phía sau bi chủ. Vòng trong là giới hạn an toàn, chạm ra ngoài dễ trượt cơ.</p><label>Ép phê trái hoặc phải<input type="range" id="spinEp" min="-4" max="4" value="${v.ep}"/></label><label>Retro hoặc đầu bi<input type="range" id="spinVertical" min="-4" max="4" value="${v.vertical}"/></label><p class="hint">Tạm quy ước 1 EP bằng một nấc ép phê trong app, chờ huấn luyện viên xác nhận.</p><button type="button" class="button ghost" id="spinApply">Dùng mức này ở Đánh tự do</button></div></section>
<section class="card"><h2>Cùng một cú, ba mức lực</h2><p>Dùng thế bi đang đặt ở trang Đánh tự do, giữ nguyên hướng ngắm và ép phê ở trên.</p>${tableSvg({ balls: ctx.state.balls, paths: compared ? compared.map((c) => c.path) : [], marks: compared ? compared.map((c) => ({ role: "luc", value: c.force, text: c.force, point: c.path.at(-1) })) : [], title: "So sánh ba mức lực" })}
<div class="actions"><button type="button" class="button" id="compareForce">So sánh lực ${FORCES.join(", ")}</button></div>${compared ? `<ul class="compare-list" role="status">${compared.map((c, i) => `<li><svg viewBox="0 0 40 6" aria-hidden="true"><line x1="0" y1="3" x2="40" y2="3" class="tv-duong tv-duong-${i}"/></svg>Lực ${c.force}: bi chủ chạm ${c.cushions} băng, dừng tại chấm ${c.force}</li>`).join("")}</ul>` : ""}</section>`;
}

function mirrorHtml(ctx) {
  const samples = ctx.state.content.videos.filter((v) =>
    v.lessonIds?.some((id) => id.startsWith("tu-the")),
  );
  const slot = (id, title) =>
    `<figure class="own-video"><figcaption>${title}</figcaption><video data-own="${id}" playsinline controls muted hidden></video><label class="button ghost">Chọn video<input type="file" accept="video/*" data-own-file="${id}" class="visually-hidden"/></label></figure>`;
  return `<section class="card"><h2>So mình với video mẫu</h2><p>Quay một cú từ chính diện và một cú từ phía ngang. Video chỉ mở trên máy này, không tải đi đâu và biến mất khi bạn rời trang.</p>
<div class="own-grid">${slot("front", "Chính diện")}${slot("side", "Phía ngang")}<figure class="own-video"><figcaption>Video mẫu</figcaption><div class="video-frame"><iframe id="sampleFrame" src="${samples[0] ? embedUrl(samples[0].youtubeId) : "about:blank"}" title="Video mẫu" loading="lazy" allowfullscreen></iframe></div><label>Chọn mẫu<select id="sampleSelect">${samples.map((v) => `<option value="${v.youtubeId}">${ctx.escape(v.title)}</option>`).join("")}</select></label></figure></div>
<div class="actions" role="group" aria-label="Điều khiển hai video của bạn"><button type="button" class="button" id="ownPlay">Chạy cả hai</button><button type="button" class="button ghost" data-own-step="-0.04">Lùi một chút</button><button type="button" class="button ghost" data-own-step="0.04">Tới một chút</button>${[0.25, 0.5, 1].map((r) => `<button type="button" class="button ghost" data-own-rate="${r}" aria-pressed="${r === 1}">${vi(r, 2)}×</button>`).join("")}</div><p id="ownStatus" role="status"></p></section>
<p>Xem xong thì chấm theo <a href="#technique/tu-the">checklist tư thế</a>.</p>`;
}

const VIEWS = {
  "ra-co": strokesHtml,
  "thang-luc": ladderHtml,
  "ep-phe": spinHtml,
  "tu-the": postureHtml,
  video: mirrorHtml,
};
export function render(ctx, param) {
  const tab = VIEWS[param] ? param : "ra-co";
  if (!ctx.state.content.technique.length)
    return '<p class="empty-note">Chưa tải được bài kỹ thuật.</p>';
  return `<section class="page-head"><h1>Phát lực và tư thế</h1></section><div class="tabs">${TABS.map(([id, name]) => `<a href="#technique/${id}" class="${id === tab ? "active" : ""}"${id === tab ? ' aria-current="page"' : ""}>${name}</a>`).join("")}</div>${VIEWS[tab](ctx)}`;
}

/** Ba đường bi cùng thế, cùng ngắm, chỉ khác lực. */
export function compareForces(balls, draft, tableProfile) {
  return FORCES.map((force) => {
    const shot = runShot(balls, { ...draft, force }, tableProfile);
    return {
      force,
      path: cuePath(shot),
      cushions: shot.events.filter((e) => e.type === "cushion" && e.ball === 0)
        .length,
    };
  });
}
export function bind(ctx) {
  const v = view(ctx);
  const on = (selector, event, handler) =>
    document.querySelector(selector)?.addEventListener(event, handler);
  bindVideos(document);
  document.querySelectorAll("[data-checklist]").forEach((form) =>
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const item = ctx.state.content.technique.find(
        (t) => t.id === form.dataset.checklist,
      );
      const data = new FormData(form);
      const items = data.getAll("muc").map(Number),
        passed = items.length,
        total = item.checklist.length;
      ctx.recordAttempt(
        createAttempt({
          kind: "checklist",
          skill: item.kind === "stroke" ? "force" : "posture",
          drillId: item.id,
          score: (passed / total) * 100,
          metrics: { passed, total, items, by: data.get("by") },
          source: data.get("source"),
        }),
      );
      ctx.toast(`Đã lưu ${item.name}: ${passed}/${total} mục`);
      ctx.rerender();
    }),
  );
  document.querySelectorAll("[data-ladder]").forEach((button) =>
    button.addEventListener("click", () => {
      v.ladder.target = Number(button.dataset.ladder);
      ctx.rerender();
    }),
  );
  on("#ladderForm", "submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    const stops = Array.from(
      { length: LADDER_SHOTS },
      (_, i) => Number(data.get(`full${i}`)) + Number(data.get(`part${i}`)) / 8,
    );
    const { target } = v.ladder;
    v.ladder.stops[target] = stops;
    const { score, ...metrics } = ladderStats(target, stops);
    ctx.recordAttempt(
      createAttempt({
        kind: "ladder",
        skill: "force",
        drillId: "thang-luc",
        score,
        metrics: { target, ...metrics },
        source: data.get("source"),
      }),
    );
    ctx.toast(`Đã lưu mức ${target} lượt`);
    ctx.rerender();
  });
  const spin = (key) => (event) => {
    v[key] = Number(event.target.value);
    v.compared = null;
    const { id } = event.target;
    ctx.rerender();
    document.querySelector(`#${id}`)?.focus();
  };
  on("#spinEp", "change", spin("ep"));
  on("#spinVertical", "change", spin("vertical"));
  on("#spinApply", "click", () => {
    Object.assign(ctx.state.shotDraft, { english: v.ep, vertical: v.vertical });
    ctx.go("#practice");
  });
  on("#compareForce", "click", () => {
    const { targetBall, cutAngle = 0, aimPoint = null } = ctx.state.shotDraft;
    v.compared = compareForces(
      ctx.state.balls,
      { targetBall, cutAngle, aimPoint, english: v.ep, vertical: v.vertical },
      ctx.tableProfile(),
    );
    ctx.rerender();
  });
  bindOwnVideos();
}
function bindOwnVideos() {
  const videos = [...document.querySelectorAll("[data-own]")];
  if (!videos.length) return;
  const status = document.querySelector("#ownStatus");
  const ready = () => videos.filter((video) => video.src);
  let rate = 1;
  document.querySelectorAll("[data-own-file]").forEach((input) =>
    input.addEventListener("change", () => {
      const file = input.files[0];
      if (!file) return;
      const video = document.querySelector(
        `[data-own="${input.dataset.ownFile}"]`,
      );
      if (video.src) URL.revokeObjectURL(video.src);
      // Chỉ tạo địa chỉ tạm trong trình duyệt; file không rời khỏi máy.
      video.src = URL.createObjectURL(file);
      video.hidden = false;
      video.playbackRate = rate;
      status.textContent = `Đã mở ${file.name}`;
    }),
  );
  document.querySelector("#ownPlay").onclick = (event) => {
    if (!ready().length) {
      status.textContent = "Chọn ít nhất một video trước.";
      return;
    }
    const paused = ready().every((video) => video.paused);
    ready().forEach((video) => (paused ? video.play() : video.pause()));
    event.target.textContent = paused ? "Tạm dừng" : "Chạy cả hai";
  };
  document.querySelectorAll("[data-own-step]").forEach((button) => {
    button.onclick = () =>
      ready().forEach((video) => {
        video.pause();
        video.currentTime += Number(button.dataset.ownStep);
      });
  });
  document.querySelectorAll("[data-own-rate]").forEach((button) => {
    button.onclick = () => {
      rate = Number(button.dataset.ownRate);
      ready().forEach((video) => (video.playbackRate = rate));
      document
        .querySelectorAll("[data-own-rate]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      status.textContent = `Tốc độ ${vi(rate, 2)}×`;
    };
  });
  document
    .querySelector("#sampleSelect")
    ?.addEventListener("change", (event) => {
      document.querySelector("#sampleFrame").src = embedUrl(event.target.value);
    });
}
