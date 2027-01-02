/**
 * Luật trận 3 băng giữa hai người. Thuần: mỗi hàm nhận trận và trả trận mới,
 * nên hai máy chơi online tính ra cùng một kết quả.
 *
 * Theo luật UMB và CEB (xem ONLINE.md): bày bi đầu trận, cú mở màn phải đánh
 * thẳng vào bi đỏ, bi dính nhau thì đặt lại, người mở màn về đích trước thì
 * người kia được một lượt cuối để gỡ hòa.
 */
import { cueRoute, runShot } from "../physics/route.mjs";
import { TABLE_WORLD } from "./replay-model.mjs";

const { length: L, width: W, radius: R } = TABLE_WORLD;
const SIDE = (0.1825 / W) * 100;
/** Năm điểm đặt bi; vạch xuất phát nằm phía trái hình. */
export const SPOTS = {
  top: { x: 75, y: 50 },
  start: { x: 25, y: 50 },
  left: { x: 25, y: 50 - SIDE },
  right: { x: 25, y: 50 + SIDE },
  middle: { x: 50, y: 50 },
};
export const TARGETS = [5, 10, 15, 25, 40];
export const CLOCKS = { 0: "Không giới hạn", 60: "60 giây", 40: "40 giây" };
const COLORS = ["white", "yellow"];
/** Hai bi cách nhau dưới nửa milimét thì coi là dính. */
const TOUCH = 0.0005;

const other = (seat) => 1 - seat;
const put = (list, index, value) =>
  list.map((old, i) => (i === index ? value : old));

/** Người mở màn đặt bi của mình ở điểm bên, bi đối thủ ở điểm giữa vạch. */
function opening(players, seat) {
  return {
    red: { ...SPOTS.top },
    [players[other(seat)].ball]: { ...SPOTS.start },
    [players[seat].ball]: { ...SPOTS.right },
  };
}
/** @param {{names:string[], target:number, clock?:number, starter?:number}} options */
export function newMatch({ names, target, clock = 0, starter = 0 }) {
  // Người mở màn luôn cầm bi trắng.
  const players = names.map((name, seat) => ({
    name,
    ball: COLORS[seat === starter ? 0 : 1],
  }));
  return {
    target,
    clock,
    starter,
    players,
    turn: starter,
    score: [0, 0],
    innings: put([0, 0], starter, 1),
    best: [0, 0],
    run: 0,
    balls: opening(players, starter),
    opening: true,
    closing: false,
    n: 0,
    last: null,
    over: null,
  };
}
/** Ba bi dưới mắt người đánh: bi của mình là bi chủ, bi đối thủ là bi một. */
export function ballsFor(match, seat = match.turn) {
  const { balls, players } = match;
  return {
    cue: balls[players[seat].ball],
    one: balls[players[other(seat)].ball],
    two: balls.red,
  };
}
const tableBalls = (match, seat, { cue, one, two }) => ({
  [match.players[seat].ball]: cue,
  [match.players[other(seat)].ball]: one,
  red: two,
});

/** Cú này có điểm không, và nếu không thì vì sao. */
export function judgeShot(match, shot) {
  const route = cueRoute(shot);
  const cushions = route.steps.filter((step) => step.kind === "rail").length;
  const hits = route.steps.filter((step) => step.kind === "ball");
  // Cú mở màn: bi đỏ phải là thứ đầu tiên bi chủ chạm.
  const red = hits[0]?.id === 2 && route.steps[0] === hits[0];
  const reason =
    match.opening && !red
      ? "mo-man"
      : hits.length < 2
        ? "thieu-bi"
        : cushions < 3
          ? "thieu-bang"
          : null;
  return {
    scored: !reason,
    reason,
    cushions,
    balls: hits.length,
    at: route.steps.at(-1)?.time ?? 0,
  };
}

const gap = (a, b) =>
  Math.hypot(((a.x - b.x) / 100) * L, ((a.y - b.y) / 100) * W) - 2 * R;
/**
 * Bi của người sắp đánh dính bi khác thì các bi dính được đặt lại: đỏ về điểm
 * trên, bi của người đánh về giữa vạch xuất phát, bi đối thủ về giữa bàn. Điểm
 * nào đang bị chiếm thì dùng điểm của bi đang chiếm nó.
 */
export function respot(balls, mine, theirs) {
  const stuck = ["red", theirs].filter(
    (id) => gap(balls[mine], balls[id]) < TOUCH,
  );
  if (!stuck.length) return { balls, moved: [] };
  const home = { red: SPOTS.top, [mine]: SPOTS.start, [theirs]: SPOTS.middle };
  const moved = [...stuck, mine];
  const next = Object.fromEntries(
    Object.entries(balls).filter(([id]) => !moved.includes(id)),
  );
  const holder = (spot) =>
    Object.keys(next).find((id) => gap(next[id], spot) < 0);
  for (const id of moved) {
    let spot = home[id];
    for (let i = 0; i < 3 && holder(spot); i++) spot = home[holder(spot)];
    next[id] = { ...spot };
  }
  return { balls: next, moved };
}

/** Sang lượt người kia, hoặc hết trận nếu đây là lượt gỡ hòa. */
function endTurn(match) {
  const { turn, starter } = match;
  if (match.closing)
    return { ...match, run: 0, over: { winner: starter, reason: "diem" } };
  const next = other(turn);
  return {
    ...match,
    run: 0,
    turn: next,
    innings: put(match.innings, next, match.innings[next] + 1),
  };
}
function addPoint(match) {
  const { turn, starter, target } = match;
  const run = match.run + 1;
  const scored = {
    ...match,
    run,
    score: put(match.score, turn, match.score[turn] + 1),
    best: put(match.best, turn, Math.max(match.best[turn], run)),
  };
  if (scored.score[turn] < target) return scored;
  if (match.closing)
    return { ...scored, over: { winner: null, reason: "diem" } };
  if (turn !== starter)
    return { ...scored, over: { winner: turn, reason: "diem" } };
  // Người mở màn về đích: người kia có một lượt từ thế mở màn.
  const last = other(turn);
  return {
    ...scored,
    run: 0,
    turn: last,
    closing: true,
    opening: true,
    innings: put(match.innings, last, match.innings[last] + 1),
    balls: opening(match.players, last),
  };
}
/** Cho chạy cú đánh của người đang tới lượt, không đổi trận. */
export const simulate = (balls, config, tableProfile) =>
  runShot(balls, config, tableProfile, { maxSeconds: 60, frameStride: 2 });
/**
 * Đánh một cú.
 * @returns {{shot:Object, result:Object, next:Object}} đường bi, kết quả, trận sau cú đó
 */
export function playShot(match, config, tableProfile) {
  const { turn } = match;
  const from = ballsFor(match);
  const shot = simulate(from, config, tableProfile);
  const result = judgeShot(match, shot);
  const rested = {
    ...match,
    n: match.n + 1,
    opening: false,
    balls: tableBalls(match, turn, shot.final),
  };
  let next = result.scored ? addPoint(rested) : endTurn(rested);
  let moved = [];
  if (!next.over && !next.opening) {
    const mine = next.players[next.turn].ball,
      theirs = next.players[other(next.turn)].ball;
    const fixed = respot(next.balls, mine, theirs);
    moved = fixed.moved;
    next = { ...next, balls: fixed.balls };
  }
  next.last = {
    kind: "danh",
    by: turn,
    from,
    config,
    scored: result.scored,
    reason: result.reason,
    cushions: result.cushions,
    moved,
  };
  return { shot, result, next };
}
/** Hết giờ thì mất lượt, bi để nguyên. */
export function passTurn(match) {
  return {
    ...endTurn({ ...match, opening: false }),
    n: match.n + 1,
    last: { kind: "het-gio", by: match.turn },
  };
}
export function forfeit(match, seat, reason = "bo-cuoc") {
  return {
    ...match,
    n: match.n + 1,
    over: { winner: other(seat), reason },
    last: { kind: "bo-cuoc", by: seat },
  };
}
/** Điểm trung bình mỗi lượt, cách dân 3 băng so trình độ. */
export const average = (match, seat) =>
  match.innings[seat] ? match.score[seat] / match.innings[seat] : 0;

/** Hai máy tính cùng một cú phải ra cùng kết quả; lệch thì trả false. */
export function sameOutcome(a, b) {
  const near = (p, q) => gap(p, q) + 2 * R < 0.002;
  return (
    a.n === b.n &&
    a.turn === b.turn &&
    String(a.score) === String(b.score) &&
    Object.keys(a.balls).every((id) => near(a.balls[id], b.balls[id]))
  );
}

// ---- Nhận trận từ máy khác ----
const isPoint = (p) =>
  Number.isFinite(p?.x) &&
  Number.isFinite(p?.y) &&
  p.x >= 0 &&
  p.x <= 100 &&
  p.y >= 0 &&
  p.y <= 100;
const isSeat = (seat) => seat === 0 || seat === 1;
const isPair = (list) =>
  Array.isArray(list) && list.length === 2 && list.every(Number.isInteger);
const isTrio = (balls, ids) => ids.every((id) => isPoint(balls?.[id]));
const isConfig = (c) =>
  isPoint(c?.aimPoint) &&
  [c.force, c.english, c.vertical].every(Number.isFinite) &&
  c.force >= 0 &&
  c.force <= 100 &&
  Math.abs(c.english) <= 5 &&
  Math.abs(c.vertical) <= 5 &&
  c.targetBall === "one" &&
  c.cutAngle === 0 &&
  c.delivery === "Vừa";
/** Trận tới từ mạng chỉ dùng khi đủ và đúng kiểu, để giao diện không vỡ. */
export function isMatch(m) {
  return Boolean(
    m &&
    Number.isInteger(m.target) &&
    m.target > 0 &&
    Number.isFinite(m.clock) &&
    isSeat(m.starter) &&
    isSeat(m.turn) &&
    isPair(m.score) &&
    isPair(m.innings) &&
    isPair(m.best) &&
    Number.isInteger(m.run) &&
    Number.isInteger(m.n) &&
    m.players?.length === 2 &&
    m.players.every((p) => typeof p?.name === "string") &&
    String(m.players.map((p) => p.ball).sort()) === "white,yellow" &&
    isTrio(m.balls, ["white", "yellow", "red"]) &&
    (m.over === null ||
      ((m.over.winner === null || isSeat(m.over.winner)) &&
        typeof m.over.reason === "string")) &&
    (m.last === null ||
      (isSeat(m.last.by) &&
        (m.last.kind !== "danh" ||
          (isConfig(m.last.config) &&
            isTrio(m.last.from, ["cue", "one", "two"]))))),
  );
}
