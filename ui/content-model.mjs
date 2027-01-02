/** Nội dung học: trạng thái duyệt, video, bài kỹ thuật, luyện mắt. Không DOM. */

export const STATUS_LABELS = {
  draft: "Chưa kiểm chứng",
  sourced: "Có nguồn, chờ duyệt",
  reviewed: "Đã duyệt",
};
/** Dấu vân tay nội dung (FNV-1a), đổi một chữ là khác. */
export function contentFingerprint(item) {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(item)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
/**
 * `reviews` nằm trong hồ sơ. Sửa nội dung sau khi duyệt làm dấu vân tay đổi, nên
 * trạng thái tự quay về "có nguồn".
 */
export function contentStatus(item, reviews = {}) {
  const review = reviews[item?.id];
  if (!item?.sources?.length) return "draft";
  return review?.by && review.fingerprint === contentFingerprint(item)
    ? "reviewed"
    : "sourced";
}
export function approveContent(reviews, item, by, now = new Date()) {
  const name = String(by || "").trim();
  if (!name) throw new Error("Cần tên người duyệt");
  if (!item.sources?.length)
    throw new Error("Nội dung chưa có nguồn nên chưa duyệt được");
  return {
    ...reviews,
    [item.id]: {
      by: name,
      at: now.toISOString(),
      fingerprint: contentFingerprint(item),
    },
  };
}

const isId = (value) => /^[\w-]{11}$/.test(value || "");
/** Lấy mã video từ link YouTube; link tìm kiếm hoặc kênh trả null. */
export function youtubeIdFrom(value) {
  if (isId(value)) return value;
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^(www|m)\./, "");
    const id =
      host === "youtu.be"
        ? url.pathname.slice(1)
        : ["youtube.com", "youtube-nocookie.com"].includes(host)
          ? url.searchParams.get("v") ||
            url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1]
          : null;
    return isId(id) ? id : null;
  } catch {
    return null;
  }
}
export function embedUrl(youtubeId, seconds = 0, autoplay = false) {
  const query = new URLSearchParams({ rel: "0" });
  if (seconds) query.set("start", String(seconds));
  if (autoplay) query.set("autoplay", "1");
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?${query}`;
}
export const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function validateVideo(video) {
  const errors = [];
  if (!isId(video?.youtubeId)) errors.push("Mã YouTube không hợp lệ");
  if (!video?.title?.trim()) errors.push("Thiếu tên video");
  if (!/^\d{4}-\d\d-\d\d$/.test(video?.checkedAt || ""))
    errors.push("Thiếu ngày kiểm tra video");
  let last = -1;
  for (const marker of video?.markers || []) {
    if (!Number.isInteger(marker.seconds) || marker.seconds <= last)
      errors.push("Mốc thời gian phải tăng dần");
    if (!marker.label?.trim()) errors.push("Mốc thời gian thiếu tên");
    last = marker.seconds;
  }
  return errors;
}
const collect = (items, validate) => {
  const seen = new Set();
  return (items || []).flatMap((item) => {
    const id = item?.id || item?.youtubeId || "?";
    const errors = validate(item).map((error) => `${id}: ${error}`);
    if (seen.has(id)) errors.push(`${id}: trùng mã`);
    seen.add(id);
    return errors;
  });
};
export const validateVideoDoc = (doc) =>
  doc?.schemaVersion === 1
    ? collect(doc.videos, validateVideo)
    : ["videos.json: sai schemaVersion"];

export function validateTechnique(item) {
  const errors = [];
  const need = (keys) =>
    keys.forEach((key) => {
      if (!item?.[key] || !String(item[key]).trim())
        errors.push(`Thiếu ${key}`);
    });
  need(["id", "name", "version"]);
  if (item?.kind === "stroke") need(["feature", "use", "drill", "follow"]);
  else if (item?.kind === "posture") need(["right", "wrong", "test", "art"]);
  else errors.push("Loại bài không hợp lệ");
  if (!item?.checklist?.length) errors.push("Thiếu checklist");
  if (!item?.sources?.length) errors.push("Thiếu nguồn");
  return errors;
}
export const validateTechniqueDoc = (doc) =>
  doc?.schemaVersion === 1
    ? collect(doc.items, validateTechnique)
    : ["technique.json: sai schemaVersion"];

export function validateQuizItem(item) {
  const errors = [];
  for (const id of ["cue", "one", "two"]) {
    const p = item?.balls?.[id];
    if (!p || !(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100))
      errors.push(`Bi ${id} ngoài mặt bàn`);
  }
  if (!item?.answer || item.answer.systemId === undefined)
    errors.push("Thiếu đáp án");
  else if (item.answer.systemId && !item.answer.numbers)
    errors.push("Đáp án thiếu số");
  return errors;
}
export const validateQuizDoc = (doc) =>
  doc?.schemaVersion === 1
    ? collect(doc.items, validateQuizItem)
    : ["quiz.json: sai schemaVersion"];

/** Đáp án huấn luyện viên gắn (lưu trong hồ sơ) thay cho đáp án của engine. */
export function quizAnswer(item, labels = {}) {
  const label = labels[item.id];
  return label ? { ...item.answer, ...label, byCoach: true } : item.answer;
}
/** Sai số cho phép khi tính số: 3 điểm ở Bộ 50, nửa nút ở Plus System. */
export const quizTolerance = (system) =>
  system?.aimSlack ? system.aimSlack * 1.5 : system?.decimals ? 0.5 : 3;
export function gradeQuiz(item, reply, systems, labels) {
  const answer = quizAnswer(item, labels);
  const system = systems.find((s) => s.id === answer.systemId) || null;
  const systemOk = (reply.systemId ?? null) === (answer.systemId ?? null);
  // Thế không thuộc bộ nào, hoặc huấn luyện viên chỉ chọn bộ, thì không chấm số.
  const numberOk =
    system && answer.numbers
      ? systemOk &&
        Number.isFinite(reply.aim) &&
        Math.abs(reply.aim - answer.numbers.aim) <= quizTolerance(system) + 1e-9
      : null;
  return { systemOk, numberOk, answer, system };
}
/** Tỷ lệ app trùng ý huấn luyện viên, chỉ tính các thế đã được gắn đáp án. */
export function coachAgreement(items, labels = {}) {
  const labeled = items.filter((item) => labels[item.id]);
  const same = labeled.filter(
    (item) =>
      (labels[item.id].systemId ?? null) === (item.answer.systemId ?? null),
  );
  return {
    labeled: labeled.length,
    total: items.length,
    same: same.length,
    rate: labeled.length ? same.length / labeled.length : null,
  };
}

const plain = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
/** Tìm bộ số, bài giáo trình và bài kỹ thuật theo tên; gõ không dấu cũng ra. */
export function searchLessons(query, { systems, courses, technique }) {
  const q = plain(query).trim();
  if (!q) return [];
  return [
    ...systems.map((s) => ({ type: "Bộ số", name: s.name, systemId: s.id })),
    ...courses.flatMap((course) =>
      course.lessons.map((lesson) => ({
        type: "Giáo trình",
        name: lesson.title,
        href: `#course/${lesson.id}`,
      })),
    ),
    ...technique.map((item) => ({
      type: "Kỹ thuật",
      name: item.name,
      href: item.kind === "stroke" ? "#technique/ra-co" : "#technique/tu-the",
    })),
  ].filter((item) => plain(item.name).includes(q));
}
