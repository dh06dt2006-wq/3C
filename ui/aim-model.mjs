/**
 * Ngắm tự do như trên bàn thật: chọn hướng cơ, chỗ chọc bi và lực. Dùng cho thi
 * đấu và phần bày bi tự do của lớp học. Thuần, không DOM.
 */
import { TABLE_WORLD } from "./replay-model.mjs";

const { length: L, width: W, radius: R } = TABLE_WORLD;
/** Sát băng dưới nửa milimét coi như chạm băng. */
const TOUCH = 0.0005;
const metres = (p) => ({ x: (p.x / 100) * L, y: (p.y / 100) * W });
const percent = (p) => ({ x: (p.x / L) * 100, y: (p.y / W) * 100 });
const round = (value, digits) => Number(value.toFixed(digits));
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** Góc tính bằng độ: 0 là sang phải, tăng theo chiều kim đồng hồ trên hình. */
export function angleTo(from, to) {
  const a = metres(from),
    b = metres(to);
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}
/** Góc gọn trong khoảng (−180, 180], đủ mịn cho bước chỉnh nhỏ nhất. */
export function tidyAngle(angle) {
  const turn = ((((angle + 180) % 360) + 360) % 360) - 180;
  return round(turn === -180 ? 180 : turn, 3);
}
const unit = (angle) => {
  const radians = (angle * Math.PI) / 180;
  return { x: Math.cos(radians), y: Math.sin(radians) };
};
/** Đi từ `from` theo hướng `u` bao xa thì tâm bi gặp mép cách băng `margin`. */
function reach(from, u, margin) {
  const along = (start, speed, size) =>
    speed > 1e-12
      ? (size - margin - start) / speed
      : speed < -1e-12
        ? (margin - start) / speed
        : Infinity;
  return Math.min(along(from.x, u.x, L), along(from.y, u.y, W));
}
/** Điểm trên mép bàn theo hướng ngắm; engine chỉ dùng nó để lấy hướng. */
export function aimPointAt(cue, angle) {
  const from = metres(cue),
    u = unit(angle);
  const t = reach(from, u, 0);
  const p = percent({ x: from.x + u.x * t, y: from.y + u.y * t });
  return {
    x: clamp(round(p.x, 4), 0, 100),
    y: clamp(round(p.y, 4), 0, 100),
  };
}

/**
 * Thứ đầu tiên bi chủ gặp trên đường ngắm.
 * `offset` là tâm bi chủ lệch khỏi tâm bi kia lúc chạm: 0 là chính diện, ±1 là
 * sượt mép, dương khi bi chủ nằm bên phải, nhìn từ sau cơ.
 * @returns {{kind:"ball",id:"one"|"two",at:{x,y},offset:number,full:number,
 *   side:string}|{kind:"rail",at:{x,y}}}
 */
export function firstContact(balls, angle) {
  const from = metres(balls.cue),
    u = unit(angle);
  const wall = Math.max(0, reach(from, u, R));
  let best = null;
  for (const id of ["one", "two"]) {
    const p = metres(balls[id]);
    const dx = p.x - from.x,
      dy = p.y - from.y;
    const ahead = dx * u.x + dy * u.y;
    // Dương là bi nằm bên trái đường ngắm, nhìn từ sau cơ.
    const left = dx * u.y - dy * u.x;
    if (ahead <= 0 || Math.abs(left) >= 2 * R) continue;
    const t = ahead - Math.sqrt(4 * R * R - left * left);
    if (t < wall && (!best || t < best.t)) best = { id, t, left };
  }
  if (!best)
    return {
      kind: "rail",
      at: percent({ x: from.x + u.x * wall, y: from.y + u.y * wall }),
    };
  const t = Math.max(0, best.t);
  const full = Math.round((1 - Math.abs(best.left) / (2 * R)) * 100);
  return {
    kind: "ball",
    id: best.id,
    at: percent({ x: from.x + u.x * t, y: from.y + u.y * t }),
    offset: best.left / (2 * R),
    full,
    // Bi nằm bên phải đường ngắm thì bi chủ chạm vào sườn trái của nó.
    side: full >= 99 ? "chính diện" : best.left < 0 ? "bên trái" : "bên phải",
  };
}
/** Mỏng nhất khi kéo điểm chạm; mỏng hơn nữa là trượt qua bi. */
export const GRAZE = 0.98;
/** Hướng cơ để bi chủ chạm bi `id` đúng chỗ lệch `offset` (xem `firstContact`). */
export function aimAtBall(balls, id, offset) {
  const a = metres(balls.cue),
    b = metres(balls[id]);
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  const lean = (clamp(offset, -GRAZE, GRAZE) * 2 * R) / far;
  return tidyAngle(
    angleTo(balls.cue, balls[id]) +
      (Math.asin(clamp(lean, -1, 1)) * 180) / Math.PI,
  );
}
/**
 * Băng quanh điểm chạm, nhìn từ sau cơ: `along(p)` đổi một điểm trên băng ra
 * mét tính từ điểm chạm, dương là về bên phải.
 */
export function railAt(at, angle) {
  const p = metres(at),
    u = unit(angle);
  const upright = Math.min(p.x, L - p.x) < Math.min(p.y, W - p.y);
  const turn = (upright ? u.x : -u.y) >= 0 ? 1 : -1;
  const [key, size] = upright ? ["y", W] : ["x", L];
  return {
    along: (metre) => (metre - p[key]) * turn,
    // Nút trên băng cách đều nhau: bốn khoảng cạnh ngắn, tám khoảng cạnh dài.
    diamonds: Array.from(
      { length: upright ? 5 : 9 },
      (_, i) => (i * size) / (upright ? 4 : 8),
    ),
    /** Điểm chạm mới khi dời `shift` mét sang phải dọc băng. */
    slide: (shift) =>
      percent({ ...p, [key]: clamp(p[key] + shift * turn, R, size - R) }),
  };
}
/** Kéo bi mờ trên bàn chậm hơn ngón tay, vì cả độ dày chỉ rộng hai bi. */
const FINE = 0.2;
/**
 * Hướng cơ sau khi kéo điểm chạm đi `delta` (phần trăm bàn) kể từ lúc cầm.
 * @param {Object} held điểm chạm lúc bắt đầu kéo, từ `firstContact`
 */
export function dragContact(balls, held, delta) {
  const { cue } = balls;
  if (held.kind === "rail") {
    const x = clamp(held.at.x + delta.x, 0, 100),
      y = clamp(held.at.y + delta.y, 0, 100);
    return tidyAngle(angleTo(cue, { x, y }));
  }
  const u = unit(angleTo(cue, held.at));
  const move = metres(delta);
  const right = move.y * u.x - move.x * u.y;
  return aimAtBall(balls, held.id, held.offset + (right * FINE) / (2 * R));
}

/** Luật không cho đánh thẳng vào băng mà bi chủ đang nằm sát. */
export function blockedByRail(cue, angle) {
  const p = metres(cue),
    u = unit(angle);
  const near = R + TOUCH;
  const slope = 0.005;
  return (
    (p.x <= near && u.x < -slope) ||
    (p.x >= L - near && u.x > slope) ||
    (p.y <= near && u.y < -slope) ||
    (p.y >= W - near && u.y > slope)
  );
}

export const AIM_LIMITS = { force: [5, 100], spin: [-5, 5] };
const whole = (value, [low, high]) =>
  clamp(Math.round(Number(value) || 0), low, high);
/** Đưa dữ liệu ngắm về khoảng hợp lệ, kể cả khi nó tới từ máy khác. */
export function tidyAim(aim) {
  const angle = Number(aim?.angle);
  return {
    angle: tidyAngle(Number.isFinite(angle) ? angle : 0),
    force: whole(aim?.force ?? 45, AIM_LIMITS.force),
    english: whole(aim?.english, AIM_LIMITS.spin),
    vertical: whole(aim?.vertical, AIM_LIMITS.spin),
  };
}
/** Ban đầu ngắm vào bi gần nhất. */
export function firstAimOf(balls) {
  const far = (id) => {
    const a = metres(balls.cue),
      b = metres(balls[id]);
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const id = far("one") <= far("two") ? "one" : "two";
  return tidyAim({ angle: angleTo(balls.cue, balls[id]), force: 45 });
}
/** Cú đánh gửi cho engine. */
export function shotFromAim(balls, aim) {
  const { angle, force, english, vertical } = tidyAim(aim);
  return {
    targetBall: "one",
    cutAngle: 0,
    force,
    english,
    vertical,
    delivery: "Vừa",
    aimPoint: aimPointAt(balls.cue, angle),
  };
}
