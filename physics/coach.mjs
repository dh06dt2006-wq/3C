import { simulatePhysicsShot } from "./engine.mjs";
import {
  CURRENT_SHOT,
  WORLD_PHYSICS,
  MAX_CUT_ANGLE,
  caromResult,
  cushionAimPoint,
} from "../ui/replay-model.mjs";
export function positionKey(balls, tableProfile = "tournament") {
  return JSON.stringify({
    balls,
    tableProfile,
    version: CURRENT_SHOT.physicsVersion,
  });
}
export function shotCandidates({ followup = false } = {}) {
  const cuts = followup
    ? [-60, -35, 0, 35, 60]
    : [
        -MAX_CUT_ANGLE,
        -65,
        -55,
        -45,
        -35,
        -25,
        -15,
        -5,
        0,
        5,
        15,
        25,
        35,
        45,
        55,
        65,
        MAX_CUT_ANGLE,
      ];
  const candidates = [];
  for (const targetBall of ["one", "two"])
    for (const cutAngle of cuts)
      for (const force of followup ? [85] : [45, 65, 85, 100])
        for (const english of followup ? [-3, 3] : [-4, 0, 4])
          for (const vertical of followup ? [0] : [-3, 0, 3])
            candidates.push({
              ...CURRENT_SHOT,
              targetBall,
              cutAngle,
              force,
              english,
              vertical,
              delivery: "Vừa",
              aimPoint: null,
            });
  if (!followup)
    for (const edge of ["left", "right", "top", "bottom"])
      for (const spot of [15, 30, 45, 60, 75, 90])
        for (const force of [65, 85, 100])
          for (const english of [-4, 0, 4]) {
            const point = {
              x: edge === "left" ? 0 : edge === "right" ? 100 : spot,
              y: edge === "top" ? 0 : edge === "bottom" ? 100 : spot,
            };
            candidates.push({
              ...CURRENT_SHOT,
              targetBall: "one",
              cutAngle: 0,
              force,
              english,
              vertical: 0,
              delivery: "Vừa",
              aimPoint: cushionAimPoint(point),
            });
          }
  return candidates;
}
function simulate(balls, config, tableProfile) {
  return simulatePhysicsShot({
    balls,
    ...config,
    tableProfile,
    ...WORLD_PHYSICS,
    maxSeconds: 30,
    frameStride: 12,
  });
}
export function isScoringShot(shot) {
  return shot.settled && caromResult(shot.events).scored;
}
export function continuation(balls, tableProfile) {
  let checked = 0,
    best = null;
  for (const config of shotCandidates({ followup: true })) {
    checked++;
    const shot = simulate(balls, config, tableProfile);
    if (!isScoringShot(shot)) continue;
    const robust = stability(balls, config, tableProfile);
    if (
      !best ||
      robust > best.robust ||
      (robust === best.robust && config.force < best.config.force)
    )
      best = { config, final: shot.final, robust, robustTrials: 4 };
  }
  return best ? { found: true, checked, ...best } : { found: false, checked };
}
export function stability(balls, config, tableProfile) {
  let robust = 0;
  const forceDown = config.force <= 3 ? 6 : -3,
    forceUp = config.force >= 98 ? -6 : 3;
  const cutDown = config.cutAngle - 1.5 < -MAX_CUT_ANGLE ? 3 : -1.5,
    cutUp = config.cutAngle + 1.5 > MAX_CUT_ANGLE ? -3 : 1.5;
  for (const [power, cut] of [
    [forceDown, 0],
    [forceUp, 0],
    [0, cutDown],
    [0, cutUp],
  ]) {
    const adjusted = perturb(config, power, cut);
    if (config.aimPoint && cut)
      adjusted.aimPoint =
        cushionAimPoint({
          x:
            config.aimPoint.x +
            (config.aimPoint.x > 3 && config.aimPoint.x < 97 ? cut : 0),
          y:
            config.aimPoint.y +
            (config.aimPoint.y > 3 && config.aimPoint.y < 97 ? cut : 0),
        }) || config.aimPoint;
    if (isScoringShot(simulate(balls, adjusted, tableProfile))) robust++;
  }
  return robust;
}

function perturb(config, forceDelta, angleDelta) {
  return {
    ...config,
    force: Math.max(1, Math.min(100, config.force + forceDelta)),
    cutAngle: Math.max(
      -MAX_CUT_ANGLE,
      Math.min(MAX_CUT_ANGLE, config.cutAngle + angleDelta),
    ),
    aimPoint: config.aimPoint
      ? { x: config.aimPoint.x, y: config.aimPoint.y }
      : null,
  };
}
function routeName(config) {
  return config.aimPoint
    ? "Băng trước"
    : config.targetBall === "one"
      ? "Bi vàng trước"
      : "Bi đỏ trước";
}
export function explainTechnique(config, shot) {
  const contact = config.aimPoint
    ? "Đánh băng trước, ngắm tại điểm đã chọn trên thành băng"
    : `${Math.abs(config.cutAngle) >= 45 ? "Chạm mỏng" : Math.abs(config.cutAngle) >= 15 ? "Chạm dày vừa" : "Chạm dày"} ${config.cutAngle < 0 ? "bên trái" : config.cutAngle > 0 ? "bên phải" : "chính diện"} bi ${config.targetBall === "two" ? "đỏ" : "vàng"}`;
  const spin =
    config.english < 0
      ? "ép phê trái"
      : config.english > 0
        ? "ép phê phải"
        : "không ép phê ngang";
  const vertical =
    config.vertical < 0
      ? "retro"
      : config.vertical > 0
        ? "đầu bi / cu-lê"
        : "tâm bi";
  const cushion = shot.events.find(
    (event) => event.type === "cushion" && event.ball === 0,
  );
  let diamond = null;
  if (cushion) {
    const frame =
      shot.frames.find((item) => item.time >= cushion.time) ||
      shot.frames.at(-1);
    if (frame) {
      const long = cushion.axis === "y";
      const coordinate = long ? frame.x : frame.y;
      diamond = `${long ? "Băng dài" : "Băng ngắn"}, mốc khoảng ${(coordinate / (long ? 12.5 : 25)).toFixed(1)} diamond từ góc trái/trên theo hình bàn`;
    }
  }
  return {
    technique: `${contact}; ${spin}; ${vertical}; ra cơ ${config.delivery.toLowerCase()}`,
    diamond,
    system:
      "Đường này được chọn bằng mô phỏng và kiểm tra ghi điểm; chưa đối chiếu được quy tắc đánh số để gắn tên một bộ số Diamond cụ thể.",
  };
}
export function assertPlayableLayout(balls) {
  const ids = ["cue", "one", "two"];
  for (const id of ids) {
    const p = balls?.[id];
    if (
      !p ||
      ![p.x, p.y].every(Number.isFinite) ||
      p.x < (WORLD_PHYSICS.ballRadius / 2) * 100 ||
      p.x > 100 - (WORLD_PHYSICS.ballRadius / 2) * 100 ||
      p.y < WORLD_PHYSICS.ballRadius * 100 ||
      p.y > 100 - WORLD_PHYSICS.ballRadius * 100
    )
      throw new RangeError("Bi không nằm trong mặt bàn");
  }
  for (let a = 0; a < ids.length; a++)
    for (let b = a + 1; b < ids.length; b++) {
      const x = balls[ids[a]],
        y = balls[ids[b]];
      if (
        Math.hypot((x.x - y.x) * 2, x.y - y.y) <
        WORLD_PHYSICS.ballRadius * 200 - 0.001
      )
        throw new RangeError("Các bi đang chồng lên nhau");
    }
}
export function analyzePosition({
  balls,
  tableProfile = "tournament",
  onProgress = () => {},
  candidates = shotCandidates(),
  limit = 3,
} = {}) {
  assertPlayableLayout(balls);
  // Validate with the same engine before starting a costly search.
  simulate(balls, { ...CURRENT_SHOT, force: 1 }, tableProfile);
  const key = positionKey(balls, tableProfile),
    scoring = [];
  let checked = 0;
  for (const config of candidates) {
    const shot = simulate(balls, config, tableProfile);
    checked++;
    if (isScoringShot(shot)) scoring.push({ config, shot });
    if (checked % 64 === 0) onProgress({ checked, total: candidates.length });
  }
  scoring.sort(
    (a, b) =>
      a.config.force - b.config.force || a.shot.durationMs - b.shot.durationMs,
  );
  // Keep every scoring configuration so the UI can paginate the complete set
  // and let the player compare all viable routes, not only representatives.
  const pool = [];
  for (const item of scoring) {
    pool.push(item);
    if (pool.length === limit) break;
  }
  const ranked = pool.map(({ config, shot }) => {
    const robust = stability(balls, config, tableProfile);
    const next = continuation(shot.final, tableProfile);
    const clearance = Math.min(
      ...Object.values(shot.final).map((p) =>
        Math.min(p.x, 100 - p.x, p.y, 100 - p.y),
      ),
    );
    const rating =
      (next.found ? 40 + next.robust * 8 : 0) +
      robust * 12 -
      config.force * 0.15 +
      Math.min(10, clearance);
    return {
      config,
      replay: shot.replay,
      final: shot.final,
      result: caromResult(shot.events),
      durationMs: shot.durationMs,
      robust,
      robustTrials: 4,
      next,
      rating,
      label: routeName(config),
      explanation: explainTechnique(config, shot),
      events: shot.events
        .filter(
          (e) =>
            (e.type === "cushion" && e.ball === 0) ||
            (e.type === "collision" && e.balls.includes(0)),
        )
        .map((e) =>
          e.type === "cushion"
            ? e.axis === "x"
              ? "Băng ngắn"
              : "Băng dài"
            : e.balls.includes(1)
              ? "Bi vàng"
              : "Bi đỏ",
        ),
    };
  });
  ranked.sort((a, b) => b.rating - a.rating);
  onProgress({ checked, total: candidates.length });
  return {
    key,
    checked,
    scoringCount: scoring.length,
    options: ranked.slice(0, limit),
    complete: true,
  };
}
