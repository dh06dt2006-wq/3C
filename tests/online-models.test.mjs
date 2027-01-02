import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { LEVELS, aimOfConfig, chooseShot } from "../physics/bot.mjs";
import {
  AIM_LIMITS,
  GRAZE,
  aimAtBall,
  aimPointAt,
  angleTo,
  blockedByRail,
  dragContact,
  firstAimOf,
  firstContact,
  railAt,
  shotFromAim,
  tidyAim,
  tidyAngle,
} from "../ui/aim-model.mjs";
import { isPlayable, placeLevels } from "../ui/boso-model.mjs";
import { scaleRange } from "../ui/boso-solver.mjs";
import {
  drillsOf,
  placeDrill,
  randomDrill,
  turnedDrill,
} from "../ui/drill-model.mjs";
import {
  MAX_POINTS,
  MAX_STROKES,
  STUDENT,
  TEACHER,
  addResult,
  addStroke,
  askControl,
  boardOf,
  fire,
  giveControl,
  isLesson,
  lessonSummary,
  newLesson,
  putBoard,
  setBoard,
  tidyStroke,
  undoStroke,
  wipe,
} from "../ui/lesson-model.mjs";
import {
  SPOTS,
  average,
  ballsFor,
  forfeit,
  isMatch,
  newMatch,
  passTurn,
  playShot,
  respot,
  sameOutcome,
} from "../ui/match-model.mjs";
import { tableState } from "../ui/pages/table3d.mjs";
import {
  answerRound,
  closeRound,
  finishRace,
  gainsOf,
  isRace,
  newRace,
  raceWinner,
  startRound,
} from "../ui/race-model.mjs";
import { TABLE_WORLD } from "../ui/replay-model.mjs";
import { LIMITS } from "../relay/room.mjs";

const boso = JSON.parse(
  await readFile(new URL("../data/boso.json", import.meta.url), "utf8"),
);
const systems = boso.systems.filter(isPlayable);
/** Số ngẫu nhiên lặp lại được, để test lần nào cũng như nhau. */
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const over = (json) => JSON.parse(JSON.stringify(json));
const OPEN = { cue: SPOTS.right, one: SPOTS.start, two: SPOTS.top };
/** Trận đang ở giữa chừng, ba bi đặt theo ý test. */
const midway = (balls, patch = {}) => {
  const match = newMatch({ names: ["An", "Bình"], target: 5 });
  return {
    ...match,
    opening: false,
    balls: { white: balls.cue, yellow: balls.one, red: balls.two },
    ...patch,
  };
};
/** Một cú chắc chắn có điểm, lấy từ thế mẫu của app. */
const scoring = (() => {
  for (const system of systems)
    for (const { balls, shot } of drillsOf(boso, system.id)) {
      const config = shotFromAim(balls, aimOfConfig(balls, shot));
      if (playShot(midway(balls), config).result.scored)
        return { balls, config };
    }
  throw new Error("Không thế mẫu nào ghi điểm khi đổi sang hướng cơ");
})();

// ---- Ngắm ----
test("ngắm: góc gọn trong nửa vòng, điểm trên băng đúng hướng, dữ liệu lạ về khoảng hợp lệ", () => {
  for (const [angle, want] of [
    [0, 0],
    [190, -170],
    [-540, 180],
    [725.0004, 5],
  ])
    assert.equal(tidyAngle(angle), want);
  for (let angle = -180; angle < 180; angle += 7) {
    const cue = { x: 31, y: 64 };
    const p = aimPointAt(cue, angle);
    assert.ok([0, 100].includes(p.x) || [0, 100].includes(p.y), `${angle}`);
    const off = tidyAngle(angleTo(cue, p) - angle);
    assert.ok(Math.abs(off) < 0.02, `${angle} lệch ${off}`);
  }
  assert.deepEqual(
    tidyAim({ angle: "x", force: 900, english: -9, vertical: 2.4 }),
    { angle: 0, force: AIM_LIMITS.force[1], english: -5, vertical: 2 },
  );
  assert.deepEqual(tidyAim(null), {
    angle: 0,
    force: 45,
    english: 0,
    vertical: 0,
  });
});
test("ngắm: biết bi nào bị chạm trước, dày bao nhiêu và chạm bên nào", () => {
  const balls = {
    cue: { x: 20, y: 50 },
    one: { x: 60, y: 50 },
    two: { x: 80, y: 50 },
  };
  const straight = firstContact(balls, 0);
  assert.equal(straight.id, "one");
  assert.equal(straight.full, 100);
  assert.equal(straight.side, "chính diện");
  // Tâm hai bi cách đúng một đường kính lúc chạm.
  const apart = ((60 - straight.at.x) / 100) * TABLE_WORLD.length;
  assert.ok(Math.abs(apart - 2 * TABLE_WORLD.radius) < 1e-9);
  // Đường ngắm lệch xuống dưới hình: bi đích nằm bên trái.
  const low = firstContact(balls, 1.5);
  assert.equal(low.side, "bên phải");
  assert.ok(low.full > 0 && low.full < 100);
  assert.equal(firstContact(balls, -1.5).side, "bên trái");
  assert.equal(firstContact(balls, 90).kind, "rail");
  assert.equal(firstContact(balls, 180).kind, "rail");
});
test("ngắm: dời điểm chạm trên bi ra đúng độ dày, kéo quá thì dừng ở sượt mép", () => {
  const balls = {
    cue: { x: 22, y: 71 },
    one: { x: 61, y: 33 },
    two: { x: 80, y: 80 },
  };
  for (const id of ["one", "two"])
    for (const offset of [-0.75, -0.5, 0, 0.25, 0.9]) {
      const hit = firstContact(balls, aimAtBall(balls, id, offset));
      assert.equal(hit.id, id);
      assert.ok(Math.abs(hit.offset - offset) < 0.002, `${id} ${offset}`);
      assert.equal(hit.full, Math.round((1 - Math.abs(offset)) * 100));
    }
  for (const wild of [-4, 4]) {
    const hit = firstContact(balls, aimAtBall(balls, "one", wild));
    assert.equal(hit.id, "one");
    assert.ok(Math.abs(Math.abs(hit.offset) - GRAZE) < 0.002);
  }
  // Kéo bi mờ sang phải (nhìn từ sau cơ) thì chạm bên phải, kéo về lại như cũ.
  const held = firstContact(balls, aimAtBall(balls, "one", 0));
  const right = firstContact(balls, dragContact(balls, held, { x: 2, y: 4 }));
  assert.equal(right.side, "bên phải");
  const same = dragContact(balls, held, { x: 0, y: 0 });
  assert.ok(Math.abs(firstContact(balls, same).offset) < 0.002);
});
test("ngắm: dời điểm chạm dọc băng, đúng chiều nhìn từ sau cơ ở cả bốn băng", () => {
  const cue = { x: 50, y: 50 };
  const balls = { cue, one: { x: 2, y: 3 }, two: { x: 98, y: 97 } };
  for (const angle of [-90, 0, 90, 180]) {
    const hit = firstContact(balls, angle + 4);
    assert.equal(hit.kind, "rail");
    const rail = railAt(hit.at, angle + 4);
    const moved = tidyAngle(angleTo(cue, rail.slide(0.1)));
    // Góc tăng theo chiều kim đồng hồ, nên sang phải là góc lớn hơn.
    assert.ok(tidyAngle(moved - angle - 4) > 1, `${angle}`);
    const gaps = rail.diamonds.slice(1).map((d, i) => d - rail.diamonds[i]);
    assert.ok(gaps.every((g) => Math.abs(g - 0.355) < 1e-9));
    const far = rail.slide(99);
    assert.ok(far.x > 0 && far.x < 100 && far.y > 0 && far.y < 100);
  }
  const held = firstContact(balls, -80);
  const shifted = firstContact(
    balls,
    dragContact(balls, held, { x: 10, y: 0 }),
  );
  assert.ok(Math.abs(shifted.at.x - held.at.x - 10) < 0.01);
});
test("ngắm: bi sát băng thì không đánh thẳng vào băng đó được", () => {
  const edge = (TABLE_WORLD.radius / TABLE_WORLD.width) * 100;
  const cue = { x: 50, y: edge };
  assert.equal(blockedByRail(cue, -90), true);
  assert.equal(blockedByRail(cue, 90), false);
  assert.equal(blockedByRail(cue, 0), false);
  assert.equal(blockedByRail({ x: 50, y: 50 }, -90), false);
});

// ---- Luật trận ----
test("trận: bày bi mở màn theo luật, người mở màn cầm bi trắng", () => {
  const match = newMatch({ names: ["An", "Bình"], target: 10, starter: 1 });
  assert.equal(match.turn, 1);
  assert.deepEqual(
    match.players.map((p) => p.ball),
    ["yellow", "white"],
  );
  assert.deepEqual(ballsFor(match), OPEN);
  assert.deepEqual(match.innings, [0, 1]);
  // Điểm bên cách điểm giữa 18,25 cm.
  const side = ((SPOTS.right.y - SPOTS.start.y) / 100) * TABLE_WORLD.width;
  assert.ok(Math.abs(side - 0.1825) < 1e-9);
  assert.ok(isMatch(over(match)));
});
test("trận: cú mở màn không chạm bi đỏ trước thì mất lượt dù có điểm", () => {
  const match = {
    ...midway(scoring.balls),
    opening: true,
  };
  const first = playShot(match, scoring.config);
  const second = playShot({ ...match, opening: false }, scoring.config);
  assert.equal(second.result.scored, true);
  assert.equal(first.result.reason, "mo-man");
  assert.equal(first.next.turn, 1);
  assert.deepEqual(first.next.score, [0, 0]);
  const wrong = shotFromAim(OPEN, {
    ...firstAimOf(OPEN),
    angle: angleTo(OPEN.cue, OPEN.one),
  });
  const { result, next } = playShot(
    newMatch({ names: ["An", "Bình"], target: 5 }),
    wrong,
  );
  assert.equal(result.reason, "mo-man");
  assert.equal(next.turn, 1);
  assert.equal(next.opening, false);
});
test("trận: có điểm thì đánh tiếp, trượt thì đổi lượt và bi giữ nguyên chỗ dừng", () => {
  const match = midway(scoring.balls);
  const hit = playShot(match, scoring.config);
  assert.equal(hit.next.turn, 0);
  assert.deepEqual(hit.next.score, [1, 0]);
  assert.deepEqual(hit.next.innings, [1, 0]);
  assert.equal(hit.next.run, 1);
  assert.equal(hit.next.n, 1);
  const soft = shotFromAim(scoring.balls, {
    ...firstAimOf(scoring.balls),
    force: 5,
  });
  const miss = playShot(match, soft);
  assert.equal(miss.result.scored, false);
  assert.ok(["thieu-bi", "thieu-bang"].includes(miss.result.reason));
  assert.equal(miss.next.turn, 1);
  assert.deepEqual(miss.next.innings, [1, 1]);
  assert.deepEqual(miss.next.balls.white, miss.shot.final.cue);
  // Người kia nhìn bàn với bi vàng là bi chủ.
  assert.deepEqual(ballsFor(miss.next).cue, miss.next.balls.yellow);
  assert.deepEqual(ballsFor(miss.next).one, miss.next.balls.white);
});
test("trận: người mở màn về đích thì người kia có một lượt gỡ hòa", () => {
  const match = midway(scoring.balls, { score: [4, 3], innings: [6, 5] });
  const last = playShot(match, scoring.config).next;
  assert.equal(last.over, null);
  assert.equal(last.closing, true);
  assert.equal(last.turn, 1);
  assert.deepEqual(last.innings, [6, 6]);
  assert.deepEqual(ballsFor(last), OPEN);
  const lost = passTurn(last);
  assert.deepEqual(lost.over, { winner: 0, reason: "diem" });
  // Gỡ đủ điểm thì hòa.
  const even = {
    ...last,
    opening: false,
    score: [5, 4],
    balls: {
      yellow: scoring.balls.cue,
      white: scoring.balls.one,
      red: scoring.balls.two,
    },
  };
  assert.deepEqual(playShot(even, scoring.config).next.over, {
    winner: null,
    reason: "diem",
  });
  // Người đánh sau về đích trước thì hết trận ngay.
  const second = {
    ...even,
    closing: false,
    score: [2, 4],
  };
  assert.equal(playShot(second, scoring.config).next.over.winner, 1);
});
test("trận: hết giờ mất lượt, xin thua thì người kia thắng", () => {
  const match = newMatch({ names: ["An", "Bình"], target: 5, clock: 40 });
  const passed = passTurn(match);
  assert.equal(passed.turn, 1);
  assert.equal(passed.opening, false);
  assert.equal(passed.n, 1);
  assert.deepEqual(passed.balls, match.balls);
  assert.deepEqual(forfeit(match, 0).over, { winner: 1, reason: "bo-cuoc" });
  assert.equal(average({ innings: [4, 0], score: [3, 0] }, 0), 0.75);
  assert.equal(average({ innings: [4, 0], score: [3, 0] }, 1), 0);
  for (const m of [passed, forfeit(match, 1)]) assert.ok(isMatch(over(m)));
});
test("trận: bi dính được đặt lại đúng điểm, điểm bị chiếm thì dùng điểm của bi chiếm nó", () => {
  const touch = ((2 * TABLE_WORLD.radius) / TABLE_WORLD.length) * 100;
  const white = { x: 40, y: 30 };
  const far = { x: 10, y: 80 };
  const near = { x: 40 + touch, y: 30 };
  assert.deepEqual(
    respot({ white, yellow: far, red: { x: 60, y: 30 } }, "white", "yellow")
      .moved,
    [],
  );
  const red = respot({ white, yellow: far, red: near }, "white", "yellow");
  assert.deepEqual(red.balls, {
    yellow: far,
    red: SPOTS.top,
    white: SPOTS.start,
  });
  const rival = respot({ white, yellow: near, red: far }, "white", "yellow");
  assert.deepEqual(rival.balls, {
    red: far,
    yellow: SPOTS.middle,
    white: SPOTS.start,
  });
  // Bi vàng đang nằm trên điểm của bi đỏ: bi đỏ sang giữa bàn.
  const taken = respot(
    { white, yellow: SPOTS.top, red: near },
    "white",
    "yellow",
  );
  assert.deepEqual(taken.balls.red, SPOTS.middle);
  assert.deepEqual(taken.balls.white, SPOTS.start);
  // Hai bi kia dính nhau mà không dính bi người đánh thì để yên.
  const others = { white: far, yellow: white, red: near };
  assert.deepEqual(respot(others, "white", "yellow").moved, []);
});
test("trận: hai máy chạy cùng một cú ra cùng kết quả; lệch thì nhận ra", () => {
  const match = midway(scoring.balls);
  const a = playShot(match, scoring.config).next;
  const b = playShot(over(match), over(scoring.config)).next;
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(sameOutcome(a, b), true);
  assert.equal(sameOutcome(a, { ...b, score: [0, 0] }), false);
  const moved = over(b);
  moved.balls.red.x += 1;
  assert.equal(sameOutcome(a, moved), false);
});
test("trận tới từ mạng: thiếu hoặc sai kiểu thì từ chối", () => {
  const good = playShot(midway(scoring.balls), scoring.config).next;
  assert.ok(isMatch(over(good)));
  for (const spoil of [
    (m) => delete m.balls.red,
    (m) => (m.balls.red.x = "50"),
    (m) => (m.balls.red.x = 400),
    (m) => (m.turn = 2),
    (m) => (m.score = [1]),
    (m) => (m.players[1].ball = "white"),
    (m) => (m.players[0].name = { html: "<b>" }),
    (m) => (m.last.config.force = 9999),
    (m) => (m.last.config.delivery = "Lạ"),
    (m) => (m.over = { winner: 5, reason: "diem" }),
  ]) {
    const bad = over(good);
    spoil(bad);
    assert.equal(isMatch(bad), false, String(spoil));
  }
  for (const junk of [null, 1, "x", [], {}]) assert.equal(isMatch(junk), false);
});

// ---- Máy ----
test("máy: cú mở màn nhắm bi đỏ, mức khó run tay ít hơn mức dễ", () => {
  assert.deepEqual(Object.keys(LEVELS), ["de", "vua", "kho"]);
  for (const key of ["aim", "force", "spin"])
    assert.ok(
      LEVELS.de[key] > LEVELS.vua[key] && LEVELS.vua[key] > LEVELS.kho[key],
    );
  const pick = chooseShot({
    balls: OPEN,
    level: "vua",
    opening: true,
    random: seeded(5),
  });
  assert.equal(pick.planned, true);
  assert.equal(firstContact(OPEN, pick.aim.angle).id, "two");
  assert.deepEqual(pick.aim, tidyAim(pick.aim));
  // Cùng số ngẫu nhiên thì cùng một cú.
  assert.deepEqual(
    chooseShot({ balls: OPEN, level: "vua", opening: true, random: seeded(5) }),
    pick,
  );
});
test("máy: luôn đưa ra một cú đánh được, kể cả khi bí", () => {
  const edge = 2.2;
  const tight = {
    cue: { x: edge, y: 4.4 },
    one: { x: edge + 3, y: 4.4 },
    two: { x: 97, y: 95 },
  };
  for (const seed of [1, 2]) {
    const { aim } = chooseShot({
      balls: tight,
      level: "de",
      random: seeded(seed),
    });
    assert.deepEqual(aim, tidyAim(aim));
    assert.doesNotThrow(() => playShot(midway(tight), shotFromAim(tight, aim)));
  }
});

// ---- Đua bộ số ----
const DRILL = drillsOf(boso, "bo-50")[0];
const OPTIONS = { rounds: 5, seconds: 45, system: null };
const reply = (correct, ms) => ({
  aim: 30,
  ms,
  off: 1,
  correct,
  scored: false,
});
test("đua: đúng được 2 điểm, cùng đúng thì người nhanh hơn thêm 1", () => {
  assert.deepEqual(gainsOf([reply(true, 900), reply(true, 500)]), [2, 3]);
  assert.deepEqual(gainsOf([reply(true, 500), reply(true, 500)]), [2, 2]);
  assert.deepEqual(gainsOf([reply(true, 9000), reply(false, 10)]), [2, 0]);
  assert.deepEqual(gainsOf([null, null]), [0, 0]);
});
test("đua: một người không trả lời hai lần, đủ hai người thì so, hết vòng thì xong", () => {
  let race = startRound(newRace(OPTIONS), DRILL);
  assert.equal(startRound(race, DRILL), null);
  race = answerRound(race, 1, 1, reply(true, 800));
  assert.equal(race.phase, "choi");
  assert.equal(answerRound(race, 1, 1, reply(true, 1)), null);
  assert.equal(answerRound(race, 0, 2, reply(true, 1)), null);
  race = answerRound(race, 0, 1, reply(false, 700));
  assert.equal(race.phase, "xem");
  assert.deepEqual(race.score, [0, 2]);
  assert.equal(finishRace(race), null);
  for (let round = 2; round <= 5; round++) {
    race = startRound(race, DRILL);
    assert.ok(isRace(over(race)));
    race = closeRound(race, round);
    assert.ok(isRace(over(race)));
  }
  race = finishRace(race);
  assert.equal(race.phase, "xong");
  assert.equal(race.log.length, 5);
  assert.equal(raceWinner(race), 1);
  assert.equal(raceWinner({ score: [4, 4] }), null);
  assert.equal(isRace({ ...race, score: ["<b>", 0] }), false);
  assert.equal(isRace({ ...race, la: 1 }), false);
});

// ---- Lớp học ----
test("lớp: thầy lấy bàn lúc nào cũng được, trò chỉ xin và trả", () => {
  const open = newLesson();
  assert.ok(isLesson(over(open)));
  assert.equal(giveControl(open, STUDENT, STUDENT), null);
  const asked = askControl(open);
  assert.equal(asked.asked, true);
  assert.equal(askControl(asked), null);
  const given = giveControl(asked, TEACHER, STUDENT);
  assert.equal(given.control, STUDENT);
  assert.equal(given.asked, false);
  assert.equal(putBoard(given, TEACHER, {}), null);
  assert.equal(setBoard(given, TEACHER, "tudo"), null);
  assert.equal(setBoard(given, STUDENT, "tudo").board, "tudo");
  assert.equal(fire(given, TEACHER, {}), null);
  assert.deepEqual(fire(given, STUDENT, {}).run, {
    n: 1,
    by: STUDENT,
    sample: false,
  });
  assert.equal(giveControl(given, TEACHER, TEACHER).control, TEACHER);
  assert.equal(giveControl(given, STUDENT, TEACHER).control, TEACHER);
});
test("lớp: nét vẽ gọn mà giữ dáng, có giới hạn, trò không xóa được nét của thầy", () => {
  const wave = Array.from({ length: 400 }, (_, i) => ({
    x: i / 4,
    y: 50 + 20 * Math.sin(i / 12),
  }));
  const stroke = tidyStroke({ id: "a", by: 0, line: false, points: wave });
  assert.ok(stroke.points.length > 15 && stroke.points.length <= MAX_POINTS);
  for (const p of stroke.points)
    assert.ok(Math.abs(p.y - (50 + 20 * Math.sin((p.x * 4) / 12))) < 1.2);
  assert.equal(
    tidyStroke({ id: "b", by: 0, line: true, points: wave }).points.length,
    2,
  );
  let lesson = newLesson();
  for (let i = 0; i < MAX_STROKES + 5; i++)
    lesson = addStroke(lesson, {
      id: `${i}`,
      by: i % 2,
      line: false,
      points: i ? wave.slice(0, 20) : wave,
    });
  assert.equal(lesson.strokes.length, MAX_STROKES);
  assert.ok(isLesson(over(lesson)));
  assert.equal(addStroke(lesson, { id: "x", by: 0, points: [wave[0]] }), null);
  // Bảng đầy nét dài nhất và sổ đầy vẫn vừa một tin của máy chủ phòng.
  const spot = { x: -19.9, y: 129.9 };
  const full = {
    ...newLesson(),
    boso: boardOf({ ...tableState(), drill: DRILL }),
    strokes: Array.from({ length: MAX_STROKES }, (_, i) => ({
      id: `0-${i}-lx3k9f2a`,
      by: 0,
      line: false,
      points: Array(MAX_POINTS).fill(spot),
    })),
    log: Array(60).fill({
      systemId: "tuzul-ngan-dai-ngan-dai",
      aim: 100.25,
      answer: 100.25,
      correct: false,
      scored: false,
    }),
  };
  assert.ok(isLesson(over(full)));
  assert.ok(JSON.stringify(full).length < LIMITS.size * 0.9);
  assert.equal(undoStroke(lesson, TEACHER).strokes.length, MAX_STROKES - 1);
  assert.equal(undoStroke(lesson, TEACHER).strokes.at(-1).by, STUDENT);
  const left = wipe(lesson, STUDENT).strokes;
  assert.ok(left.length && left.every((s) => s.by === TEACHER));
  assert.equal(wipe(lesson, TEACHER).strokes.length, 0);
  assert.equal(wipe(newLesson(), TEACHER), null);
  // Điểm bay ra ngoài bàn được kéo về, nên máy kia luôn nhận.
  const wild = addStroke(newLesson(), {
    id: "w",
    by: 1,
    line: true,
    points: [
      { x: -500, y: 900 },
      { x: 500, y: -900 },
    ],
  });
  assert.ok(isLesson(over(wild)));
});
test("lớp: ghi kết quả từng cú của trò", () => {
  let lesson = newLesson();
  for (const correct of [true, false, true])
    lesson = addResult(lesson, {
      systemId: "bo-50",
      aim: 20,
      answer: 18,
      correct,
      scored: !correct,
    });
  assert.deepEqual(lessonSummary(lesson), { shots: 3, right: 2, scored: 1 });
  assert.ok(isLesson(over(lesson)));
});
test("lớp: mọi thế của mọi bộ số đều gửi được sang máy kia", () => {
  const random = seeded(11);
  const accepts = (ban, what) => {
    const lesson = { ...newLesson(), boso: boardOf(ban) };
    assert.ok(isLesson(over(lesson)), what);
  };
  for (const system of systems) {
    const drills = [
      ...drillsOf(boso, system.id),
      randomDrill(system, { random, tries: 40 }),
    ].filter(Boolean);
    assert.ok(drills.length, system.id);
    for (const drill of drills) {
      const ban = { ...tableState(), systemId: system.id, drill, aim: 12.5 };
      accepts(ban, `${system.id} ${drill.id || "ngẫu nhiên"}`);
      const race = startRound(newRace(OPTIONS), drill);
      assert.ok(isRace(over(race)), system.id);
    }
    const turned = turnedDrill(drillsOf(boso, system.id), { random });
    accepts({ ...tableState(), systemId: system.id, drill: turned }, system.id);
  }
});
test("lớp: thế tự đặt, đánh được hay không, đều gửi được sang máy kia", () => {
  const spots = [
    { cue: { x: 20, y: 70 }, one: { x: 60, y: 30 }, two: { x: 82, y: 70 } },
    { cue: { x: 50, y: 50 }, one: { x: 52, y: 50 }, two: { x: 82, y: 70 } },
    { cue: { x: 90, y: 12 }, one: { x: 10, y: 20 }, two: { x: 15, y: 88 } },
  ];
  let bad = 0;
  for (const system of systems.slice(0, 8)) {
    const [low, high] = scaleRange(system.scales.arrival);
    const arrival = low + (high - low) * 0.35;
    const [ep] = placeLevels(system);
    for (const balls of spots)
      for (const first of ["rail", "one"]) {
        const place = { ...tableState().place, balls, arrival, first, ep };
        const placed = placeDrill({ system, balls, arrival, first, ep });
        bad += placed.ok ? 0 : 1;
        const ban = {
          ...tableState(),
          systemId: system.id,
          mode: "tu-dat",
          place,
          placed,
        };
        const lesson = { ...newLesson(), boso: boardOf(ban) };
        assert.ok(
          isLesson(over(lesson)),
          `${system.id} ${first} ${JSON.stringify(placed)}`,
        );
      }
  }
  assert.ok(bad > 0, "cần có cả thế không đánh được");
});
test("lớp: dữ liệu lạ từ máy kia bị từ chối", () => {
  const good = newLesson();
  for (const patch of [
    { board: "lạ" },
    { control: 2 },
    { strokes: [{ id: "a", by: 0, line: false, points: [{ x: 1 }] }] },
    { free: { ...good.free, balls: { cue: { x: 1, y: 1 } } } },
    { free: { ...good.free, aim: { angle: "0" } } },
    { boso: { systemId: "<img>" } },
    { them: true },
  ])
    assert.equal(isLesson({ ...good, ...patch }), false, JSON.stringify(patch));
});
