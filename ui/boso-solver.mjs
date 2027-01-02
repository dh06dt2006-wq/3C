/**
 * Bộ giải bộ số: đọc số trên băng và tìm điểm đánh. Thuần, không DOM.
 *
 * Mỗi bộ số khai báo thang số ở MỘT hướng chuẩn; ba hướng còn lại có được bằng
 * phép lật bàn. Số đọc theo tia (`ray`) lấy tại tâm nút, nằm sau mép băng
 * DIAMOND_INSET mét; số đọc tại mép băng (`edge`) lấy ngay chỗ bi chạm băng.
 */
import { TABLE_WORLD } from "./replay-model.mjs";
import { correctionAt, predict } from "./boso-model.mjs";

/** Khoảng cách tâm nút tới mép băng, mét. Giả định, cần đo lại trên bàn thật. */
export const DIAMOND_INSET = 0.09;
const W = TABLE_WORLD.length,
  H = TABLE_WORLD.width;
const RAIL_STEPS = {
  "long-top": 8,
  "long-bottom": 8,
  "short-left": 4,
  "short-right": 4,
};
const FLIP_X = { "short-left": "short-right", "short-right": "short-left" };
const FLIP_Y = { "long-top": "long-bottom", "long-bottom": "long-top" };

/** Bốn hướng đánh, đặt tên theo góc xuất phát so với góc chuẩn của bộ số. */
export const ORIENTATIONS = [
  { id: "goc", flipX: false, flipY: false },
  { id: "ngang", flipX: true, flipY: false },
  { id: "doc", flipX: false, flipY: true },
  { id: "cheo", flipX: true, flipY: true },
];
export const orientationById = (id) =>
  ORIENTATIONS.find((item) => item.id === id) || ORIENTATIONS[0];

/** Lật một điểm 0–100; lật hai lần trả về điểm cũ. */
export function flipPoint(point, { flipX, flipY }) {
  return {
    x: flipX ? 100 - point.x : point.x,
    y: flipY ? 100 - point.y : point.y,
  };
}
export function flipRail(rail, { flipX, flipY }) {
  const once = (flipX && FLIP_X[rail]) || rail;
  return (flipY && FLIP_Y[once]) || once;
}
const spinSign = ({ flipX, flipY }) => (flipX ? -1 : 1) * (flipY ? -1 : 1);

const toMeters = (p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H });
const toPercent = (p) => ({ x: (p.x / W) * 100, y: (p.y / H) * 100 });

/**
 * Tọa độ mét của một vị trí nút. Trên hàng nút, góc bàn là góc của khung nút,
 * nên đoạn sát góc dài hơn các đoạn khác một chút.
 */
function railMeters(rail, position, read) {
  const steps = RAIL_STEPS[rail],
    inset = read === "ray" ? DIAMOND_INSET : 0;
  const long = rail.startsWith("long"),
    size = long ? W : H;
  const mark = (k) =>
    k <= 0 ? -inset : k >= steps ? size + inset : (k / steps) * size;
  const low = Math.min(steps - 1, Math.max(0, Math.floor(position)));
  const along = mark(low) + (mark(low + 1) - mark(low)) * (position - low);
  if (rail === "long-top") return { x: along, y: -inset };
  if (rail === "long-bottom") return { x: along, y: H + inset };
  if (rail === "short-left") return { x: -inset, y: along };
  return { x: W + inset, y: along };
}
/** Vị trí nút (0–100, có thể vượt ngoài mép băng) để vẽ và để ngắm. */
export function railPointAt(rail, position, read = "ray") {
  return RAIL_STEPS[rail] ? toPercent(railMeters(rail, position, read)) : null;
}
/** Ngược lại: tọa độ dọc băng (mét) → vị trí nút. */
function railPosition(rail, along, read) {
  const steps = RAIL_STEPS[rail],
    inset = read === "ray" ? DIAMOND_INSET : 0,
    size = rail.startsWith("long") ? W : H,
    unit = size / steps;
  if (along < unit) return (along + inset) / (unit + inset);
  if (along > size - unit)
    return steps - 1 + (along - (size - unit)) / (unit + inset);
  return along / unit;
}

const within = (value, a, b) =>
  value >= Math.min(a, b) - 1e-6 && value <= Math.max(a, b) + 1e-6;
/** Số tại một vị trí nút, hoặc null khi vị trí nằm ngoài thang. */
export function valueAt(segments, rail, position) {
  for (const s of segments || [])
    if (s.rail === rail && within(position, s.from, s.to))
      return s.value + Math.abs(position - s.from) * s.step;
  return null;
}
/** Vị trí nút của một số; số lẻ được nội suy giữa hai nút. */
export function positionOf(segments, value) {
  for (const s of segments || []) {
    const last = s.value + Math.abs(s.to - s.from) * s.step;
    if (within(value, s.value, last))
      return {
        rail: s.rail,
        read: s.read,
        position:
          s.from + ((value - s.value) / s.step) * Math.sign(s.to - s.from),
      };
  }
  return null;
}
export function scaleRange(segments) {
  const values = (segments || []).flatMap((s) => [
    s.value,
    s.value + Math.abs(s.to - s.from) * s.step,
  ]);
  return values.length ? [Math.min(...values), Math.max(...values)] : null;
}
/** Nhãn số tại từng nút của mọi thang, theo hướng đang đánh. */
export function scaleLabels(system, orientation = ORIENTATIONS[0]) {
  const starts = system.scales?.start || [];
  return Object.entries(system.scales || {}).flatMap(([role, segments]) => {
    const labels = [];
    for (const s of segments) {
      // Điểm trúng chung hàng nút với điểm đầu (Plus System) thì viết phía trong
      // băng, nếu không hai hàng số chồng khít lên nhau.
      const inside =
        s.read === "edge" ||
        (role === "arrival" &&
          starts.some((o) => o.rail === s.rail && o.read === s.read));
      const direction = Math.sign(s.to - s.from);
      const at = (k) =>
        flipPoint(
          railPointAt(s.rail, s.from + k * direction, s.read),
          orientation,
        );
      // Đoạn thang dừng giữa hai nút (Tüzül MOL) thì ghi thêm số ở chỗ dừng.
      const length = Math.abs(s.to - s.from);
      const marks = Array.from({ length: Math.floor(length) + 1 }, (_, k) => k);
      if (length % 1) marks.push(length);
      for (const k of marks) {
        const value = s.value + k * s.step;
        let point = at(k);
        const same = labels.find(
          (l) => Math.hypot(l.point.x - point.x, l.point.y - point.y) < 1e-6,
        );
        // Hai đoạn thang nối nhau thì nút chung chỉ ghi một lần. Góc bàn mang hai
        // số khác nhau (Tüzül: 20 và 23) thì dời số sau vào trong một chút.
        if (same?.value === value) continue;
        if (same) point = at(k + 0.35);
        const rail = flipRail(s.rail, orientation);
        labels.push({ role, read: s.read, inside, rail, value, point });
      }
    }
    return labels;
  });
}

/** Điểm đường thẳng from→to rời khung chữ nhật mở rộng `inset`, tính từ `from`. */
function exitFrame(from, to, inset) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  let best = null;
  const consider = (t, rail) => {
    if (t > 1e-9 && (!best || t < best.t)) best = { t, rail };
  };
  if (dx > 0) consider((W + inset - from.x) / dx, "short-right");
  if (dx < 0) consider((-inset - from.x) / dx, "short-left");
  if (dy > 0) consider((H + inset - from.y) / dy, "long-bottom");
  if (dy < 0) consider((-inset - from.y) / dy, "long-top");
  if (!best) return null;
  const point = { x: from.x + dx * best.t, y: from.y + dy * best.t };
  return {
    rail: best.rail,
    point,
    along: best.rail.startsWith("long") ? point.x : point.y,
  };
}
/** Đọc số nơi tia from→to cắt hàng nút hoặc mép băng. */
function readAlong(segments, from, to) {
  for (const read of ["ray", "edge"]) {
    const own = (segments || []).filter((s) => s.read === read);
    if (!own.length) continue;
    const exit = exitFrame(from, to, read === "ray" ? DIAMOND_INSET : 0);
    if (!exit) continue;
    const value = valueAt(
      own,
      exit.rail,
      railPosition(exit.rail, exit.along, read),
    );
    if (value !== null) return { value, point: exit.point };
  }
  return null;
}

/**
 * Điểm đầu của tia đi từ `origin` tới `target`. Phần lớn bộ số kéo dài tia về
 * phía sau; hệ 3-6-9 (`startCorner`) kẻ từ góc bàn đối diện qua bi chủ, nên số
 * này không đổi theo điểm đánh. `from` là đầu kia của tia ngắm để vẽ.
 */
function startOf(system, origin, target) {
  const corner = system.startCorner;
  if (!corner) {
    const start = readAlong(system.scales.start, target, origin);
    return start && { value: start.value, from: start.point };
  }
  const from = railMeters(corner.rail, corner.position, "ray");
  const start = readAlong(system.scales.start, from, origin);
  return (
    start && { value: start.value, from: origin, guide: [from, start.point] }
  );
}
/** Đọc điểm đầu khi tia hướng tới số `aim` đi qua `origin` (mét, hướng chuẩn). */
function rayFor(system, origin, aim) {
  const mark = positionOf(system.scales.aim, aim);
  if (!mark) return null;
  const target = railMeters(mark.rail, mark.position, mark.read);
  const edge = exitFrame(origin, target, 0);
  if (!edge || edge.rail !== mark.rail) return null;
  const start = startOf(system, origin, target);
  return start
    ? {
        start: start.value,
        from: start.from,
        guide: start.guide,
        to: target,
        edge: edge.point,
      }
    : null;
}

/**
 * Ngắm từ `origin` vào đúng số `aim`: điểm đầu đọc được, tia và chỗ chạm băng.
 * Null khi từ đó không có đường thẳng tới số này mà vẫn đọc được điểm đầu.
 */
export function aimAt({ system, origin, aim, orientation = ORIENTATIONS[0] }) {
  const ray = rayFor(system, toMeters(flipPoint(origin, orientation)), aim);
  if (!ray) return null;
  const back = (p) => flipPoint(toPercent(p), orientation);
  return {
    start: ray.start,
    aim,
    arrival: predict(system, ray.start, aim),
    ray: { from: back(ray.from), to: back(ray.to) },
    aimPoint: clampPoint(back(ray.edge)),
  };
}
/** Đọc điểm đầu và điểm đánh của tia origin→at; null khi lệch khỏi thang số. */
export function readAim(system, orientation, origin, at) {
  const [o, first] = [origin, at].map((p) =>
    toMeters(flipPoint(p, orientation)),
  );
  const start = startOf(system, o, first);
  const aim = readAlong(system.scales.aim, o, first);
  if (!start || !aim) return null;
  const back = (p) => flipPoint(toPercent(p), orientation);
  return {
    start: start.value,
    aim: aim.value,
    arrival: predict(system, start.value, aim.value),
    ray: { from: back(start.from), to: back(aim.point) },
  };
}
/** Số của thang gần `point` nhất, tính theo bước `step`, kèm khoảng cách mét. */
export function numberNear(segments, orientation, point, step) {
  const p = toMeters(flipPoint(point, orientation));
  const [low, high] = scaleRange(segments);
  let best = null;
  for (let value = low; value <= high + 1e-9; value += step) {
    const mark = positionOf(segments, value);
    const at = railMeters(mark.rail, mark.position, mark.read);
    const distance = Math.hypot(at.x - p.x, at.y - p.y);
    if (!best || distance < best.distance) best = { value, distance };
  }
  return best;
}

/**
 * Tìm điểm đánh cho một vị trí bi chủ (hoặc vị trí bi chủ lúc chạm bi đầu).
 * `useCorrection` bật bảng sai số; `tableOffset` là độ lệch riêng của bàn
 * (dương = bàn chạy dài hơn công thức).
 */
export function solveSystem({
  system,
  origin,
  arrival,
  orientation = ORIENTATIONS[0],
  useCorrection = false,
  tableOffset = 0,
}) {
  if (!system?.scales)
    return { ok: false, reason: "Bộ số này chưa có thang số để tính" };
  const range = scaleRange(system.scales.arrival);
  if (!Number.isFinite(arrival) || !within(arrival, ...range))
    return {
      ok: false,
      reason: `Điểm trúng phải trong khoảng ${range[0]}–${range[1]}`,
    };
  const point = toMeters(flipPoint(origin, orientation));
  const table = useCorrection ? system.corrections?.[0] : null;
  const gap = (aim) => {
    const ray = rayFor(system, point, aim);
    if (!ray) return null;
    const predicted = predict(system, ray.start, aim);
    if (predicted === null) return null;
    return predicted + tableOffset - arrival - correctionAt(table, ray.start);
  };
  const [low, high] = scaleRange(system.scales.aim);
  const step = (high - low) / 70;
  // Thang điểm đầu đổi bước tại góc bàn nên phải quét trước rồi mới chia đôi.
  let previous = null,
    aim = null;
  for (let i = 0; i <= 70 && aim === null; i++) {
    const x = low + i * step,
      value = gap(x);
    if (value !== null && Math.abs(value) < 1e-9) aim = x;
    else if (value !== null && previous && previous.value * value < 0) {
      let a = previous.x,
        b = x;
      for (let k = 0; k < 40; k++) {
        const middle = (a + b) / 2,
          test = gap(middle);
        if (test === null) break;
        if (test * previous.value > 0) a = middle;
        else b = middle;
      }
      aim = (a + b) / 2;
    }
    previous = value === null ? null : { x, value };
  }
  if (aim === null)
    return {
      ok: false,
      reason:
        "Từ vị trí này không có tia nào khớp điểm trúng đã chọn. Thử đổi điểm trúng hoặc góc xuất phát.",
    };
  const ray = rayFor(system, point, aim);
  const back = (p) => flipPoint(toPercent(p), orientation);
  const [standardLow, standardHigh] = system.conditions?.standardStart || [
    -Infinity,
    Infinity,
  ];
  return {
    ok: true,
    start: ray.start,
    aim,
    arrival,
    correction: correctionAt(table, ray.start),
    tableOffset,
    orientation: orientation.id,
    ray: { from: back(ray.from), to: back(ray.to) },
    guide: ray.guide && { from: back(ray.guide[0]), to: back(ray.guide[1]) },
    aimPoint: clampPoint(back(ray.edge)),
    arrivalPoint: arrivalPoint(system, arrival, orientation),
    spinSide: runningSide(system, orientation),
    standard: ray.start >= standardLow && ray.start <= standardHigh,
  };
}
const clampPoint = (p) => ({
  x: Math.max(0, Math.min(100, p.x)),
  y: Math.max(0, Math.min(100, p.y)),
});
export function arrivalPoint(system, arrival, orientation) {
  const mark = positionOf(system.scales.arrival, arrival);
  return mark
    ? flipPoint(railPointAt(mark.rail, mark.position, mark.read), orientation)
    : null;
}
/** Bên ép phê thuận theo dấu của engine: +1 phải, −1 trái, 0 không ép. */
export function runningSide(system, orientation) {
  const side = system.conditions?.runningSide;
  return side ? (side === "right" ? 1 : -1) * spinSign(orientation) || 0 : 0;
}
/**
 * Hướng hợp lý nhất cho bi chủ: góc gần bi chủ, rồi tới các hướng giải được.
 * `home` là góc bàn mà cú đánh hay xuất phát ở hướng chuẩn, mặc định dưới trái.
 */
export function suggestOrientation(system, origin, arrival) {
  const home = system.home || { x: 0, y: 100 };
  const near = ORIENTATIONS.map((orientation) => ({
    orientation,
    p: flipPoint(origin, orientation),
  }))
    .map(({ orientation, p }) => ({
      orientation,
      distance: Math.abs(p.x - home.x) + Math.abs(p.y - home.y),
    }))
    .sort((a, b) => a.distance - b.distance)
    .map((item) => item.orientation);
  return (
    near.find(
      (orientation) => solveSystem({ system, origin, arrival, orientation }).ok,
    ) || near[0]
  );
}

/**
 * Hướng đánh suy từ thứ tự băng, hoặc null khi đường bi không theo `route`.
 * @param {string[]} rails các băng bi chủ chạm, theo thứ tự
 */
export function matchOrientation(system, rails) {
  if (!system.scales || !system.route || rails.length < system.route.length)
    return null;
  return (
    ORIENTATIONS.find((orientation) =>
      system.route.every(
        (rail, index) => flipRail(rail, orientation) === rails[index],
      ),
    ) || null
  );
}
/**
 * Đọc ba số của một đường bi đã mô phỏng.
 * @param {{x:number,y:number}} origin nơi bi chủ xuất phát tới băng đầu
 * @param {Array<{x:number,y:number}>} contacts tọa độ các lần chạm băng; điểm
 * trúng đọc ở lần cuối của `route`, có thể là băng thứ hai, thứ ba hay thứ tư
 */
export function readNumbers(system, orientation, origin, contacts) {
  const points = [origin, ...contacts].map((p) =>
    toMeters(flipPoint(p, orientation)),
  );
  const [o, first] = points;
  const [before, last] = points.slice(system.route.length - 1);
  const start = startOf(system, o, first);
  const aim = readAlong(system.scales.aim, o, first);
  const edgeRead = system.scales.arrival[0].read === "edge";
  const arrival = edgeRead
    ? edgeValue(system.scales.arrival, last)
    : readAlong(system.scales.arrival, before, last)?.value;
  if (!start || !aim || !Number.isFinite(arrival)) return null;
  const predicted = predict(system, start.value, aim.value);
  return {
    start: start.value,
    aim: aim.value,
    arrival,
    predicted,
    residual: arrival - predicted,
  };
}
/** Số tại mép băng ngay nơi tâm bi dừng lại khi chạm băng. */
function edgeValue(segments, point) {
  const distance = {
    "long-top": point.y,
    "long-bottom": H - point.y,
    "short-left": point.x,
    "short-right": W - point.x,
  };
  for (const s of segments) {
    if (Math.min(...Object.values(distance)) !== distance[s.rail]) continue;
    const along = s.rail.startsWith("long") ? point.x : point.y;
    const value = valueAt(
      segments,
      s.rail,
      railPosition(s.rail, along, "edge"),
    );
    if (value !== null) return value;
  }
  return null;
}
