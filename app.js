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
  railToPoint,
  formatRailValue,
  evaluateFormulaTemplate,
  aimPointFromLabels,
  mergeBosoSystems,
  flattenBosoSystem,
  validateBosoDoc,
  updateStreak,
  streakSummary,
  createNotebookEntry,
  createNotebookSet,
  entryMatchesQuery,
} from "./ui/boso-model.mjs";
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
    video:
      "https://www.youtube.com/results?search_query=carom+billiards+plus+one+system",
  },
  {
    id: "corner-50",
    version: "1.1.0",
    name: "Góc 50",
    category: "Hệ thống góc",
    difficulty: "Trung cấp",
    diamonds: [10, 20, 30, 40, 50],
    rule: "Điểm xuất phát − điểm đến = 50",
    aim: 50,
    notes: "Tăng xoáy khi bi chủ gần băng.",
    lesson: "Đọc đường bi từ góc bàn.",
    theory: "Giữ tổng hiệu giữa điểm xuất phát và điểm đến quanh 50.",
    setup: "Đặt bi chủ gần góc, chọn đường băng dài trước.",
    execution: "Ra cơ mềm đến vừa, cue level, không giật cổ tay.",
    force: "35–50/100",
    english: "Ép phê cùng bên 2–3, retro 0–1",
    errors: "Đổi tốc độ quá nhiều giữa các thế; ngắm sai mặt băng.",
    drill: "8 thế góc, mỗi thế đánh 3 lực và so sánh độ mở.",
    video:
      "https://www.youtube.com/results?search_query=carom+billiards+50+system",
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
    video:
      "https://www.youtube.com/results?search_query=carom+billiards+parallel+system",
  },
  {
    id: "plus-two",
    version: "1.0.0",
    name: "Plus Two",
    category: "Điều bi 3 băng",
    difficulty: "Trung cấp",
    diamonds: [0, 10, 20, 30, 40],
    rule: "Điểm xuất phát + 2 = điểm ngắm",
    aim: 36,
    notes: "Dùng khi đường bi cần mở góc sau băng đầu.",
    lesson: "Mở góc có kiểm soát bằng ép phê thuận.",
    theory: "Cộng hai đơn vị cho thế có khoảng cách băng đầu dài.",
    setup: "Bi chủ cách băng tối thiểu 1 diamond; bi đích không sát băng.",
    execution: "Lực 50–65%, xuyên cơ dứt khoát, không nâng cơ.",
    force: "50–65/100",
    english: "Ép phê thuận 2–3, retro 0",
    errors: "Cộng sai đơn vị khi đổi hướng; ép phê quá lớn.",
    drill: "12 thế đổi hướng, ghi riêng băng đầu và băng thứ ba.",
    video:
      "https://www.youtube.com/results?search_query=carom+billiards+plus+two+system",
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
    video:
      "https://www.youtube.com/results?search_query=three+cushion+short+long+long+system",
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
    video:
      "https://www.youtube.com/results?search_query=carom+billiards+rail+first+shot",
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
    video:
      "https://www.youtube.com/results?search_query=carom+billiards+follow+stun+control",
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
    video:
      "https://www.youtube.com/results?search_query=carom+billiards+safety+defense",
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
const videos = [
  {
    title: "Plus One: đọc điểm ngắm",
    system: "Plus One",
    duration: "08:42",
    url: "https://www.youtube.com/results?search_query=carom+billiards+plus+one+system",
    stops: [
      { time: "0:42", label: "Tư thế vào cơ" },
      { time: "3:18", label: "Tính điểm ngắm" },
      { time: "6:55", label: "Bài tập 10 bi" },
    ],
  },
  {
    title: "Góc 50 trong thực chiến",
    system: "Góc 50",
    duration: "12:10",
    url: "https://www.youtube.com/results?search_query=carom+billiards+50+system",
    stops: [
      { time: "1:10", label: "Vị trí bi" },
      { time: "5:20", label: "Hiệu chỉnh xoáy" },
      { time: "9:40", label: "Phân tích lỗi" },
    ],
  },
  {
    title: "Follow và stun để điều bi",
    system: "Follow / Stun",
    duration: "09:25",
    url: "https://www.youtube.com/results?search_query=carom+billiards+follow+stun+control",
    stops: [
      { time: "0:55", label: "Đầu bi tự nhiên" },
      { time: "4:05", label: "Stun giữ vùng" },
      { time: "7:40", label: "Chọn lực" },
    ],
  },
  {
    title: "Băng trước khi bi bị che",
    system: "Chạm băng trước",
    duration: "11:08",
    url: "https://www.youtube.com/results?search_query=carom+billiards+rail+first+shot",
    stops: [
      { time: "1:22", label: "Đọc nút băng" },
      { time: "5:46", label: "Độ dày mỏng" },
      { time: "9:12", label: "Điều bi" },
    ],
  },
];
const drills = [
  {
    id: "foundation",
    name: "Nhịp cơ & điểm chạm",
    level: "Cơ bản",
    goal: "10 cơ thẳng, lực vừa, giữ đầu cơ 2 giây",
    focus: "Tư thế và nhịp ra cơ",
  },
  {
    id: "diamond",
    name: "Plus One 3 băng",
    level: "Trung cấp",
    goal: "10 lần tính điểm và kiểm tra đường bi",
    focus: "Điểm ngắm và lực",
  },
  {
    id: "position",
    name: "Điều bi vòng sau",
    level: "Nâng cao",
    goal: "8/10 lần bi chủ về nửa bàn thuận",
    focus: "Điều bi và xoáy",
  },
  {
    id: "pressure",
    name: "Routine thi đấu",
    level: "Thi đấu",
    goal: "5 cơ có pre-shot routine 20 giây",
    focus: "Quy trình và tâm lý",
  },
];
const stored = (key, fallback) =>
  typeof localStorage === "undefined"
    ? fallback
    : JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
const state = {
  query: "",
  view: "home",
  selectedSystem: SYSTEMS[0],
  selectedPattern: patterns[0],
  balls: {
    cue: { x: 18, y: 52 },
    one: { x: 70, y: 34 },
    two: { x: 82, y: 70 },
  },
  bookmarks: stored("3c-bookmarks", []),
  progress: stored("3c-progress", {}),
  attempts: stored("3c-attempts", []),
  shots: stored("3c-shots", []),
  review: stored("3c-review", { url: "", title: "", markers: [] }),
  tableProfile: stored("3c-table-profile", {
    table: "Tournament 3C",
    clothSpeed: 5,
    cue: "12mm medium",
  }),
  trainingTarget: stored("3c-training-target", "Ổn định đường bi 3 băng"),
  notebook: stored("3c-notebook", { sets: [], entries: [] }),
  gamification: stored("3c-gamification", {
    streak: { current: 0, best: 0, lastDay: null },
    countdown: true,
    counters: { shots: 0, scores: 0, examplesPlayed: 0, lessonsDone: 0 },
  }),
  boso: { systems: [], lessons: [] },
  lessonFilter: "",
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
const save = () => {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem("3c-bookmarks", JSON.stringify(state.bookmarks));
  localStorage.setItem("3c-progress", JSON.stringify(state.progress));
  localStorage.setItem("3c-attempts", JSON.stringify(state.attempts));
  localStorage.setItem("3c-shots", JSON.stringify(state.shots));
  localStorage.setItem("3c-review", JSON.stringify(state.review));
  localStorage.setItem("3c-table-profile", JSON.stringify(state.tableProfile));
  localStorage.setItem(
    "3c-training-target",
    JSON.stringify(state.trainingTarget),
  );
  localStorage.setItem("3c-notebook", JSON.stringify(state.notebook));
  localStorage.setItem(
    "3c-gamification",
    JSON.stringify(state.gamification),
  );
  fetch("/api/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bookmarks: state.bookmarks,
      progress: state.progress,
      attempts: state.attempts,
      shots: state.shots,
      review: state.review,
      tableProfile: state.tableProfile,
      trainingTarget: state.trainingTarget,
      notebook: state.notebook,
      gamification: state.gamification,
    }),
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
function tableMarkup({ interactive = false, preview = false, boso = null } = {}) {
  let b = state.balls;
  const route = preview
    ? buildShotPreview({ balls: b, ...state.shotDraft })
    : { points: [b.cue, { x: 38, y: 20 }, { x: 68, y: 78 }, b.one] };
  const line = route.points.map((point) => `${point.x},${point.y}`).join(" ");
  const marker =
    preview && route.contactPoint
      ? `<button class="contact-marker" data-contact-marker="true" style="left:${route.contactPoint.x}%;top:${route.contactPoint.y}%" aria-label="Điểm chạm trên bi mục tiêu">＋</button>`
      : "";
  const railLabels = boso?.railLabels
    ? boso.railLabels
        .map((label) => {
          const point = railToPoint(label.rail, label.position);
          if (!point) return "";
          const meta = roleMeta(label.roleId ?? label.role);
          return `<span class="rail-label ${meta.cls}" style="left:${point.x}%;top:${point.y}%" title="${meta.name}">${escape(formatRailValue(Number(label.value)))}</span>`;
        })
        .join("")
    : "";
  const aimMark =
    boso && state.shotDraft.aimPoint
      ? `<span class="rail-label role-aim aim-mark" style="left:${state.shotDraft.aimPoint.x}%;top:${state.shotDraft.aimPoint.y}%" title="Điểm ngắm">◎</span>`
      : "";
  return `<div class="table-wrap"><div class="table ${interactive ? "interactive" : ""}" id="tableSurface" aria-label="Bàn billiards 3C">${[0, 10, 20, 30, 40, 50].map(diamond).join("")}<div class="rail top"></div><div class="rail bottom"></div>${railLabels}${Object.entries(
    b,
  )
    .map(
      ([id, p]) =>
        `<button class="ball ${id}" data-ball="${id}" style="left:${p.x}%;top:${p.y}%" aria-label="Bi ${id === "cue" ? "chủ" : id === "one" ? "1" : "2"}"></button>`,
    )
    .join(
      "",
    )}${marker}${aimMark}<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="route"><polyline id="shotRoute" points="${line}"/></svg></div>${interactive ? '<p class="hint">Kéo bi để thử thế. Click bi mục tiêu trên bàn 3D để chọn chạm mỏng hoặc dày.</p>' : ""}</div>`;
}
function layout(content) {
  app.innerHTML = `<section class="search"><input id="globalSearch" value="${escape(state.query)}" placeholder="Tìm thế bi, bộ số, bài học…"/><span>⌕</span></section>${content}`;
  bindCommon();
}
function home() {
  const streak = streakSummary(
    state.gamification.streak,
    new Date().toISOString().slice(0, 10),
  );
  layout(
    `<section class="hero"><div><p class="eyebrow">BILLIARDS CAROM 3 BĂNG</p><h1>Đọc bàn. Tính đường.<br/><em>Ghi điểm có chủ đích.</em></h1><p>Huấn luyện 3C theo bộ số và video — từ thế bi đến bài tập mỗi ngày.</p><a class="button" href="#learn">Bắt đầu học →</a></div>${tableMarkup()}</section><section class="stats"><div><b>${SYSTEMS.length}</b><span>Diamond systems</span></div><div><b>${patterns.length}</b><span>Thế bi mẫu</span></div><div><b>${state.attempts.length}</b><span>Lần luyện tập</span></div><div><b>🔥 ${streak.current}</b><span>Streak ngày tập</span></div></section><section><div class="section-title"><div><p class="eyebrow">LỘ TRÌNH HÔM NAY</p><h2>Chọn một đường cơ</h2></div><a href="#library">Xem thư viện →</a></div><div class="grid cards">${patterns.map((p) => patternCard(p)).join("")}</div></section>`,
  );
}
function patternCard(p) {
  return `<article class="card pattern-card"><div class="mini-table"><i style="left:${p.cue.x}%;top:${p.cue.y}%"></i><i style="left:${p.one.x}%;top:${p.one.y}%"></i><i style="left:${p.two.x}%;top:${p.two.y}%"></i></div><p class="eyebrow">${p.level}</p><h3>${p.name}</h3><p>${p.description}</p><button data-pattern="${p.id}" class="text-button">Mở thế bi →</button></article>`;
}
function lessonBlock(system) {
  return `<div class="lesson-grid"><section><p class="eyebrow">LÝ THUYẾT</p><h3>Đọc hệ thống</h3><p>${system.theory || system.lesson}</p></section><section><p class="eyebrow">THIẾT LẬP</p><h3>Trước khi vào cơ</h3><p>${system.setup || "Xác định bi chủ, bi mục tiêu và băng đầu trước khi chọn lực."}</p></section><section><p class="eyebrow">THỰC HIỆN</p><h3>Nhịp và đường cơ</h3><p>${system.execution || "Giữ cue level, ra cơ xuyên ổn định và kết thúc đầu cơ trên đường ngắm."}</p></section><section><p class="eyebrow">THÔNG SỐ GỢI Ý</p><h3>${system.force || "Lực vừa"}</h3><p>${system.english || "Ép phê trung tính trước, chỉ tăng khi cần hiệu chỉnh."}</p></section></div><div class="lesson-callouts"><div><b>Sai số thường gặp</b><span>${system.errors || system.notes}</span></div><div><b>Bài tập chuẩn hóa</b><span>${system.drill || "Lặp lại 10 thế, ghi diamond và vị trí bi chủ sau cú đánh."}</span></div></div>`;
}
const ROLE_META = {
  startPoint: { name: "Xuất phát", cls: "role-start" },
  aimPoint: { name: "Ngắm", cls: "role-aim" },
  arrivalPoint: { name: "Đến", cls: "role-arrival" },
};
const roleMeta = (roleId) =>
  ROLE_META[roleId] || { name: roleId, cls: "role-other" };
function renderRailLabels(system) {
  if (!system?.railLabels?.length) return "";
  const groups = new Map();
  for (const label of system.railLabels) {
    const roleId = label.roleId ?? label.role;
    if (!groups.has(roleId)) groups.set(roleId, []);
    groups.get(roleId).push(label);
  }
  return `<div class="rail-labels">${[...groups.entries()]
    .map(([roleId, labels]) => {
      const meta = roleMeta(roleId);
      return `<div class="rail-label-group ${meta.cls}"><b>${meta.name}</b>${labels
        .map(
          (label) =>
            `<span title="${label.rail} · diamond ${label.position}">${escape(
              formatRailValue(Number(label.value)),
            )}</span>`,
        )
        .join("")}</div>`;
    })
    .join("")}</div>`;
}
function renderFormulaStrip(system) {
  if (!system?.formulaTemplate) return "";
  const values = state.formulaValues[system.id] || {};
  const tokens = system.formulaTemplate.map((token) => {
    if (token.kind === "operator") {
      const opChar = { "-": "−", "−": "−" }[token.op] || token.op;
      return `<span class="formula-op">${opChar}</span>`;
    }
    const inline = token.value !== undefined;
    const current = inline ? token.value : (values[token.roleId] ?? "");
    return `<label class="formula-value"><input data-formula="${system.id}" data-role="${token.roleId}" value="${escape(String(current))}" ${inline ? "readonly" : ""} inputmode="decimal" aria-label="${roleMeta(token.roleId).name}"/>${inline ? "" : `<small>${roleMeta(token.roleId).name}</small>`}</label>`;
  });
  const evaluation = evaluateFormulaTemplate(system.formulaTemplate, values);
  const solvedRoleId = evaluation.ok ? evaluation.solved : null;
  const aimPoint =
    evaluation.ok && solvedRoleId
      ? aimPointFromLabels(
          system.railLabels,
          solvedRoleId,
          String(Math.round(evaluation.result * 100) / 100),
        )
      : null;
  return `<div class="formula-strip"><div class="formula-tokens">${tokens.join("")}</div><div class="formula-result">${
    evaluation.ok
      ? `= <b>${formatRailValue(evaluation.result)}</b>${
          aimPoint ? ` · điểm ${roleMeta(solvedRoleId).name} trên ${aimPoint.x === 0 || aimPoint.x === 100 ? "băng ngắn" : "băng dài"} <b>${aimPoint.x === 0 || aimPoint.x === 100 ? Math.round((aimPoint.y / 100) * 4 * 10) / 10 : Math.round((aimPoint.x / 100) * 8 * 10) / 10} diamond</b>` : ""
        }<button class="button ghost" data-use-boso="${system.id}" ${aimPoint ? "" : "hidden"}>Dùng thế này →</button>`
      : `<span class="formula-warning">${escape(evaluation.error)}</span>`
  }</div></div>`;
}
function bosoExamplesFor(systemId) {
  const system = state.boso.systems.find((s) => s.id === systemId);
  return system?.examples || [];
}
function renderExampleCard(example, system) {
  const result = example.expected?.scored
    ? `✓ ${example.expected.cushions} băng · có điểm`
    : "✓ đã xác minh";
  return `<article class="card example-card" data-example="${example.id}"><div class="mini-table">${Object.entries(
    example.balls,
  )
    .map(
      ([id, point]) =>
        `<i class="mini-${id}" style="left:${point.x}%;top:${point.y}%"></i>`,
    )
    .join("")}${
    example.aimPoint
      ? `<i class="mini-aim" style="left:${example.aimPoint.x}%;top:${example.aimPoint.y}%"></i>`
      : ""
  }</div><p class="eyebrow">${system.name}</p><h3>${escape(example.name)}</h3><p>${escape(example.notes || "")}</p><div class="example-meta"><span class="verify-badge">${result}</span><span>Ép phê ${example.shot.side} · lực ${example.shot.force}</span></div><div class="example-actions"><button data-play-example="${example.id}" class="button ghost">▶ Xem bi chạy</button><button data-load-example="${example.id}" class="text-button">Luyện thế này →</button></div><div class="example-player" hidden></div></article>`;
}
function renderLessonBlocks(lesson) {
  const blocks = lesson.blocks
    .map((block) => {
      if (block.kind === "text")
        return `<section class="lesson-text"><h3>${escape(block.heading || "")}</h3><p>${escape(block.body || "")}</p></section>`;
      if (block.kind === "diagram")
        return `<figure class="lesson-diagram"><div class="mini-table large">${Object.entries(
          block.balls || {},
        )
          .map(
            ([id, point]) =>
              `<i class="mini-${id}" style="left:${point.x}%;top:${point.y}%"></i>`,
          )
          .join("")}${
          block.aimPoint
            ? `<i class="mini-aim" style="left:${block.aimPoint.x}%;top:${block.aimPoint.y}%"></i>`
            : ""
        }</div><figcaption>${escape(block.caption || "")}</figcaption></figure>`;
      if (block.kind === "callout")
        return `<aside class="callout ${block.variant === "warning" ? "warning" : "tip"}">${escape(block.body || "")}</aside>`;
      return "";
    })
    .join("");
  return `<article class="card lesson-entry"><p class="eyebrow">${lesson.category}</p><h3>${escape(lesson.title)}</h3><p>${escape(lesson.summary || "")}</p><div class="lesson-blocks">${blocks}</div><button data-complete="lesson-${lesson.id}" class="text-button">${state.progress[`lesson-${lesson.id}`] ? "✓ Đã học" : "Đánh dấu đã học"}</button></article>`;
}
function learn() {
  const selected = state.selectedSystem;
  const isBoso = Boolean(selected?.railLabels);
  const examples = isBoso ? bosoExamplesFor(selected.id) : [];
  const bosoLesson = isBoso ? selected : null;
  const bosoTheory = bosoTheoryBlock(bosoLesson);
  const lessonsSection =
    state.boso.lessons.length > 0 ? lessonsMarkup() : "";
  layout(
    `<section class="page-head learn-head"><p class="eyebrow">HỌC VIỆN 3C · ${SYSTEMS.length} HỆ THỐNG</p><h1>Học như một tay cơ chuyên nghiệp</h1><p>Từ lý thuyết diamond đến nhịp cơ, lực, ép phê và điều bi. Mỗi bài có mục tiêu đo được, lỗi thường gặp và video minh họa để xem trước khi xuống cơ.</p><div class="learn-metrics"><span><b>${SYSTEMS.length}</b> bộ số có giáo trình</span><span><b>${videos.length}</b> video theo mốc thời gian</span><span><b>4</b> cấp độ luyện</span></div></section><div class="learn-layout"><aside class="system-list"><div class="system-list-title"><b>Chọn giáo trình</b><small>Nhập môn → Thi đấu</small></div>${SYSTEMS.map((s) => `<button data-system="${s.id}" class="system ${s.id === selected.id ? "active" : ""}"><span>${s.difficulty}</span><b>${s.name}</b><small>${s.category} · v${s.version}${s.railLabels ? " · ◆ bộ số" : ""}</small></button>`).join("")}</aside><article class="system-detail"><div class="detail-head"><div><p class="eyebrow">${selected.category} · ${selected.difficulty} · v${selected.version}</p><h2>${selected.name}</h2><p class="detail-subtitle">${selected.description || selected.lesson}</p></div><button data-bookmark="${selected.id}" class="bookmark">${state.bookmarks.includes(selected.id) ? "★ Đã lưu" : "☆ Lưu"}</button></div><div class="system-meta"><span><b>Diamond</b>${selected.diamonds.join(" · ")}</span><span><b>Điểm ngắm</b>${selected.aim}</span><span><b>Thời lượng</b>25–35 phút</span></div>${tableMarkup({ boso: selected })}${isBoso ? `${renderRailLabels(selected)}${renderFormulaStrip(selected)}${bosoTheory}` : ""}<div class="formula"><span>CÔNG THỨC</span>${selected.rule}</div>${lessonBlock(selected)}${examples.length ? `<div class="examples-section"><div class="section-title"><div><p class="eyebrow">VÍ DỤ THẾ BI · XÁC MINH BẰNG ENGINE</p><h2>Xem bi chạy rồi luyện lại</h2></div></div><div class="grid cards">${examples.map((example) => renderExampleCard(example, selected)).join("")}</div></div>` : ""}<div class="actions"><button data-complete="${selected.id}" class="button">${state.progress[selected.id] ? "✓ Đã hoàn thành" : "Đánh dấu đã học"}</button><a href="#practice" class="button ghost">Luyện bài này</a></div></article></div>${lessonsSection}<section class="video-section"><div class="section-title"><div><p class="eyebrow">VIDEO LEARNING · CÓ MỐC THỜI GIAN</p><h2>Xem đúng khoảnh khắc cần sửa</h2><p>Video mở trong YouTube; các mốc giúp đi thẳng đến tư thế, điểm ngắm và bài tập.</p></div></div><div class="grid cards video-grid">${videos.map((v, i) => `<article class="card video"><a class="video-thumb" href="${v.url}" target="_blank" rel="noreferrer" aria-label="Mở video ${v.title}">▶<span>${v.duration}</span></a><p class="eyebrow">${v.system}</p><h3>${v.title}</h3><p class="video-caption">${v.stops.length} mốc hướng dẫn · thực hành ngay trên bàn 3D</p><div class="timestamps">${v.stops.map((s) => `<button data-video="${i}" data-time="${s.time}"><b>${s.time}</b>${s.label}</button>`).join("")}</div></article>`).join("")}</div></section>`,
  );
  bindBosoUI();
}
function bosoTheoryBlock(system) {
  if (!system?.lesson?.theory) return "";
  return `<div class="boso-theory"><p class="eyebrow">CÁCH DÙNG HỆ</p><p>${escape(system.lesson.theory)}</p></div>`;
}
function lessonsMarkup() {
  const categories = ["Hệ thống", "Né đá", "Gài sườn", "Tips"];
  const filtered = state.lessonFilter
    ? state.boso.lessons.filter(
        (lesson) => lesson.category === state.lessonFilter,
      )
    : state.boso.lessons;
  return `<section class="lessons-section"><div class="section-title"><div><p class="eyebrow">BÀI HỌC</p><h2>Đọc trước khi xuống cơ</h2></div></div><div class="tags"><button data-lesson-filter="">Tất cả</button>${categories
    .map(
      (category) =>
        `<button data-lesson-filter="${category}" class="${state.lessonFilter === category ? "active" : ""}">${category}</button>`,
    )
    .join("")}</div><div class="grid cards">${filtered
    .map(renderLessonBlocks)
    .join("") || "<p>Chưa có bài học trong mục này.</p>"}</div></section>`;
}
function bindBosoUI() {
  document.querySelectorAll("[data-formula]").forEach((input) =>
    input.addEventListener("change", () => {
      const systemId = input.dataset.formula;
      const roleId = input.dataset.role;
      if (!state.formulaValues[systemId]) state.formulaValues[systemId] = {};
      state.formulaValues[systemId][roleId] = input.value.trim();
      learn();
    }),
  );
  document.querySelectorAll("[data-use-boso]").forEach((button) => {
    button.onclick = () => {
      const system = state.boso.systems.find((s) => s.id === button.dataset.useBoso);
      if (!system) return;
      const values = state.formulaValues[system.id] || {};
      const evaluation = evaluateFormulaTemplate(
        system.formulaTemplate,
        values,
      );
      if (!evaluation.ok || !evaluation.solved) return;
      const point = aimPointFromLabels(
        system.railLabels,
        evaluation.solved,
        String(Math.round(evaluation.result * 100) / 100),
      );
      if (!point) return;
      state.shotDraft.aimPoint = point;
      if (system.english) {
        state.shotDraft.english = system.english.side;
        state.shotDraft.vertical = system.english.vertical;
      }
      toast(`Đã áp dụng hệ ${system.name}. Mở Luyện tập để đánh.`);
      location.hash = "#practice";
    };
  });
  document
    .querySelectorAll("[data-play-example]")
    .forEach((button) => (button.onclick = () => playExample(button.dataset.playExample)));
  document
    .querySelectorAll("[data-load-example]")
    .forEach(
      (button) => (button.onclick = () => loadExampleIntoPractice(button.dataset.loadExample)),
    );
  document.querySelectorAll("[data-lesson-filter]").forEach(
    (button) =>
      (button.onclick = () => {
        state.lessonFilter = button.dataset.lessonFilter;
        learn();
      }),
  );
}
function bosoExampleById(id) {
  for (const system of state.boso.systems) {
    const example = (system.examples || []).find((e) => e.id === id);
    if (example) return { example, system };
  }
  return null;
}
function loadExampleIntoPractice(exampleId) {
  const found = bosoExampleById(exampleId);
  if (!found) return;
  const { example } = found;
  state.balls = structuredClone(example.balls);
  state.practiceOrigin = structuredClone(example.balls);
  const { side, ...rest } = example.shot;
  Object.assign(state.shotDraft, rest, { english: side, aimPoint: example.aimPoint });
  state.lockedShot = null;
  state.previousShot = null;
  location.hash = "#practice";
}
function playExample(exampleId) {
  const found = bosoExampleById(exampleId);
  if (!found) return;
  const { example } = found;
  const host = document.querySelector(`[data-example="${exampleId}"] .example-player`);
  if (!host) return;
  const { side, ...rest } = example.shot;
  let simulation;
  try {
    simulation = simulatePhysicsShot({
      balls: structuredClone(example.balls),
      ...rest,
      english: side,
      aimPoint: example.aimPoint,
      ...CURRENT_SHOT,
      ...WORLD_PHYSICS,
    });
  } catch {
    toast("Không mô phỏng được ví dụ này.");
    return;
  }
  host.hidden = false;
  host.innerHTML = `<div class="table example-table"><div class="rail top"></div><div class="rail bottom"></div>${Object.entries(
    example.balls,
  )
    .map(
      ([id, point]) =>
        `<span class="ball ${id}" style="left:${point.x}%;top:${point.y}%"></span>`,
    )
    .join("")}<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="route"><polyline points=""/></svg></div><p class="example-status">Đang chạy…</p>`;
  const [cueEl, oneEl, twoEl] = [
    host.querySelector(".ball.cue"),
    host.querySelector(".ball.one"),
    host.querySelector(".ball.two"),
  ];
  const polyline = host.querySelector("polyline");
  const status = host.querySelector(".example-status");
  let playbackTime = 0;
  let previous = performance.now();
  const duration = Math.min(simulation.durationMs / 1000, 20);
  const route = [
    example.balls.cue,
    example.aimPoint,
    ...(simulation.events
      .filter((event) => event.type === "cushion")
      .slice(1)
      .map((event) => event.at)
      .filter(Boolean)),
  ];
  polyline.setAttribute(
    "points",
    route.map((p) => `${p.x},${p.y}`).join(" "),
  );
  const timer = setInterval(() => {
    if (!host.isConnected) {
      clearInterval(timer);
      return;
    }
    const now = performance.now();
    playbackTime = Math.min(duration, playbackTime + (now - previous) / 1000);
    previous = now;
    const frame = interpolateShot(simulation.frames, playbackTime);
    if (frame && cueEl && Number.isFinite(frame.x)) {
      cueEl.style.left = frame.x + "%";
      cueEl.style.top = frame.y + "%";
      if (oneEl) {
        oneEl.style.left = frame.oneX + "%";
        oneEl.style.top = frame.oneY + "%";
      }
      if (twoEl) {
        twoEl.style.left = frame.twoX + "%";
        twoEl.style.top = frame.twoY + "%";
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
function table() {
  layout(
    `<section class="page-head"><p class="eyebrow">3C TABLE LAB</p><h1>Bàn 2D tương tác</h1><p>Di chuyển các bi để hình dung góc đánh; đây là công cụ trực quan, không thay thế mô phỏng vật lý chuyên sâu.</p></section><section class="lab">${tableMarkup({ interactive: true })}<aside><h2>${state.selectedSystem.name}</h2><p>${state.selectedSystem.rule}</p><label>Lực cơ <input id="power" type="range" min="1" max="10" value="5"/></label><label>English <input id="english" type="range" min="-5" max="5" value="1"/></label><button id="resetTable" class="button">Đặt lại thế bi</button></aside></section>`,
  );
  bindDrag();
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
      `<section class="page-head"><p class="eyebrow">SỔ TAY CƠ THỦ</p><h1>Những thế bi của bạn</h1><p>Lưu thế bi, ghi chú và xem lại bi chạy bất cứ lúc nào.</p></section><div class="tabs"><button data-library-tab="patterns">Thế bi mẫu</button><button data-library-tab="examples">Ví dụ bộ số</button><button data-library-tab="notebook" class="active">Sổ tay (${entries.length})</button></div><section class="card notebook-panel"><form id="notebookForm"><label>Tên thế bi<input name="name" required placeholder="Ví dụ: Thế mỏng 3 băng"/></label><label>Bộ<input name="setId" list="notebookSets" placeholder="Chọn hoặc nhập bộ mới"/><datalist id="notebookSets">${sets.map((set) => `<option value="${set.id}">${escape(set.name)}</option>`).join("")}</datalist></label><label>Tags (cách nhau bằng dấu phẩy)<input name="tags" placeholder="mỏng, 3 băng"/></label><label>Ghi chú<textarea name="note" placeholder="Kỹ thuật, lực, ép phê…"></textarea></label><button class="button">Lưu thế bi hiện tại vào sổ tay</button></form></section>${entries.length ? `<div class="notebook-sets">${[...grouped.entries()]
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
    const all = state.boso.systems.flatMap((system) =>
      (system.examples || []).map((example) => ({ example, system })),
    );
    const filtered = all.filter(
      ({ example, system }) =>
        !q ||
        `${example.name} ${system.name} ${(example.tags || []).join(" ")}`
          .toLowerCase()
          .includes(q),
    );
    layout(
      `<section class="page-head"><p class="eyebrow">VÍ DỤ BỘ SỐ</p><h1>Thế bi chuẩn đã xác minh</h1><p>${filtered.length} ví dụ được engine xác nhận ghi điểm.</p></section><div class="tabs"><button data-library-tab="patterns">Thế bi mẫu</button><button data-library-tab="examples" class="active">Ví dụ bộ số</button><button data-library-tab="notebook">Sổ tay (${(state.notebook.entries || []).length})</button></div><div class="grid cards">${filtered.map(({ example, system }) => renderExampleCard(example, system)).join("") || "<p>Chưa tìm thấy ví dụ phù hợp.</p>"}</div>`,
    );
    bindBosoUI();
    return;
  }
  const list = patterns.filter(
    (p) => !q || `${p.name} ${p.tags.join(" ")}`.toLowerCase().includes(q),
  );
  layout(
    `<section class="page-head"><p class="eyebrow">SHOT LIBRARY</p><h1>Thư viện thế bi</h1><p>${list.length} thế bi có thể lọc theo tên hoặc kỹ thuật.</p></section><div class="tabs"><button data-library-tab="patterns" class="active">Thế bi mẫu</button><button data-library-tab="examples">Ví dụ bộ số</button><button data-library-tab="notebook">Sổ tay (${(state.notebook.entries || []).length})</button></div><div class="tags"><button data-filter="">Tất cả</button>${["mỏng", "3 băng", "xoáy", "điều bi", "hồi"].map((x) => `<button data-filter="${x}">#${x}</button>`).join("")}</div><div class="grid cards">${list.map(patternCard).join("") || "<p>Chưa tìm thấy thế bi phù hợp.</p>"}</div>`,
  );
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
function bindNotebook() {
  document.querySelectorAll("[data-library-tab]").forEach(
    (button) =>
      (button.onclick = () => {
        state.libraryTab = button.dataset.libraryTab;
        library();
      }),
  );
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
        shot: state.previousShot
          ? { english: state.previousShot.english, vertical: state.previousShot.vertical, force: state.previousShot.force, delivery: state.previousShot.delivery }
          : null,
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
  let simulation;
  try {
    simulation = simulatePhysicsShot({
      balls: structuredClone(entry.balls),
      ...rest,
      english: side ?? 0,
      ...CURRENT_SHOT,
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
function practice() {
  if (!state.practiceOrigin)
    state.practiceOrigin = structuredClone(state.balls);
  const draft = state.shotDraft;
  const preview = buildShotPreview({ balls: state.balls, ...draft });
  const streak = streakSummary(state.gamification.streak, new Date().toISOString().slice(0, 10));
  layout(
    `<section class="page-head practice-head"><h1>Luyện tập 3C</h1><p>Chọn điểm chạm, chỉnh cú đánh và xem đường bi ngay trên bàn.</p><span class="streak-chip" title="Số ngày tập liên tiếp">🔥 streak ${streak.current}</span></section><section class="shot-layout"><article class="card shot-table">${tableMarkup({ interactive: true, preview: true })}<div id="previewMeta" class="preview-meta">${preview.warnings.length ? preview.warnings.map((w) => `<span>⚠ ${w}</span>`).join("") : `✓ Dự đoán đường cơ ~${preview.travel} đơn vị`}</div></article><aside class="card shot-controls"><h2>Thông số cú đánh</h2><label>Ép phê trái / phải <output id="englishValue">${draft.english}</output><input data-shot="english" type="range" min="-5" max="5" value="${draft.english}"/></label><label>Retro / đầu bi <output id="verticalValue">${draft.vertical}</output><input data-shot="vertical" type="range" min="-5" max="5" value="${draft.vertical}"/></label><label>Lực đánh <output id="forceValue">${draft.force}/100</output><input data-shot="force" type="range" min="1" max="100" value="${draft.force}"/></label><label>Cách ra cơ <select data-shot="delivery"><option ${draft.delivery === "Mềm" ? "selected" : ""}>Mềm</option><option ${draft.delivery === "Vừa" ? "selected" : ""}>Vừa</option><option ${draft.delivery === "Xuyên cơ" ? "selected" : ""}>Xuyên cơ</option></select></label><label>Điểm ngắm Diamond <output id="aimValue">${draft.aim}</output><input data-shot="aim" type="range" min="0" max="50" step="1" value="${draft.aim}"/></label><button class="button" id="lockShot">Khóa thông số cú đánh</button>${state.lockedShot ? `<div class="locked-shot">✓ Đã khóa: ép phê ${state.lockedShot.english}, lực ${state.lockedShot.force}/100, ${state.lockedShot.delivery}</div>` : ""}</aside></section>${state.lockedShot ? `<section class="card result-card"><p class="eyebrow">SAU KHI ĐÁNH</p><h2>Ghi kết quả lượt bi</h2><form id="shotResultForm"><label>Kết quả <select name="outcome"><option value="score">Có điểm — đủ 3 băng</option><option value="position">Có điểm, điều bi chưa đạt</option><option value="miss">Trượt / thiếu đường</option></select></label><label>Ghi chú kỹ thuật<textarea name="note" placeholder="Ví dụ: bi chủ chạy dài do ép phê phải nhiều."></textarea></label><div class="result-actions"><button class="button">Lưu lượt bi</button><button type="button" class="button ghost" id="saveToNotebook">Lưu vào sổ tay</button></div><form id="notebookQuickSave" hidden><label>Tên thế bi<input name="name" required placeholder="Thế mỏng 3 băng"/></label><label>Bộ<input name="setId" list="practiceSets" placeholder="Bộ của tôi"/><datalist id="practiceSets">${(state.notebook.sets || []).map((set) => `<option value="${set.id}">${escape(set.name)}</option>`).join("")}</datalist></label><label>Tags<input name="tags" placeholder="mỏng, 3 băng"/></label><button class="button">Lưu vào sổ tay</button></form></section>` : ""}`,
  );
  bindPractice();
}
function analytics() {
  const summary = performanceSummary(state.attempts);
  const calibration = calibrationSummary(state.shots);
  const recommended =
    summary.average < 70
      ? drills[0]
      : summary.average < 85
        ? drills[1]
        : drills[2];
  const recent = state.attempts.slice(-6);
  layout(
    `<section class="page-head"><p class="eyebrow">PLAYER ANALYTICS</p><h1>Phân tích hiệu suất</h1><p>Đọc chất lượng buổi tập để chọn đúng bài, không chỉ nhìn vào số giờ trên bàn.</p></section><section class="stats"><div><b>${summary.average || "—"}</b><span>Điểm trung bình</span></div><div><b>${summary.consistency || "—"}${summary.count ? "%" : ""}</b><span>Độ ổn định</span></div><div><b>${summary.best || "—"}</b><span>Điểm tốt nhất</span></div></section><section class="analytics-grid"><article class="card"><p class="eyebrow">MỨC HIỆN TẠI</p><h2>${summary.level}</h2><p>${summary.count ? `Dựa trên ${summary.count} lượt đã lưu.` : "Hoàn thành lượt chấm đầu tiên để tạo baseline."}</p><label>Mục tiêu luyện tập<input id="trainingTarget" value="${escape(state.trainingTarget)}"/></label><button class="button" id="saveTarget">Lưu mục tiêu</button></article><article class="card"><p class="eyebrow">KHUYẾN NGHỊ TIẾP THEO</p><h2>${recommended.name}</h2><p><b>${recommended.goal}</b></p><p>${recommended.focus}</p><a class="button ghost" href="#practice">Mở drill</a></article></section><section class="card calibration"><p class="eyebrow">ENGINE CALIBRATION</p><h2>Độ tin cậy đường dự đoán</h2><p>${calibration.count ? `Đã đo ${calibration.count} shot · lệch trung bình ${calibration.averageOffset} băng · tin cậy ${calibration.confidence}%.` : "Hãy ghi độ lệch sau mỗi shot để hiệu chỉnh engine."}</p><strong>${calibration.correction}</strong></section><section class="card trend"><h2>Xu hướng 6 lượt gần nhất</h2>${recent.length ? `<div class="bars">${recent.map((item) => `<div><span style="height:${Math.max(8, item.score)}%"></span><small>${item.score}</small></div>`).join("")}</div>` : "<p>Chưa có dữ liệu. Sau mỗi buổi, chấm độ chính xác, đường bi và điều bi để xem xu hướng.</p>"}</section>`,
  );
  document.querySelector("#saveTarget").onclick = () => {
    state.trainingTarget =
      document.querySelector("#trainingTarget").value.trim() ||
      state.trainingTarget;
    save();
    toast("Đã lưu mục tiêu luyện tập");
  };
}
function review() {
  const embed = normalizeVideoUrl(state.review.url);
  const markers = state.review.markers || [];
  layout(
    `<section class="page-head"><p class="eyebrow">VIDEO REVIEW · PHASE 4</p><h1>Xem lại cú đánh</h1><p>Lưu video học tập, đánh dấu timestamp và ghi chú kỹ thuật để đối chiếu với shot đã đo.</p></section><section class="review-layout"><article class="card review-player">${embed ? `<iframe id="reviewFrame" src="${embed}" title="${escape(state.review.title || "Video review 3C")}" allowfullscreen></iframe>` : '<div class="empty-video">Dán link YouTube để mở video review.</div>'}<form id="reviewVideoForm"><label>Tên video<input name="title" value="${escape(state.review.title)}" placeholder="Ví dụ: Phân tích lực cú 12"/></label><label>Link YouTube<input name="url" type="url" value="${escape(state.review.url)}" placeholder="https://www.youtube.com/watch?v=..." required/></label><button class="button">Lưu video</button></form></article><aside class="card"><p class="eyebrow">TABLE PRESET</p><h2>Cấu hình bàn & cơ</h2><form id="tableProfileForm"><label>Loại bàn<select name="table"><option ${state.tableProfile.table === "Tournament 3C" ? "selected" : ""}>Tournament 3C</option><option ${state.tableProfile.table === "Club 3C" ? "selected" : ""}>Club 3C</option><option ${state.tableProfile.table === "Training 3C" ? "selected" : ""}>Training 3C</option></select></label><label>Tốc độ nỉ <output id="clothValue">${state.tableProfile.clothSpeed}/10</output><input name="clothSpeed" type="range" min="1" max="10" value="${state.tableProfile.clothSpeed}"/></label><label>Đầu cơ<input name="cue" value="${escape(state.tableProfile.cue)}"/></label><button class="button">Lưu preset</button></form></aside></section><section class="card marker-card"><h2>Timestamp & ghi chú</h2><form id="markerForm"><label>Timestamp (mm:ss)<input name="timestamp" placeholder="03:18" required pattern="\\d{1,2}:[0-5]\\d"/></label><label>Ghi chú kỹ thuật<input name="note" placeholder="Đầu cơ đi xuyên, không giật cổ tay" required/></label><button class="button">Thêm marker</button></form><div class="markers">${markers.length ? markers.map((marker, index) => `<button class="marker" data-marker="${index}"><b>${marker.timestamp}</b><span>${escape(marker.note)}</span></button>`).join("") : "<p>Chưa có marker nào.</p>"}</div></section>`,
  );
  bindReview();
}
function admin() {
  layout(
    `<section class="page-head"><p class="eyebrow">ADMIN CMS</p><h1>Quản trị nội dung</h1><p>Thêm một bộ số vào thư viện cục bộ; hệ thống kiểm tra cấu trúc trước khi lưu.</p></section><form id="cmsForm" class="cms card"><label>Tên hệ thống<input name="name" required placeholder="Ví dụ: 5/10 System"/></label><label>Phiên bản<input name="version" required value="1.0.0" pattern="\\d+\\.\\d+\\.\\d+"/></label><label>Điểm ngắm (0–50)<input name="aim" required type="number" min="0" max="50" value="30"/></label><label>Diamond points, cách nhau bằng dấu phẩy<input name="diamonds" required value="10,20,30"/></label><label>Quy tắc<textarea name="rule" required placeholder="Mô tả công thức"></textarea></label><button class="button">Kiểm tra và lưu</button></form><section class="card validation"><h2>System Engine</h2><p>Schema v1 xác thực id, semantic version, điểm diamond và điểm ngắm. Golden test bảo vệ các bộ số có sẵn trong lệnh kiểm tra dự án.</p></section>`,
  );
  bindCMS();
}
function profile() {
  const streak = streakSummary(
    state.gamification.streak,
    new Date().toISOString().slice(0, 10),
  );
  const counters = state.gamification.counters || {};
  layout(
    `<section class="page-head"><p class="eyebrow">TÀI KHOẢN</p><h1>Hồ sơ luyện tập</h1><p>Đăng nhập demo: Duyen Le · dữ liệu được lưu trên trình duyệt này.</p></section><section class="stats"><div><b>${Object.keys(state.progress).length}/${SYSTEMS.length}</b><span>Bài đã học</span></div><div><b>${state.bookmarks.length}</b><span>Nội dung đã lưu</span></div><div><b>${state.attempts.length ? Math.round(state.attempts.reduce((a, b) => a + b.score, 0) / state.attempts.length) : "—"}</b><span>Điểm trung bình</span></div><div><b>🔥 ${streak.current}</b><span>Streak (kỷ lục ${streak.best})</span></div></section><section class="stats"><div><b>${counters.shots || 0}</b><span>Cú đã lưu</span></div><div><b>${counters.scores || 0}</b><span>Cú có điểm</span></div><div><b>${counters.examplesPlayed || 0}</b><span>Ví dụ đã xem</span></div><div><b>${(state.notebook.entries || []).length}</b><span>Sổ tay</span></div></section><section class="card"><h2>Bookmarks</h2>${state.bookmarks.length ? state.bookmarks.map((id) => `<p>★ ${SYSTEMS.find((s) => s.id === id)?.name || id}</p>`).join("") : "<p>Chưa lưu bài học nào.</p>"}</section><section class="card prefs-card"><h2>Tùy chọn luyện tập</h2><label class="pref-toggle"><input type="checkbox" id="countdownPref" ${state.gamification.countdown !== false ? "checked" : ""}/> Đếm ngược 3-2-1 trước khi bi chạy</label></section>`,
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
        state.selectedSystem = SYSTEMS.find((s) => s.id === el.dataset.system);
        learn();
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
        location.hash = "#table";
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
        learn();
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
        toast("Đã cập nhật tiến độ");
      }),
  );
  document
    .querySelectorAll("[data-video]")
    .forEach(
      (el) => (el.onclick = () => toast(`Mở video tại ${el.dataset.time}`)),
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
      tableProfile: state.tableProfile.table.toLowerCase().split(" ")[0],
      balls: structuredClone(state.balls),
      drillId: drills[0].id,
      preview: buildShotPreview({ balls: state.balls, ...state.shotDraft }),
    };
    toast("Đã khóa thông số. Thực hiện cú đánh rồi ghi kết quả.");
    render();
  });
  resultForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = Object.fromEntries(new FormData(event.target));
    state.shots.push({
      ...(state.lockedShot || state.simulation.result?.replay || {}),
      outcome: result.outcome,
      actualOffset: +result.actualOffset,
      calibratedScore: scoreShotOutcome({
        outcome: result.outcome,
        actualOffset: +result.actualOffset,
      }),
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
      shot: lastShot
        ? { english: lastShot.english, vertical: lastShot.vertical, force: lastShot.force, delivery: lastShot.delivery, side: lastShot.english }
        : null,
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
  const today = new Date().toISOString().slice(0, 10);
  state.gamification.streak = updateStreak(state.gamification.streak, today);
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
        clothSpeed: +data.clothSpeed,
        cue: data.cue.trim() || "12mm medium",
      };
      save();
      toast("Đã lưu preset bàn & cơ");
    });
  document
    .querySelector('[name="clothSpeed"]')
    ?.addEventListener(
      "input",
      (event) =>
        (document.querySelector("#clothValue").textContent =
          `${event.target.value}/10`),
    );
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
function bindCMS() {
  document.querySelector("#cmsForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const system = {
      id: d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name: d.name,
      version: d.version,
      aim: +d.aim,
      diamonds: d.diamonds.split(",").map(Number),
      rule: d.rule,
      category: "Tự tạo",
      difficulty: "Tùy chỉnh",
      notes: "",
      lesson: "",
    };
    let errors = validateSystem(system);
    if (errors.length) return toast(errors.join(" · "));
    const response = await fetch("/api/systems", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(system),
    });
    const result = await response.json();
    if (!response.ok)
      return toast((result.errors || ["Không thể lưu"]).join(" · "));
    SYSTEMS.push(result);
    toast("Đã lưu bộ số vào CMS");
    location.hash = "#learn";
  });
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
        tableProfile: state.tableProfile.table.toLowerCase().split(" ")[0],
      }),
      getPrevious: () => state.previousShot,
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
function render() {
  game3D?.dispose();
  game3D = null;
  const page = (location.hash || "#home").slice(1);
  (
    ({
      home,
      learn,
      table,
      library,
      practice,
      review,
      analytics,
      admin,
      profile,
    })[page] || home
  )();
  document
    .querySelectorAll("nav a")
    .forEach((link) =>
      link.classList.toggle("active", link.getAttribute("href") === `#${page}`),
    );
  bindSimulation();
  bindPracticeUX();
  bindSpinMarker();
  bindReplayUX();
  bindTableMarkers();
  bindContactClick();
  bindGame3D();
}
if (app) {
  addEventListener("hashchange", render);
  render();
  Promise.all([
    fetch("/api/profile").then((r) => (r.ok ? r.json() : null)),
    fetch("/api/systems").then((r) => (r.ok ? r.json() : [])),
    fetch("/data/boso.json").then((r) => (r.ok ? r.json() : null)),
  ])
    .then(([profile, customSystems, bosoDoc]) => {
      if (profile) {
        state.bookmarks = profile.bookmarks;
        state.progress = profile.progress;
        state.attempts = profile.attempts;
        state.shots = profile.shots || state.shots;
        state.review = profile.review || state.review;
        state.tableProfile = profile.tableProfile || state.tableProfile;
        state.trainingTarget = profile.trainingTarget || state.trainingTarget;
        state.notebook = profile.notebook || state.notebook;
        state.gamification = profile.gamification || state.gamification;
      }
      customSystems.forEach((system) => {
        if (!SYSTEMS.some((item) => item.id === system.id))
          SYSTEMS.push(system);
      });
      if (bosoDoc && validateBosoDoc(bosoDoc).length === 0) {
        state.boso = {
          systems: bosoDoc.systems.map(flattenBosoSystem),
          lessons: bosoDoc.lessons || [],
        };
        mergeBosoSystems(SYSTEMS, bosoDoc.systems).forEach((system) =>
          SYSTEMS.push(system),
        );
      }
      render();
    })
    .catch(() => {});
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
