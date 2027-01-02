/**
 * Luyện bộ số trên Bàn 3D: đổi điểm đánh người học chọn thành cú đánh, rồi so
 * đường bi mô phỏng với đề bài. Thuần, không DOM.
 */
import { apart, layoutMaker, mirror } from "../physics/layouts.mjs";
import {
  cueRoute,
  measureRoute,
  runShot,
  solveBallFirst,
} from "../physics/route.mjs";
import {
  ORIENTATIONS,
  aimAt,
  orientationById,
  readAim,
  runningSide,
  scaleRange,
  solveSystem,
  suggestOrientation,
} from "./boso-solver.mjs";
import { atEp } from "./boso-model.mjs";
import { MAX_CUT_ANGLE, TABLE_WORLD } from "./replay-model.mjs";

/** Bước chọn điểm đánh, và độ lệch còn được tính là đúng. */
export const aimStep = (system) =>
  system.aimStep ?? (system.decimals ? 0.25 : 1);
export const aimTolerance = (system) =>
  system.aimSlack ?? (system.decimals ? 0.25 : 2);
export const FREE = "tu-do";

/** Các thế mẫu của một bộ số, hoặc thế tự do khi `systemId` là FREE. */
export function drillsOf(content, systemId) {
  if (systemId === FREE) return content.layouts.map((item) => toDrill(item));
  const system = content.systems.find((s) => s.id === systemId);
  return (system?.examples || []).map((item) => toDrill(item, system));
}
export function toDrill(item, system = null) {
  return {
    id: item.id || null,
    name: item.name || "",
    systemId: system?.id || null,
    orientation: item.orientation || null,
    numbers: item.numbers || null,
    balls: structuredClone(item.balls),
    shot: { vertical: 0, delivery: "Vừa", ...structuredClone(item.shot) },
  };
}
export const isRailFirst = (drill) => Boolean(drill.shot.aimPoint);
/** Bộ số với đúng mức ép phê của thế đang tập. */
export const systemAt = (drill, system) => atEp(system, drill.shot.english);

/**
 * Chạm bi trước: với mỗi góc cắt, đọc số nơi bi chủ sẽ chạm băng đầu. Chỉ chạy
 * mô phỏng tới lần chạm băng đó nên rẻ hơn nhiều so với cả cú.
 */
function readCut(drill, system, cutAngle) {
  const { targetBall } = drill.shot;
  const shot = runShot(
    drill.balls,
    { ...drill.shot, cutAngle, aimPoint: null },
    drill.tableProfile,
    { maxSeconds: 3 },
  );
  const { leg } = cueRoute(shot);
  if (leg?.ballFirst !== (targetBall === "two" ? 2 : 1) || !leg.rails.length)
    return null;
  const orientation = orientationById(drill.orientation);
  const own = systemAt(drill, system);
  const read = readAim(own, orientation, leg.origin, leg.rails[0].at);
  return read && { ...read, cutAngle, contact: leg.origin };
}
const sweeps = new WeakMap();
/**
 * Các góc cắt liền mạch quanh cú mẫu mà số đánh đổi dần đều. Bên kia bi, hoặc
 * qua góc bàn, số nhảy sang chỗ khác nên không lấy.
 */
function sweep(drill, system) {
  if (!sweeps.has(drill)) {
    const step = 2.5;
    const middle = readCut(drill, system, drill.shot.cutAngle);
    const reads = middle ? [middle] : [];
    const grow = (direction) => {
      let last = middle,
        trend = 0;
      for (;;) {
        const cut = last.cutAngle + direction * step;
        if (Math.abs(cut) > MAX_CUT_ANGLE) return;
        const next = readCut(drill, system, cut);
        const change = next && Math.sign(next.aim - last.aim);
        if (!next || (trend && change !== trend)) return;
        trend = change;
        if (direction > 0) reads.push(next);
        else reads.unshift(next);
        last = next;
      }
    };
    if (middle) {
      grow(1);
      grow(-1);
    }
    sweeps.set(drill, reads);
  }
  return sweeps.get(drill);
}
function cutFor(drill, system, aim) {
  const reads = sweep(drill, system);
  for (let i = 1; i < reads.length; i++) {
    let a = reads[i - 1],
      b = reads[i];
    if ((a.aim - aim) * (b.aim - aim) > 0) continue;
    for (let k = 0; k < 7; k++) {
      const middle = readCut(drill, system, (a.cutAngle + b.cutAngle) / 2);
      if (!middle) break;
      if ((middle.aim - aim) * (a.aim - aim) > 0) a = middle;
      else b = middle;
    }
    const best = Math.abs(a.aim - aim) < Math.abs(b.aim - aim) ? a : b;
    if (Math.abs(best.aim - aim) <= aimStep(system) / 2) return best;
  }
  return null;
}

/**
 * Cú đánh khi người học chọn đánh vào số `aim`.
 * @returns {{ok:true,shot,start,aim,arrival,ray,contact?}|{ok:false,reason}}
 */
export function aimDrill(drill, system, aim) {
  const orientation = orientationById(drill.orientation);
  // Đúng số của thế mẫu thì đánh đúng cú đã được kiểm là ghi điểm.
  const exact = drill.numbers && Math.abs(aim - drill.numbers.aim) < 1e-6;
  if (isRailFirst(drill)) {
    const read = aimAt({
      system: systemAt(drill, system),
      origin: drill.balls.cue,
      aim,
      orientation,
    });
    if (!read)
      return {
        ok: false,
        reason: "Từ bi chủ không ngắm thẳng tới số này được.",
      };
    const { aimPoint, ...numbers } = read;
    const shot = exact ? drill.shot : { ...drill.shot, aimPoint };
    return { ok: true, shot, ...numbers };
  }
  const read = exact
    ? readCut(drill, system, drill.shot.cutAngle)
    : cutFor(drill, system, aim);
  if (!read)
    return {
      ok: false,
      reason: "Không có độ dày nào đưa bi chủ tới số này. Thử số khác.",
    };
  const { cutAngle, ...numbers } = read;
  return { ok: true, shot: { ...drill.shot, cutAngle }, ...numbers, aim };
}

/** Khoảng số người học có thể chọn ở thế này. */
export function aimRange(drill, system) {
  const [low, high] = scaleRange(system.scales.aim);
  const step = aimStep(system);
  const usable = isRailFirst(drill)
    ? Array.from(
        { length: Math.round((high - low) / step) + 1 },
        (_, i) => low + i * step,
      ).filter((aim) => aimDrill(drill, system, aim).ok)
    : sweep(drill, system).map((read) => read.aim);
  if (!usable.length) return [low, high];
  const snap = (value, round) => round(value / step) * step;
  // Số của cú mẫu đã làm tròn nên có thể nằm sát ngoài khoảng đo được.
  const answer = drill.numbers ? [drill.numbers.aim] : [];
  return [
    Math.max(low, Math.min(snap(Math.min(...usable), Math.ceil), ...answer)),
    Math.min(high, Math.max(snap(Math.max(...usable), Math.floor), ...answer)),
  ];
}
/** Số bắt đầu của bộ chọn: giữa khoảng, tránh rơi đúng vào đáp án. */
export function firstAim(drill, system) {
  const [low, high] = aimRange(drill, system);
  const step = aimStep(system);
  const middle = Math.round((low + high) / 2 / step) * step;
  const gap = aimTolerance(system) * 2;
  if (!drill.numbers || Math.abs(middle - drill.numbers.aim) > gap)
    return middle;
  // Khoảng đánh được có khi rất hẹp, lúc đó đứng ở đầu xa đáp án hơn.
  const ends = [low, high];
  const off = (aim) => Math.abs(aim - drill.numbers.aim);
  if (off(low) < off(high)) ends.reverse();
  return [middle + gap * 2, middle - gap * 2, ...ends].find(
    (aim) => aim >= low && aim <= high && off(aim) > aimTolerance(system),
  );
}

/**
 * Thế không thuộc bộ số nào thì không có điểm đánh để chọn: người học chỉnh độ
 * dày, hoặc chỗ chạm băng tính theo nút khi đánh băng trước.
 */
export function freeControl(drill) {
  if (!isRailFirst(drill))
    return {
      kind: "cut",
      range: [-Math.ceil(MAX_CUT_ANGLE), Math.ceil(MAX_CUT_ANGLE)],
      step: 1,
      first: 0,
    };
  const { x } = drill.shot.aimPoint;
  const long = x > 3 && x < 97;
  return {
    kind: "rail",
    long,
    range: long ? [0, 8] : [0, 4],
    step: 0.1,
    first: long ? 4 : 3,
  };
}
export function freeShot(drill, value) {
  const { kind, long } = freeControl(drill);
  if (kind === "cut")
    return {
      ...drill.shot,
      cutAngle: Math.max(-MAX_CUT_ANGLE, Math.min(MAX_CUT_ANGLE, value)),
    };
  const { aimPoint } = drill.shot;
  return {
    ...drill.shot,
    aimPoint: long
      ? { ...aimPoint, x: value * 12.5 }
      : { ...aimPoint, y: value * 25 },
  };
}

/** Chạy cả cú để xem và chấm. */
export const playDrill = (drill, shot) =>
  runShot(drill.balls, shot, drill.tableProfile, { frameStride: 2 });

/** So cú vừa đánh với đề bài. `aim` là null khi thế không thuộc bộ số nào. */
export function judgeDrill(drill, system, aim, shot) {
  const route = cueRoute(shot);
  const measured = system ? measureRoute(system, route) : null;
  const off = system ? aim - drill.numbers.aim : null;
  return {
    scored: route.scored,
    kiss: route.kiss,
    cushions: route.steps.filter((step) => step.kind === "rail").length,
    correct: system
      ? Math.abs(off) <= aimTolerance(system) + 1e-9
      : route.scored,
    off,
    arrival: measured?.arrival ?? null,
    decidedAt: decisionTime(shot, route),
  };
}
/** Lúc đã rõ kết quả: chạm bi thứ hai, hoặc chạm băng thứ ba, hoặc hết cú. */
function decisionTime(shot, route) {
  const end = shot.durationMs / 1000;
  const last = route.steps.at(-1);
  if (route.scored) return last.time;
  const third = route.steps.filter((step) => step.kind === "rail")[2];
  return Math.min(end, third ? third.time + 1.2 : end);
}

/** Ba bi không được chồng lên nhau: tâm cách nhau hơn một đường kính bi. */
export const canPlace = (balls) => apart(balls, 200 * TABLE_WORLD.radius + 0.1);
/** Tự đặt bi: app tính ba số và cú đánh cho chỗ bi đang đứng. */
export function placeDrill({
  system: base,
  balls,
  arrival,
  first = "rail",
  ep = 2,
  tableProfile,
}) {
  const system = atEp(base, ep);
  const { force } = system.conditions;
  const attempt = (orientation) => {
    const spinSide = runningSide(system, orientation) || 1;
    const input = { system, arrival, orientation };
    const solved =
      first === "rail"
        ? solveSystem({ ...input, origin: balls.cue })
        : solveBallFirst({
            ...input,
            balls,
            force: Math.min(100, force + 15),
            ep,
            spinSide,
            tableProfile,
          });
    return { orientation, spinSide, solved };
  };
  const nearest = suggestOrientation(
    system,
    first === "rail" ? balls.cue : balls.one,
    arrival,
  );
  let found = attempt(nearest);
  // Chạm bi trước còn tùy bi chủ đứng phía nào của bi vàng, nên hướng gần nhất
  // có thể không đánh được trong khi hướng khác lại được.
  for (const other of first === "rail" ? [] : ORIENTATIONS) {
    if (found.solved.ok) break;
    if (other.id === nearest.id) continue;
    const next = attempt(other);
    if (next.solved.ok) found = next;
  }
  const { orientation, spinSide, solved } = found;
  if (!solved.ok)
    return { ok: false, reason: solved.reason, orientation: orientation.id };
  const numbers = solved.solution || solved;
  return {
    ok: true,
    orientation: orientation.id,
    ray: numbers.ray,
    numbers: { start: numbers.start, aim: numbers.aim, arrival },
    shot: solved.config
      ? { ...solved.config, vertical: 0, delivery: "Vừa" }
      : {
          targetBall: "one",
          cutAngle: 0,
          force: force + 5,
          english: spinSide * ep || 0,
          vertical: system.conditions.vertical || 0,
          delivery: "Vừa",
          aimPoint: solved.aimPoint,
        },
  };
}

/** Lật một thế sang hướng đánh khác; bàn đối xứng nên cú mẫu vẫn đúng. */
export function turnDrill(drill, orientation) {
  const from = orientationById(drill.orientation);
  const flip = {
    id: orientation.id,
    flipX: from.flipX !== orientation.flipX,
    flipY: from.flipY !== orientation.flipY,
  };
  return { ...drill, ...mirror(drill, flip), id: null };
}
/**
 * Thế ngẫu nhiên đã được engine kiểm là ghi điểm. Trả null khi hết lượt thử;
 * gọi lại để thử tiếp, giao diện nhờ vậy không bị đứng.
 */
export function randomDrill(system, { random = Math.random, tries = 4 } = {}) {
  const maker = layoutMaker(random);
  for (let i = 0; i < tries; i++) {
    const orientation = maker.pick(ORIENTATIONS);
    const find =
      system.railOnly || random() < 0.5 ? maker.railFirst : maker.ballFirst;
    const item = find(system, orientation);
    if (item) return toDrill(item, system);
  }
  return null;
}
/** Khi tìm lâu quá: lấy một thế mẫu rồi lật sang hướng khác. */
export function turnedDrill(drills, { random = Math.random } = {}) {
  const { pick } = layoutMaker(random);
  const drill = pick(drills);
  return turnDrill(
    drill,
    pick(ORIENTATIONS.filter((o) => o.id !== drill.orientation)),
  );
}
