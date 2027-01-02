/**
 * Tìm thế bi ghi điểm được theo một bộ số. Mỗi thế đều được engine kiểm: đúng
 * thứ tự băng, đúng số, ghi điểm, không đá bi và chịu được sai lệch nhỏ.
 * Dùng cho script dựng thế mẫu và cho thế ngẫu nhiên trên Bàn 3D.
 */
import {
  aimFor,
  atEp,
  givesAim,
  predict,
  roundNumbers,
  tableLevels,
} from "../ui/boso-model.mjs";
import {
  ORIENTATIONS,
  flipPoint,
  positionOf,
  railPointAt,
  scaleRange,
  solveSystem,
} from "../ui/boso-solver.mjs";
import { cueRoute, measureRoute, runShot, solveBallFirst } from "./route.mjs";

const r1 = (v) => Math.round(v * 10) / 10;
export const tidy = (p) => ({ x: r1(p.x), y: r1(p.y) });
const cm = (a, b) => Math.hypot((a.x - b.x) * 2.84, (a.y - b.y) * 1.42);
const inside = (p) => p.x > 2.5 && p.x < 97.5 && p.y > 5 && p.y < 95;
export const apart = (balls, gap = 11) =>
  cm(balls.cue, balls.one) > gap &&
  cm(balls.cue, balls.two) > gap &&
  cm(balls.one, balls.two) > gap;
/** Chỗ để hai bi mục tiêu khi chỉ cần xem đường bi chủ. */
export const FAR = { one: { x: 97, y: 6 }, two: { x: 97, y: 16 } };

/** Các điểm trên đường bi chủ sau lần chạm băng thứ ba. */
function tail(shot) {
  const third = shot.events.filter(
    (e) => e.type === "cushion" && e.ball === 0,
  )[2];
  if (!third) return [];
  return shot.frames
    .filter((f) => f.time > third.time + 0.15)
    .map((f) => ({ x: f.x, y: f.y }));
}
/** Dời điểm ngắm dọc theo băng của nó, không ra ngoài bàn. */
const slide = (p, d) => {
  const long = p.y === 0 || p.y === 100;
  const clamp = (v) => Math.max(0, Math.min(100, v));
  return long ? { ...p, x: clamp(p.x + d) } : { ...p, y: clamp(p.y + d * 2) };
};
/** Kiểm lại một thế đã làm tròn; trả bản ghi hoặc null. */
export function verify(system, balls, shot, orientation) {
  const result = runShot(balls, shot);
  const route = cueRoute(result);
  if (!result.settled || !route.scored || route.kiss) return null;
  const measured = measureRoute(system, route);
  if (
    !measured ||
    measured.residual === null ||
    !measured.spinOk ||
    measured.orientation !== orientation.id
  )
    return null;
  const { start, aim, arrival } = roundNumbers(
    atEp(system, route.ep),
    measured,
    system.unit ?? (system.decimals ? 0.5 : 1),
  );
  const { aim: aimLimit, fit } = system.tolerance;
  if (
    Math.abs(measured.start - start) > (system.tolerance.start ?? aimLimit) ||
    Math.abs(measured.aim - aim) > aimLimit ||
    Math.abs(measured.arrival - arrival) > fit
  )
    return null;
  // Bền với sai lệch nhỏ: ít nhất 2/4 phép thử vẫn ghi điểm.
  const nudges = [
    { force: shot.force - 3 },
    { force: shot.force + 3 },
    ...[-0.7, 0.7].map((d) =>
      shot.aimPoint
        ? { aimPoint: slide(shot.aimPoint, d) }
        : { cutAngle: shot.cutAngle + d },
    ),
  ];
  const stable = nudges.filter(
    (n) => cueRoute(runShot(balls, { ...shot, ...n })).scored,
  ).length;
  if (stable < 2) return null;
  return {
    numbers: { start, aim, arrival },
    cushions: route.steps.filter((s) => s.kind === "rail").length,
  };
}

/** Các số tròn để rút thăm; bộ tự thêm thì lấy đều trên thang của nó. */
function choices(system) {
  if (system.id === "bo-50")
    return {
      starts: [40, 45, 50, 60],
      aims: [10, 15, 20, 25, 30],
      arrivals: [10, 20, 30, 40],
    };
  if (system.id === "plus-system")
    return { starts: [3, 4, 5], aims: [2, 3, 4], arrivals: [5, 6, 7] };
  if (system.id === "tuzul-ngan")
    return {
      starts: [10, 12, 15, 18, 20, 23, 24],
      aims: [8, 10, 12, 15, 18, 20, 22, 25],
      arrivals: [3, 5, 8, 10, 12],
    };
  if (system.id === "tuzul-goc")
    return {
      starts: [8, 10, 12, 15, 18, 20],
      aims: [8, 10, 12, 15, 18, 20, 25],
      arrivals: [2, 3, 5, 8, 10],
    };
  // Thang đổi bước ở góc bàn nên chọn tay, để số đề bài tròn và dễ đánh.
  if (system.id === "a-bang-dai")
    return { starts: [3, 3.5, 4, 4.5, 5, 6], arrivals: [5, 6, 7, 8] };
  if (system.id === "nhan-khong-ep")
    return { starts: [3, 3.5, 4, 4.5, 5], arrivals: [5, 6, 7, 8] };
  if (system.id === "ba-bang-con")
    return {
      starts: [3, 3.5, 4, 4.5, 5, 5.5, 6, 7],
      aims: [1, 1.5, 2, 2.5, 3, 3.5, 4, 5],
      arrivals: [0.5, 1, 1.5, 2, 2.5],
    };
  if (system.id === "tuzul-mol")
    return {
      starts: [15, 17.5, 20, 25],
      aims: [10, 15, 20, 25, 30, 35],
      arrivals: [10, 15, 20, 25, 30],
    };
  const spread = (segments) => {
    const [low, high] = scaleRange(segments);
    return [0.3, 0.45, 0.6, 0.75].map((t) =>
      Math.round(low + (high - low) * t),
    );
  };
  return {
    starts: spread(system.scales.start),
    aims: spread(system.scales.aim),
    arrivals: spread(system.scales.arrival),
  };
}
/** Vùng đặt bi vàng, và chỗ bi chủ so với bi vàng, cho cú chạm bi trước. */
const BALL_FIRST = {
  "bo-50": { x: [10, 40], y: [35, 78], back: [2, -14], down: [10, 40] },
  "tuzul-ngan": { x: [15, 50], y: [12, 60], back: [-4, -22], down: [-25, 25] },
  "tuzul-goc": { x: [76, 95], y: [25, 70], back: [9, -9], down: [14, 42] },
  "ba-bang-con": { x: [45, 92], y: [25, 72], back: [9, -9], down: [14, 42] },
  "tuzul-mol": { x: [48, 78], y: [12, 50], back: [-4, -22], down: [-25, 20] },
};
const ELSEWHERE = { x: [40, 80], y: [35, 80], back: [2, -14], down: [10, 40] };

/** Lật thế bi sang hướng khác; lật một trục thì đổi bên ép phê và góc cắt. */
export function mirror(item, orientation) {
  const odd = orientation.flipX !== orientation.flipY;
  const flip = (p) => tidy(flipPoint(p, orientation));
  return {
    ...item,
    orientation: orientation.id,
    balls: Object.fromEntries(
      Object.entries(item.balls).map(([id, p]) => [id, flip(p)]),
    ),
    shot: {
      ...item.shot,
      english: odd ? -item.shot.english : item.shot.english,
      cutAngle: odd ? -item.shot.cutAngle || 0 : item.shot.cutAngle,
      aimPoint: item.shot.aimPoint && flip(item.shot.aimPoint),
    },
  };
}

/** @param {() => number} random số ngẫu nhiên trong [0, 1) */
export function layoutMaker(random) {
  const between = (a, b) => a + (b - a) * random();
  const pick = (list) => list[Math.floor(random() * list.length)];
  const pickEp = (system) => {
    const list = tableLevels(system);
    return list.length > 1 ? pick(list) : list[0];
  };

  function railFirst(base, orientation) {
    const ep = pickEp(base);
    const system = atEp(base, ep);
    const { starts, aims, arrivals } = choices(system);
    const start = pick(starts);
    const aim = givesAim(system)
      ? aimFor(system, start, pick(arrivals))
      : pick(aims);
    const from = positionOf(system.scales.start, start),
      to = positionOf(system.scales.aim, aim);
    if (!from || !to) return null;
    const a = railPointAt(from.rail, from.position, from.read),
      b = railPointAt(to.rail, to.position, to.read);
    const t = between(0.15, 0.6);
    const cue = tidy({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    if (!inside(cue)) return null;
    const arrival = predict(system, start, aim);
    const solved = solveSystem({ system, origin: cue, arrival });
    if (!solved.ok) return null;
    const shot = {
      targetBall: "one",
      cutAngle: 0,
      force: system.conditions.force + 5,
      english: solved.spinSide * ep || 0,
      vertical: system.conditions.vertical || 0,
      delivery: "Vừa",
      aimPoint: { x: r1(solved.aimPoint.x), y: r1(solved.aimPoint.y) },
    };
    const path = tail(runShot({ cue, ...FAR }, shot));
    if (path.length < 12) return null;
    for (let k = 0; k < 14; k++) {
      const i = Math.floor(between(3, path.length * 0.55));
      const one = tidy({
        x: path[i].x + between(-1.6, 1.6),
        y: path[i].y + between(-3.2, 3.2),
      });
      const two = tidy({
        x: one.x + between(-14, 14),
        y: one.y + between(-26, 26),
      });
      const balls = { cue, one, two };
      if (!inside(one) || !inside(two) || !apart(balls)) continue;
      const checked = verify(system, balls, shot, ORIENTATIONS[0]);
      if (checked) return mirror({ balls, shot, ...checked }, orientation);
    }
    return null;
  }
  function ballFirst(system, orientation) {
    const { x, y, back, down } = BALL_FIRST[system.id] || ELSEWHERE;
    const one = tidy({ x: between(...x), y: between(...y) });
    const cue = tidy({
      x: one.x + between(...back),
      y: one.y + between(...down),
    });
    if (!inside(cue) || cm(cue, one) < 12) return null;
    const ep = pickEp(system);
    const arrival = pick(choices(system).arrivals);
    const solved = solveBallFirst({
      system,
      balls: { cue, one, two: FAR.one },
      arrival,
      orientation: ORIENTATIONS[0],
      force: 75,
      ep,
      spinSide: system.conditions.runningSide === "right" ? 1 : -1,
    });
    if (!solved.ok || solved.kiss) return null;
    const shot = {
      targetBall: "one",
      cutAngle: r1(solved.config.cutAngle),
      force: 75,
      english: solved.config.english,
      vertical: 0,
      delivery: "Vừa",
      aimPoint: null,
    };
    const path = tail(solved.shot);
    if (path.length < 6) return null;
    for (let k = 0; k < 10; k++) {
      const i = Math.floor(between(1, path.length * 0.7));
      const two = tidy({
        x: path[i].x + between(-1.2, 1.2),
        y: path[i].y + between(-2.4, 2.4),
      });
      const balls = { cue, one, two };
      if (!inside(two) || !apart(balls)) continue;
      const checked = verify(system, balls, shot, ORIENTATIONS[0]);
      if (checked) return mirror({ balls, shot, ...checked }, orientation);
    }
    return null;
  }
  return { between, pick, railFirst, ballFirst };
}
