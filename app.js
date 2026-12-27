import {
  simulatePhysicsShot,
  calculateContactPoint,
} from "./physics/engine.mjs";
import { createPerspectiveRenderer } from "./physics/view3d.mjs";
import { mountGame3D } from "./ui/game3d.mjs";
import {
  WORLD_PHYSICS,
  CURRENT_SHOT,
  nextShotBalls,
  interpolateShot,
  contactAngleFromOffset,
  caromResult,
} from "./ui/replay-model.mjs";
import {
  mergeBosoSystems,
  validateBosoDoc,
  updateStreak,
  streakSummary,
  createNotebookEntry,
  createNotebookSet,
  entryMatchesQuery,
} from "./ui/boso-model.mjs";
import {
  PROFILE_KEYS,
  emptyProfile,
  exportProfile,
  importProfile,
  migrateProfile,
} from "./ui/profile-model.mjs";
import { SKILLS, createAttempt, localDay } from "./ui/skill-model.mjs";
import {
  searchLessons,
  validateQuizDoc,
  validateTechniqueDoc,
  validateVideoDoc,
} from "./ui/content-model.mjs";
import { mountAdvisorPanel } from "./ui/advisor-panel.mjs";
import { orientationById } from "./ui/boso-solver.mjs";
import { numberMarks } from "./ui/pages/shared.mjs";
import * as calculatorPage from "./ui/pages/calculator.mjs";
import * as coursePage from "./ui/pages/course.mjs";
import * as learnPage from "./ui/pages/learn.mjs";
import * as managePage from "./ui/pages/manage.mjs";
import * as progressPage from "./ui/pages/progress.mjs";
import * as quizPage from "./ui/pages/quiz.mjs";
import * as table3dPage from "./ui/pages/table3d.mjs";
import * as techniquePage from "./ui/pages/technique.mjs";
// Các bộ viết sẵn dưới đây chưa có nguồn nên luôn mang nhãn "Chưa kiểm chứng".
// Bộ số có nguồn nằm trong data/boso.json và được thêm vào khi mở app.
export const SYSTEMS = [
  {
    id: "plus-one",
    version: "1.1.0",
    name: "Plus One",
    category: "3 băng cơ bản",
    difficulty: "Nhập môn",
    diamonds: [0, 10, 20, 30, 40, 50],
    rule: "Điểm xuất phát + 1 = điểm ngắm",
    aim: 32,
    notes: "Ưu tiên lực vừa, xoáy phải nhẹ.",
    lesson: "Tạo góc phản xạ ổn định qua băng dài.",
    theory: "Đọc điểm trên băng đầu, cộng một đơn vị để tìm điểm ngắm.",
    setup: "Bi chủ cách băng 1–2 diamond; bi mục tiêu mở, không bị che.",
    execution: "Đánh xuyên cơ 40–55%, đầu cơ đi qua tâm bi chủ 2 giây.",
    force: "45–55/100",
    english: "Ép phê phải 1–2, retro 0",
    errors: "Thiếu lực làm ngắn băng; dư ép phê làm mở góc.",
    drill: "10 thế, ghi lại diamond đầu và sai số ±0.5 diamond.",
  },
  {
    id: "parallel",
    version: "1.1.0",
    name: "Song song",
    category: "Điểm song song",
    difficulty: "Nâng cao",
    diamonds: [10, 20, 30, 40],
    rule: "Chia đôi tổng điểm để xác định điểm chạm",
    aim: 25,
    notes: "Dùng lực mềm cho đường bi dài.",
    lesson: "Kiểm soát hệ số hồi băng.",
    theory: "Tịnh tiến đường bi chủ song song với đường chuẩn để giữ góc.",
    setup: "Bi chủ và bi mục tiêu nằm cùng nửa bàn, ưu tiên hình mở.",
    execution: "Đánh 40–50%, giữ đầu cơ thấp và xuyên ổn định.",
    force: "40–50/100",
    english: "Ép phê 1–2 tùy tốc độ nỉ",
    errors: "Lắc vai làm lệch đường song song; dùng quá nhiều xoáy.",
    drill: "5 thế thuận và 5 thế nghịch, đo điểm chạm băng thứ hai.",
  },
  {
    id: "three-cushion-short",
    version: "1.0.0",
    name: "Băng ngắn–dài–dài",
    category: "Đường 3 băng",
    difficulty: "Nâng cao",
    diamonds: [0, 10, 20, 30],
    rule: "Nút băng đầu × hệ số bàn = nút băng cuối",
    aim: 28,
    notes: "Hiệu chỉnh theo tốc độ nỉ và độ nảy.",
    lesson: "Đưa bi chủ về vùng giữa bàn sau va chạm.",
    theory: "Dùng nút băng ngắn làm mốc, đọc tiếp hai băng dài.",
    setup: "Mở góc tối thiểu 20°, tránh thế bi sát góc chết.",
    execution: "Lực vừa, cue level, ưu tiên độ chính xác hơn tốc độ.",
    force: "45–60/100",
    english: "Ép phê 1–2; retro nhẹ khi cần giữ bi",
    errors: "Không trừ hao nỉ chậm; chọn sai băng đầu.",
    drill: "6 thế cùng nút đầu, thay đổi vị trí bi mục tiêu.",
  },
  {
    id: "rail-first",
    version: "1.0.0",
    name: "Chạm băng trước",
    category: "Kỹ thuật nâng cao",
    difficulty: "Thi đấu",
    diamonds: [0, 10, 20, 30, 40],
    rule: "Nút chạm băng = điểm bi mục tiêu − độ dày",
    aim: 22,
    notes: "Đường bi ưu tiên khi bi mục tiêu bị che.",
    lesson: "Chạm băng trước để mở góc vào bi mục tiêu.",
    theory: "Tách điểm chạm băng và điểm chạm bi; ưu tiên đường ít va chạm.",
    setup: "Bi chủ cách băng 1–3 diamond, bi đích nằm sau băng.",
    execution: "Ra cơ 35–50%, đầu cơ đi thẳng qua tâm bi chủ.",
    force: "35–50/100",
    english: "Ép phê ngược 1–2 để giữ đường",
    errors: "Đánh dày làm bi chủ chết; lực mạnh gây trượt dài.",
    drill: "10 thế bị che, chấm đạt khi chạm đúng vùng bi đích.",
  },
  {
    id: "follow-stun",
    version: "1.0.0",
    name: "Follow / Stun",
    category: "Kiểm soát bi chủ",
    difficulty: "Thi đấu",
    diamonds: [10, 20, 30, 40],
    rule: "Góc ra bi phụ thuộc điểm chạm và trạng thái đầu bi",
    aim: 30,
    notes: "Chọn follow để bi chủ đi tiếp, stun để giữ vùng.",
    lesson: "Điều bi cho thế kế tiếp dễ đánh.",
    theory: "Cùng một điểm ngắm nhưng thay đổi đầu bi sẽ đổi đường ra.",
    setup: "Chọn vùng đích trước khi tính đường vào bi mục tiêu.",
    execution: "Follow 45–60%; stun 35–45%; giữ nhịp cơ đều.",
    force: "40–60/100",
    english: "Follow: retro -2; Stun: retro 0",
    errors: "Không xác định vùng điều bi; đánh quá mỏng.",
    drill: "5 thế follow và 5 thế stun, so sánh vị trí dừng.",
  },
  {
    id: "safety-defense",
    version: "1.0.0",
    name: "An toàn & điều thế",
    category: "Chiến thuật thi đấu",
    difficulty: "Thi đấu",
    diamonds: [0, 10, 20, 30, 40, 50],
    rule: "Ưu tiên vùng an toàn trước khi tối đa hóa điểm",
    aim: 24,
    notes: "Nếu không có đường ghi điểm, chọn thế khó cho đối thủ.",
    lesson: "Quản trị rủi ro và giữ nhịp trận đấu.",
    theory: "Đánh giá xác suất ghi điểm, vị trí bi chủ và thế trả lại.",
    setup: "Xác định vùng an toàn ở băng đối diện.",
    execution: "Lực mềm 25–40%, giảm xoáy để bi chủ dừng sớm.",
    force: "25–40/100",
    english: "Ép phê tối thiểu, ưu tiên kiểm soát",
    errors: "Ham đường khó; không tính bi thứ ba.",
    drill: "5 thế ghi điểm và 5 thế an toàn, so sánh điểm kỳ vọng.",
  },
];
export function validateSystem(system) {
  const errors = [];
  if (!system?.id) errors.push("Thiếu id");
  if (!/^\d+\.\d+\.\d+$/.test(system?.version || ""))
    errors.push("Version phải theo semver");
  if (
    !Array.isArray(system?.diamonds) ||
    !system.diamonds.length ||
    system.diamonds.some((n) => !Number.isFinite(n) || n < 0 || n > 50)
  )
    errors.push("Diamond points không hợp lệ");
  if (!Number.isFinite(system?.aim) || system.aim < 0 || system.aim > 50)
    errors.push("Điểm ngắm không hợp lệ");
  return errors;
}
export function scoreAttempt({ accuracy, route, control }) {
  return Math.round(accuracy * 0.5 + route * 0.3 + control * 0.2);
}
export function performanceSummary(attempts) {
  if (!attempts.length)
    return {
      count: 0,
      average: 0,
      best: 0,
      consistency: 0,
      level: "Mới bắt đầu",
    };
  const scores = attempts.map((item) => item.score);
  const average = Math.round(
    scores.reduce((sum, score) => sum + score, 0) / scores.length,
  );
  const variance =
    scores.reduce((sum, score) => sum + (score - average) ** 2, 0) /
    scores.length;
  return {
    count: scores.length,
    average,
    best: Math.max(...scores),
    consistency: Math.round(100 - Math.min(100, Math.sqrt(variance) * 2)),
    level: average >= 85 ? "Thi đấu" : average >= 70 ? "Ổn định" : "Xây nền",
  };
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export function buildShotPreview({
  balls,
  english = 0,
  vertical = 0,
  force = 5,
  delivery = "Vừa",
  aim = 25,
  targetBall = "one",
  powerScale = 20,
}) {
  if (powerScale === 100) force /= 10;
  const cue = balls.cue;
  const objectBall = balls[targetBall] || balls.one;
  const contact = calculateContactPoint({
    cue,
    object: objectBall,
    cutAngle: (aim - 25) * 0.8,
    radius: 3.5,
  });
  const direction = vertical >= 0 ? 8 : 92;
  const speed = delivery === "Xuyên cơ" ? 1.35 : delivery === "Mềm" ? 0.75 : 1;
  const first = {
    x: clamp(cue.x + 17 + force * 1.8 + english * 1.4, 5, 95),
    y: direction,
  };
  const second = {
    x: clamp(67 + (aim - 25) * 0.45 + english * 2, 5, 95),
    y: direction === 8 ? 92 : 8,
  };
  const warnings = [];
  if (force < (powerScale === 100 ? 1 : 3))
    warnings.push("Lực thấp: có thể thiếu băng");
  if (force > 8) warnings.push("Lực cao: khó kiểm soát điều bi");
  if (Math.abs(english) > 4)
    warnings.push("Ép phê lớn: cần kiểm tra điểm chạm");
  return {
    points: [cue, first, second, objectBall],
    contactPoint: {
      x: Math.round(contact.x * 100) / 100,
      y: Math.round(contact.y * 100) / 100,
    },
    warnings,
    travel: Math.round(
      (force * 10 + Math.abs(english) * 3 + Math.abs(vertical) * 2) * speed,
    ),
  };
}
export function simulateShot({
  balls,
  preview,
  force = 5,
  english = 0,
  vertical = 0,
  delivery = "Vừa",
  tableProfile = "tournament",
  physics = true,
  cutAngle = 0,
  targetBall = "one",
  aimPoint = null,
  powerScale = 20,
  physicsVersion = 1,
  metersPerUnit = 1.42,
  runToRest = false,
}) {
  if (physics) {
    const result = simulatePhysicsShot({
      balls,
      force,
      english,
      vertical,
      delivery,
      tableProfile,
      cutAngle,
      targetBall,
      aimPoint,
      powerScale,
      physicsVersion,
      metersPerUnit,
      runToRest,
      ...WORLD_PHYSICS,
    });
    result.frames = result.frames.filter(
      (_, index, frames) => index % 4 === 0 || index === frames.length - 1,
    );
    return result;
  }
  const points = preview?.points?.length
    ? preview.points
    : [balls.cue, balls.one];
  const frames = [];
  const events = [];
  points.forEach((point, index) => {
    const from = points[index - 1] || point;
    const steps = index ? Math.max(2, Math.round(4 + force)) : 1;
    for (let step = index ? 1 : 0; step <= steps; step++) {
      const t = steps ? step / steps : 0;
      frames.push({
        x: Math.round((from.x + (point.x - from.x) * t) * 100) / 100,
        y: Math.round((from.y + (point.y - from.y) * t) * 100) / 100,
        ball: index === points.length - 1 ? "one" : "cue",
      });
    }
    if (index > 0 && index < points.length - 1)
      events.push({ type: "cushion", at: { ...point }, index });
    if (index === points.length - 1)
      events.push({ type: "collision", at: { ...point }, english });
  });
  return {
    frames,
    events,
    final: { cue: { ...points.at(-1) }, one: { ...points.at(-1) } },
    durationMs: Math.max(500, frames.length * 70),
  };
}
export function scoreShotOutcome({ outcome, actualOffset = 0 }) {
  const base = outcome === "score" ? 100 : outcome === "position" ? 70 : 0;
  return Math.max(0, Math.round(base - Math.abs(actualOffset) * 8));
}
export function summarizeSimulation(simulation) {
  const events = simulation?.events || [];
  const collisions = events.filter((event) => event.type === "collision");
  const cushions = events.filter((event) => event.type === "cushion");
  const pairs = collisions
    .map((event) => event.balls?.join("–"))
    .filter(Boolean);
  const thirdBallContact = collisions.some((event) => event.balls?.includes(2));
  return {
    collisions: collisions.length,
    cushionContacts: cushions.length,
    thirdBallContact,
    sequence: pairs.length ? pairs.join(" → ") : "Chưa có va chạm bi",
    durationMs: simulation?.durationMs || 0,
  };
}
export function practiceStep({
  locked = false,
  simulationStatus = "idle",
  saved = false,
} = {}) {
  if (saved) return "saved";
  if (simulationStatus === "running") return "replay";
  if (simulationStatus === "complete") return "review";
  if (locked) return "locked";
  return "setup";
}
export function railMarkerPositions(count = 5) {
  return Array.from({ length: count }, (_, index) =>
    Math.round((index * 100) / (count - 1)),
  );
}
export function calibrationSummary(shots) {
  const measured = shots.filter((shot) =>
    Number.isFinite(Number(shot.actualOffset)),
  );
  if (!measured.length)
    return {
      count: 0,
      averageOffset: 0,
      confidence: 0,
      correction: "Chưa đủ dữ liệu để hiệu chỉnh",
    };
  const averageOffset =
    Math.round(
      (measured.reduce((sum, shot) => sum + Number(shot.actualOffset), 0) /
        measured.length) *
        10,
    ) / 10;
  const confidence = Math.max(
    0,
    Math.round(100 - Math.abs(averageOffset) * 12),
  );
  const correction =
    averageOffset > 0
      ? "Giảm lực hoặc ép phê phải nhẹ hơn"
      : averageOffset < 0
        ? "Tăng lực hoặc ép phê phải thêm"
        : "Giữ nguyên thông số hiện tại";
  return { count: measured.length, averageOffset, confidence, correction };
}
export function normalizeVideoUrl(value) {
  try {
    const url = new URL(value);
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    if (url.hostname.endsWith("youtube.com"))
      id = url.searchParams.get("v") || url.pathname.split("/").pop();
    return id && /^[\w-]{6,}$/.test(id)
      ? `https://www.youtube.com/embed/${id}`
      : null;
  } catch {
    return null;
  }
}
export function parseTimestamp(value) {
  const match = String(value)
    .trim()
    .match(/^(\d{1,2}):([0-5]\d)$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const patterns = [
  {
    id: "thin-three",
    name: "Mỏng 3 băng",
    level: "Trung cấp",
    tags: ["mỏng", "3 băng", "xoáy"],
    cue: { x: 18, y: 52 },
    one: { x: 70, y: 34 },
    two: { x: 82, y: 70 },
    description: "Cắt mỏng, xoáy phải nhẹ để bi chủ vòng đủ ba băng.",
  },
  {
    id: "short-long",
    name: "Ngắn–dài",
    level: "Nhập môn",
    tags: ["băng ngắn", "điều bi"],
    cue: { x: 30, y: 40 },
    one: { x: 58, y: 55 },
    two: { x: 78, y: 32 },
    description: "Đường bi ổn định để học nhịp lực.",
  },
  {
    id: "reverse",
    name: "Hồi đầu bàn",
    level: "Nâng cao",
    tags: ["hồi", "xoáy trái"],
    cue: { x: 72, y: 66 },
    one: { x: 44, y: 38 },
    two: { x: 18, y: 58 },
    description: "Tạo hồi đầu bàn với xoáy trái.",
  },
];
const drills = [
  {
    id: "duong-bi",
    name: "Đường bi theo bộ số",
    skill: "aim",
    goal: "10 cú, đọc điểm đánh rồi mới ngắm",
  },
  {
    id: "phat-luc",
    name: "Giữ đều lực",
    skill: "force",
    goal: "10 cú cùng một thế, cùng một mức lực",
  },
  {
    id: "dieu-bi",
    name: "Điều bi vòng sau",
    skill: "position",
    goal: "8/10 lần bi chủ về nửa bàn thuận",
  },
  {
    id: "nhip-truoc-cu",
    name: "Nhịp chuẩn bị trước cú",
    skill: "posture",
    goal: "5 cú, mỗi cú đủ các bước chuẩn bị",
  },
];
const stored = (key, fallback) => {
  if (typeof localStorage === "undefined") return fallback;
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    // Dữ liệu hỏng ở một mục không được làm chết cả app.
    return fallback;
  }
};
const storageKey = (key) =>
  `3c-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
/** Đọc hồ sơ trên trình duyệt và nâng cấp dữ liệu của bản app cũ. */
function loadLocalProfile() {
  const base = emptyProfile();
  const saved = Object.fromEntries(
    PROFILE_KEYS.map((key) => [key, stored(storageKey(key), base[key])]),
  );
  if (typeof localStorage === "undefined") return base;
  const version = stored(storageKey("profileVersion"), 1);
  const next = migrateProfile({ ...saved, profileVersion: version });
  if (version !== next.profileVersion && saved.shots.length + saved.attempts.length)
    localStorage.setItem("3c-backup-v1", JSON.stringify(saved));
  return next;
}
const state = {
  query: "",
  view: "home",
  selectedSystemId: null,
  selectedPattern: patterns[0],
  balls: {
    cue: { x: 18, y: 52 },
    one: { x: 70, y: 34 },
    two: { x: 82, y: 70 },
  },
  ...loadLocalProfile(),
  // Nội dung học đọc từ data/*.json khi mở app.
  content: {
    systems: [],
    lessons: [],
    courses: [],
    layouts: [],
    videos: [],
    technique: [],
    quiz: [],
  },
  calc: calculatorPage.calcState(),
  quiz: null,
  activeDrillId: drills[0].id,
  guide: null,
  formulaValues: {},
  previousShot: null,
  practiceOrigin: null,
  shotDraft: {
    ...CURRENT_SHOT,
    targetBall: "one",
    english: 0,
    vertical: 0,
    force: 25,
    delivery: "Vừa",
    aim: 25,
  },
  lockedShot: null,
  simulation: { status: "idle", timer: null, result: null },
  session: { active: false, shot: 0, seconds: 30, timer: null },
};
const app =
  typeof document !== "undefined" ? document.querySelector("#app") : null;
/**
 * null: chưa biết; false: trang tĩnh như GitHub Pages, chỉ có localStorage.
 * Mọi đường dẫn fetch phải tương đối để app chạy được dưới thư mục con.
 */
let hasServer = null;
const save = () => {
  if (typeof localStorage === "undefined") return;
  const profile = Object.fromEntries(
    PROFILE_KEYS.map((key) => [key, state[key]]),
  );
  for (const [key, value] of Object.entries(profile))
    localStorage.setItem(storageKey(key), JSON.stringify(value));
  if (hasServer === false) return;
  fetch("api/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  }).catch(() => {});
};
const escape = (s) =>
  String(s).replace(
    /[&<>'"]/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[
        c
      ],
  );
function toast(message) {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2400);
}
function diamond(n) {
  return `<span class="diamond" style="left:${n * 1.65 + 8}%">${n}</span>`;
}
function tableMarkup({ interactive = false, preview = false } = {}) {
  let b = state.balls;
  const route = preview
    ? buildShotPreview({ balls: b, ...state.shotDraft })
    : { points: [b.cue, { x: 38, y: 20 }, { x: 68, y: 78 }, b.one] };
  const line = route.points.map((point) => `${point.x},${point.y}`).join(" ");
  const marker =
    preview && route.contactPoint
      ? `<button class="contact-marker" data-contact-marker="true" style="left:${route.contactPoint.x}%;top:${route.contactPoint.y}%" aria-label="Điểm chạm trên bi mục tiêu">＋</button>`
      : "";
  const guide = preview ? currentGuide() : null;
  const guideMarks = guide
    ? guide.marks
        .map(
          (mark) =>
            `<span class="guide-mark tv-${mark.role}" style="left:${Math.max(0, Math.min(100, mark.point.x))}%;top:${Math.max(0, Math.min(100, mark.point.y))}%">${escape(mark.text)}</span>`,
        )
        .join("")
    : "";
  const guideLine = guide
    ? `<line class="guide-ray" x1="${guide.ray.from.x}" y1="${guide.ray.from.y}" x2="${guide.ray.to.x}" y2="${guide.ray.to.y}"/>`
    : "";
  return `<div class="table-wrap"><div class="table ${interactive ? "interactive" : ""}" id="tableSurface" aria-label="Bàn billiards 3C">${[0, 10, 20, 30, 40, 50].map(diamond).join("")}<div class="rail top"></div><div class="rail bottom"></div>${Object.entries(
    b,
  )
    .map(
      ([id, p]) =>
        `<button class="ball ${id}" data-ball="${id}" style="left:${p.x}%;top:${p.y}%" aria-label="Bi ${id === "cue" ? "chủ" : id === "one" ? "1" : "2"}"></button>`,
    )
    .join(
      "",
    )}${marker}${guideMarks}<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="route">${guideLine}<polyline id="shotRoute" points="${line}"/></svg></div>${interactive ? '<p class="hint">Kéo bi để thử thế. Click bi mục tiêu trên bàn 3D để chọn chạm mỏng hoặc dày.</p>' : ""}</div>`;
}
function layout(content) {
  app.innerHTML = `<section class="search"><input id="globalSearch" value="${escape(state.query)}" placeholder="Tìm thế bi, bộ số, bài học…"/><span>⌕</span></section>${content}`;
  bindCommon();
}
function patternCard(p) {
  return `<article class="card pattern-card"><div class="mini-table"><i style="left:${p.cue.x}%;top:${p.cue.y}%"></i><i style="left:${p.one.x}%;top:${p.one.y}%"></i><i style="left:${p.two.x}%;top:${p.two.y}%"></i></div><p class="eyebrow">${p.level}</p><h3>${p.name}</h3><p>${p.description}</p><button data-pattern="${p.id}" class="text-button">Mở thế bi →</button></article>`;
}
/** Số ngày, lực và lưu trữ dùng chung cho mọi trang trong ui/pages. */
const tableProfileId = () =>
  state.tableProfile.table.toLowerCase().split(" ")[0];
/** Danh sách bộ số: nội dung có nguồn trước, rồi bộ viết sẵn và bộ tự thêm. */
function allSystems() {
  const own = state.content.systems;
  return [...own, ...SYSTEMS.filter((s) => !own.some((o) => o.id === s.id))];
}
function selectedSystem() {
  const all = allSystems();
  return all.find((s) => s.id === state.selectedSystemId) || all[0];
}
/** Lưu một kết quả tập: thêm vào lịch sử, tính streak, ghi hồ sơ. */
function recordAttempt(attempt) {
  state.attempts = [...state.attempts, attempt];
  state.gamification.streak = updateStreak(
    state.gamification.streak,
    localDay(),
  );
  save();
}
const guideKey = (balls) => JSON.stringify(balls);
/** Tia và số của bộ số chỉ còn đúng khi thế bi chưa đổi. */
function currentGuide() {
  return state.guide?.key === guideKey(state.balls) ? state.guide : null;
}
function openInPractice({ balls, shot = {}, guide = null }) {
  state.balls = structuredClone(balls);
  state.practiceOrigin = structuredClone(balls);
  state.shotDraft = {
    ...state.shotDraft,
    cutAngle: 0,
    aimPoint: null,
    ...structuredClone(shot),
  };
  state.guide = guide && { ...guide, key: guideKey(balls) };
  state.lockedShot = null;
  state.previousShot = null;
  state.simulation = { status: "idle", timer: null, result: null };
  if (location.hash === "#practice") render();
  else location.hash = "#practice";
}
const ctx = {
  state,
  escape: (value) => escape(value),
  toast: (message) => toast(message),
  save: () => save(),
  rerender: () => render(),
  go: (hash) => {
    location.hash = hash;
  },
  systems: allSystems,
  selectedSystem,
  tableProfile: tableProfileId,
  recordAttempt,
  countExample: () => recordGamification("examplesPlayed"),
  completeLesson(id) {
    state.progress[id] = new Date().toISOString();
    recordGamification("lessonsDone");
  },
  openInPractice,
  /**
   * Mở thế bi trên Bàn 3D. Thế mẫu có địa chỉ riêng theo mã; thế khác, như câu
   * luyện mắt, mở thẳng lên bàn.
   */
  openExample(system, example) {
    const listed = system ? system.examples : state.content.layouts;
    if (system && !system.scales) openInPractice(example);
    else if (listed?.some((item) => item.id === example.id))
      location.hash = `#ban/${example.id}`;
    else {
      table3dPage.openDrill(state, system, example);
      location.hash = "#ban/the";
    }
  },
  openCalculator(systemId) {
    state.calc = calculatorPage.calcState(systemId);
    location.hash = "#calc";
  },
  openSystem(systemId) {
    state.selectedSystemId = systemId;
    location.hash = "#learn";
  },
  async saveSystem(system) {
    if (hasServer === false) {
      state.customSystems = [...state.customSystems, system];
      addCustomSystems([system]);
      save();
      return system;
    }
    try {
      const response = await fetch("api/systems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(system),
      });
      const result = await response.json();
      if (!response.ok) return { errors: result.errors || ["Không lưu được"] };
      state.content.systems = [...state.content.systems, result];
      return result;
    } catch {
      return { errors: ["Không kết nối được server của app"] };
    }
  },
};
function addCustomSystems(systems) {
  for (const system of systems || []) {
    if (allSystems().some((item) => item.id === system.id)) continue;
    // Bộ thêm bằng form cũ chỉ có mô tả, không có thang số để tính.
    if (system.scales)
      state.content.systems = [...state.content.systems, system];
    else SYSTEMS.push(system);
  }
}
/** Trang trong ui/pages: dựng HTML rồi gắn sự kiện. */
let leavePage = null;
const showPage = (page) => (param) => {
  layout(page.render(ctx, param));
  // Trang giữ tài nguyên (bàn 3D) trả về hàm dọn, chạy trước khi đổi trang.
  leavePage = page.bind(ctx, param) || null;
};
function home() {
  layout(
    `${progressPage.homeHtml(ctx)}<section><div class="section-title"><h2>Thế bi mẫu</h2><a href="#library">Xem thư viện</a></div><div class="grid cards">${patterns.map((p) => patternCard(p)).join("")}</div></section>`,
  );
}
const LIBRARY_TABS = {
  patterns: "Thế bi mẫu",
  examples: "Theo bộ số",
  notebook: "Sổ tay",
};
const libraryTabs = (active) =>
  `<div class="tabs">${Object.entries(LIBRARY_TABS)
    .map(
      ([id, name]) =>
        `<button type="button" data-library-tab="${id}" class="${id === active ? "active" : ""}" aria-pressed="${id === active}">${name}${id === "notebook" ? ` (${(state.notebook.entries || []).length})` : ""}</button>`,
    )
    .join("")}</div>`;
function bindLibraryTabs() {
  document.querySelectorAll("[data-library-tab]").forEach(
    (button) =>
      (button.onclick = () => {
        state.libraryTab = button.dataset.libraryTab;
        library();
      }),
  );
}
function library() {
  const q = state.query.toLowerCase();
  const tab = state.libraryTab || "patterns";
  if (tab === "notebook") {
    const sets = state.notebook.sets || [];
    const entries = (state.notebook.entries || []).filter((entry) =>
      entryMatchesQuery(entry, q),
    );
    const grouped = new Map(sets.map((set) => [set.id, []]));
    const ungrouped = [];
    for (const entry of entries) {
      if (entry.setId && grouped.has(entry.setId)) grouped.get(entry.setId).push(entry);
      else ungrouped.push(entry);
    }
    layout(
      `<section class="page-head"><p class="eyebrow">SỔ TAY CƠ THỦ</p><h1>Những thế bi của bạn</h1><p>Lưu thế bi, ghi chú và xem lại bi chạy bất cứ lúc nào.</p></section>${libraryTabs("notebook")}<section class="card notebook-panel"><form id="notebookForm"><label>Tên thế bi<input name="name" required placeholder="Ví dụ: Thế mỏng 3 băng"/></label><label>Bộ<input name="setId" list="notebookSets" placeholder="Chọn hoặc nhập bộ mới"/><datalist id="notebookSets">${sets.map((set) => `<option value="${set.id}">${escape(set.name)}</option>`).join("")}</datalist></label><label>Tags (cách nhau bằng dấu phẩy)<input name="tags" placeholder="mỏng, 3 băng"/></label><label>Ghi chú<textarea name="note" placeholder="Kỹ thuật, lực, ép phê…"></textarea></label><button class="button">Lưu thế bi hiện tại vào sổ tay</button></form></section>${entries.length ? `<div class="notebook-sets">${[...grouped.entries()]
        .filter(([, list]) => list.length)
        .map(
          ([setId, list]) =>
            `<div class="notebook-set"><h3>${escape(sets.find((s) => s.id === setId)?.name || setId)}</h3><div class="grid cards">${list.map(notebookCard).join("")}</div></div>`,
        )
        .join("")}${ungrouped.length ? `<div class="notebook-set"><h3>Chưa phân bộ</h3><div class="grid cards">${ungrouped.map(notebookCard).join("")}</div></div>` : ""}</div>` : "<p class=\"empty-note\">Sổ tay trống. Lưu một thế bi từ form trên hoặc từ trang Luyện tập.</p>"}`,
    );
    bindNotebook();
    return;
  }
  if (tab === "examples") {
    const all = [
      ...state.content.systems.flatMap((system) =>
        (system.examples || []).map((example) => ({ example, system })),
      ),
      ...state.content.layouts.map((example) => ({ example, system: null })),
    ];
    const filtered = all.filter(
      ({ example, system }) =>
        !q ||
        `${example.name} ${system?.name || "thế tự do"}`
          .toLowerCase()
          .includes(q),
    );
    layout(
      `<section class="page-head"><h1>Thế bi theo bộ số</h1><p>${filtered.length} thế, mỗi thế được mô phỏng kiểm tra đúng thứ tự băng và đúng số.</p></section>${libraryTabs("examples")}<div class="grid cards">${filtered.map(({ example, system }) => learnPage.exampleCard(ctx, system, example)).join("") || "<p>Chưa tìm thấy thế phù hợp.</p>"}</div>`,
    );
    learnPage.bindExamples(ctx);
    bindLibraryTabs();
    return;
  }
  const list = patterns.filter(
    (p) => !q || `${p.name} ${p.tags.join(" ")}`.toLowerCase().includes(q),
  );
  const lessons = searchLessons(state.query, {
    ...state.content,
    systems: allSystems(),
  });
  layout(
    `<section class="page-head"><h1>Thư viện thế bi</h1><p>${list.length} thế bi có thể lọc theo tên hoặc kỹ thuật.</p></section>${libraryTabs("patterns")}<div class="tags"><button data-filter="">Tất cả</button>${["mỏng", "3 băng", "xoáy", "điều bi", "hồi"].map((x) => `<button data-filter="${x}">#${x}</button>`).join("")}</div>${lessons.length ? `<section class="card"><h2>Bài học khớp "${escape(state.query)}"</h2><ul class="plain-list">${lessons.map((item) => `<li>${item.type}: <a href="${item.href || "#learn"}"${item.systemId ? ` data-find-system="${item.systemId}"` : ""}>${escape(item.name)}</a></li>`).join("")}</ul></section>` : ""}<div class="grid cards">${list.map(patternCard).join("") || "<p>Chưa tìm thấy thế bi phù hợp.</p>"}</div>`,
  );
  bindLibraryTabs();
  document.querySelectorAll("[data-find-system]").forEach((link) => {
    link.onclick = () => (state.selectedSystemId = link.dataset.findSystem);
  });
}
function notebookCard(entry) {
  const setName = (state.notebook.sets || []).find((set) => set.id === entry.setId)?.name;
  return `<article class="card notebook-card" data-entry="${entry.id}"><div class="mini-table">${Object.entries(
    entry.balls || {},
  )
    .map(
      ([id, point]) =>
        `<i class="mini-${id}" style="left:${point.x}%;top:${point.y}%"></i>`,
    )
    .join("")}</div><p class="eyebrow">${escape(setName || "Chưa phân bộ")}</p><h3>${escape(entry.name)}</h3><p>${escape(entry.note || "")}</p><div class="entry-tags">${(entry.tags || []).map((tag) => `<span>#${escape(tag)}</span>`).join("")}</div><div class="example-actions"><button data-play-entry="${entry.id}" class="button ghost">▶ Xem bi chạy</button><button data-delete-entry="${entry.id}" class="text-button">Xóa</button></div></article>`;
}
/** Đủ thông số để phát lại đúng cú, kèm phiên bản vật lý lúc lưu. */
function notebookShot(replay) {
  if (!replay) return null;
  const keys = [
    "force",
    "english",
    "vertical",
    "delivery",
    "cutAngle",
    "targetBall",
    "aimPoint",
    "physicsVersion",
  ];
  return Object.fromEntries(
    keys
      .filter((key) => replay[key] !== undefined)
      .map((key) => [key, replay[key]]),
  );
}
function bindNotebook() {
  bindLibraryTabs();
  document.querySelectorAll("[data-delete-entry]").forEach(
    (button) =>
      (button.onclick = () => {
        state.notebook.entries = (state.notebook.entries || []).filter(
          (entry) => entry.id !== button.dataset.deleteEntry,
        );
        save();
        library();
        toast("Đã xóa khỏi sổ tay");
      }),
  );
  document.querySelectorAll("[data-play-entry]").forEach(
    (button) =>
      (button.onclick = () => {
        const entry = (state.notebook.entries || []).find(
          (e) => e.id === button.dataset.playEntry,
        );
        if (!entry?.shot) return;
        playEntryInline(entry);
      }),
  );
  const form = document.querySelector("#notebookForm");
  if (form)
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      let setId = data.setId?.trim();
      if (setId && !(state.notebook.sets || []).some((set) => set.id === setId)) {
        // User typed a new set name — treat as name, mint an id.
        const existing = (state.notebook.sets || []).find(
          (set) => set.name.toLowerCase() === setId.toLowerCase(),
        );
        if (existing) setId = existing.id;
        else {
          const set = createNotebookSet(setId);
          state.notebook.sets = [...(state.notebook.sets || []), set];
          setId = set.id;
        }
      }
      const entry = createNotebookEntry({
        name: data.name,
        setId,
        tags: (data.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean),
        note: data.note,
        balls: state.balls,
        shot: notebookShot(state.previousShot),
      });
      state.notebook.entries = [...(state.notebook.entries || []), entry];
      save();
      toast("Đã lưu vào sổ tay");
      library();
    });
}
function playEntryInline(entry) {
  const card = document.querySelector(`[data-entry="${entry.id}"]`);
  if (!card) return;
  const { side, ...rest } = entry.shot || {};
  // Mục lưu trước khi có bản 6 không ghi phiên bản: chạy lại bằng bản 5 như lúc lưu.
  const physicsVersion = rest.physicsVersion ?? 5;
  let simulation;
  try {
    simulation = simulatePhysicsShot({
      balls: structuredClone(entry.balls),
      ...CURRENT_SHOT,
      ...rest,
      english: rest.english ?? side ?? 0,
      physicsVersion,
      ...WORLD_PHYSICS,
    });
  } catch {
    toast("Không mô phỏng được thế bi này.");
    return;
  }
  const miniTable = card.querySelector(".mini-table");
  if (miniTable) {
    miniTable.innerHTML = Object.entries(entry.balls)
      .map(
        ([id, point]) =>
          `<i class="mini-${id}" style="left:${point.x}%;top:${point.y}%"></i>`,
      )
      .join("");
  }
  let playbackTime = 0;
  let previous = performance.now();
  const duration = Math.min(simulation.durationMs / 1000, 20);
  const status = document.createElement("p");
  status.className = "example-status";
  status.textContent = "Đang chạy…";
  card.appendChild(status);
  const timer = setInterval(() => {
    if (!card.isConnected) {
      clearInterval(timer);
      return;
    }
    const now = performance.now();
    playbackTime = Math.min(duration, playbackTime + (now - previous) / 1000);
    previous = now;
    const frame = interpolateShot(simulation.frames, playbackTime);
    if (frame && miniTable) {
      for (const [cls, x, y] of [
        ["mini-cue", "x", "y"],
        ["mini-one", "oneX", "oneY"],
        ["mini-two", "twoX", "twoY"],
      ]) {
        const el = miniTable.querySelector("." + cls);
        if (el && Number.isFinite(frame[x])) {
          el.style.left = frame[x] + "%";
          el.style.top = frame[y] + "%";
        }
      }
    }
    if (playbackTime >= duration) {
      clearInterval(timer);
      const carom = caromResult(simulation.events);
      status.textContent = carom.scored
        ? `✓ Có điểm — ${carom.cushions} băng`
        : "Bi đã dừng";
      recordGamification("examplesPlayed");
    }
  }, 16);
}
/** Engine chỉ hiểu ba mức này là hệ số lực, không phải kỹ thuật ra cơ. */
const DELIVERY_NAMES = {
  Mềm: "Nhẹ hơn, ×0,78",
  Vừa: "Bình thường, ×1",
  "Xuyên cơ": "Mạnh hơn, ×1,12",
};
function practice() {
  if (!state.practiceOrigin)
    state.practiceOrigin = structuredClone(state.balls);
  const draft = state.shotDraft;
  const preview = buildShotPreview({ balls: state.balls, ...draft });
  const streak = streakSummary(state.gamification.streak, localDay());
  const drill = drills.find((d) => d.id === state.activeDrillId) || drills[0];
  const guide = currentGuide();
  layout(
    `<section class="page-head practice-head"><h1>Đánh tự do</h1><p>Chọn điểm chạm, chỉnh cú đánh và xem đường bi ngay trên bàn.</p><span class="streak-chip">Chuỗi ngày tập: ${streak.current}</span><label class="drill-select">Đang tập<select id="activeDrill">${drills.map((d) => `<option value="${d.id}"${d.id === drill.id ? " selected" : ""}>${d.name}</option>`).join("")}</select></label><p class="hint">${drill.goal}. Kết quả tính vào kỹ năng ${SKILLS[drill.skill].toLowerCase()}.</p>${guide ? `<p class="calc-note" role="status">Đang vẽ đường ngắm theo ${escape(guide.system)}: ${guide.marks.map((m) => `${{ start: "điểm đầu", aim: "đánh", arrival: "trúng" }[m.role]} ${escape(m.text)}`).join(", ")}. Dời bi thì đường này tự ẩn.</p>` : ""}</section><section class="shot-layout"><article class="card shot-table">${tableMarkup({ interactive: true, preview: true })}<div id="previewMeta" class="preview-meta">${preview.warnings.length ? preview.warnings.map((w) => `<span>⚠ ${w}</span>`).join("") : `✓ Dự đoán đường cơ ~${preview.travel} đơn vị`}</div></article><aside class="card shot-controls"><h2>Thông số cú đánh</h2><label>Ép phê trái / phải <output id="englishValue">${draft.english}</output><input data-shot="english" type="range" min="-5" max="5" value="${draft.english}"/></label><label>Retro / đầu bi <output id="verticalValue">${draft.vertical}</output><input data-shot="vertical" type="range" min="-5" max="5" value="${draft.vertical}"/></label><label>Lực đánh <output id="forceValue">${draft.force}/100</output><input data-shot="force" type="range" min="1" max="100" value="${draft.force}"/></label><label>Hệ số lực <select data-shot="delivery">${Object.entries(DELIVERY_NAMES).map(([id, name]) => `<option value="${id}"${draft.delivery === id ? " selected" : ""}>${name}</option>`).join("")}</select><small class="control-help">Chỉ nhân thêm lực. Kiểu ra cơ thật xem ở trang <a href="#technique">Kỹ thuật</a>.</small></label><label>Điểm ngắm Diamond <output id="aimValue">${draft.aim}</output><input data-shot="aim" type="range" min="0" max="50" step="1" value="${draft.aim}"/></label><button class="button" id="lockShot">Khóa thông số cú đánh</button>${state.lockedShot ? `<div class="locked-shot">✓ Đã khóa: ép phê ${state.lockedShot.english}, lực ${state.lockedShot.force}/100, ${DELIVERY_NAMES[state.lockedShot.delivery]}</div>` : ""}</aside></section>${state.lockedShot ? `<section class="card result-card"><p class="eyebrow">SAU KHI ĐÁNH</p><h2>Ghi kết quả lượt bi</h2><form id="shotResultForm"><label>Tập ở đâu <select name="source"><option value="sim">Mô phỏng trong app</option><option value="table">Bàn thật</option></select></label><label>Kết quả <select name="outcome"><option value="score">Có điểm — đủ 3 băng</option><option value="position">Có điểm, điều bi chưa đạt</option><option value="miss">Trượt / thiếu đường</option></select></label><label>Ghi chú kỹ thuật<textarea name="note" placeholder="Ví dụ: bi chủ chạy dài do ép phê phải nhiều."></textarea></label><div class="result-actions"><button class="button">Lưu lượt bi</button><button type="button" class="button ghost" id="saveToNotebook">Lưu vào sổ tay</button></div></form><form id="notebookQuickSave" hidden><label>Tên thế bi<input name="name" required placeholder="Thế mỏng 3 băng"/></label><label>Bộ<input name="setId" list="practiceSets" placeholder="Bộ của tôi"/><datalist id="practiceSets">${(state.notebook.sets || []).map((set) => `<option value="${set.id}">${escape(set.name)}</option>`).join("")}</datalist></label><label>Tags<input name="tags" placeholder="mỏng, 3 băng"/></label><button class="button">Lưu vào sổ tay</button></form></section>` : ""}`,
  );
  bindPractice();
}
function analytics() {
  layout(
    progressPage.analyticsHtml(ctx, {
      summary: performanceSummary(state.attempts),
      calibration: calibrationSummary(state.shots),
    }),
  );
  progressPage.bindAnalytics(ctx);
}
function review() {
  const embed = normalizeVideoUrl(state.review.url);
  const markers = state.review.markers || [];
  layout(
    `<section class="page-head"><h1>Xem lại cú đánh</h1><p>Lưu video học tập, đánh dấu timestamp và ghi chú kỹ thuật để đối chiếu với shot đã đo.</p></section><section class="review-layout"><article class="card review-player">${embed ? `<iframe id="reviewFrame" src="${embed}" title="${escape(state.review.title || "Video review 3C")}" allowfullscreen></iframe>` : '<div class="empty-video">Dán link YouTube để mở video review.</div>'}<form id="reviewVideoForm"><label>Tên video<input name="title" value="${escape(state.review.title)}" placeholder="Ví dụ: Phân tích lực cú 12"/></label><label>Link YouTube<input name="url" type="url" value="${escape(state.review.url)}" placeholder="https://www.youtube.com/watch?v=..." required/></label><button class="button">Lưu video</button></form></article><aside class="card"><p class="eyebrow">TABLE PRESET</p><h2>Cấu hình bàn & cơ</h2><form id="tableProfileForm"><label>Loại bàn<select name="table"><option ${state.tableProfile.table === "Tournament 3C" ? "selected" : ""}>Tournament 3C</option><option ${state.tableProfile.table === "Club 3C" ? "selected" : ""}>Club 3C</option><option ${state.tableProfile.table === "Training 3C" ? "selected" : ""}>Training 3C</option></select></label><label>Đầu cơ<input name="cue" value="${escape(state.tableProfile.cue)}"/></label><button class="button">Lưu preset</button></form></aside></section><section class="card marker-card"><h2>Timestamp & ghi chú</h2><form id="markerForm"><label>Timestamp (mm:ss)<input name="timestamp" placeholder="03:18" required pattern="\\d{1,2}:[0-5]\\d"/></label><label>Ghi chú kỹ thuật<input name="note" placeholder="Đầu cơ đi xuyên, không giật cổ tay" required/></label><button class="button">Thêm marker</button></form><div class="markers">${markers.length ? markers.map((marker, index) => `<button class="marker" data-marker="${index}"><b>${marker.timestamp}</b><span>${escape(marker.note)}</span></button>`).join("") : "<p>Chưa có marker nào.</p>"}</div></section>`,
  );
  bindReview();
}
function profile() {
  const streak = streakSummary(state.gamification.streak, localDay());
  const counters = state.gamification.counters || {};
  layout(
    `<section class="page-head"><p class="eyebrow">TÀI KHOẢN</p><h1>Hồ sơ luyện tập</h1><p>Dữ liệu được lưu trên trình duyệt này.</p></section><section class="stats"><div><b>${Object.keys(state.progress).length}</b><span>Bài đã học</span></div><div><b>${state.bookmarks.length}</b><span>Nội dung đã lưu</span></div><div><b>${state.attempts.length ? Math.round(state.attempts.reduce((a, b) => a + b.score, 0) / state.attempts.length) : "—"}</b><span>Điểm trung bình</span></div><div><b>🔥 ${streak.current}</b><span>Streak (kỷ lục ${streak.best})</span></div></section><section class="stats"><div><b>${counters.shots || 0}</b><span>Cú đã lưu</span></div><div><b>${counters.scores || 0}</b><span>Cú có điểm</span></div><div><b>${counters.examplesPlayed || 0}</b><span>Ví dụ đã xem</span></div><div><b>${(state.notebook.entries || []).length}</b><span>Sổ tay</span></div></section><section class="card"><h2>Bookmarks</h2>${state.bookmarks.length ? state.bookmarks.map((id) => `<p>★ ${escape(allSystems().find((s) => s.id === id)?.name || id)}</p>`).join("") : "<p>Chưa lưu bài học nào.</p>"}</section><section class="card prefs-card"><h2>Tùy chọn luyện tập</h2><label class="pref-toggle"><input type="checkbox" id="countdownPref" ${state.gamification.countdown !== false ? "checked" : ""}/> Đếm ngược 3-2-1 trước khi bi chạy</label></section><section class="card"><h2>Sao lưu dữ liệu</h2><p>Dữ liệu chỉ nằm trên máy này. Xuất ra file để giữ lại hoặc chuyển sang máy khác.</p><div class="actions"><button type="button" class="button" id="exportProfile">Xuất dữ liệu</button><label class="button ghost">Nhập từ file<input type="file" id="importProfile" accept="application/json,.json" class="visually-hidden"/></label></div><p id="backupStatus" role="status"></p><p><a href="#admin">Quản trị nội dung</a></p></section>`,
  );
  document.querySelector("#countdownPref")?.addEventListener("change", (event) => {
    state.gamification.countdown = event.target.checked;
    save();
    toast(
      event.target.checked
        ? "Đã bật đếm ngược trước cú đánh"
        : "Đã tắt đếm ngược",
    );
  });
  bindBackup();
}
function bindBackup() {
  const status = document.querySelector("#backupStatus");
  document.querySelector("#exportProfile").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([exportProfile(state)], { type: "application/json" }),
    );
    link.download = `3c-coach-${localDay()}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    status.textContent = `Đã xuất ${state.attempts.length} kết quả tập và ${state.shots.length} cú đánh.`;
  };
  document.querySelector("#importProfile").onchange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const result = importProfile(await file.text());
    if (!result.ok) {
      status.textContent = `Không nhập được. ${result.errors.join(". ")}`;
      return;
    }
    const { attempts, shots, notebook } = result.profile;
    const summary = `${attempts.length} kết quả tập, ${shots.length} cú đánh, ${notebook.entries.length} mục sổ tay`;
    if (
      !confirm(
        `File có ${summary}. Nhập sẽ thay toàn bộ dữ liệu đang có trên máy này. Tiếp tục?`,
      )
    )
      return;
    localStorage.setItem("3c-backup-import", exportProfile(state));
    Object.assign(state, result.profile);
    addCustomSystems(state.customSystems);
    save();
    render();
    toast(`Đã nhập ${summary}`);
  };
}
function bindCommon() {
  const search = document.querySelector("#globalSearch");
  search.addEventListener("input", (e) => (state.query = e.target.value));
  search.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (location.hash === "#library") library();
    else location.hash = "#library";
  });
  document.querySelector(".menu").onclick = () =>
    document.querySelector("nav").classList.toggle("open");
  document.querySelector("#profileButton").onclick = () => {
    location.hash = "#profile";
  };
  document.querySelectorAll("[data-system]").forEach(
    (el) =>
      (el.onclick = () => {
        state.selectedSystemId = el.dataset.system;
        render();
      }),
  );
  document.querySelectorAll("[data-pattern]").forEach(
    (el) =>
      (el.onclick = () => {
        state.selectedPattern = patterns.find(
          (p) => p.id === el.dataset.pattern,
        );
        state.balls = JSON.parse(
          JSON.stringify({
            cue: state.selectedPattern.cue,
            one: state.selectedPattern.one,
            two: state.selectedPattern.two,
          }),
        );
        state.practiceOrigin = structuredClone(state.balls);
        state.previousShot = null;
        state.lockedShot = null;
        state.guide = null;
        location.hash = "#practice";
      }),
  );
  document.querySelectorAll("[data-bookmark]").forEach(
    (el) =>
      (el.onclick = () => {
        const id = el.dataset.bookmark;
        state.bookmarks = state.bookmarks.includes(id)
          ? state.bookmarks.filter((x) => x !== id)
          : [...state.bookmarks, id];
        save();
        render();
      }),
  );
  document.querySelectorAll("[data-complete]").forEach(
    (el) =>
      (el.onclick = () => {
        const key = el.dataset.complete;
        if (!state.progress[key]) {
          state.progress[key] = new Date().toISOString();
          if (key.startsWith("lesson-")) recordGamification("lessonsDone");
        } else {
          state.progress[key] = new Date().toISOString();
        }
        save();
        el.textContent = "Đã học";
        toast("Đã cập nhật tiến độ");
      }),
  );
  document.querySelectorAll("[data-filter]").forEach(
    (el) =>
      (el.onclick = () => {
        state.query = el.dataset.filter;
        library();
      }),
  );
}
function bindDrag() {
  const surface = document.querySelector("#tableSurface");
  let active;
  let contactDrag = false;
  const updatePreview = () => {
    const preview = buildShotPreview({
      balls: state.balls,
      ...state.shotDraft,
    });
    surface
      ?.querySelector("#shotRoute")
      ?.setAttribute(
        "points",
        preview.points.map((p) => `${p.x},${p.y}`).join(" "),
      );
    const marker = surface?.querySelector("[data-contact-marker]");
    if (marker && preview.contactPoint) {
      marker.style.left = `${preview.contactPoint.x}%`;
      marker.style.top = `${preview.contactPoint.y}%`;
    }
    const meta = document.querySelector("#previewMeta");
    if (meta)
      meta.innerHTML = preview.warnings.length
        ? preview.warnings.map((w) => `<span>⚠ ${w}</span>`).join("")
        : `✓ Điểm chạm ${Math.round(preview.contactPoint.x)},${Math.round(preview.contactPoint.y)} · đường cơ ~${preview.travel} đơn vị`;
  };
  surface?.addEventListener("pointerdown", (e) => {
    if (state.lockedShot || state.simulation.status === "running") return;
    active = e.target.dataset.ball;
    contactDrag = Boolean(e.target.dataset.contactMarker);
    if (active || contactDrag) e.target.setPointerCapture(e.pointerId);
  });
  surface?.addEventListener("pointermove", (e) => {
    if (state.lockedShot || state.simulation.status === "running") return;
    if (!active && !contactDrag) return;
    let r = surface.getBoundingClientRect();
    if (active) {
      state.balls[active] = {
        x: Math.max(3, Math.min(97, ((e.clientX - r.left) / r.width) * 100)),
        y: Math.max(5, Math.min(95, ((e.clientY - r.top) / r.height) * 100)),
      };
      const ball = surface.querySelector(`[data-ball="${active}"]`);
      ball.style.left = `${state.balls[active].x}%`;
      ball.style.top = `${state.balls[active].y}%`;
    }
    if (contactDrag) {
      const object = state.balls.one;
      const angle =
        (Math.atan2(
          ((e.clientY - r.top) / r.height) * 100 - object.y,
          ((e.clientX - r.left) / r.width) * 100 - object.x,
        ) *
          180) /
        Math.PI;
      state.shotDraft.aim = Math.round(
        Math.max(0, Math.min(50, 25 + angle / 0.8)),
      );
      const aimOutput = document.querySelector("#aimValue");
      if (aimOutput) aimOutput.textContent = state.shotDraft.aim;
    }
    updatePreview();
  });
  surface?.addEventListener("pointerup", () => {
    active = null;
    contactDrag = false;
  });
  const reset = document.querySelector("#resetTable");
  if (reset)
    reset.onclick = () => {
      state.balls = {
        cue: { x: 18, y: 52 },
        one: { x: 70, y: 34 },
        two: { x: 82, y: 70 },
      };
      render();
    };
}
function bindPractice() {
  const resultForm = document.querySelector("#shotResultForm");
  if (resultForm) {
    resultForm.insertAdjacentHTML(
      "afterbegin",
      '<label>Độ lệch đường bi (băng) <output id="offsetValue">0</output><input name="actualOffset" type="range" min="-5" max="5" step="0.5" value="0"/></label>',
    );
    resultForm
      .querySelector('[name="actualOffset"]')
      .addEventListener(
        "input",
        (event) =>
          (document.querySelector("#offsetValue").textContent =
            event.target.value),
      );
  }
  const updatePreview = () => {
    const preview = buildShotPreview({
      balls: state.balls,
      ...state.shotDraft,
    });
    document
      .querySelector("#shotRoute")
      .setAttribute(
        "points",
        preview.points.map((p) => `${p.x},${p.y}`).join(" "),
      );
    document.querySelector("#previewMeta").innerHTML = preview.warnings.length
      ? preview.warnings.map((w) => `<span>⚠ ${w}</span>`).join("")
      : `✓ Dự đoán đường cơ ~${preview.travel} đơn vị`;
    for (const [key, value] of Object.entries(state.shotDraft)) {
      const output = document.querySelector(`#${key}Value`);
      if (output) output.textContent = key === "force" ? `${value}/100` : value;
    }
  };
  document.querySelectorAll("[data-shot]").forEach((input) =>
    input.addEventListener(
      input.tagName === "SELECT" ? "change" : "input",
      (event) => {
        const key = event.target.dataset.shot;
        state.shotDraft[key] =
          key === "delivery" ? event.target.value : +event.target.value;
        updatePreview();
      },
    ),
  );
  document.querySelector("#lockShot")?.addEventListener("click", () => {
    if (game3D?.isBusy?.()) return;
    state.lockedShot = {
      ...state.shotDraft,
      tableProfile: tableProfileId(),
      balls: structuredClone(state.balls),
      drillId: state.activeDrillId,
      preview: buildShotPreview({ balls: state.balls, ...state.shotDraft }),
    };
    toast("Đã khóa thông số. Thực hiện cú đánh rồi ghi kết quả.");
    render();
  });
  resultForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = Object.fromEntries(new FormData(event.target));
    const drill = drills.find((d) => d.id === state.activeDrillId) || drills[0];
    const score = scoreShotOutcome({
      outcome: result.outcome,
      actualOffset: +result.actualOffset,
    });
    state.shots.push({
      ...(state.lockedShot || state.simulation.result?.replay || {}),
      drillId: drill.id,
      skill: drill.skill,
      source: result.source,
      outcome: result.outcome,
      actualOffset: +result.actualOffset,
      calibratedScore: score,
      physicsSummary: state.simulation.result
        ? summarizeSimulation(state.simulation.result)
        : null,
      physicsReplay: state.simulation.result?.replay || null,
      note: result.note.trim(),
      date: new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(
        new Date(),
      ),
      ts: new Date().toISOString(),
    });
    recordGamification(result.outcome === "score" ? "scored" : "shots");
    recordAttempt(
      createAttempt({
        kind: "shot",
        skill: drill.skill,
        drillId: drill.id,
        score,
        metrics: {
          outcome: result.outcome,
          actualOffset: +result.actualOffset,
        },
        source: result.source,
      }),
    );
    if (state.simulation.result?.settled)
      state.balls = nextShotBalls(state.simulation.result);
    state.lockedShot = null;
    state.simulation.status = "idle";
    save();
    toast("Đã lưu lượt bi vào lịch sử");
    render();
  });
  bindNotebookSaveButton();
  bindDrag();
  document.querySelector("#activeDrill").onchange = (event) => {
    state.activeDrillId = event.target.value;
    render();
  };
}
let advisor = null;
/** Bảng chọn bộ số nằm dưới bàn, chỉ có khi đã tải được bộ số có thang. */
function bindAdvisor() {
  advisor?.dispose();
  advisor = null;
  const host = document.querySelector(".shot-layout");
  const systems = state.content.systems.filter((system) => system.scales);
  if (!host || !systems.length) return;
  const slot = document.createElement("div");
  host.after(slot);
  advisor = mountAdvisorPanel(slot, {
    systems,
    escape,
    getContext: () => ({
      balls: state.balls,
      tableProfile: tableProfileId(),
    }),
    canApply: () => !state.lockedShot && !game3D?.isBusy?.(),
    onApply: (shot, guide) =>
      openInPractice({ balls: state.balls, shot, guide }),
    onAnswer: (correct, choice) =>
      recordAttempt(
        createAttempt({
          kind: "advisor",
          skill: "read",
          drillId: "chon-bo-so",
          systemId: choice === "none" ? null : choice,
          score: correct ? 100 : 0,
        }),
      ),
  });
}
function bindNotebookSaveButton() {
  const button = document.querySelector("#saveToNotebook");
  if (!button) return;
  button.onclick = () => {
    const panel = document.querySelector("#notebookQuickSave");
    if (panel) {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) panel.querySelector("input")?.focus();
      return;
    }
  };
  const form = document.querySelector("#notebookQuickSave");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    let setId = data.setId?.trim();
    if (setId && !(state.notebook.sets || []).some((set) => set.id === setId)) {
      const existing = (state.notebook.sets || []).find(
        (set) => set.name.toLowerCase() === setId.toLowerCase(),
      );
      if (existing) setId = existing.id;
      else {
        const set = createNotebookSet(setId);
        state.notebook.sets = [...(state.notebook.sets || []), set];
        setId = set.id;
      }
    }
    const lastShot = state.shots.at(-1);
    const entry = createNotebookEntry({
      name: data.name,
      setId,
      tags: (data.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean),
      note: data.note || lastShot?.note || "",
      balls: state.lockedShot?.balls || state.balls,
      shot: notebookShot(
        state.lockedShot || lastShot?.physicsReplay || lastShot,
      ),
    });
    state.notebook.entries = [...(state.notebook.entries || []), entry];
    save();
    toast("Đã lưu vào sổ tay");
    form.reset();
    form.hidden = true;
  });
}
function recordGamification(kind) {
  const counters = state.gamification.counters || {};
  if (kind === "shots") counters.shots = (counters.shots || 0) + 1;
  if (kind === "scored") {
    counters.shots = (counters.shots || 0) + 1;
    counters.scores = (counters.scores || 0) + 1;
  }
  if (kind === "examplesPlayed")
    counters.examplesPlayed = (counters.examplesPlayed || 0) + 1;
  if (kind === "lessonsDone")
    counters.lessonsDone = (counters.lessonsDone || 0) + 1;
  state.gamification.counters = counters;
  state.gamification.streak = updateStreak(
    state.gamification.streak,
    localDay(),
  );
  save();
}
function bindReview() {
  document
    .querySelector("#reviewVideoForm")
    ?.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target));
      if (!normalizeVideoUrl(data.url))
        return toast("Chỉ hỗ trợ link YouTube hợp lệ");
      state.review = {
        ...state.review,
        title: data.title.trim(),
        url: data.url.trim(),
      };
      save();
      toast("Đã lưu video review");
      review();
    });
  document
    .querySelector("#tableProfileForm")
    ?.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target));
      state.tableProfile = {
        table: data.table,
        cue: data.cue.trim() || "12mm medium",
      };
      save();
      toast("Đã lưu preset bàn & cơ");
    });
  document.querySelector("#markerForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    if (parseTimestamp(data.timestamp) === null)
      return toast("Timestamp phải có dạng mm:ss");
    state.review.markers = [
      ...(state.review.markers || []),
      {
        timestamp: data.timestamp,
        note: data.note.trim(),
        seconds: parseTimestamp(data.timestamp),
      },
    ].sort((a, b) => a.seconds - b.seconds);
    save();
    toast("Đã thêm marker kỹ thuật");
    review();
  });
  document.querySelectorAll("[data-marker]").forEach((button) =>
    button.addEventListener("click", () => {
      const marker = state.review.markers[+button.dataset.marker];
      const embed = normalizeVideoUrl(state.review.url);
      if (embed) window.open(`${embed}?start=${marker.seconds}`, "_blank");
    }),
  );
}
function bindPerspective() {
  const host = document.querySelector(".shot-table");
  if (!host || document.querySelector("#perspectiveCanvas")) return;
  host.insertAdjacentHTML(
    "beforeend",
    '<section class="perspective-card"><div class="section-title"><div><p class="eyebrow">3D AIM PREVIEW</p><h2>Ngắm bi phối cảnh</h2></div><button type="button" class="text-button" id="reset3dView">Đặt lại góc nhìn</button></div><canvas id="perspectiveCanvas" aria-label="Đường bi 3D phối cảnh"></canvas><p class="hint">Đường sáng là dự đoán; vòng tròn vàng là điểm tiếp xúc. Kéo để xoay, cuộn để zoom.</p></section>',
  );
  const canvas = document.querySelector("#perspectiveCanvas");
  const renderer = createPerspectiveRenderer(canvas, { balls: state.balls });
  const refresh = () => {
    const preview = buildShotPreview({
      balls: state.balls,
      ...state.shotDraft,
    });
    renderer.render(state.balls, {
      route: preview.points,
      contactPoint: preview.contactPoint,
    });
  };
  refresh();
  let drag;
  canvas.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    renderer.view.yaw += ((event.clientX - drag.x) / canvas.clientWidth) * 1.5;
    renderer.view.pitch = Math.max(
      0.35,
      Math.min(
        0.9,
        renderer.view.pitch + (event.clientY - drag.y) / canvas.clientHeight,
      ),
    );
    drag = { x: event.clientX, y: event.clientY };
    refresh();
  });
  canvas.addEventListener("pointerup", () => {
    drag = null;
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      renderer.view.zoom = Math.max(
        0.75,
        Math.min(1.35, renderer.view.zoom - event.deltaY * 0.001),
      );
      refresh();
    },
    { passive: false },
  );
  document
    .querySelectorAll("[data-shot]")
    .forEach((input) => input.addEventListener("input", refresh));
  document.querySelector("#cutMode")?.addEventListener("change", refresh);
  document.querySelector("#reset3dView").onclick = () => {
    renderer.view.yaw = 0.12;
    renderer.view.pitch = 0.62;
    renderer.view.zoom = 1;
    refresh();
  };
}
function bindPracticeUX() {
  const layout = document.querySelector(".shot-layout");
  if (!layout) return;
  const aimLabel = document
    .querySelector('[data-shot="aim"]')
    ?.closest("label");
  document.querySelector("[data-contact-marker]")?.remove();
  if (aimLabel) {
    aimLabel.innerHTML =
      '<span>Điểm chạm đầu tiên <output id="contactValue"></output></span><small class="control-help">Click/chạm trực tiếp trên bi mục tiêu để chọn dày/mỏng, hoặc trên thành băng để đánh băng trước.</small>';
    document.querySelector("#contactValue").textContent =
      (state.shotDraft.cutAngle || 0).toFixed(0) + "°";
  }
  const force = document.querySelector('[data-shot="force"]');
  if (force) {
    force.max = "100";
    const output = document.querySelector("#forceValue");
    const update = () => {
      if (output) output.textContent = force.value + "/100";
    };
    update();
    force.addEventListener("input", update);
  }
  document
    .querySelectorAll("[data-shot]")
    .forEach((input) => (input.disabled = Boolean(state.lockedShot)));
  if (state.lockedShot) {
    const unlock = document.createElement("button");
    unlock.type = "button";
    unlock.className = "button ghost";
    unlock.textContent = "Chỉnh lại cú đánh";
    unlock.onclick = () => {
      if (game3D?.isBusy?.()) return;
      clearInterval(state.simulation.timer);
      state.lockedShot = null;
      state.simulation = { status: "idle", timer: null, result: null };
      render();
    };
    document.querySelector("#lockShot").after(unlock);
  }
}
function bindSpinMarker() {
  const cue = document.querySelector(".ball.cue");
  if (!cue) return;
  let marker = cue.querySelector(".spin-marker");
  if (!marker) {
    marker = document.createElement("span");
    marker.className = "spin-marker";
    marker.setAttribute("aria-label", "Vị trí ép phê và retro trên bi chủ");
    cue.append(marker);
  }
  const update = () => {
    marker.style.left = `${50 + Number(state.shotDraft.english || 0) * 7}%`;
    marker.style.top = `${50 - Number(state.shotDraft.vertical || 0) * 7}%`;
    marker.title = `Ép phê ${state.shotDraft.english || 0} · Retro ${state.shotDraft.vertical || 0}`;
  };
  update();
  document
    .querySelectorAll('[data-shot="english"],[data-shot="vertical"]')
    .forEach((input) => input.addEventListener("input", update));
}
function bindReplayUX() {
  const status = document.querySelector("#simulationStatus");
  if (!status || document.querySelector("#replayTimeline")) return;
  const panel = status.closest(".simulation-panel");
  panel.insertAdjacentHTML(
    "beforeend",
    '<div class="replay-actions replay-launcher"><button type="button" class="button ghost" id="replayLastShot" disabled>▶ Xem lại cú vừa đánh</button><span>Replay chỉ khả dụng sau khi hoàn tất cú đánh.</span></div><div id="replayTimeline" class="replay-timeline" hidden><div class="replay-actions"><button type="button" class="text-button" data-replay-speed="0.5">0.5×</button><button type="button" class="text-button" data-replay-speed="1">1×</button><output id="replayTime">0%</output></div><input id="replaySeek" type="range" min="0" max="100" value="0" aria-label="Tua replay"/></div>',
  );
  const launch = document.querySelector("#replayLastShot");
  const seek = document.querySelector("#replaySeek");
  const timeline = document.querySelector("#replayTimeline");
  launch.addEventListener("click", () => {
    if (!state.previousShot || !game3D?.loadReplay) return;
    if (game3D.loadReplay(state.previousShot)) {
      timeline.hidden = false;
      document.querySelector("#simulationStatus").textContent =
        "Replay cú vừa đánh · chọn tốc độ hoặc kéo timeline";
    }
  });
  const paint = (ratio) => {
    const result = state.simulation.result;
    const frame = result
      ? interpolateShot(result.frames, (result.durationMs / 1000) * ratio)
      : null;
    if (!frame) return;
    document
      .querySelector(".ball.cue")
      ?.style.setProperty("left", `${frame.x}%`);
    document
      .querySelector(".ball.cue")
      ?.style.setProperty("top", `${frame.y}%`);
    document
      .querySelector(".ball.one")
      ?.style.setProperty("left", `${frame.oneX}%`);
    document
      .querySelector(".ball.one")
      ?.style.setProperty("top", `${frame.oneY}%`);
    document
      .querySelector(".ball.two")
      ?.style.setProperty("left", `${frame.twoX}%`);
    document
      .querySelector(".ball.two")
      ?.style.setProperty("top", `${frame.twoY}%`);
    document.querySelector("#replayTime").textContent =
      `${Math.round(ratio * 100)}%`;
  };
  seek.addEventListener("input", () => {
    if (state.simulation.result)
      state.simulation.playbackTime =
        ((Number(seek.value) / 100) * state.simulation.result.durationMs) /
        1000;
    paint(Number(seek.value) / 100);
  });
  document.querySelectorAll("[data-replay-speed]").forEach((button) =>
    button.addEventListener("click", () => {
      const speed = Number(button.dataset.replaySpeed);
      document.querySelector("#simulationStatus").textContent =
        `Replay ${speed}× · kéo timeline để tua`;
      timeline.hidden = false;
      state.simulation.startPlayback?.(speed);
    }),
  );
}
function bindTableMarkers() {
  const table = document.querySelector("#tableSurface");
  if (!table || table.querySelector(".rail-markers")) return;
  const values = railMarkerPositions();
  table.insertAdjacentHTML(
    "beforeend",
    `<div class="rail-markers" aria-label="Marker bốn băng">${values.map((value) => `<span class="rail-marker rail-top-marker" style="left:${value}%">${value}</span>`).join("")}${values.map((value) => `<span class="rail-marker rail-bottom-marker" style="left:${value}%">${value}</span>`).join("")}${values.map((value) => `<span class="rail-marker rail-left-marker" style="top:${value}%">${value}</span>`).join("")}${values.map((value) => `<span class="rail-marker rail-right-marker" style="top:${value}%">${value}</span>`).join("")}</div>`,
  );
}
function bindContactClick() {
  const surface = document.querySelector("#tableSurface");
  for (const target of surface?.querySelectorAll(".ball.one,.ball.two") || []) {
    target.addEventListener("click", (event) => {
      if (state.lockedShot || state.simulation.status === "running") return;
      const rect = target.getBoundingClientRect();
      const x = (event.clientX - rect.left - rect.width / 2) / (rect.width / 2);
      const y =
        (event.clientY - rect.top - rect.height / 2) / (rect.height / 2);
      const id = target.dataset.ball;
      state.shotDraft.targetBall = id;
      const angle = contactAngleFromOffset(
        state.balls.cue,
        state.balls[id],
        x,
        y,
      );
      state.shotDraft.cutAngle = angle;
      state.shotDraft.aim = 25 + angle / 0.8;
      render();
    });
  }
}
let game3D = null;
// Card đồ họa đã bị ngắt hẳn trong phiên này: dựng bàn bằng bản vẽ nhẹ.
let lightTable = false;
async function bindGame3D() {
  const table = document.querySelector(".shot-table");
  if (!table || table.querySelector(".game3d")) return;
  const host = document.createElement("section");
  host.className = "game3d";
  table.prepend(host);
  try {
    const game = await mountGame3D(host, {
      balls: structuredClone(state.balls),
      getBalls: () => state.balls,
      getConfig: () => state.lockedShot,
      getDraft: () => ({
        ...state.shotDraft,
        tableProfile: tableProfileId(),
      }),
      getGuide: currentGuide,
      getPrevious: () => state.previousShot,
      renderer: lightTable ? "nhe" : undefined,
      onLost: () => {
        lightTable = true;
        render();
        toast("Card đồ họa bị ngắt, đã chuyển sang bản 3D nhẹ.");
      },
      onTarget: (id) => {
        state.shotDraft.targetBall = id;
      },
      onRecommendation: (config) => {
        Object.assign(state.shotDraft, config);
        for (const key of ["force", "english", "vertical", "delivery"]) {
          const input = document.querySelector('[data-shot="' + key + '"]');
          if (input) input.value = String(config[key]);
          const output = document.querySelector("#" + key + "Value");
          if (output)
            output.textContent =
              key === "force" ? config[key] + "/100" : String(config[key]);
        }
        const marker = document.querySelector(".ball.cue .spin-marker");
        if (marker) {
          marker.style.left = 50 + config.english * 7 + "%";
          marker.style.top = 50 - config.vertical * 7 + "%";
          marker.title =
            "Ép phê " + config.english + " · Retro " + config.vertical;
        }
      },
      onReplay: (replay) => game3D?.loadReplay(replay) || false,
      onNext: (shot, refresh = true) => {
        state.balls = nextShotBalls(shot);
        state.lockedShot = null;
        state.shotDraft.aimPoint = null;
        state.shotDraft.cutAngle = 0;
        state.shotDraft.english = 0;
        state.shotDraft.vertical = 0;
        const spinMarker = document.querySelector(".ball.cue .spin-marker");
        if (spinMarker) {
          spinMarker.style.left = "50%";
          spinMarker.style.top = "50%";
          spinMarker.title = "Ép phê 0 · Retro 0";
        }
        for (const key of ["english", "vertical"]) {
          const input = document.querySelector('[data-shot="' + key + '"]');
          if (input) input.value = "0";
          const output = document.querySelector("#" + key + "Value");
          if (output) output.textContent = "0";
        }
        if (refresh) {
          state.simulation = { status: "idle", timer: null, result: null };
          render();
        } else {
          for (const [id, point] of Object.entries(state.balls)) {
            const ball = document.querySelector(
              '#tableSurface [data-ball="' + id + '"]',
            );
            if (ball) {
              ball.style.left = point.x + "%";
              ball.style.top = point.y + "%";
            }
          }
        }
      },
      onRepeat: () => {
        const replay = state.previousShot;
        if (!replay) return;
        state.balls = structuredClone(replay.balls);
        for (const key of [
          "force",
          "english",
          "vertical",
          "delivery",
          "cutAngle",
          "targetBall",
          "aimPoint",
        ])
          if (replay[key] !== undefined) state.shotDraft[key] = replay[key];
        state.lockedShot = null;
        state.simulation = { status: "idle", timer: null, result: null };
        render();
      },
      onResetOrigin: () => {
        state.balls = structuredClone(state.practiceOrigin);
        state.lockedShot = null;
        state.simulation = { status: "idle", timer: null, result: null };
        render();
      },
      getHUD: () => ({
        turn: state.session.active
          ? state.session.shot
          : state.shots.length + 1,
        score: state.shots.filter((shot) => shot.outcome === "score").length,
        target: state.trainingTarget,
        seconds: state.session.active ? state.session.seconds : null,
      }),
      onInvalidate: () => {
        state.simulation.result = null;
        state.simulation.status = "idle";
        const button = document.querySelector("#shotResultForm button");
        if (button) button.disabled = true;
        const status = document.querySelector("#simulationStatus");
        if (status)
          status.textContent =
            "Thông số đã đổi. Thực hiện cú đánh để ghi kết quả.";
      },
      onStart: () => {
        state.simulation.status = "running";
        const button = document.querySelector("#shotResultForm button");
        if (button) button.disabled = true;
      },
      onResult: (shot) => {
        state.previousShot = structuredClone(shot.replay);
        state.simulation.result = shot;
        state.simulation.status = "complete";
        const replayButton = document.querySelector("#replayLastShot");
        if (replayButton) replayButton.disabled = false;
        const button = document.querySelector("#shotResultForm button");
        if (button) button.disabled = !shot.settled;
        const status = document.querySelector("#simulationStatus");
        if (status)
          status.textContent = `Hoàn tất 3D · ${shot.events.length} sự kiện`;
      },
      onContact: (angle, point = null) => {
        state.shotDraft.aimPoint = point;
        state.shotDraft.cutAngle = angle;
        state.shotDraft.aim = 25 + angle / 0.8;
        const output = document.querySelector("#contactValue");
        if (output)
          output.textContent = point ? "Băng trước" : angle.toFixed(0) + "°";
      },
    });
    if (!host.isConnected) game.dispose();
    else {
      game3D = game;
      document.querySelectorAll("[data-saved-replay]").forEach(
        (button) =>
          (button.onclick = () => {
            const shot = state.shots[Number(button.dataset.savedReplay)];
            if (!game.loadReplay?.(shot?.physicsReplay))
              toast(
                state.lockedShot
                  ? "Chỉnh lại cú đánh để mở replay đã lưu."
                  : "Không mở được replay của lượt bi này.",
              );
          }),
      );
    }
  } catch (error) {
    host.textContent = "Không tải được bàn 3D. Bàn 2D phía dưới vẫn sẵn sàng.";
    console.error(error);
  }
}
/** Chỉ lấy các trường hồ sơ, đã nâng cấp lên phiên bản hiện tại. */
function pickProfile(profile) {
  const next = migrateProfile(profile);
  return Object.fromEntries(PROFILE_KEYS.map((key) => [key, next[key]]));
}
const PAGES = {
  home,
  learn: showPage(learnPage),
  course: showPage(coursePage),
  calc: showPage(calculatorPage),
  ban: showPage(table3dPage),
  quiz: showPage(quizPage),
  technique: showPage(techniquePage),
  library,
  practice,
  // Địa chỉ cũ của bàn 2D; bàn đó nay nằm chung trong trang Đánh tự do.
  table: practice,
  review,
  analytics,
  admin: showPage(managePage),
  profile,
};
let lastPage = null;
function render() {
  game3D?.dispose();
  game3D = null;
  advisor?.dispose();
  advisor = null;
  leavePage?.();
  leavePage = null;
  // "#technique/tu-the" → trang technique, tham số tu-the.
  const [page, param] = (location.hash || "#home").slice(1).split("/");
  const scroll = scrollY;
  (PAGES[page] || home)(param);
  // Đổi trang thì về đầu trang; vẽ lại cùng trang thì giữ chỗ đang đọc.
  scrollTo(0, lastPage === location.hash ? scroll : 0);
  lastPage = location.hash;
  document.querySelectorAll("nav a").forEach((link) => {
    const active = link.getAttribute("href") === `#${page}`;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.querySelector("nav").classList.remove("open");
  bindSimulation();
  bindPracticeUX();
  bindSpinMarker();
  bindReplayUX();
  bindTableMarkers();
  bindContactClick();
  bindAdvisor();
  bindGame3D();
}
if (app) {
  addEventListener("hashchange", render);
  render();
  const load = (path) =>
    fetch(path)
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null);
  /** Nội dung sai định dạng thì bỏ qua, không làm hỏng phần còn lại của app. */
  const useContent = (doc, validate, apply) => {
    if (!doc) return;
    const errors = validate(doc);
    if (errors.length) console.warn("Bỏ qua nội dung lỗi:", errors);
    else apply(doc);
  };
  // Server luôn trả hồ sơ, kể cả khi chưa lưu gì; không có là trang tĩnh.
  const fromServer = load("api/profile").then(async (profile) => {
    hasServer = Boolean(profile);
    return [profile, profile && (await load("api/systems"))];
  });
  Promise.all([
    fromServer,
    ...[
      "data/boso.json",
      "data/videos.json",
      "data/technique.json",
      "data/quiz.json",
    ].map(load),
  ]).then(([[profile, custom], boso, videos, technique, quiz]) => {
    if (profile) Object.assign(state, pickProfile(profile));
    useContent(boso, validateBosoDoc, (doc) => {
      state.content.systems = doc.systems;
      state.content.lessons = doc.lessons || [];
      state.content.courses = doc.courses || [];
      state.content.layouts = doc.layouts || [];
      SYSTEMS.push(...mergeBosoSystems(SYSTEMS, doc.systems));
    });
    addCustomSystems(custom);
    addCustomSystems(state.customSystems);
    useContent(videos, validateVideoDoc, (doc) => {
      state.content.videos = doc.videos;
    });
    useContent(technique, validateTechniqueDoc, (doc) => {
      state.content.technique = doc.items;
    });
    useContent(quiz, validateQuizDoc, (doc) => {
      state.content.quiz = doc.items;
    });
    render();
  });
}
function bindSimulation() {
  const resultForm = document.querySelector("#shotResultForm");
  if (!resultForm || document.querySelector("#executeShot")) return;
  resultForm.insertAdjacentHTML(
    "beforebegin",
    '<div class="simulation-panel"><span id="simulationStatus">Chưa thực hiện cú đánh</span><button type="button" class="button" id="executeShot">Thực hiện cú đánh</button><button type="button" class="button" id="nextFallbackShot" hidden disabled>Đánh tiếp từ thế cuối</button><div id="simulationDiagnostics" class="simulation-diagnostics" hidden></div></div>',
  );
  document.querySelector("#nextFallbackShot").onclick = () => {
    if (
      state.simulation.status !== "complete" ||
      !state.simulation.result?.settled
    )
      return;
    state.balls = nextShotBalls(state.simulation.result);
    state.lockedShot = null;
    state.simulation = { status: "idle", timer: null, result: null };
    render();
  };
  resultForm.querySelector("button").disabled = true;
  document.querySelector("#executeShot").addEventListener("click", () => {
    if (!state.lockedShot) return;
    clearInterval(state.simulation.timer);
    const simulation = simulateShot({ ...state.lockedShot });
    const status = document.querySelector("#simulationStatus");
    const diagnostics = document.querySelector("#simulationDiagnostics");
    const playback = {
      status: "running",
      timer: null,
      result: simulation,
      playbackTime: 0,
      speed: 1,
      startPlayback: null,
    };
    state.simulation = playback;
    let previous = performance.now();
    const paint = () => {
      const frame =
        playback.playbackTime >= simulation.durationMs / 1000
          ? simulation.frames.at(-1)
          : interpolateShot(simulation.frames, playback.playbackTime);
      if (!frame) return;
      for (const [id, x, y] of [
        ["cue", "x", "y"],
        ["one", "oneX", "oneY"],
        ["two", "twoX", "twoY"],
      ]) {
        const ball = document.querySelector(".ball." + id);
        if (ball && Number.isFinite(frame[x])) {
          ball.style.left = frame[x] + "%";
          ball.style.top = frame[y] + "%";
        }
      }
      const seek = document.querySelector("#replaySeek");
      if (seek)
        seek.value = String(
          (playback.playbackTime / (simulation.durationMs / 1000)) * 100,
        );
      const output = document.querySelector("#replayTime");
      if (output)
        output.textContent =
          Math.round(
            (playback.playbackTime / (simulation.durationMs / 1000)) * 100,
          ) + "%";
    };
    const tick = () => {
      if (!status.isConnected || state.simulation !== playback) {
        clearInterval(playback.timer);
        return;
      }
      const now = performance.now();
      playback.playbackTime = Math.min(
        simulation.durationMs / 1000,
        playback.playbackTime + ((now - previous) / 1000) * playback.speed,
      );
      previous = now;
      paint();
      if (playback.playbackTime < simulation.durationMs / 1000) return;
      clearInterval(playback.timer);
      playback.status = "complete";
      state.previousShot = structuredClone(simulation.replay);
      document.querySelector("#executeShot").disabled = false;
      document.querySelector("#nextFallbackShot").disabled =
        !simulation.settled;
      const summary = summarizeSimulation(simulation);
      status.textContent =
        "Hoàn tất: " +
        summary.collisions +
        " va chạm · " +
        summary.cushionContacts +
        " lần chạm băng";
      if (diagnostics) {
        diagnostics.hidden = false;
        diagnostics.textContent =
          "Trình tự: " + summary.sequence + " · " + summary.durationMs + " ms";
      }
      resultForm.querySelector("button").disabled = !simulation.settled;
      if (!simulation.settled && simulation.replay.runToRest)
        status.textContent = "Đã chạm giới hạn bảo vệ; bi chưa dừng.";
    };
    playback.startPlayback = (speed) => {
      clearInterval(playback.timer);
      const timeline = document.querySelector("#replayTimeline");
      if (timeline) timeline.hidden = false;
      document.querySelector("#nextFallbackShot").hidden = false;
      document.querySelector("#nextFallbackShot").disabled = true;
      document.querySelector("#executeShot").disabled = true;
      if (playback.status === "complete") playback.playbackTime = 0;
      playback.speed = speed;
      playback.status = "running";
      previous = performance.now();
      resultForm.querySelector("button").disabled = true;
      status.textContent = "Đang phát đường bi " + speed + "×…";
      playback.timer = setInterval(tick, 16);
      paint();
    };
    startWithCountdown(() => playback.startPlayback(1));
  });
}
/** 3-2-1 countdown overlay before the balls run (both 2D and 3D paths). */
function startWithCountdown(done) {
  if (state.gamification?.countdown === false) {
    done();
    return;
  }
  const host = document.querySelector(".shot-table") || app;
  if (!host) {
    done();
    return;
  }
  const overlay = document.createElement("div");
  overlay.className = "countdown-overlay";
  overlay.setAttribute("aria-live", "assertive");
  host.appendChild(overlay);
  let step = 3;
  let cancelled = false;
  const showStep = () => {
    if (cancelled || !overlay.isConnected) {
      overlay.remove();
      return;
    }
    overlay.textContent = String(step);
    overlay.classList.remove("tick");
    void overlay.offsetWidth;
    overlay.classList.add("tick");
    step -= 1;
    if (step <= 0) {
      setTimeout(() => {
        overlay.remove();
        if (!cancelled) done();
      }, 450);
      return;
    }
    setTimeout(showStep, 800);
  };
  showStep();
}
if (typeof document !== "undefined") {
  document.addEventListener(
    "click",
    (event) => {
      if (
        event.target?.id === "executeShot" &&
        game3D?.play &&
        game3D.isAvailable()
      ) {
        event.stopImmediatePropagation();
        startWithCountdown(() => game3D.play());
      }
    },
    true,
  );
}
