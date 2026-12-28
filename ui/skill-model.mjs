/** Kết quả tập, điểm kỹ năng, thang lực và lịch ôn. Thuần, không DOM. */

export const SKILLS = {
  read: "Đọc thế",
  calculate: "Tính số",
  aim: "Độ dày",
  force: "Phát lực",
  posture: "Tư thế",
  position: "Điều bi",
};
export const SOURCES = { sim: "Mô phỏng", table: "Bàn thật" };
export const MIN_RESULTS = 5;
const WINDOW = 20;
/** Kết quả trên bàn thật đáng tin hơn mô phỏng. */
const WEIGHT = { table: 2, sim: 1 };
export const REVIEW_DAYS = [1, 3, 7, 14];

const pad = (n) => String(n).padStart(2, "0");
/** Ngày yyyy-mm-dd theo giờ trên máy, không theo UTC. */
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function addDays(day, count) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + count)).toISOString().slice(0, 10);
}

let counter = 0;
export function createAttempt({
  kind,
  skill,
  score,
  drillId = null,
  systemId = null,
  metrics = {},
  source = "sim",
  now = new Date(),
}) {
  return {
    id: `kq-${now.getTime()}-${++counter}`,
    ts: now.toISOString(),
    day: localDay(now),
    kind,
    skill: SKILLS[skill] ? skill : "unknown",
    drillId,
    systemId,
    score: Math.max(0, Math.min(100, Math.round(score))),
    metrics,
    source: SOURCES[source] ? source : "sim",
  };
}
export function validateAttempt(attempt) {
  if (!attempt || typeof attempt !== "object") return ["Kết quả không hợp lệ"];
  const errors = [];
  if (
    !Number.isFinite(attempt.score) ||
    attempt.score < 0 ||
    attempt.score > 100
  )
    errors.push("Điểm phải từ 0 đến 100");
  // Hồ sơ cũ có thể thiếu các trường mới; chỉ kiểm khi có.
  if (attempt.day !== undefined && !/^\d{4}-\d\d-\d\d$/.test(attempt.day))
    errors.push("Ngày tập không hợp lệ");
  if (attempt.source !== undefined && !SOURCES[attempt.source])
    errors.push("Nguồn kết quả không hợp lệ");
  return errors;
}

/** Tự chấm lệch huấn luyện viên tối đa ngần này mục thì coi là sát. */
export const MAX_CHECK_GAP = 1;
/**
 * Lần tự chấm và lần huấn luyện viên chấm gần nhất của một bài.
 * `gap` đếm từng mục hai bên chấm khác nhau, không phải hiệu hai tổng.
 */
export function checklistGap(attempts, drillId) {
  const own = (attempts || []).filter(
    (a) => a.kind === "checklist" && a.drillId === drillId,
  );
  const self = own.filter((a) => a.metrics?.by !== "coach").at(-1) || null;
  const coach = own.filter((a) => a.metrics?.by === "coach").at(-1) || null;
  const a = self?.metrics.items,
    b = coach?.metrics.items;
  const gap =
    a && b
      ? a.filter((i) => !b.includes(i)).length +
        b.filter((i) => !a.includes(i)).length
      : null;
  return { self, coach, gap };
}

/** Điểm từng kỹ năng; dưới 5 kết quả thì `score` là null. */
export function skillSummary(attempts) {
  return Object.entries(SKILLS).map(([id, name]) => {
    const all = (attempts || []).filter((item) => item.skill === id);
    const recent = all.slice(-WINDOW);
    const weight = recent.reduce((sum, a) => sum + (WEIGHT[a.source] || 1), 0);
    const total = recent.reduce(
      (sum, a) => sum + a.score * (WEIGHT[a.source] || 1),
      0,
    );
    const last = recent.slice(-10);
    return {
      id,
      name,
      count: all.length,
      score: all.length < MIN_RESULTS ? null : Math.round(total / weight),
      lastCount: last.length,
      lastPassed: last.filter((a) => a.score >= 70).length,
      sim: all.filter((a) => a.source !== "table").length,
      table: all.filter((a) => a.source === "table").length,
    };
  });
}

/** Thang lực: độ lệch trung bình so với mục tiêu và độ đều giữa các cú. */
export function ladderStats(target, stops) {
  const values = stops.filter(Number.isFinite);
  if (!values.length) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const offset =
    values.reduce((sum, x) => sum + Math.abs(x - target), 0) / values.length;
  const spread = Math.sqrt(
    values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / values.length,
  );
  return {
    count: values.length,
    mean,
    offset,
    spread,
    bias: mean - target,
    // Lệch trung bình nửa chiều bàn là 0 điểm.
    score: Math.max(0, Math.round(100 - offset * 200)),
  };
}

/** Đúng thì lên một ngăn, sai thì về ngăn đầu. Qua ngăn cuối thì thôi ôn. */
export function scheduleReview(queue, itemId, correct, day) {
  const others = (queue || []).filter((item) => item.itemId !== itemId);
  const current = (queue || []).find((item) => item.itemId === itemId);
  if (!current && correct) return others;
  const box = correct ? current.box + 1 : 0;
  if (box >= REVIEW_DAYS.length) return others;
  return [...others, { itemId, box, dueDay: addDays(day, REVIEW_DAYS[box]) }];
}
/** Bỏ lịch ôn của các thế đã rút khỏi kho, để không nhắc ôn thế không còn. */
export function knownReviews(queue, items) {
  const ids = new Set(items.map((item) => item.id));
  return (queue || []).filter((item) => ids.has(item.itemId));
}
export function dueReviews(queue, day) {
  return (queue || [])
    .filter((item) => item.dueDay <= day)
    .sort((a, b) => a.dueDay.localeCompare(b.dueDay));
}

const PRACTICE = {
  read: { title: "Luyện mắt 10 thế", href: "#quiz" },
  calculate: { title: "Tự tính điểm đánh trên Bàn 3D", href: "#ban" },
  aim: { title: "Luyện độ dày với thế tự do", href: "#ban/tu-do" },
  force: { title: "Thang lực 1–4 lượt bàn", href: "#technique/thang-luc" },
  posture: { title: "Checklist tư thế", href: "#technique/tu-the" },
  position: { title: "Điều bi vòng sau", href: "#practice" },
};
/**
 * Tối đa ba bài hôm nay, mỗi bài kèm lý do lấy từ số liệu: thế tới hạn ôn, kỹ
 * năng thấp nhất, rồi bài kế tiếp trong giáo trình.
 */
export function dailyPlan({ attempts, queue, progress, lessons, day }) {
  const plan = [];
  const due = dueReviews(queue, day);
  if (due.length)
    plan.push({
      id: "on-lai",
      title: `Ôn ${due.length} thế từng trả lời sai`,
      reason: `Đã tới ngày ôn ${due.length} thế trong lịch 1, 3, 7, 14 ngày`,
      href: "#quiz/on-lai",
    });
  const weakest = skillSummary(attempts)
    .filter((skill) => skill.score !== null && skill.score < 85)
    .sort((a, b) => a.score - b.score)[0];
  if (weakest)
    plan.push({
      id: `ky-nang-${weakest.id}`,
      ...PRACTICE[weakest.id],
      reason: `${weakest.name} đạt ${weakest.lastPassed}/${weakest.lastCount} lần gần nhất, điểm ${weakest.score}`,
    });
  const next = (lessons || []).find((lesson) => !progress?.[lesson.id]);
  if (next) {
    const done = lessons.filter((lesson) => progress?.[lesson.id]).length;
    plan.push({
      id: next.id,
      title: next.title,
      reason: done
        ? `Bài kế tiếp, bạn đã xong ${done}/${lessons.length} bài`
        : "Bài mở đầu của giáo trình Bộ 50",
      href: `#course/${next.id}`,
    });
  }
  if (plan.length < 3 && !weakest)
    plan.push({
      id: "do-trinh-do",
      title: "Luyện mắt 10 thế",
      reason: `Chưa kỹ năng nào đủ ${MIN_RESULTS} kết quả để chấm điểm`,
      href: "#quiz",
    });
  return plan.slice(0, 3);
}
