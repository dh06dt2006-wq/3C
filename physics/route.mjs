/**
 * Đọc đường bi đã mô phỏng theo ngôn ngữ của người chơi: chuỗi băng, ép phê
 * thuận hay ngược, đá bi, và ba số của một bộ số. Cần sự kiện engine bản 6.
 */
import { simulatePhysicsShot } from "./engine.mjs";
import {
  CURRENT_SHOT,
  WORLD_PHYSICS,
  MAX_CUT_ANGLE,
  caromResult,
} from "../ui/replay-model.mjs";
import { atEp } from "../ui/boso-model.mjs";
import {
  matchOrientation,
  readNumbers,
  solveSystem,
} from "../ui/boso-solver.mjs";

const railName = (event) =>
  event.axis === "y"
    ? event.side === "min"
      ? "long-top"
      : "long-bottom"
    : event.side === "min"
      ? "short-left"
      : "short-right";

/**
 * Tóm tắt đường bi chủ tới lúc chạm đủ hai bi (hoặc tới khi dừng).
 * `leg` là đoạn dùng cho bộ số: từ bi đầu nếu chạm bi trước, từ chỗ xuất phát
 * nếu đánh băng trước.
 */
export function cueRoute(shot) {
  const origin = shot.replay.balls.cue;
  const steps = [];
  const touched = new Set();
  let kiss = false,
    leg = null;
  for (const event of shot.events) {
    if (event.type === "collision") {
      if (!event.balls.includes(0)) {
        // Hai bi mục tiêu chạm nhau trước khi ghi điểm: nguy cơ đá.
        kiss = true;
        continue;
      }
      const id = event.balls.find((ball) => ball !== 0);
      if (touched.has(id)) kiss = true;
      if (!steps.length) leg = { origin: event.at, ballFirst: id, rails: [] };
      touched.add(id);
      steps.push({ kind: "ball", id, at: event.at, time: event.time });
      if (touched.size === 2) break;
    } else if (event.ball === 0) {
      const step = {
        kind: "rail",
        rail: railName(event),
        at: event.at,
        time: event.time,
        running: event.running,
      };
      if (!steps.length) leg = { origin, ballFirst: null, rails: [] };
      steps.push(step);
    }
  }
  // Chỉ lấy các băng liền nhau, trước khi bi chủ chạm thêm bi nào.
  if (leg)
    for (const step of steps.slice(leg.ballFirst ? 1 : 0)) {
      if (step.kind !== "rail") break;
      leg.rails.push(step);
    }
  return {
    steps,
    leg,
    kiss,
    ep: Math.abs(shot.replay.english || 0),
    scored: caromResult(shot.events).scored,
  };
}

const KIND = { long: "dài", short: "ngắn" };
/** "băng dài → băng ngắn → băng dài" */
export function describeRails(rails) {
  return rails
    .map((rail) => `băng ${KIND[(rail.rail || rail).split("-")[0]]}`)
    .join(" → ");
}

/**
 * So một đường bi với một bộ số; null khi thứ tự băng không hợp. Khi đường đúng
 * nhưng số nằm ngoài thang thì `residual` là null.
 */
export function measureRoute(system, route) {
  if (!route.leg || !system.scales) return null;
  // Bộ không ép phê chỉ nói về cú không ép phê; có bộ chỉ dành cho cú a băng.
  const { spin } = system.conditions || {};
  if (spin === "none" && route.ep) return null;
  if (system.railOnly && route.leg.ballFirst) return null;
  const rails = route.leg.rails;
  const orientation = matchOrientation(
    system,
    rails.map((step) => step.rail),
  );
  if (!orientation) return null;
  const wanted = { running: 1, reverse: -1 }[spin];
  const spinOk = !wanted || rails[0].running === wanted;
  const numbers = readNumbers(
    atEp(system, route.ep),
    orientation,
    route.leg.origin,
    rails.slice(0, system.route.length).map((step) => step.at),
  );
  return {
    residual: null,
    ...numbers,
    orientation: orientation.id,
    spinOk,
  };
}

export function runShot(
  balls,
  config,
  tableProfile = "tournament",
  { maxSeconds = 30, frameStride = 12 } = {},
) {
  return simulatePhysicsShot({
    balls,
    ...CURRENT_SHOT,
    delivery: "Vừa",
    vertical: 0,
    ...config,
    tableProfile,
    ...WORLD_PHYSICS,
    maxSeconds,
    frameStride,
  });
}

/**
 * Chạm bi trước: tìm góc cắt để bi chủ rời bi đầu theo đúng tia của bộ số.
 * Điểm đầu và điểm đánh tính từ vị trí bi chủ lúc chạm bi, không phải lúc đầu.
 */
export function solveBallFirst({
  system: base,
  balls,
  targetBall = "one",
  arrival,
  orientation,
  force = base.conditions?.force ?? 60,
  ep = base.conditions?.ep?.[0] ?? 2,
  spinSide = 1,
  useCorrection = false,
  tableOffset = 0,
  tableProfile = "tournament",
}) {
  const system = atEp(base, ep);
  const reachable = [];
  const aimFirst = (cutAngle) => {
    const config = {
      targetBall,
      cutAngle,
      force,
      english: spinSide * ep || 0,
      aimPoint: null,
    };
    const shot = runShot(balls, config, tableProfile);
    const route = cueRoute(shot);
    const hit = route.leg;
    if (hit?.ballFirst !== (targetBall === "two" ? 2 : 1) || !hit.rails.length)
      return null;
    const measured = measureRoute(system, route);
    if (measured?.orientation !== orientation.id || measured.residual === null)
      return null;
    if (measured.spinOk) reachable.push(measured.predicted);
    const wanted = solveSystem({
      system,
      origin: hit.origin,
      arrival,
      orientation,
      useCorrection,
      tableOffset,
    });
    if (!wanted.ok) return null;
    return {
      gap: measured.aim - wanted.aim,
      config,
      shot,
      route,
      measured,
      wanted,
    };
  };
  let previous = null,
    best = null;
  const keep = (candidate) => {
    if (
      candidate &&
      candidate.measured.spinOk &&
      (!best || Math.abs(candidate.gap) < Math.abs(best.gap))
    )
      best = candidate;
    return candidate;
  };
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const cut = -MAX_CUT_ANGLE + (2 * MAX_CUT_ANGLE * i) / steps;
    const current = keep(aimFirst(cut));
    if (current && previous && current.gap * previous.gap < 0) {
      let a = previous,
        b = current;
      for (let k = 0; k < 8; k++) {
        const middle = keep(
          aimFirst((a.config.cutAngle + b.config.cutAngle) / 2),
        );
        if (!middle) break;
        if (middle.gap * a.gap > 0) a = middle;
        else b = middle;
      }
    }
    previous = current;
  }
  const tolerance = system.tolerance?.aim ?? 1;
  if (!best || Math.abs(best.gap) > tolerance) {
    const digits = system.decimals ?? 0;
    const text = (value) => value.toFixed(digits).replace(".", ",");
    return {
      ok: false,
      reason: reachable.length
        ? `Từ thế này không có độ dày nào đưa bi về đúng ${text(arrival)}. Chạm bi trước thì điểm trúng tới được nằm trong khoảng ${text(Math.min(...reachable))}–${text(Math.max(...reachable))}.`
        : "Không có độ dày nào đưa bi chủ đi theo đường băng này. Thử đổi hướng đánh hoặc dời bi.",
    };
  }
  return {
    ok: true,
    config: best.config,
    solution: best.wanted,
    measured: best.measured,
    aimGap: best.gap,
    kiss: best.route.kiss,
    scored: best.route.scored,
    shot: best.shot,
  };
}
