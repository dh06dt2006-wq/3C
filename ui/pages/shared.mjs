/** Các mảnh giao diện dùng chung cho những trang học. */
import {
  arrivalPoint,
  flipRail,
  orientationById,
  positionOf,
  railPointAt,
  flipPoint,
  scaleLabels,
} from "../boso-solver.mjs";
import { aimFor, atEp, equationTerms, termText } from "../boso-model.mjs";
import {
  STATUS_LABELS,
  clock,
  contentStatus,
  embedUrl,
} from "../content-model.mjs";
import { ROLE_NAMES, tableSvg } from "../table-view.mjs";

export const vi = (value, digits = 0) => {
  const factor = 10 ** digits;
  return String(Math.round(value * factor) / factor)
    .replace("-", "−")
    .replace(".", ",");
};
/** Điểm trúng của bộ này nằm ở băng thứ mấy: "băng thứ ba". */
export const arrivalRail = (system) =>
  `băng thứ ${["nhất", "hai", "ba", "tư"][system.route.length - 1]}`;
const RAIL_NAMES = {
  "long-top": "băng dài trên",
  "long-bottom": "băng dài dưới",
  "short-left": "băng ngắn trái",
  "short-right": "băng ngắn phải",
};
export function routeName(system, orientation) {
  const names = system.route.map(
    (rail) => RAIL_NAMES[flipRail(rail, orientation)],
  );
  const text = names.join(" → ");
  return text[0].toUpperCase() + text.slice(1);
}
export function statusBadge(item, reviews) {
  const status = contentStatus(item, reviews);
  const who = status === "reviewed" ? ` bởi ${reviews[item.id].by}` : "";
  return { status, text: STATUS_LABELS[status] + who };
}
export function badgeHtml(ctx, item) {
  const { status, text } = statusBadge(item, ctx.state.contentReviews);
  return `<span class="status-badge is-${status}">${ctx.escape(text)}</span>`;
}
export function sourcesHtml(ctx, item) {
  if (!item.sources?.length)
    return `<p class="sources">${ctx.escape(item.sourceNote || "Chưa có nguồn.")}</p>`;
  return `<p class="sources">Nguồn: ${item.sources
    .map(
      (s) =>
        `<a href="${ctx.escape(s.url)}" target="_blank" rel="noreferrer">${ctx.escape(s.title)}</a>`,
    )
    .join(
      " · ",
    )}${item.sourceNote ? `. ${ctx.escape(item.sourceNote)}` : ""}</p>`;
}

/**
 * Ba số để hiện. Khi không bù sai số, điểm đánh tính lại từ số đã làm tròn để
 * người học cộng trừ theo màn hình vẫn đúng.
 */
export function shownNumbers(system, { start, aim, arrival }, adjusted) {
  if (adjusted) return { start, aim, arrival };
  const factor = 10 ** (system.decimals ?? 0);
  const rounded = Math.round(start * factor) / factor;
  return {
    start: rounded,
    aim: aimFor(system, rounded, arrival) ?? aim,
    arrival,
  };
}
/** Ba số của một thế, đặt đúng chỗ trên bàn. */
export function numberMarks(system, numbers, orientation) {
  const marks = [];
  for (const role of ["start", "aim"]) {
    const at = positionOf(system.scales[role], numbers[role]);
    if (at)
      marks.push({
        role,
        value: numbers[role],
        text: vi(numbers[role], system.decimals),
        point: flipPoint(
          railPointAt(at.rail, at.position, at.read),
          orientation,
        ),
      });
  }
  const point = arrivalPoint(system, numbers.arrival, orientation);
  if (point)
    marks.push({
      role: "arrival",
      value: numbers.arrival,
      text: vi(numbers.arrival, system.decimals),
      point,
    });
  return marks;
}
export function legendHtml() {
  return `<ul class="tv-legend">${Object.entries(ROLE_NAMES)
    .map(([role, name]) => `<li class="tv-${role}"><i></i>${name}</li>`)
    .join("")}</ul>`;
}
/**
 * Phép tính cỡ lớn, đúng dạng công thức của bộ số. Truyền `ep` khi phép tính có
 * giá trị ép phê; các số không đo trên băng hiện bằng màu phụ.
 */
export function equationHtml(system, numbers, ep) {
  const own = ep === undefined ? system : atEp(system, ep);
  const fixed = { spin: `Ép phê ${own.level} EP`, factor: "Hệ số" };
  const parts = equationTerms(own, numbers).map((term, i, all) => {
    if (term.op) return term;
    const { role } = term;
    return role in ROLE_NAMES
      ? {
          text: termText(term, all[i - 1], own.decimals),
          name: ROLE_NAMES[role],
          css: `tv-${role}`,
        }
      : {
          text: termText(term, all[i - 1]),
          name: term.name || fixed[role] || "",
          css: "is-fixed",
        };
  });
  const spoken = parts
    .map(({ op, text }) => (op === "=" ? "bằng" : op || text))
    .join(" ");
  return `<div class="equation${parts.length > 5 ? " is-long" : ""}" role="math" aria-label="${spoken}">${parts
    .map(({ op, text, name, css }) =>
      op
        ? `<i>${op}</i>`
        : `<span class="eq-so ${css}"><b>${text}</b>${name ? `<small>${name}</small>` : ""}</span>`,
    )
    .join("")}</div>`;
}
/** Bàn của một ví dụ có sẵn; `reveal` quyết định có hiện số và tia hay không. */
export function exampleTable(system, example, { id = "", reveal = true } = {}) {
  const orientation = orientationById(example.orientation);
  const marks = reveal ? numberMarks(system, example.numbers, orientation) : [];
  return tableSvg({
    id,
    balls: example.balls,
    labels: scaleLabels(system, orientation),
    marks,
    ray: reveal ? { from: marks[0].point, to: marks[1].point } : null,
    title: `Thế bi ${example.name}`,
  });
}

export function videosFor(ctx, lessonId) {
  const own = ctx.state.customVideos.filter((v) => v.lessonId === lessonId);
  const stock = ctx.state.content.videos.filter((v) =>
    v.lessonIds?.includes(lessonId),
  );
  return [...own, ...stock];
}
/** Trình phát nhúng; mốc thời gian đổi `src` nên không cần thư viện ngoài. */
export function videoHtml(ctx, video, start = 0) {
  if (!video) return '<p class="empty-note">Chưa có video cho bài này.</p>';
  const markers = video.markers?.length
    ? `<div class="timestamps" role="group" aria-label="Mốc thời gian">${video.markers
        .map(
          (m) =>
            `<button type="button" data-video-seek="${m.seconds}"><b>${clock(m.seconds)}</b> ${ctx.escape(m.label)}</button>`,
        )
        .join("")}</div>`
    : "";
  return `<figure class="video-player" data-player="${video.youtubeId}"><div class="video-frame"><iframe src="${embedUrl(video.youtubeId, start)}" title="${ctx.escape(video.title)}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><figcaption>${ctx.escape(video.title)} · ${ctx.escape(video.channel || "Video bạn thêm")}. ${video.note ? `${ctx.escape(video.note)} ` : ""}<a href="https://www.youtube.com/watch?v=${video.youtubeId}" target="_blank" rel="noreferrer">Mở trên YouTube</a></figcaption>${markers}</figure>`;
}
export function bindVideos(root, onMarker = () => {}) {
  root.querySelectorAll("[data-video-seek]").forEach((button) => {
    button.onclick = () => {
      const player = button.closest("[data-player]");
      const seconds = Number(button.dataset.videoSeek);
      player.querySelector("iframe").src = embedUrl(
        player.dataset.player,
        seconds,
        true,
      );
      onMarker(player.dataset.player, seconds);
    };
  });
}
