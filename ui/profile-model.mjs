/** Hồ sơ người học: nâng cấp dữ liệu cũ, xuất và nhập file. Thuần, không DOM. */
import { validateBosoSystem } from "./boso-model.mjs";
import { validateVideo } from "./content-model.mjs";
import { validateAttempt } from "./skill-model.mjs";

export const PROFILE_VERSION = 2;
/** Bộ số đã gộp hoặc thay thế, giữ lại dấu trang và tiến độ của người học. */
export const RENAMED_SYSTEMS = {
  "corner-50": "bo-50",
  "boso-system-50": "bo-50",
  "plus-two": "plus-system",
};
const rename = (id) => RENAMED_SYSTEMS[id] || id;

export function emptyProfile() {
  return {
    profileVersion: PROFILE_VERSION,
    bookmarks: [],
    progress: {},
    attempts: [],
    shots: [],
    review: { url: "", title: "", markers: [] },
    tableProfile: { table: "Tournament 3C", cue: "12mm medium" },
    trainingTarget: "Ổn định đường bi 3 băng",
    notebook: { sets: [], entries: [] },
    gamification: {
      streak: { current: 0, best: 0, lastDay: null },
      countdown: true,
      counters: { shots: 0, scores: 0, examplesPlayed: 0, lessonsDone: 0 },
    },
    tableOffsets: [],
    reviewQueue: [],
    contentReviews: {},
    customVideos: [],
    // Bộ số tự thêm khi app chạy không có server; có server thì ở systems.json.
    customSystems: [],
    quizLabels: {},
    // Tên hiện cho người cùng phòng, và các trận đã đấu (mới nhất ở cuối).
    roomName: "",
    matches: [],
    // Đường bi vẽ tới đâu ở bàn đấu và bàn bày tự do (`TRAILS` trong stage.mjs).
    trails: { match: "theo", free: "ca" },
  };
}
/** Chỉ giữ ngần này trận gần nhất. */
export const MAX_MATCHES = 100;
export const PROFILE_KEYS = Object.keys(emptyProfile());

/** Nâng hồ sơ cũ lên bản hiện tại; hồ sơ mới trả về nguyên nội dung. */
export function migrateProfile(profile) {
  const base = { ...emptyProfile(), ...structuredClone(profile || {}) };
  if ((profile?.profileVersion || 1) >= PROFILE_VERSION) return base;
  base.bookmarks = [...new Set((base.bookmarks || []).map(rename))];
  base.progress = Object.entries(base.progress || {}).reduce(
    (result, [id, value]) => {
      const key = rename(id);
      // Hai bản Bộ 50 cũ gộp làm một: giữ lần học sớm nhất.
      if (!result[key] || value < result[key]) result[key] = value;
      return result;
    },
    {},
  );
  // Trước bản 2 mọi cú đều bị gắn vào cùng một bài, nên không biết kỹ năng nào.
  base.shots = (base.shots || []).map((shot) =>
    shot.drillId === "foundation" && !shot.skill
      ? { ...shot, skill: "unknown" }
      : shot,
  );
  base.profileVersion = PROFILE_VERSION;
  return base;
}

const isList = Array.isArray;
const isObject = (value) =>
  Boolean(value) && typeof value === "object" && !isList(value);
const isPair = (value) =>
  isList(value) && value.length === 2 && value.every(Number.isFinite);
/** Một trận đã xong, nhìn từ phía người dùng: số của mình đứng trước. */
const isMatchRecord = (item) =>
  isObject(item) &&
  ["tran", "dua"].includes(item.kind) &&
  typeof item.rival === "string" &&
  typeof item.ts === "string" &&
  isPair(item.score) &&
  [item.average, item.right, item.rounds].every(
    (v) => v === undefined || Number.isFinite(v),
  ) &&
  [true, false, null].includes(item.won);
/** Kiểm hồ sơ gửi lên server hoặc nhập từ file; thiếu trường mới vẫn hợp lệ. */
export function validateProfile(profile) {
  if (!isObject(profile)) return ["Hồ sơ không hợp lệ"];
  const errors = [];
  if (!isList(profile.bookmarks)) errors.push("Dấu trang không hợp lệ");
  if (!isObject(profile.progress)) errors.push("Tiến độ không hợp lệ");
  if (!isList(profile.attempts)) errors.push("Kết quả tập không hợp lệ");
  else if (profile.attempts.some((item) => validateAttempt(item).length))
    errors.push("Có kết quả tập sai định dạng");
  if (!isList(profile.shots || [])) errors.push("Lịch sử cú đánh không hợp lệ");
  const { notebook, gamification } = profile;
  if (
    notebook !== undefined &&
    (!isObject(notebook) ||
      !isList(notebook.sets) ||
      !isList(notebook.entries || []))
  )
    errors.push("Sổ tay không hợp lệ");
  if (
    gamification !== undefined &&
    gamification !== null &&
    (!isObject(gamification) || typeof gamification.countdown !== "boolean")
  )
    errors.push("Dữ liệu luyện tập không hợp lệ");
  if (
    !isList(profile.tableOffsets || []) ||
    (profile.tableOffsets || []).some(
      (table) => !table?.name || !isList(table.shots),
    )
  )
    errors.push("Số đo bàn không hợp lệ");
  if (
    !isList(profile.reviewQueue || []) ||
    (profile.reviewQueue || []).some(
      (item) =>
        !item?.itemId ||
        !Number.isInteger(item.box) ||
        !/^\d{4}-\d\d-\d\d$/.test(item.dueDay || ""),
    )
  )
    errors.push("Lịch ôn không hợp lệ");
  if (
    !isList(profile.customVideos || []) ||
    (profile.customVideos || []).some((video) => validateVideo(video).length)
  )
    errors.push("Video không hợp lệ");
  if (
    !isList(profile.customSystems || []) ||
    (profile.customSystems || []).some(
      (system) => !isObject(system) || validateBosoSystem(system).length,
    )
  )
    errors.push("Bộ số tự thêm không hợp lệ");
  if (
    !isList(profile.matches || []) ||
    (profile.matches || []).some((item) => !isMatchRecord(item))
  )
    errors.push("Lịch sử trận đấu không hợp lệ");
  if (
    profile.trails !== undefined &&
    !["match", "free"].every((key) =>
      ["tat", "theo", "ca"].includes(profile.trails?.[key]),
    )
  )
    errors.push("Kiểu đường bi không hợp lệ");
  if (!["undefined", "string"].includes(typeof profile.roomName))
    errors.push("Tên trong phòng không hợp lệ");
  for (const key of ["contentReviews", "quizLabels"])
    if (profile[key] !== undefined && !isObject(profile[key]))
      errors.push("Dữ liệu duyệt nội dung không hợp lệ");
  return errors;
}

export function exportProfile(state, now = new Date()) {
  return JSON.stringify(
    {
      app: "3c-coach",
      exportedAt: now.toISOString(),
      profile: Object.fromEntries(
        PROFILE_KEYS.map((key) => [key, state[key] ?? emptyProfile()[key]]),
      ),
    },
    null,
    2,
  );
}
/** @returns {{ok:true,profile:Object}|{ok:false,errors:string[]}} */
export function importProfile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["File không phải JSON hợp lệ"] };
  }
  if (data?.app !== "3c-coach" || !data.profile)
    return { ok: false, errors: ["Đây không phải file xuất từ 3C Coach"] };
  if ((data.profile.profileVersion || 1) > PROFILE_VERSION)
    return {
      ok: false,
      errors: ["File đến từ bản app mới hơn. Hãy cập nhật app rồi nhập lại."],
    };
  const errors = validateProfile(data.profile);
  return errors.length
    ? { ok: false, errors }
    : { ok: true, profile: migrateProfile(data.profile) };
}

/** Độ lệch của bàn: trung vị của các cú mốc, cần ít nhất 5 cú. */
export const MIN_REFERENCE_SHOTS = 5;
export function tableOffset(table) {
  const gaps = (table?.shots || [])
    .map((shot) => shot.actual - shot.expected)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (gaps.length < MIN_REFERENCE_SHOTS) return null;
  const middle = gaps.length >> 1;
  return gaps.length % 2 ? gaps[middle] : (gaps[middle - 1] + gaps[middle]) / 2;
}
