import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  aimBoardHtml,
  aimModel,
  closeUp,
  contactText,
  spinText,
} from "../ui/aim-board.mjs";
import { aimAtBall, firstAimOf } from "../ui/aim-model.mjs";
import { drillsOf } from "../ui/drill-model.mjs";
import { freePanelHtml, freeResultText } from "../ui/free-board.mjs";
import { addResult, newLesson } from "../ui/lesson-model.mjs";
import { ballsFor, forfeit, newMatch, passTurn } from "../ui/match-model.mjs";
import { lastText, overHtml, overText, scoreHtml } from "../ui/match-view.mjs";
import { REASONS } from "../ui/online/room-client.mjs";
import { roomBarHtml } from "../ui/online/room-ui.mjs";
import {
  cleanServer,
  findInvite,
  newCode,
  readInvite,
  roomHash,
} from "../ui/online/session.mjs";
import { VOICE_ERRORS } from "../ui/online/voice.mjs";
import * as duel from "../ui/pages/duel.mjs";
import * as lesson from "../ui/pages/lesson.mjs";
import { tableState } from "../ui/pages/table3d.mjs";
import {
  emptyProfile,
  exportProfile,
  importProfile,
  validateProfile,
} from "../ui/profile-model.mjs";
import {
  closeRound,
  finishRace,
  newRace,
  startRound,
} from "../ui/race-model.mjs";
import {
  innerContext,
  raceOverHtml,
  raceScoreHtml,
  raceSystems,
  revealHtml,
} from "../ui/race-view.mjs";
import { barHtml } from "../ui/shell.mjs";
import { TRAILS, pickTrail, trailHtml } from "../ui/stage.mjs";
import { tableSvg } from "../ui/table-view.mjs";
import { CODE_LENGTH, isCode } from "../relay/room.mjs";

const read = async (name) =>
  JSON.parse(await readFile(new URL(`../data/${name}`, import.meta.url)));
const boso = await read("boso.json");
const EVIL = '<img src=x onerror="alert(1)">';
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const context = ({ server = null, ready = true, state = {} } = {}) => ({
  escape,
  systems: () => boso.systems,
  roomServer: (invited = null) =>
    invited ? { server: invited, own: invited } : server,
  roomsReady: () => ready,
  state: {
    ...emptyProfile(),
    content: { ...boso, videos: [], technique: [], quiz: [] },
    formulaValues: {},
    ...state,
  },
});
const SERVER = { server: "wss://phong.example", own: null };
/** Trang nào cũng phải đủ chữ, không lộ giá trị hỏng, không lọt HTML lạ. */
const clean = (html, what) => {
  assert.doesNotMatch(html, /undefined|NaN|\[object|null/, what);
  assert.ok(!html.includes(EVIL), what);
  return html;
};
const people = [
  { name: `Thầy ${EVIL}`, online: true },
  { name: "An", online: false },
];
const room = (client = {}, voice = {}) => ({
  code: "AB2CD3",
  client: {
    status: "open",
    seat: 0,
    people,
    peer: people[1],
    reason: null,
    ...client,
  },
  voice: { state: "off", peer: "off", link: "off", error: null, ...voice },
});

// ---- Địa chỉ phòng ----
test("mã phòng mới luôn hợp lệ và trải đều", () => {
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const code = newCode();
    assert.ok(isCode(code), code);
    seen.add(code);
  }
  assert.ok(seen.size > 295);
  // Toàn byte bị loại vẫn ra đủ chữ.
  assert.equal(newCode(new Uint8Array(12).fill(255)).length, CODE_LENGTH);
});
test("địa chỉ máy chủ: chỉ nhận kết nối mã hóa, trừ máy của mình", () => {
  for (const [given, want] of [
    ["3c-phong.an.workers.dev", "wss://3c-phong.an.workers.dev"],
    [
      " https://3c-phong.an.workers.dev/health ",
      "wss://3c-phong.an.workers.dev",
    ],
    ["wss://phong.example:8443", "wss://phong.example:8443"],
    ["http://localhost:8787", "ws://localhost:8787"],
    ["localhost:8787", "ws://localhost:8787"],
    ["http://phong.example", null],
    ["ws://phong.example", null],
    ["javascript:alert(1)", null],
    ["", null],
    [null, null],
  ])
    assert.equal(cleanServer(given), want, String(given));
});
test("lời mời: gõ mã, dán đường dẫn, có hoặc không kèm máy chủ riêng", () => {
  assert.deepEqual(readInvite("ab2cd3"), { code: "AB2CD3", server: null });
  assert.deepEqual(readInvite("AB2CD3@phong.example"), {
    code: "AB2CD3",
    server: "wss://phong.example",
  });
  assert.equal(readInvite("may"), null);
  assert.equal(readInvite(undefined), null);
  assert.deepEqual(findInvite(" ab2 cd3 "), {
    code: "AB2CD3",
    server: null,
    page: null,
  });
  assert.deepEqual(
    findInvite("Vào đây nhé https://a.example/3C/#lop/AB2CD3@b.example cảm ơn"),
    { code: "AB2CD3", server: "wss://b.example", page: "lop" },
  );
  // Đường dẫn mời đọc lại ra đúng phòng và đúng máy chủ.
  for (const server of [null, "wss://b.example:8443", "ws://localhost:8787"]) {
    const hash = roomHash("dua", "AB2CD3", server);
    assert.equal(hash.split("/").length, 2, hash);
    const back = { code: "AB2CD3", server, page: "dau" };
    assert.deepEqual(findInvite(`https://a.example/3C/${hash}`), back);
  }
  for (const junk of ["", "xin chào", "#lop/", "AB2CDO", EVIL])
    assert.equal(findInvite(junk), null, junk);
});

// ---- Trang chờ ----
test("trang chờ: chưa có máy chủ thì chỉ cách mở, có rồi thì mở phòng được", () => {
  for (const page of [lesson, duel]) {
    const online = { duel: { ...duel.duelState(), rival: "ban" } };
    const none = clean(page.render(context({ state: online })));
    assert.match(none, /Chưa có máy chủ phòng/);
    assert.match(none, /id="roomServer"/);
    assert.match(none, /relay\/README\.md/);
    const loading = clean(
      page.render(context({ ready: false, state: online })),
    );
    assert.match(loading, /Đang tải…/);
    assert.doesNotMatch(loading, /Chưa có máy chủ/);
    const ready = clean(
      page.render(context({ server: SERVER, state: online })),
    );
    assert.match(ready, /id="roomName"/);
    assert.match(ready, /id="roomCode"/);
    assert.doesNotMatch(ready, /Chưa có máy chủ/);
  }
});
test("đấu với máy không cần máy chủ, trận dở thì có nút đánh tiếp", () => {
  const html = clean(duel.render(context()));
  assert.match(html, /data-start/);
  assert.match(html, /data-value="kho"/);
  assert.doesNotMatch(html, /Đánh tiếp/);
  const match = newMatch({ names: ["An", "Máy"], target: 10 });
  const state = { duel: { ...duel.duelState(), match } };
  assert.match(duel.render(context({ state })), /href="#dau\/may">Đánh tiếp/);
  state.duel.match = forfeit(match, 0);
  assert.doesNotMatch(duel.render(context({ state })), /Đánh tiếp/);
});
test("vào phòng bằng đường dẫn: hỏi tên, báo máy chủ lạ, mã sai thì hỏi lại", () => {
  const ctx = context({ server: SERVER, state: { roomName: EVIL } });
  const enter = clean(lesson.render(ctx, "AB2CD3"));
  assert.match(enter, /id="roomEnter"/);
  assert.match(enter, /lớp học/);
  assert.doesNotMatch(enter, /dùng máy chủ/);
  assert.match(
    clean(duel.render(ctx, "AB2CD3@la.example")),
    /dùng máy chủ la\.example/,
  );
  for (const page of [lesson, duel])
    assert.match(clean(page.render(ctx, "sai")), /Mã phòng không đúng/);
});
test("lịch sử trận: thắng, thua, hòa; tên đối thủ không chèn được HTML", () => {
  const base = { id: "a", ts: "2027-01-02T10:00:00.000Z", rival: EVIL };
  const matches = [
    { ...base, kind: "tran", score: [10, 7], won: true, average: 0.5 },
    { ...base, kind: "tran", score: [3, 10], won: false, average: 0 },
    { ...base, kind: "dua", score: [6, 6], won: null, right: 3, rounds: 5 },
  ];
  const html = clean(duel.historyHtml(context({ state: { matches } })));
  assert.match(html, /Thắng 10–7/);
  assert.match(html, /Thua 3–10/);
  assert.match(html, /Hòa 6–6/);
  assert.match(html, /đúng 3\/5 vòng/);
  assert.equal(duel.historyHtml(context()), "");
});

// ---- Thanh phòng ----
test("thanh phòng: mỗi tình huống một lời rõ ràng", () => {
  const roles = ["thầy", "trò"];
  const bar = (client, voice) =>
    clean(roomBarHtml(context(), room(client, voice), { roles }));
  const waiting = bar({ people: [people[0]], peer: undefined });
  assert.match(waiting, /AB2CD3/);
  assert.match(waiting, /Gửi đường dẫn mời/);
  assert.doesNotMatch(waiting, /data-room="kick"/);
  const both = bar();
  assert.match(both, /data-room="kick"/);
  assert.match(both, /mất mạng/);
  assert.doesNotMatch(bar({ seat: 1, peer: people[0] }), /data-room="kick"/);
  assert.match(bar({ status: "retry" }), /đang nối lại/);
  assert.match(bar({ seat: null }), /Đang vào phòng/);
  assert.match(bar({}, { state: "on" }), /aria-pressed="true"/);
  assert.match(bar({}, { link: "failed" }), /chặn đường tiếng/);
  assert.match(bar({}, { blocked: true }), /Bấm để nghe/);
  for (const error of Object.keys(VOICE_ERRORS))
    assert.ok(bar({}, { error }).includes(VOICE_ERRORS[error]));
  for (const reason of [...Object.keys(REASONS), "la"])
    assert.match(bar({ status: "closed", reason }), /data-room="again"/);
});
test("đang ở phòng mà sang trang khác thì có đường quay lại", () => {
  const html = barHtml("home", {
    escape,
    room: { href: "#lop/AB2CD3", code: "AB2CD3" },
  });
  assert.match(html, /href="#lop\/AB2CD3">Phòng AB2CD3/);
  assert.doesNotMatch(barHtml("home", { escape }), /room-pill/);
});

// ---- Trong trận ----
test("bảng điểm trận và lời kể đúng phía người xem", () => {
  const match = newMatch({ names: [EVIL, "Bình"], target: 15, clock: 40 });
  const mine = clean(scoreHtml(context(), match, 0, { clock: 8 }));
  assert.match(mine, /Tới lượt bạn/);
  assert.match(mine, /is-gap">8 giây/);
  assert.match(clean(scoreHtml(context(), match, 1)), /Lượt của/);
  const passed = passTurn(match);
  assert.match(lastText(passed, 0), /^Bạn hết giờ/);
  assert.match(lastText(passed, 1), /hết giờ, mất lượt/);
  assert.equal(lastText(match, 0), "");
  const by = (reason) => ({
    ...match,
    last: {
      kind: "danh",
      by: 0,
      scored: false,
      reason,
      cushions: 2,
      moved: [],
    },
  });
  for (const reason of ["mo-man", "thieu-bi", "thieu-bang"])
    assert.match(lastText(by(reason), 0), /^Bạn /);
  const lost = forfeit(match, 1);
  assert.equal(overText(lost, 0).title, "Bạn thắng");
  assert.equal(overText(lost, 1).title, `${EVIL} thắng`);
  assert.match(
    clean(overHtml(context(), lost, 1)),
    /thắng<\/h2><p>Bạn xin thua/,
  );
  clean(overHtml(context(), forfeit(match, 0, "mat-mang"), 1));
  assert.equal(overText({ ...match, over: { winner: null } }, 0).title, "Hòa");
  assert.match(
    overText({ ...match, over: { winner: 0, reason: "diem" } }, 0).detail,
    /Loạt dài nhất/,
  );
});
test("bảng ngắm nói đúng tên bi theo người cầm bi trắng hay vàng", () => {
  const balls = ballsFor(newMatch({ names: ["a", "b"], target: 5 }));
  const aim = firstAimOf(balls);
  assert.match(contactText(balls, aim, false), /Chạm bi vàng/);
  assert.match(contactText(balls, aim, true), /Chạm bi trắng/);
  assert.equal(spinText({ english: 0, vertical: 0 }), "Giữa bi");
  assert.equal(spinText({ english: -2, vertical: 3 }), "trái 2, đầu bi 3");
  clean(aimBoardHtml({ balls, aim }));
  assert.match(aimBoardHtml({ balls, aim, off: true }), /disabled/);
  const model = aimModel({ balls, aim, swap: true, steer: true });
  assert.equal(model.swap, true);
  const svg = clean(
    tableSvg({
      id: "t",
      balls,
      swap: true,
      strokes: [
        {
          id: "a",
          line: true,
          color: "#fff",
          points: [
            { x: 10, y: 10 },
            { x: 50, y: 40 },
          ],
        },
      ],
      pointer: { x: 50, y: 50, color: "#fff" },
      title: "Bàn",
    }),
  );
  assert.match(svg, /tv-net/);
  assert.match(svg, /tv-tro/);
});
test("hình phóng to chỗ chạm: hai bi lệch đúng độ dày, chạm băng thì thấy nút", () => {
  const balls = {
    cue: { x: 30, y: 60 },
    one: { x: 60, y: 30 },
    two: { x: 80, y: 80 },
  };
  const draw = (angle, swap = false) =>
    clean(closeUp(balls, { ...firstAimOf(balls), angle }, swap));
  const gapOf = (html) => {
    const [target, cue] = [
      ...html.matchAll(/ cx="([\d.]+)" cy="42" r="([\d.]+)"/g),
    ];
    return (Number(cue[1]) - Number(target[1])) / (2 * Number(cue[2]));
  };
  assert.ok(Math.abs(gapOf(draw(aimAtBall(balls, "one", 0.5))) - 0.5) < 0.01);
  assert.ok(
    Math.abs(gapOf(draw(aimAtBall(balls, "one", -0.25))) + 0.25) < 0.01,
  );
  assert.match(draw(aimAtBall(balls, "one", 0)), /nh-bi is-yellow/);
  assert.match(draw(aimAtBall(balls, "one", 0), true), /nh-bi is-white/);
  assert.match(draw(aimAtBall(balls, "two", 0), true), /nh-bi is-red/);
  for (const angle of [-90, 0, 90, 180]) assert.match(draw(angle), /nh-bang/);
  // Người xem thấy điểm chạm nhưng không kéo được.
  const aim = firstAimOf(balls);
  assert.equal(aimModel({ balls, aim }).sight.grip, false);
  assert.equal(aimModel({ balls, aim, steer: true }).sight.grip, true);
  assert.equal(aimModel({ balls }).sight, undefined);
});
test("đường bi: ba kiểu, nhớ riêng cho bàn đấu và bàn bày tự do", () => {
  assert.deepEqual(Object.keys(TRAILS), ["tat", "theo", "ca"]);
  const { trails } = emptyProfile();
  for (const mode of Object.values(trails)) assert.ok(mode in TRAILS);
  assert.match(
    clean(trailHtml("theo")),
    /data-trail="theo" aria-pressed="true"/,
  );
  let saved = 0;
  const ctx = { state: { trails: { ...trails } }, save: () => saved++ };
  const shown = [];
  const root = { querySelectorAll: () => [] };
  pickTrail(ctx, root, { trail: (mode) => shown.push(mode) }, "match", "tat");
  assert.deepEqual(ctx.state.trails, { ...trails, match: "tat" });
  assert.deepEqual([saved, shown], [1, ["tat"]]);
  assert.ok(
    validateProfile({ ...emptyProfile(), trails: { match: "la" } }).length,
  );
});
test("bày tự do: có nút đánh, xem lại và kết quả bằng lời", () => {
  const { free } = newLesson();
  assert.match(clean(freePanelHtml(free)), /data-free="shoot"/);
  assert.doesNotMatch(freePanelHtml(free), /data-free="back"/);
  const played = {
    ...free,
    from: free.balls,
    result: { scored: false, cushions: 2, balls: 2 },
  };
  assert.match(clean(freePanelHtml(played)), /mới 2 băng/);
  assert.match(freePanelHtml(played), /data-free="back"/);
  assert.match(freePanelHtml(free, { running: true }), /data-skip/);
  assert.match(freeResultText({ scored: true, cushions: 4 }), /4 băng/);
});

// ---- Trong lớp ----
test("thanh lớp: chỉ hiện việc mỗi người làm được", () => {
  const ctx = context();
  const bar = (patch, seat, who = people) =>
    clean(
      lesson.lessonBarHtml(
        ctx,
        { ...newLesson(), ...patch },
        seat,
        who,
        boso.systems,
      ),
    );
  assert.match(bar({}, 0), /data-lop="give"/);
  assert.match(bar({}, 0), /data-board="tudo"/);
  assert.doesNotMatch(bar({}, 0, [people[0]]), /data-lop="give"/);
  assert.match(bar({}, 1), /data-lop="ask"/);
  assert.doesNotMatch(bar({}, 1), /data-board/);
  assert.match(bar({ asked: true }, 0), /xin đánh/);
  assert.match(bar({ asked: true }, 1), /Đã xin, đợi thầy/);
  assert.match(bar({ control: 1 }, 0), /data-lop="take"/);
  assert.match(bar({ control: 1 }, 1), /data-lop="return"/);
  const logged = addResult(newLesson(), {
    systemId: null,
    aim: null,
    answer: null,
    correct: false,
    scored: true,
  });
  assert.match(bar({ log: logged.log }, 0), /Trò đúng 0\/1/);
  assert.match(bar({ log: logged.log }, 0), /Thế tự do/);
  assert.match(lesson.penHtml("ke"), /data-pen="ke" aria-pressed="true"/);
  assert.match(lesson.penHtml(""), /data-pen="" aria-pressed="true"/);
});

// ---- Trong cuộc đua ----
test("đua: điểm từng vòng, đáp án và kết quả cuối", () => {
  const ctx = context();
  const drill = drillsOf(boso, "bo-50")[0];
  const system = boso.systems.find((s) => s.id === "bo-50");
  let race = startRound(
    newRace({ rounds: 5, seconds: 30, system: null }),
    drill,
  );
  assert.match(clean(raceScoreHtml(ctx, race, people, 0, 9)), /9 giây/);
  race = {
    ...race,
    answers: [{ aim: 20, ms: 2100, off: 3, correct: false }, null],
  };
  assert.match(raceScoreHtml(ctx, race, people, 1), /đã đánh/);
  race = closeRound(race, 1);
  const reveal = clean(revealHtml(ctx, race, people, 1, system));
  assert.match(reveal, /Chưa đúng số/);
  assert.match(reveal, /không đánh/);
  const over = finishRace({ ...race, round: 5, score: [4, 2] });
  assert.match(clean(raceOverHtml(ctx, over, people, 0)), /Bạn thắng/);
  assert.match(clean(raceOverHtml(ctx, over, [], 1)), /Người kia thắng/);
});
test("đua: trộn bộ số thì không ra lại bộ vừa đánh, chỉ lấy bộ mô phỏng được", () => {
  const ctx = context();
  const all = raceSystems(ctx, null);
  assert.ok(all.length > 5);
  assert.ok(all.every((s) => s.simulated !== false));
  assert.ok(raceSystems(ctx, null, "bo-50").every((s) => s.id !== "bo-50"));
  assert.deepEqual(
    raceSystems(ctx, "bo-50", "bo-50").map((s) => s.id),
    ["bo-50"],
  );
  // Bộ tự thêm không có ở máy kia nên không đem ra chơi chung.
  const own = { ...boso.systems[0], id: "bo-cua-toi" };
  ctx.state.content.official = boso.systems;
  ctx.state.content.systems = [...boso.systems, own];
  assert.ok(raceSystems(ctx, null).every((s) => s.id !== own.id));
  const shared = innerContext(ctx, tableState()).state.content.systems;
  assert.equal(shared, boso.systems);
  // Bàn của cuộc đua và lớp học không đụng bàn đang tập một mình.
  const inner = innerContext(ctx, tableState());
  inner.state.ban.aim = 7;
  assert.equal(ctx.state.ban, undefined);
});

// ---- Hồ sơ ----
test("hồ sơ giữ tên và lịch sử trận qua xuất nhập, dữ liệu hỏng bị từ chối", () => {
  const match = {
    id: "x",
    kind: "tran",
    rival: "Bình",
    ts: "2027-01-02T10:00:00.000Z",
    score: [5, 3],
    won: true,
    average: 0.4,
  };
  const state = { ...emptyProfile(), roomName: "An", matches: [match] };
  const back = importProfile(exportProfile(state));
  assert.equal(back.ok, true);
  assert.equal(back.profile.roomName, "An");
  assert.deepEqual(back.profile.matches, [match]);
  // Hồ sơ cũ chưa có các trường này vẫn nhập được.
  const { roomName: _a, matches: _b, trails: _c, ...old } = emptyProfile();
  assert.deepEqual(validateProfile(old), []);
  for (const spoil of [
    { score: [1] },
    { kind: "la" },
    { won: "true" },
    { average: EVIL },
    { right: EVIL },
  ])
    assert.ok(
      validateProfile({ ...state, matches: [{ ...match, ...spoil }] }).length,
      JSON.stringify(spoil),
    );
  assert.ok(validateProfile({ ...state, roomName: 5 }).length);
});
test("địa chỉ máy chủ trong data/online.json trống hoặc đúng dạng", async () => {
  const { server } = await read("online.json");
  assert.ok(server === "" || cleanServer(server), server);
});
