/**
 * Đua bộ số: hai người nhận cùng một thế, mỗi người tự tính điểm đánh. Thuần,
 * không DOM; hai máy áp cùng một thay đổi thì ra cùng kết quả.
 */
import {
  flag,
  list,
  maybe,
  num,
  oneOf,
  shape,
  text,
  whole,
} from "./online/shape.mjs";
import { isDrill } from "./lesson-model.mjs";

export const ROUNDS = [5, 10];
export const SECONDS = [30, 45, 60];
/** Đúng số được 2 điểm; cả hai cùng đúng thì người nhanh hơn được thêm 1. */
export const POINTS = { right: 2, faster: 1 };

/** @param {{rounds:number, seconds:number, system:string|null}} options */
export const newRace = (options) => ({
  options,
  /** cho: đợi bắt đầu · choi: đang tính · xem: so kết quả · xong */
  phase: "cho",
  round: 0,
  drill: null,
  answers: [null, null],
  gained: [0, 0],
  score: [0, 0],
  log: [],
});
export function startRound(race, drill) {
  if (race.phase !== "cho" && race.phase !== "xem") return null;
  return {
    ...race,
    phase: "choi",
    round: race.round + 1,
    drill,
    answers: [null, null],
    gained: [0, 0],
  };
}
export function gainsOf(answers) {
  const right = answers.map((a) => Boolean(a?.correct));
  const gained = right.map((ok) => (ok ? POINTS.right : 0));
  if (right[0] && right[1] && answers[0].ms !== answers[1].ms)
    gained[answers[0].ms < answers[1].ms ? 0 : 1] += POINTS.faster;
  return gained;
}
function reveal(race) {
  const gained = gainsOf(race.answers);
  return {
    ...race,
    phase: "xem",
    gained,
    score: race.score.map((score, i) => score + gained[i]),
    log: [
      ...race.log,
      {
        systemId: race.drill.systemId,
        aim: race.drill.numbers.aim,
        answers: race.answers,
        gained,
      },
    ],
  };
}
/** Ghi lời giải của một người; đủ hai lời giải thì sang phần so kết quả. */
export function answerRound(race, seat, round, answer) {
  if (race.phase !== "choi" || race.round !== round || race.answers[seat])
    return null;
  const answers = race.answers.map((old, i) => (i === seat ? answer : old));
  const next = { ...race, answers };
  return answers.every(Boolean) ? reveal(next) : next;
}
/** Quá giờ mà có người chưa gửi (rớt mạng): coi như bỏ vòng này. */
export function closeRound(race, round) {
  if (race.phase !== "choi" || race.round !== round) return null;
  return reveal({
    ...race,
    answers: race.answers.map(
      (a) =>
        a || {
          aim: null,
          ms: race.options.seconds * 1000,
          off: null,
          correct: false,
          scored: false,
        },
    ),
  });
}
export const isLastRound = (race) => race.round >= race.options.rounds;
export function finishRace(race) {
  return race.phase === "xem" && isLastRound(race)
    ? { ...race, phase: "xong" }
    : null;
}
/** Chỗ thắng, hoặc null khi hòa. */
export const raceWinner = ({ score: [a, b] }) =>
  a === b ? null : a > b ? 0 : 1;

const answer = maybe(
  shape({
    aim: maybe(num),
    ms: num,
    off: maybe(num),
    correct: flag,
    scored: flag,
  }),
);
const pair = (check) => (v) => list(check, 2)(v) && v.length === 2;
export const isRace = shape({
  options: shape({
    rounds: oneOf(ROUNDS),
    seconds: oneOf(SECONDS),
    system: maybe(text(60)),
  }),
  phase: oneOf(["cho", "choi", "xem", "xong"]),
  round: whole,
  // Đua luôn có bộ số và đủ ba số để chấm.
  drill: maybe((v) => isDrill(v) && Boolean(v.systemId && v.numbers)),
  answers: pair(answer),
  gained: pair(whole),
  score: pair(whole),
  log: list(
    shape({
      systemId: text(60),
      aim: num,
      answers: pair(answer),
      gained: pair(whole),
    }),
    20,
  ),
});
