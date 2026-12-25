/** @typedef {{x:number,y:number}} Point */
/** @typedef {{time:number,x:number,y:number,oneX:number,oneY:number,twoX:number,twoY:number}} Frame */
export const TABLE_WORLD = { length: 2.84, width: 1.42, radius: 0.03075 };
export const WORLD_PHYSICS = {
  tableAspect: TABLE_WORLD.length / TABLE_WORLD.width,
  ballRadius: TABLE_WORLD.radius / TABLE_WORLD.width,
};
export const MAX_CUT_ANGLE = (Math.asin(0.95) * 180) / Math.PI;
export const CURRENT_SHOT = {
  powerScale: 100,
  physicsVersion: 5,
  metersPerUnit: TABLE_WORLD.width,
  runToRest: true,
};
/** @param {number} startAngle @param {number} deltaX @param {number} width */
export function horizontalAimAngle(startAngle, deltaX, width) {
  const sensitivity = 120 / Math.max(240, Math.min(600, width));
  return Math.max(
    -MAX_CUT_ANGLE,
    Math.min(MAX_CUT_ANGLE, startAngle + deltaX * sensitivity),
  );
}
/** @param {number} angle */
export function contactDescription(angle) {
  const thickness = Math.round(
    (1 - Math.abs(Math.sin((angle * Math.PI) / 180))) * 100,
  );
  return `${thickness}% dày · ${angle < -0.5 ? "trái" : angle > 0.5 ? "phải" : "chính diện"}`;
}
/** @param {{settled:boolean,final:{cue:Point,one:Point,two?:Point}}} shot */
export function nextShotBalls(shot) {
  if (!shot.settled) throw new Error("Bi chưa dừng, chưa thể đánh tiếp");
  return structuredClone(shot.final);
}
/** @param {{balls?:number[],ball?:number}} event */
export function impactBallIndex(event) {
  return event.balls?.[0] ?? event.ball ?? 0;
}
/** @param {Point} cue @param {Point} target @param {number} offsetX @param {number} offsetY */
export function contactAngleFromOffset(cue, target, offsetX, offsetY) {
  const c = toWorld(cue),
    t = toWorld(target);
  const dx = t.x - c.x,
    dz = t.z - c.z;
  const length = Math.hypot(dx, dz) || 1;
  const lateral = (-dz * offsetX + dx * offsetY) / length;
  return (Math.asin(Math.max(-0.95, Math.min(0.95, lateral))) * 180) / Math.PI;
}
/** @param {Array<{type:string,time:number,balls?:number[],ball?:number}>} events */
export function caromResult(events) {
  const targets = new Set();
  let cushions = 0;
  for (const event of [...events].sort((a, b) => a.time - b.time)) {
    if (event.type === "cushion" && event.ball === 0) cushions++;
    if (event.type === "collision" && event.balls?.includes(0)) {
      for (const id of event.balls) if (id !== 0) targets.add(id);
      if (targets.has(1) && targets.has(2))
        return { scored: cushions >= 3, cushions, targets: targets.size };
    }
  }
  return { scored: false, cushions, targets: targets.size };
}
/** @param {number} horizontal @param {number} vertical */
export function spinFromContact(horizontal, vertical) {
  /** @param {number} value */
  const limit = (value) => Math.max(-5, Math.min(5, Math.round(value * 5)));
  return { english: limit(horizontal), vertical: limit(vertical) };
}
/** @param {Point} point */
export function toWorld(point) {
  return {
    x: (point.x / 100 - 0.5) * TABLE_WORLD.length,
    y: TABLE_WORLD.radius,
    z: (point.y / 100 - 0.5) * TABLE_WORLD.width,
  };
}
/** @param {Point} cue @param {Point} target @param {number} angle */
export function aimGeometry(cue, target, angle) {
  const c = toWorld(cue),
    t = toWorld(target),
    dx = t.x - c.x,
    dz = t.z - c.z,
    length = Math.hypot(dx, dz) || 1;
  const radians = (angle * Math.PI) / 180;
  const normal = {
    x: (dx / length) * Math.cos(radians) - (dz / length) * Math.sin(radians),
    z: (dx / length) * Math.sin(radians) + (dz / length) * Math.cos(radians),
  };
  return {
    ghost: {
      x: t.x - normal.x * TABLE_WORLD.radius * 2,
      y: t.y,
      z: t.z - normal.z * TABLE_WORLD.radius * 2,
    },
    contact: {
      x: t.x - normal.x * TABLE_WORLD.radius,
      y: t.y,
      z: t.z - normal.z * TABLE_WORLD.radius,
    },
  };
}
/** @param {Frame} frame */
export function framePositions(frame) {
  return {
    cue: { x: frame.x, y: frame.y },
    one: { x: frame.oneX, y: frame.oneY },
    two: { x: frame.twoX, y: frame.twoY },
  };
}
/** @param {Frame[]} frames @param {number} time @returns {Frame|null} */
export function interpolateShot(frames, time) {
  if (!frames.length) return null;
  const upper = frames.findIndex((frame) => frame.time >= time);
  if (upper < 0) return frames[frames.length - 1];
  if (!upper) return frames[0];
  const a = frames[upper - 1],
    b = frames[upper],
    ratio = (time - a.time) / (b.time - a.time || 1);
  /** @type {Frame} */
  const frame = { time, x: 0, y: 0, oneX: 0, oneY: 0, twoX: 0, twoY: 0 };
  /** @type {Array<keyof Omit<Frame,'time'>>} */
  const keys = ["x", "y", "oneX", "oneY", "twoX", "twoY"];
  for (const key of keys) frame[key] = a[key] + (b[key] - a[key]) * ratio;
  return frame;
}

/** Map an actual surface hit to the same normal used by the physics engine.
 * @param {Point} cue @param {Point} target @param {Point} hit */
export function surfaceContactAngle(cue, target, hit) {
  const c = toWorld(cue),
    t = toWorld(target),
    h = toWorld(hit);
  const dx = t.x - c.x,
    dz = t.z - c.z,
    length = Math.hypot(dx, dz) || 1;
  const lateral = (-dz * (h.x - t.x) + dx * (h.z - t.z)) / length;
  return (
    (-Math.asin(Math.max(-0.95, Math.min(0.95, lateral / TABLE_WORLD.radius))) *
      180) /
    Math.PI
  );
}
/** Project a cloth/rail hit onto the legal cue-center boundary.
 * @param {Point} hit @returns {Point|null} */
export function cushionAimPoint(hit) {
  const x = (hit.x / 100 - 0.5) * TABLE_WORLD.length,
    z = (hit.y / 100 - 0.5) * TABLE_WORLD.width;
  const hx = TABLE_WORLD.length / 2,
    hz = TABLE_WORLD.width / 2,
    r = TABLE_WORLD.radius;
  if (Math.abs(x) > hx + 0.18 || Math.abs(z) > hz + 0.18) return null;
  const distances = [
    Math.abs(x + hx),
    Math.abs(x - hx),
    Math.abs(z + hz),
    Math.abs(z - hz),
  ];
  const edge = distances.indexOf(Math.min(...distances));
  if (distances[edge] > 0.1) return null;
  let px = Math.max(-hx + r, Math.min(hx - r, x)),
    pz = Math.max(-hz + r, Math.min(hz - r, z));
  if (edge === 0) px = -hx + r;
  if (edge === 1) px = hx - r;
  if (edge === 2) pz = -hz + r;
  if (edge === 3) pz = hz - r;
  return {
    x: (px / TABLE_WORLD.length + 0.5) * 100,
    y: (pz / TABLE_WORLD.width + 0.5) * 100,
  };
}

/** @param {number} x @param {number} y */
export function ballControlSpin(x, y) {
  const scale = Math.max(1, Math.hypot(x, y));
  const spin = spinFromContact(x / scale, -y / scale);
  return { english: spin.english || 0, vertical: spin.vertical || 0 };
}
/** @param {number} x */
export function ballControlCut(x) {
  if (x === 0) return 0;
  return (-Math.asin(Math.max(-0.95, Math.min(0.95, x))) * 180) / Math.PI;
}

/** Frame-rate independent camera response, seconds. @param {number} dt @param {boolean} reduced */
export function cameraDamping(dt, reduced = false) {
  return reduced
    ? 1
    : 1 -
        Math.exp(
          -14 * Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0)),
        );
}
/** @param {number} angle */
export function cameraPitch(angle) {
  return Math.max(0.18, Math.min(1.4, angle));
}
