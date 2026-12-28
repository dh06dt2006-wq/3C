import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { checkVideos } from "../scripts/check-videos.mjs";
import {
  MIN_RESULTS,
  addDays,
  checklistGap,
  createAttempt,
  dailyPlan,
  dueReviews,
  knownReviews,
  ladderStats,
  localDay,
  scheduleReview,
  skillSummary,
  validateAttempt,
} from "../ui/skill-model.mjs";
import {
  PROFILE_VERSION,
  emptyProfile,
  exportProfile,
  importProfile,
  migrateProfile,
  tableOffset,
  validateProfile,
} from "../ui/profile-model.mjs";
import {
  approveContent,
  clock,
  coachAgreement,
  contentFingerprint,
  contentStatus,
  embedUrl,
  gradeQuiz,
  quizAnswer,
  searchLessons,
  validateQuizDoc,
  validateTechniqueDoc,
  validateVideo,
  validateVideoDoc,
  youtubeIdFrom,
} from "../ui/content-model.mjs";

const read = async (name) =>
  JSON.parse(
    await readFile(new URL(`../data/${name}`, import.meta.url), "utf8"),
  );
const boso = await read("boso.json");
const videos = await read("videos.json");
const technique = await read("technique.json");
const quiz = await read("quiz.json");
const attempt = (skill, score, extra = {}) =>
  createAttempt({ kind: "test", skill, score, ...extra });

test("days follow the clock on the device, not UTC", () => {
  // 0 giờ 30 sáng giờ Việt Nam vẫn là ngày hôm đó, dù UTC còn là hôm trước.
  assert.equal(localDay(new Date(2026, 11, 26, 0, 30)), "2026-12-26");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("attempts are normalized and validated", () => {
  const good = attempt("read", 140, {
    source: "table",
    now: new Date(2026, 0, 2, 9),
  });
  assert.equal(good.score, 100);
  assert.equal(good.day, "2026-01-02");
  assert.deepEqual(validateAttempt(good), []);
  assert.equal(attempt("bay", 50).skill, "unknown");
  assert.equal(attempt("read", 50, { source: "x" }).source, "sim");
  assert.notEqual(attempt("read", 1).id, attempt("read", 1).id);
  // Kết quả lưu từ bản app cũ chỉ có điểm.
  assert.deepEqual(validateAttempt({ score: 60 }), []);
  assert.equal(validateAttempt({ score: 101 }).length, 1);
  assert.equal(validateAttempt({ score: 1, day: "hôm nay" }).length, 1);
  assert.equal(validateAttempt(null).length, 1);
});

test("a skill is only scored after enough results, real table counts double", () => {
  const four = Array.from({ length: MIN_RESULTS - 1 }, () =>
    attempt("force", 80),
  );
  const force = (list) => skillSummary(list).find((s) => s.id === "force");
  assert.equal(force(four).score, null);
  assert.equal(force(four).count, 4);
  const five = [...four, attempt("force", 20, { source: "table" })];
  // (4 × 80 + 2 × 20) / 6 = 60
  assert.equal(force(five).score, 60);
  assert.equal(force(five).table, 1);
  assert.equal(force(five).sim, 4);
  assert.equal(skillSummary([]).length, 6);
  assert.ok(skillSummary(undefined).every((skill) => skill.score === null));
});

test("skill scores look at the latest 20 results only", () => {
  const list = [
    ...Array.from({ length: 30 }, () => attempt("aim", 0)),
    ...Array.from({ length: 20 }, () => attempt("aim", 90)),
  ];
  const aim = skillSummary(list).find((s) => s.id === "aim");
  assert.equal(aim.score, 90);
  assert.equal(aim.count, 50);
});

test("force ladder separates how far off from how uneven", () => {
  const steady = ladderStats(2, [2.5, 2.5, 2.5, 2.5, 2.5]);
  assert.equal(steady.offset, 0.5);
  assert.equal(steady.spread, 0);
  assert.equal(steady.bias, 0.5);
  const uneven = ladderStats(2, [1.5, 2.5]);
  assert.equal(uneven.offset, 0.5);
  assert.equal(uneven.spread, 0.5);
  assert.equal(uneven.bias, 0);
  assert.equal(ladderStats(2, [2, 2]).score, 100);
  assert.equal(ladderStats(2, [9]).score, 0);
  assert.equal(ladderStats(2, []), null);
});

test("wrong answers come back after 1, 3, 7 and 14 days, then retire", () => {
  let queue = scheduleReview([], "the-01", false, "2026-12-01");
  assert.deepEqual(queue, [{ itemId: "the-01", box: 0, dueDay: "2026-12-02" }]);
  const days = [];
  for (let day = "2026-12-02"; queue.length; day = queue[0]?.dueDay) {
    queue = scheduleReview(queue, "the-01", true, day);
    if (queue.length) days.push(queue[0].dueDay);
  }
  assert.deepEqual(days, ["2026-12-05", "2026-12-12", "2026-12-26"]);
  // Sai giữa chừng thì quay về đầu.
  const again = scheduleReview(
    [{ itemId: "a", box: 2, dueDay: "2026-12-10" }],
    "a",
    false,
    "2026-12-10",
  );
  assert.deepEqual(again, [{ itemId: "a", box: 0, dueDay: "2026-12-11" }]);
  assert.deepEqual(scheduleReview([], "moi", true, "2026-12-10"), []);
  assert.deepEqual(
    dueReviews(
      [
        { itemId: "b", box: 0, dueDay: "2026-12-09" },
        { itemId: "a", box: 0, dueDay: "2026-12-08" },
        { itemId: "c", box: 0, dueDay: "2026-12-11" },
      ],
      "2026-12-10",
    ).map((item) => item.itemId),
    ["a", "b"],
  );
  // Thế đã rút khỏi kho thì bỏ khỏi lịch ôn.
  const waiting = [
    { itemId: "the-01", box: 0, dueDay: "2026-12-09" },
    { itemId: "the-39", box: 1, dueDay: "2026-12-09" },
  ];
  assert.deepEqual(knownReviews(waiting, quiz.items), [waiting[0]]);
  assert.deepEqual(knownReviews(undefined, quiz.items), []);
});

test("daily plan gives at most three items, each with a reason from the data", () => {
  const lessons = boso.courses[0].lessons;
  const fresh = dailyPlan({
    attempts: [],
    queue: [],
    progress: {},
    lessons,
    day: "2026-12-10",
  });
  assert.deepEqual(
    fresh.map((item) => item.id),
    [lessons[0].id, "do-trinh-do"],
  );
  const busy = dailyPlan({
    attempts: [
      ...Array.from({ length: 5 }, () => attempt("force", 30)),
      ...Array.from({ length: 5 }, () => attempt("read", 60)),
    ],
    queue: [{ itemId: "the-01", box: 0, dueDay: "2026-12-09" }],
    progress: { [lessons[0].id]: "2026-12-01" },
    lessons,
    day: "2026-12-10",
  });
  assert.deepEqual(
    busy.map((item) => item.id),
    ["on-lai", "ky-nang-force", lessons[1].id],
  );
  assert.ok(busy.every((item) => item.reason && item.href.startsWith("#")));
  assert.match(busy[1].reason, /0\/5/);
  const done = dailyPlan({
    attempts: Array.from({ length: 5 }, () => attempt("read", 95)),
    queue: [],
    progress: Object.fromEntries(lessons.map((l) => [l.id, "x"])),
    lessons,
    day: "2026-12-10",
  });
  assert.equal(done.length, 1);
});

test("old profiles migrate without losing results", () => {
  const old = {
    bookmarks: ["corner-50", "boso-system-50", "parallel"],
    progress: {
      "corner-50": "2026-11-20",
      "boso-system-50": "2026-11-10",
      "plus-two": "2026-11-11",
    },
    attempts: [{ score: 70 }],
    shots: [
      { drillId: "foundation", outcome: "score" },
      { drillId: "duong-bi", skill: "aim" },
    ],
    notebook: { sets: [], entries: [{ id: "e", name: "Thế 1" }] },
  };
  const copy = structuredClone(old);
  const next = migrateProfile(old);
  assert.deepEqual(old, copy, "không được sửa hồ sơ gốc");
  assert.equal(next.profileVersion, PROFILE_VERSION);
  assert.deepEqual(next.bookmarks, ["bo-50", "parallel"]);
  assert.deepEqual(next.progress, {
    "bo-50": "2026-11-10",
    "plus-system": "2026-11-11",
  });
  assert.equal(next.shots.length, 2);
  assert.equal(next.shots[0].skill, "unknown");
  assert.equal(next.shots[1].skill, "aim");
  assert.equal(next.notebook.entries.length, 1);
  assert.deepEqual(next.reviewQueue, []);
  assert.deepEqual(migrateProfile(next), next, "nâng cấp lần hai không đổi gì");
  assert.deepEqual(migrateProfile(undefined), emptyProfile());
});

test("export then import restores the same profile", () => {
  const state = {
    ...emptyProfile(),
    attempts: [attempt("read", 80)],
    tableOffsets: [{ name: "Bàn 3", systemId: "bo-50", shots: [] }],
    trainingTarget: "Đủ 10 thế mỗi ngày",
    // Trạng thái giao diện không thuộc hồ sơ nên không được lọt vào file.
    query: "bí mật",
  };
  const file = exportProfile(state);
  assert.ok(!file.includes("bí mật"));
  const result = importProfile(file);
  assert.equal(result.ok, true);
  const { query, ...profile } = state;
  assert.equal(query, "bí mật");
  assert.deepEqual(result.profile, profile);
});

test("import refuses broken files, other apps and newer versions", () => {
  const wrap = (profile) => JSON.stringify({ app: "3c-coach", profile });
  assert.match(importProfile("{").errors[0], /JSON/);
  assert.match(importProfile('{"app":"khac"}').errors[0], /3C Coach/);
  assert.match(
    importProfile(wrap({ ...emptyProfile(), profileVersion: 99 })).errors[0],
    /mới hơn/,
  );
  assert.equal(importProfile(wrap({ bookmarks: 1 })).ok, false);
  const withScript = wrap({
    ...emptyProfile(),
    customVideos: [{ youtubeId: '"><script>', title: "x", markers: [] }],
  });
  assert.equal(importProfile(withScript).ok, false);
});

test("systems added without a server travel in the exported profile", () => {
  const own = {
    ...boso.systems[0],
    id: "bo-50-cua-toi",
    name: "Bộ 50 của tôi",
  };
  const state = { ...emptyProfile(), customSystems: [own] };
  const { ok, profile } = importProfile(exportProfile(state));
  assert.equal(ok, true);
  assert.deepEqual(profile.customSystems, [own]);
  // Hồ sơ lưu từ trước chưa có trường này vẫn dùng được.
  const { customSystems, ...old } = emptyProfile();
  assert.deepEqual(customSystems, []);
  assert.deepEqual(validateProfile(old), []);
  for (const bad of [[{ id: "x" }], [null], "x"])
    assert.match(
      validateProfile({ ...emptyProfile(), customSystems: bad }).join(),
      /Bộ số tự thêm/,
    );
});

test("profile validation names the broken part", () => {
  assert.deepEqual(validateProfile(emptyProfile()), []);
  assert.deepEqual(
    validateProfile({ bookmarks: [], progress: {}, attempts: [] }),
    [],
  );
  const check = (patch, pattern) =>
    assert.match(
      validateProfile({ ...emptyProfile(), ...patch }).join(),
      pattern,
    );
  check({ attempts: [{ score: "cao" }] }, /kết quả tập sai/);
  check({ notebook: [] }, /Sổ tay/);
  check({ gamification: { countdown: "có" } }, /luyện tập/);
  check({ tableOffsets: [{ shots: [] }] }, /Số đo bàn/);
  check({ reviewQueue: [{ itemId: "a", box: 0, dueDay: "mai" }] }, /Lịch ôn/);
  check({ quizLabels: [] }, /duyệt nội dung/);
  assert.equal(validateProfile(null).length, 1);
});

test("table offset is the median of at least five reference shots", () => {
  const shots = (...gaps) => ({
    shots: gaps.map((gap) => ({ expected: 20, actual: 20 + gap })),
  });
  assert.equal(tableOffset(shots(3, 3, 3, 3)), null);
  // Một cú hỏng tay (+30) không kéo lệch cả bàn.
  assert.equal(tableOffset(shots(2, 3, 30, 3, 4)), 3);
  assert.equal(tableOffset(shots(1, 2, 3, 4, 5, 6)), 3.5);
  assert.equal(tableOffset(undefined), null);
});

test("approval holds only while the content is unchanged", () => {
  const item = { id: "a", name: "Bài", sources: [{ title: "s", url: "u" }] };
  assert.equal(contentStatus(item), "sourced");
  const reviews = approveContent({}, item, " Anh Tư ");
  assert.equal(reviews.a.by, "Anh Tư");
  assert.equal(contentStatus(item, reviews), "reviewed");
  assert.equal(contentStatus({ ...item, name: "Bài sửa" }, reviews), "sourced");
  assert.notEqual(
    contentFingerprint(item),
    contentFingerprint({ ...item, name: "Bái" }),
  );
  assert.equal(contentStatus({ id: "b" }, reviews), "draft");
  assert.throws(() => approveContent({}, item, "  "), /tên người duyệt/);
  assert.throws(() => approveContent({}, { id: "b" }, "Tư"), /chưa có nguồn/);
});

test("no shipped content claims a coach review it did not get", () => {
  for (const item of [...boso.systems, ...boso.courses, ...technique.items])
    assert.notEqual(contentStatus(item), "reviewed", item.id);
  assert.ok(quiz.items.every((item) => item.labeledBy === null));
});

test("YouTube links resolve to one video; search pages do not", () => {
  const id = "UXb-RGK8bZU";
  for (const url of [
    id,
    `https://www.youtube.com/watch?v=${id}&t=30s`,
    `https://youtu.be/${id}?si=x`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/shorts/${id}`,
  ])
    assert.equal(youtubeIdFrom(url), id, url);
  for (const url of [
    "https://www.youtube.com/results?search_query=3+cushion",
    "https://example.com/watch?v=UXb-RGK8bZU",
    "abc",
    "",
  ])
    assert.equal(youtubeIdFrom(url), null, url);
  assert.match(embedUrl(id, 47, true), /embed\/UXb-RGK8bZU\?.*start=47/);
  assert.match(embedUrl(id), /^https:\/\/www\.youtube-nocookie\.com\//);
  assert.equal(clock(178), "2:58");
});

test("videos, techniques and quiz files pass their validators", () => {
  assert.deepEqual(validateVideoDoc(videos), []);
  assert.deepEqual(validateTechniqueDoc(technique), []);
  assert.deepEqual(validateQuizDoc(quiz), []);
  assert.equal(technique.items.filter((i) => i.kind === "stroke").length, 5);
  assert.equal(technique.items.filter((i) => i.kind === "posture").length, 6);
  // Mọi video và mốc phải trỏ tới bài và thế bi có thật.
  const known = new Set([
    ...boso.courses.flatMap((c) => c.lessons.map((l) => l.id)),
    ...technique.items.map((i) => i.id),
  ]);
  const examples = new Set(
    boso.systems.flatMap((s) => (s.examples || []).map((e) => e.id)),
  );
  for (const video of videos.videos) {
    for (const id of video.lessonIds || []) assert.ok(known.has(id), id);
    for (const marker of video.markers || [])
      if (marker.exampleId) assert.ok(examples.has(marker.exampleId));
  }
  const ids = new Set(videos.videos.map((v) => v.youtubeId));
  for (const lesson of boso.courses[0].lessons)
    if (lesson.videoId) assert.ok(ids.has(lesson.videoId), lesson.id);
});

test("video validation rejects missing dates and markers out of order", () => {
  const video = {
    youtubeId: "UXb-RGK8bZU",
    title: "x",
    checkedAt: "2026-12-26",
    markers: [
      { seconds: 30, label: "a" },
      { seconds: 10, label: "b" },
    ],
  };
  assert.ok(validateVideo(video).length);
  assert.ok(validateVideo({ ...video, markers: [], checkedAt: "" }).length);
  assert.deepEqual(validateVideo({ ...video, markers: [] }), []);
  assert.match(validateVideoDoc({ schemaVersion: 9 })[0], /schemaVersion/);
});

test("quiz grades the system and the number separately", () => {
  const { systems } = boso;
  const item = quiz.items.find((i) => i.answer.systemId === "bo-50");
  const { aim } = item.answer.numbers;
  const grade = (reply) => gradeQuiz(item, reply, systems);
  assert.deepEqual(
    [
      grade({ systemId: "bo-50", aim: aim + 3 }),
      grade({ systemId: "bo-50", aim: aim + 3.5 }),
      grade({ systemId: "bo-50" }),
      grade({ systemId: "plus-system", aim }),
      grade({ systemId: null }),
    ].map((g) => [g.systemOk, g.numberOk]),
    [
      [true, true],
      [true, false],
      [true, false],
      [false, false],
      [false, false],
    ],
  );
  const none = quiz.items.find((i) => i.answer.systemId === null);
  const free = gradeQuiz(none, { systemId: null }, systems);
  assert.deepEqual([free.systemOk, free.numberOk], [true, null]);
});

test("a coach label replaces the app answer and drives the agreement rate", () => {
  const [first, second] = quiz.items;
  const labels = {
    [first.id]: { systemId: first.answer.systemId, labeledBy: "Tư" },
    [second.id]: {
      systemId: second.answer.systemId ? null : "bo-50",
      labeledBy: "Tư",
    },
  };
  assert.equal(quizAnswer(first).byCoach, undefined);
  assert.equal(quizAnswer(second, labels).byCoach, true);
  assert.deepEqual(coachAgreement(quiz.items, labels), {
    labeled: 2,
    total: quiz.items.length,
    same: 1,
    rate: 0.5,
  });
  assert.equal(coachAgreement(quiz.items).rate, null);
});

test("checklist gap uses the latest rating of each side and skips old records", () => {
  const rate = (metrics) =>
    createAttempt({
      kind: "checklist",
      skill: "posture",
      drillId: "x",
      score: 1,
      metrics,
    });
  // Kết quả lưu từ bản trước không ghi từng mục nên chưa so được.
  const old = rate({ passed: 2, total: 3 });
  const coach = rate({ passed: 1, total: 3, items: [2], by: "coach" });
  assert.equal(checklistGap([old, coach], "x").gap, null);
  assert.equal(checklistGap([old, coach], "x").self, old);
  const self = rate({ passed: 2, total: 3, items: [1, 2], by: "self" });
  assert.equal(checklistGap([old, coach, self], "x").gap, 1);
  assert.equal(checklistGap([old, coach, self], "y").gap, null);
});

test("search finds systems, lessons and technique, with or without accents", () => {
  const content = {
    systems: boso.systems,
    courses: boso.courses,
    technique: technique.items,
  };
  const names = (query) => searchLessons(query, content).map((i) => i.name);
  assert.ok(names("bo 50").includes("Bộ 50"));
  assert.ok(names("điểm đầu").includes("Tìm điểm đầu"));
  assert.deepEqual(names("diem dau"), names("Điểm đầu"));
  assert.deepEqual(searchLessons("  ", content), []);
  assert.deepEqual(names("khong co gi het"), []);
  const [lesson] = searchLessons("tìm điểm đầu", content);
  assert.equal(lesson.href, "#course/bo-50-bai-2");
});

test("the video check reports removed videos and connection errors", async () => {
  const list = ["ok", "gone", "offline"].map((youtubeId) => ({
    youtubeId,
    title: youtubeId,
  }));
  const request = async (url) => {
    if (url.includes("offline")) throw new Error("mất mạng");
    return { ok: !url.includes("gone"), status: 404 };
  };
  const broken = await checkVideos(list, request);
  assert.deepEqual(
    broken.map((item) => item.youtubeId),
    ["gone", "offline"],
  );
  assert.match(broken[0].problem, /404/);
  assert.match(broken[1].problem, /không kết nối/);
});
