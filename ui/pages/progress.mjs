/** Trang chủ (hôm nay tập gì) và trang Tiến độ theo sáu kỹ năng. */
import {
  MIN_RESULTS,
  dailyPlan,
  localDay,
  skillSummary,
} from "../skill-model.mjs";
import { streakSummary } from "../boso-model.mjs";

const lessonsOf = (ctx) =>
  ctx.state.content.courses.flatMap((course) => course.lessons);
export const planFor = (ctx) =>
  dailyPlan({
    attempts: ctx.state.attempts,
    queue: ctx.state.reviewQueue,
    progress: ctx.state.progress,
    lessons: lessonsOf(ctx),
    day: localDay(),
  });

function skillsHtml(ctx) {
  return `<ul class="skills">${skillSummary(ctx.state.attempts)
    .map((s) => {
      const known = s.score !== null;
      return `<li><b>${s.name}</b><span class="skill-bar" aria-hidden="true"><i style="width:${known ? s.score : 0}%"></i></span><span class="skill-score">${known ? s.score : `Chưa đủ dữ liệu, có ${s.count}/${MIN_RESULTS}`}</span><small>${s.count ? `${s.sim} mô phỏng, ${s.table} bàn thật` : "Chưa có kết quả"}</small></li>`;
    })
    .join("")}</ul>`;
}
export function homeHtml(ctx) {
  const streak = streakSummary(ctx.state.gamification.streak, localDay());
  const plan = planFor(ctx);
  return `<section class="page-head home-head"><h1>Hôm nay tập gì</h1><p>${streak.current ? `Bạn đã tập ${streak.current} ngày liên tiếp${streak.todayDone ? ", hôm nay đã tính" : ". Lưu một kết quả để giữ chuỗi"}.` : "Lưu một kết quả tập để bắt đầu chuỗi ngày tập."}</p><a class="button ghost" href="#ban">Ra Bàn 3D</a></section>
<ol class="plan">${plan.map((item, i) => `<li><a href="${item.href}"${i === 0 ? ' class="is-first"' : ""}><b>${ctx.escape(item.title)}</b><span>${ctx.escape(item.reason)}</span></a></li>`).join("")}</ol>
<section><div class="section-title"><h2>Sáu kỹ năng</h2><a href="#analytics">Xem tiến độ</a></div>${skillsHtml(ctx)}</section>`;
}

const dayText = (day) => day.split("-").reverse().slice(0, 2).join("/");
export function analyticsHtml(ctx, { summary, calibration }) {
  const { attempts, reviewQueue } = ctx.state;
  const recent = attempts.slice(-12);
  const plan = planFor(ctx)[0];
  const number = (value, name) =>
    `<div><b>${value}</b><span>${name}</span></div>`;
  return `<section class="page-head"><h1>Tiến độ</h1><p>${summary.count ? `Dựa trên ${summary.count} kết quả đã lưu. Kết quả trên bàn thật được tính nặng gấp đôi mô phỏng.` : "Chưa có kết quả nào. Làm một bài bất kỳ, số liệu hiện ngay sau lần đầu."}</p></section>
${summary.count ? `<section class="stats">${number(summary.average, "Điểm trung bình")}${number(`${summary.consistency}%`, "Độ ổn định")}${number(reviewQueue.length, "Thế đang chờ ôn")}</section>` : ""}
<section><h2>Sáu kỹ năng</h2>${skillsHtml(ctx)}</section>
${plan ? `<section class="card"><h2>Nên tập tiếp: ${ctx.escape(plan.title)}</h2><p>${ctx.escape(plan.reason)}</p><a class="button" href="${plan.href}">Bắt đầu</a></section>` : ""}
${recent.length ? `<section class="card trend"><h2>${recent.length} kết quả gần nhất</h2><div class="bars">${recent.map((a) => `<div><span style="height:${Math.max(4, a.score)}%"></span><small>${a.score}</small><small>${a.day ? dayText(a.day) : ""}</small></div>`).join("")}</div></section>` : ""}
<section class="card calibration"><h2>Độ lệch so với đường dự đoán</h2><p>${calibration.count ? `Đã đo ${calibration.count} cú, lệch trung bình ${String(calibration.averageOffset).replace(".", ",")} băng.` : "Ghi độ lệch sau mỗi cú ở trang Đánh tự do để biết mô phỏng khác bàn của bạn bao nhiêu."}</p><p>${ctx.escape(calibration.correction)}</p></section>
<section class="card"><h2>Mục tiêu của tôi</h2><form id="targetForm" class="inline-form"><label>Mục tiêu luyện tập<input name="target" value="${ctx.escape(ctx.state.trainingTarget)}"/></label><button class="button ghost">Lưu mục tiêu</button></form><p><a href="#review">Xem lại video đã lưu và cấu hình bàn</a></p></section>`;
}
export function bindAnalytics(ctx) {
  document.querySelector("#targetForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = new FormData(event.target).get("target").trim();
    if (value) ctx.state.trainingTarget = value;
    ctx.save();
    ctx.toast("Đã lưu mục tiêu luyện tập");
  });
}
