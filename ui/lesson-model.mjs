/**
 * Lớp học một thầy một trò: ai đang điều khiển bàn, bàn đang bày gì, nét vẽ, và
 * kết quả các cú trò đánh. Thuần, không DOM.
 */
import {
  ballSpot,
  between,
  flag,
  list,
  maybe,
  num,
  oneOf,
  shape,
  spotOnTable,
  text,
  trio,
  whole,
} from "./online/shape.mjs";
import { ORIENTATIONS } from "./boso-solver.mjs";
import { tidyAim } from "./aim-model.mjs";

export const TEACHER = 0;
export const STUDENT = 1;
/** Nét vẽ của thầy và của trò khác màu để biết ai vẽ. */
export const PEN_COLORS = ["#ffd166", "#7fd8ff"];
/** Đầy bảng thì cả lớp vẫn gửi gọn trong một tin (`LIMITS.size` của phòng). */
export const MAX_STROKES = 30;
export const MAX_POINTS = 60;
const MAX_LOG = 60;

const START = {
  cue: { x: 24, y: 72 },
  one: { x: 62, y: 36 },
  two: { x: 80, y: 66 },
};
export const newLesson = () => ({
  /** boso: Bàn 3D với bộ số · tudo: tự bày bi, tự ngắm */
  board: "boso",
  control: TEACHER,
  asked: false,
  boso: null,
  free: {
    balls: START,
    aim: tidyAim({ angle: -30, force: 50 }),
    from: null,
    result: null,
  },
  run: { n: 0, by: TEACHER, sample: false },
  /** Số của cú đã chạy xong khi trạng thái bàn này được ghi. */
  settled: 0,
  strokes: [],
  log: [],
});

/** Thầy lấy quyền lúc nào cũng được; trò chỉ trả lại hoặc xin. */
export function giveControl(lesson, by, to) {
  if (lesson.control === to) return null;
  if (by !== TEACHER && by !== lesson.control) return null;
  return { ...lesson, control: to, asked: false };
}
export const askControl = (lesson) =>
  lesson.control === STUDENT || lesson.asked
    ? null
    : { ...lesson, asked: true };
export const setBoard = (lesson, seat, board) =>
  lesson.control !== seat || lesson.board === board
    ? null
    : { ...lesson, board, strokes: [] };
/** Chỉ người đang giữ quyền mới đổi được bàn; gửi muộn thì bỏ. */
export function putBoard(lesson, seat, patch) {
  if (lesson.control !== seat) return null;
  return { ...lesson, ...patch };
}
export function fire(lesson, seat, patch, sample = false) {
  if (lesson.control !== seat) return null;
  return {
    ...lesson,
    ...patch,
    run: { n: lesson.run.n + 1, by: seat, sample },
  };
}

// ---- Nét vẽ ----
const round = (v) => Math.round(v * 10) / 10;
/** Bỏ các điểm nằm gần như thẳng hàng, để nét vẽ tay gọn mà không đổi dáng. */
export function simplify(points, slack = 0.35) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  // Chiều dài bàn gấp đôi chiều rộng nên 1% theo x dài gấp đôi 1% theo y.
  const dx = (b.x - a.x) * 2,
    dy = b.y - a.y,
    size = Math.hypot(dx, dy);
  let far = 0,
    index = 0;
  points.forEach((p, i) => {
    const px = (p.x - a.x) * 2,
      py = p.y - a.y;
    const gap = size ? Math.abs(px * dy - py * dx) / size : Math.hypot(px, py);
    if (gap > far) [far, index] = [gap, i];
  });
  if (far <= slack) return [a, b];
  return [
    ...simplify(points.slice(0, index + 1), slack).slice(0, -1),
    ...simplify(points.slice(index), slack),
  ];
}
/** @param {{id:string, by:number, line:boolean, points:{x,y}[]}} stroke */
export function tidyStroke({ id, by, line, points }) {
  const clean = points.map(({ x, y }) => ({
    x: round(Math.max(-19, Math.min(119, x))),
    y: round(Math.max(-29, Math.min(129, y))),
  }));
  let slack = 0.35,
    kept = line ? [clean[0], clean.at(-1)] : simplify(clean);
  while (kept.length > MAX_POINTS) kept = simplify(clean, (slack *= 1.6));
  return { id, by, line, points: kept };
}
export function addStroke(lesson, stroke) {
  if (stroke.points.length < 2) return null;
  return {
    ...lesson,
    strokes: [...lesson.strokes, tidyStroke(stroke)].slice(-MAX_STROKES),
  };
}
/** Xóa nét cuối của chính mình. */
export function undoStroke(lesson, by) {
  const index = lesson.strokes.findLastIndex((s) => s.by === by);
  return index < 0
    ? null
    : { ...lesson, strokes: lesson.strokes.filter((_, i) => i !== index) };
}
/** Thầy xóa cả bảng; trò chỉ xóa nét của mình. */
export function wipe(lesson, by) {
  const strokes =
    by === TEACHER ? [] : lesson.strokes.filter((s) => s.by !== by);
  return strokes.length === lesson.strokes.length
    ? null
    : { ...lesson, strokes };
}

// ---- Kết quả buổi học ----
/** @param {{systemId:string|null, aim:number|null, answer:number|null,
 *   correct:boolean, scored:boolean}} entry cú trò vừa đánh */
export const addResult = (lesson, entry) => ({
  ...lesson,
  log: [...lesson.log, entry].slice(-MAX_LOG),
});
export function lessonSummary({ log }) {
  return {
    shots: log.length,
    right: log.filter((e) => e.correct).length,
    scored: log.filter((e) => e.scored).length,
  };
}

// ---- Nhận dữ liệu từ máy khác ----
const numbers = shape({ start: num, aim: num, arrival: num });
const orientation = oneOf(ORIENTATIONS.map((o) => o.id));
const shot = (v) =>
  Boolean(v) &&
  oneOf(["one", "two"])(v.targetBall) &&
  between(-90, 90)(v.cutAngle) &&
  between(0, 100)(v.force) &&
  between(-5, 5)(v.english) &&
  between(-5, 5)(v.vertical ?? 0) &&
  maybe(ballSpot)(v.aimPoint) &&
  Object.values(v).every(
    (x) =>
      x === null ||
      ["number", "string", "boolean", "object"].includes(typeof x),
  );
export const isDrill = shape({
  id: maybe(text(60)),
  name: maybe(text(120)),
  systemId: maybe(text(60)),
  orientation: maybe(orientation),
  numbers: maybe(numbers),
  balls: trio,
  shot,
});
const ray = shape({ from: spotOnTable, to: spotOnTable });
const placed = (v) =>
  Boolean(v) &&
  flag(v.ok) &&
  maybe(orientation)(v.orientation) &&
  maybe(text(200))(v.reason) &&
  maybe(numbers)(v.numbers) &&
  maybe(ray)(v.ray) &&
  (v.ok ? shot(v.shot) && numbers(v.numbers) : true);
const result = shape({
  scored: flag,
  kiss: flag,
  cushions: whole,
  correct: flag,
  off: maybe(num),
  arrival: maybe(num),
  decidedAt: num,
});
/** Phần trạng thái của trang Bàn 3D cần giống nhau ở hai máy. */
export const BOARD_KEYS = [
  "systemId",
  "mode",
  "help",
  "index",
  "drill",
  "aim",
  "phase",
  "sample",
  "counted",
  "result",
  "place",
  "placed",
];
export const boardOf = (v) =>
  structuredClone(
    Object.fromEntries(BOARD_KEYS.map((key) => [key, v[key] ?? null])),
  );
const isBoard = (v) =>
  boardShape(v) && (v.mode !== "tu-dat" || Boolean(v.placed));
const boardShape = shape({
  systemId: text(60),
  mode: oneOf(["mau", "ngau-nhien", "tu-dat"]),
  help: oneOf(["tinh", "so", "khong"]),
  index: whole,
  drill: maybe(isDrill),
  aim: maybe(num),
  phase: oneOf(["ngam", "xong"]),
  sample: flag,
  counted: flag,
  result: maybe(result),
  place: shape({
    balls: trio,
    arrival: maybe(num),
    first: oneOf(["rail", "one"]),
    ep: between(0, 5),
    moved: flag,
  }),
  placed: maybe(placed),
});
const aim = shape({ angle: num, force: num, english: num, vertical: num });
export const isLesson = shape({
  board: oneOf(["boso", "tudo"]),
  control: oneOf([0, 1]),
  asked: flag,
  boso: maybe(isBoard),
  free: shape({
    balls: trio,
    aim,
    from: maybe(trio),
    result: maybe(
      shape({
        scored: flag,
        cushions: between(0, 99),
        balls: between(0, 2),
      }),
    ),
  }),
  run: shape({ n: whole, by: oneOf([0, 1]), sample: flag }),
  settled: whole,
  strokes: list(
    shape({
      id: text(40),
      by: oneOf([0, 1]),
      line: flag,
      points: list(spotOnTable, MAX_POINTS),
    }),
    MAX_STROKES,
  ),
  log: list(
    shape({
      systemId: maybe(text(60)),
      aim: maybe(num),
      answer: maybe(num),
      correct: flag,
      scored: flag,
    }),
    MAX_LOG,
  ),
});
