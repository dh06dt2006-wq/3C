/**
 * Bàn 2D dạng SVG cho các trang học: nút, số, tia, đường bi và bi kéo được.
 * Đơn vị là cm, gốc ở góc trên trái mặt bàn. Nút vẽ đúng khoảng cách thật.
 */
import { DIAMOND_INSET } from "./boso-solver.mjs";

const X = 2.84,
  Y = 1.42,
  INSET = DIAMOND_INSET * 100,
  R = 3.075;
const n = (value) => Math.round(value * 100) / 100;
const px = (p) => n(p.x * X),
  py = (p) => n(p.y * Y);
export const ROLE_NAMES = {
  start: "Điểm đầu",
  aim: "Điểm đánh",
  arrival: "Điểm trúng",
};
const BALL_NAMES = { cue: "Bi chủ", one: "Bi vàng", two: "Bi đỏ" };
const escape = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function diamonds() {
  const marks = [];
  for (let i = 0; i <= 8; i++)
    for (const y of [-INSET, 142 + INSET])
      if (i > 0 && i < 8) marks.push([i * 35.5, y]);
  for (let i = 1; i < 4; i++)
    for (const x of [-INSET, 284 + INSET]) marks.push([x, i * 35.5]);
  return marks
    .map(([x, y]) => `<circle class="tv-nut" cx="${x}" cy="${y}" r="1.5"/>`)
    .join("");
}
/** Số nằm ngoài hàng nút, hoặc phía trong mép băng khi `inside`. */
function label({ role, read, inside, rail, value, point }, active) {
  let x = px(point),
    y = py(point);
  const push = inside ? (read === "edge" ? -8 : -8 - INSET) : 8;
  if (rail === "long-top") y -= push;
  if (rail === "long-bottom") y += push;
  if (rail === "short-left") x -= push;
  if (rail === "short-right") x += push;
  const text = String(value).replace("-", "−").replace(".", ",");
  return `<text class="tv-so tv-${role}${active ? " is-active" : ""}" x="${n(x)}" y="${n(y + 3)}">${text}</text>`;
}
/**
 * @param {Object} options
 * @param {Object} options.balls ba bi, tọa độ 0–100
 * @param {Array} [options.labels] nhãn từ scaleLabels()
 * @param {{from,to}} [options.ray] tia đi
 * @param {{color:string,points:{x,y}[]}[]} [options.strokes] nét vẽ tay
 * @param {{from,to}} [options.guide] đường kẻ để đọc điểm đầu, khi khác tia đi
 * @param {Array<Array<{x,y}>>} [options.paths] đường bi, mỗi đường một mảng điểm
 * @param {Array<{point,role,text}>} [options.marks] số đang dùng, vẽ nổi
 */
export function tableSvg({
  id = "",
  balls,
  labels = [],
  ray = null,
  guide = null,
  paths = [],
  strokes = [],
  pointer = null,
  sight = null,
  swap = false,
  marks = [],
  draggable = [],
  title = "Bàn 3 băng",
}) {
  const ballNodes = Object.entries(balls || {})
    .filter(([, p]) => p)
    .map(([key, p]) => {
      const movable = draggable.includes(key);
      const extra = movable
        ? ` tabindex="0" role="button" aria-label="${BALL_NAMES[key]}, dùng phím mũi tên để dời"`
        : ` aria-hidden="true"`;
      // Thi đấu: người cầm bi vàng thì bi chủ tô vàng, bi kia tô trắng.
      const look = (swap && { cue: "one", one: "cue" }[key]) || key;
      return `<g class="tv-bi tv-${look}${movable ? " is-movable" : ""}" data-bi="${key}" transform="translate(${px(p)} ${py(p)})"${extra}>${movable ? '<circle class="tv-cham" r="16"/>' : ""}<circle r="${R}"/></g>`;
    })
    .join("");
  // Bàn không ghi số thì cắt sát mép gỗ.
  const box =
    labels.length || marks.length ? "-24 -24 332 190" : "-15 -15 314 172";
  return `<svg class="tv" ${id ? `id="${id}"` : ""} viewBox="${box}" role="group" aria-label="${escape(title)}">
<rect class="tv-go" x="-14" y="-14" width="312" height="170" rx="5"/><rect class="tv-bang" x="-5.5" y="-5.5" width="295" height="153"/><rect class="tv-ni" width="284" height="142"/>
${diamonds()}${labels
    .map((item) =>
      label(
        item,
        marks.some((m) => m.role === item.role && m.value === item.value),
      ),
    )
    .join("")}
${paths.map((points, index) => `<polyline class="tv-duong tv-duong-${index}" points="${points.map((p) => `${px(p)},${py(p)}`).join(" ")}"/>`).join("")}
${guide ? lineSvg("tv-ke", guide) : ""}${ray ? lineSvg("tv-tia", ray) : ""}
${marks.map(markSvg).join("")}
${strokes.map(strokeSvg).join("")}${sight ? `${lineSvg("tv-ngam", { from: sight.from, to: sight.contact })}<circle class="tv-cham-bi" cx="${px(sight.contact)}" cy="${py(sight.contact)}" r="${R}"/>` : ""}${ballNodes}${pointer ? `<circle class="tv-tro" cx="${px(pointer)}" cy="${py(pointer)}" r="4"/>` : ""}</svg>`;
}

const strokeSvg = ({ color, points }) =>
  `<polyline class="tv-net" stroke="${escape(color)}" points="${points.map((p) => `${px(p)},${py(p)}`).join(" ")}"/>`;
const lineSvg = (css, { from, to }) =>
  `<line class="${css}" x1="${px(from)}" y1="${py(from)}" x2="${px(to)}" y2="${py(to)}"/>`;
/** Đĩa số trên băng; số có phần lẻ như "36,1" thì chữ nhỏ lại cho vừa đĩa. */
function markSvg({ role, point, text, value }) {
  const label = String(text ?? value).replace(".", ",");
  const small = label.length > 3 ? " is-long" : "";
  return `<g class="tv-moc tv-${role}${small}" transform="translate(${px(point)} ${py(point)})"><circle r="8"/><text y="3.4">${escape(label)}</text></g>`;
}

const clampBall = (p) => ({
  x: Math.max(1.3, Math.min(98.7, p.x)),
  y: Math.max(2.4, Math.min(97.6, p.y)),
});
/** Kéo bi bằng chuột, chạm hoặc phím mũi tên. `onMove(id, point, done)`. */
export function bindTable(svg, balls, onMove) {
  if (!svg) return;
  const toPoint = (event) => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    return clampBall({ x: p.x / X, y: p.y / Y });
  };
  const place = (node, p) =>
    node.setAttribute("transform", `translate(${px(p)} ${py(p)})`);
  svg.querySelectorAll(".is-movable").forEach((node) => {
    const id = node.dataset.bi;
    node.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      node.setPointerCapture(event.pointerId);
      node.focus({ preventScroll: true });
    });
    node.addEventListener("pointermove", (event) => {
      if (!node.hasPointerCapture(event.pointerId)) return;
      const p = toPoint(event);
      place(node, p);
      onMove(id, p, false);
    });
    node.addEventListener("pointerup", (event) => {
      if (!node.hasPointerCapture(event.pointerId)) return;
      node.releasePointerCapture(event.pointerId);
      onMove(id, toPoint(event), true);
    });
    node.addEventListener("keydown", (event) => {
      const step = event.shiftKey ? 5 : 1;
      const move = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step * 2],
        ArrowDown: [0, step * 2],
      }[event.key];
      if (!move) return;
      event.preventDefault();
      const current = balls()[id];
      const p = clampBall({ x: current.x + move[0], y: current.y + move[1] });
      place(node, p);
      onMove(id, p, true);
    });
  });
}

/** Đường của bi chủ kèm thời điểm: khung hình cộng các điểm chạm băng, chạm bi. */
export function timedCuePath(shot, until = Infinity) {
  const touches = shot.events
    .filter((e) => e.at && (e.ball === 0 || e.balls?.includes(0)))
    .map((e) => ({ time: e.time, ...e.at }));
  return [...shot.frames, ...touches]
    .filter((point) => point.time <= until)
    .sort((a, b) => a.time - b.time)
    .map(({ x, y, time }) => ({ x, y, time }));
}
/** Như trên, chỉ lấy tọa độ; có điểm chạm nên góc bật không bị cắt. */
export const cuePath = (shot, until) =>
  timedCuePath(shot, until).map(({ x, y }) => ({ x, y }));
/** Chạy bi trên bàn SVG theo khung hình engine; trả hàm dừng. */
export function animateShot(svg, shot, interpolate, onDone = () => {}) {
  const nodes = {
    cue: svg.querySelector('[data-bi="cue"]'),
    one: svg.querySelector('[data-bi="one"]'),
    two: svg.querySelector('[data-bi="two"]'),
  };
  const total = shot.durationMs / 1000;
  const paint = (time) => {
    const f = interpolate(shot.frames, time);
    for (const [id, x, y] of [
      ["cue", f.x, f.y],
      ["one", f.oneX, f.oneY],
      ["two", f.twoX, f.twoY],
    ])
      if (nodes[id] && Number.isFinite(x))
        nodes[id].setAttribute(
          "transform",
          `translate(${px({ x })} ${py({ y })})`,
        );
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    paint(total);
    onDone();
    return () => {};
  }
  let raf,
    start = null;
  const tick = (now) => {
    if (!svg.isConnected) return;
    start ??= now;
    const time = Math.min(total, (now - start) / 1000);
    paint(time);
    if (time < total) raf = requestAnimationFrame(tick);
    else onDone();
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
