/**
 * Bộ số (diamond number systems) — pure data model, no DOM.
 * Rail model: 3C table is 2.84 × 1.42 m (aspect 2:1). Long rails carry
 * 9 diamond points (position 0–8), short rails 5 points (position 0–4).
 * Coordinates are the same 0–100 percent space used by tableMarkup and
 * simulatePhysicsShot({aimPoint}).
 * @typedef {{x:number,y:number}} Point
 * @typedef {{rail:string,position:number,value:string,roleId:string}} RailLabel
 * @typedef {{kind:'value'|'operator'|'result',roleId?:string,op?:string}} FormulaToken
 * @typedef {{systems:Array<Object>,lessons:Array<Object>}} BosoDoc
 */

export const RAILS = {
  "long-top": { count: 9 },
  "long-bottom": { count: 9 },
  "short-left": { count: 5 },
  "short-right": { count: 5 },
};

const railMax = (rail) => (RAILS[rail]?.count ?? 0) - 1;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Map a rail + diamond position to a 0–100 table coordinate. */
export function railToPoint(rail, position) {
  if (!RAILS[rail] || !Number.isFinite(position)) return null;
  const max = railMax(rail);
  const p = clamp(position, 0, max);
  const ratio = p / max;
  if (rail === "long-top") return { x: ratio * 100, y: 0 };
  if (rail === "long-bottom") return { x: ratio * 100, y: 100 };
  if (rail === "short-left") return { x: 0, y: ratio * 100 };
  return { x: 100, y: ratio * 100 };
}

/** "6.5" → "6½"; integers pass through unchanged. */
export function formatRailValue(value) {
  if (!Number.isFinite(value)) return "";
  const whole = Math.trunc(value);
  const frac = Math.round((value - whole) * 4);
  const marks = { 0: "", 1: "¼", 2: "½", 3: "¾" };
  return `${frac ? (whole ? whole + marks[frac] : marks[frac]) : whole}`;
}

/** Parse "6½" | "6,5" | "6.5" → number; invalid → null. */
export function parseRailValue(text) {
  if (typeof text !== "string") return null;
  const normalized = text.trim().replace(",", ".");
  const vulgar = normalized.match(/^(-?\d+)?([¼½¾])$/);
  if (vulgar) {
    const whole = vulgar[1] ? Number(vulgar[1]) : 0;
    const frac = { "¼": 0.25, "½": 0.5, "¾": 0.75 }[vulgar[2]];
    return whole + frac;
  }
  if (!/^(-?\d+(\.\d+)?)$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/**
 * Evaluate a formula template. Classic boso templates are one equation,
 * e.g. `start − aim = arrival` (0-3-6) or `start − arrival = 50` (System 50).
 * Tokens: {kind:'value'|'result', roleId} and {kind:'operator', op}.
 * Values resolve from `values` (roleId → number | numeric string like "6½").
 * Exactly one token may be missing (the one to solve for) and it must sit
 * alone on its side of "=" (or as the only term after the last operator of
 * its side). Returns {ok:true, result, solved?} or {ok:false, error}.
 * @param {FormulaToken[]} template
 */
export function evaluateFormulaTemplate(template, values = {}) {
  if (!Array.isArray(template) || template.length < 3)
    return { ok: false, error: "Công thức thiếu thành phần" };
  const normalized = template.map((token) =>
    token.kind === "operator" && token.op === "−"
      ? { ...token, op: "-" }
      : token,
  );
  const ops = normalized
    .filter((token) => token.kind === "operator")
    .map((token) => token.op);
  const supported = ["+", "-", "×", "÷", "="];
  if (ops.some((op) => !supported.includes(op)))
    return { ok: false, error: "Toán tử không hỗ trợ" };
  if (ops.filter((op) => op === "=").length > 1)
    return { ok: false, error: "Công thức chỉ có một dấu =" };
  // Split into two sides at "=".
  const sides = [[]];
  for (const token of normalized) {
    if (token.kind === "operator" && token.op === "=") sides.push([]);
    else sides.at(-1).push(token);
  }
  if (sides.length !== 2) return { ok: false, error: "Công thức thiếu dấu =" };
  const resolve = (token) => {
    // A token with an inline value (e.g. the fixed "50" in System 50) is a
    // constant; otherwise it resolves from `values` by roleId.
    if (token.value !== undefined) {
      const fixed = parseRailValue(String(token.value));
      return Number.isFinite(fixed) ? fixed : null;
    }
    const raw = values[token.roleId];
    const num =
      typeof raw === "number" ? raw : parseRailValue(String(raw ?? ""));
    return Number.isFinite(num) ? num : null;
  };
  const fold = (tokens) => {
    // Returns {value} when all operands known, or {unknownAt, pendingOp}
    // where pendingOp is the operator directly before the unknown operand.
    let total = null;
    let pendingOp = "+";
    for (const token of tokens) {
      if (token.kind === "operator") {
        pendingOp = token.op;
        continue;
      }
      const num = resolve(token);
      if (num === null) return { unknownAt: token, pendingOp, known: total };
      total = total === null ? num : apply(total, pendingOp, num);
      pendingOp = "+";
    }
    return { value: total };
  };
  const missing = normalized.filter(
    (token) =>
      (token.kind === "value" || token.kind === "result") &&
      resolve(token) === null,
  );
  if (missing.length > 1)
    return { ok: false, error: `Còn ${missing.length} giá trị chưa điền` };
  const [leftTokens, rightTokens] = sides;
  if (missing.length === 0) {
    const left = fold(leftTokens);
    const right = fold(rightTokens);
    const resultToken = normalized.find((token) => token.kind === "result");
    const value = resultToken
      ? leftTokens.includes(resultToken)
        ? left.value
        : right.value
      : (right.value ?? left.value);
    return { ok: true, result: value };
  }
  const unknownToken = missing[0];
  const sideIndex = leftTokens.includes(unknownToken) ? 0 : 1;
  const ownSide = sideIndex === 0 ? leftTokens : rightTokens;
  const otherSide = sideIndex === 0 ? rightTokens : leftTokens;
  const own = fold(ownSide);
  const other = fold(otherSide);
  if (!own.unknownAt || other.value === null)
    return { ok: false, error: "Thiếu giá trị đầu vào" };
  if (!["+", "-", "×", "÷"].includes(own.pendingOp))
    return { ok: false, error: "Vị trí giá trị cần tính chưa được hỗ trợ" };
  // Equation: (own.known ?? 0) OP x = other.value  →  solve for x.
  // For a lone unknown with pendingOp "+": x = other.value.
  const op = own.pendingOp;
  const known =
    own.unknownAt === ownSide[0] && own.known === null ? null : own.known;
  let result;
  if (known === null) {
    if (sideIndex === 0) result = other.value;
    else if (op === "+") result = other.value;
    else if (op === "-") result = -other.value;
    else if (op === "×") result = other.value;
    else if (op === "÷") result = 1 / other.value;
    else result = other.value;
  } else if (sideIndex === 0) {
    // known OP x = other
    result =
      op === "+"
        ? other.value - known
        : op === "-"
          ? known - other.value
          : op === "×"
            ? other.value / known
            : known / other.value;
  } else {
    // other = known OP x  →  x = inverse
    result =
      op === "+"
        ? other.value - known
        : op === "-"
          ? other.value + known
          : op === "×"
            ? other.value / known
            : known / other.value;
  }
  return { ok: true, result, solved: unknownToken.roleId };
}

function apply(total, op, value) {
  if (op === "+") return total + value;
  if (op === "-") return total - value;
  if (op === "×") return total * value;
  if (op === "÷") return total / value;
  return value;
}
/** Find the aim coordinate for a role + value on a system's rail labels. */
export function aimPointFromLabels(labels, roleId, value) {
  const target = Number(value);
  const candidates = (labels || []).filter(
    (label) =>
      (label.roleId ?? label.role) === roleId && Number(label.value) === target,
  );
  if (!candidates.length) return null;
  return railToPoint(candidates[0].rail, candidates[0].position);
}

/** Merge boso systems into SYSTEMS without overwriting existing ids. */
export function mergeBosoSystems(existing, bosoSystems) {
  const known = new Set((existing || []).map((system) => system.id));
  const flattened = (bosoSystems || []).map(flattenBosoSystem);
  return flattened.filter((system) => !known.has(system.id));
}

/** Attach legacy diamonds/aim fields so validateSystem and views keep working.
 * Legacy aim is capped at 0–50 (schema v1 range) — boso aiming uses aimPoint. */
export function flattenBosoSystem(system) {
  const rawAim = system.legacy?.aim ?? system.aim ?? 0;
  return {
    ...system,
    diamonds: system.legacy?.diamonds || system.diamonds || [],
    aim: Math.max(0, Math.min(50, rawAim)),
  };
}

const DIFFICULTY_ORDER = ["Nhập môn", "Trung cấp", "Nâng cao", "Thi đấu"];

export function sortSystemsByDifficulty(systems) {
  return [...systems].sort(
    (a, b) =>
      DIFFICULTY_ORDER.indexOf(a.difficulty) -
        DIFFICULTY_ORDER.indexOf(b.difficulty) || 0,
  );
}

/** Validate a full boso doc; returns a list of Vietnamese error strings. */
export function validateBosoDoc(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object") return ["File boso không hợp lệ"];
  if (doc.schemaVersion !== 1) errors.push("schemaVersion phải là 1");
  const systemIds = new Set();
  for (const system of doc.systems || []) {
    const systemErrors = validateBosoSystem(system);
    errors.push(...systemErrors.map((e) => `${system?.id || "?"}: ${e}`));
    if (system?.id) {
      if (systemIds.has(system.id)) errors.push(`${system.id}: id trùng`);
      systemIds.add(system.id);
    }
  }
  for (const lesson of doc.lessons || []) {
    const lessonErrors = validateLesson(lesson);
    errors.push(...lessonErrors.map((e) => `${lesson?.id || "?"}: ${e}`));
    if (lesson?.systemId && !systemIds.has(lesson.systemId))
      errors.push(`${lesson.id}: systemId không tồn tại`);
  }
  return errors;
}

const ROLE_PATTERN = /^[a-zA-Z][a-zA-Z0-9-]*$/;

export function validateBosoSystem(system) {
  const errors = [];
  if (!system?.id || !/^[a-z0-9-]+$/.test(system.id))
    errors.push("id phải gồm chữ thường, số, dấu gạch ngang");
  if (!/^\d+\.\d+\.\d+$/.test(system?.version || ""))
    errors.push("version phải theo semver");
  if (!system?.name?.trim()) errors.push("Thiếu tên hệ thống");
  if (!Array.isArray(system?.railLabels) || !system.railLabels.length) {
    errors.push("Thiếu railLabels");
    return errors;
  }
  for (const label of system.railLabels) {
    if (!RAILS[label?.rail]) errors.push(`Rail không hợp lệ: ${label?.rail}`);
    else if (
      !Number.isFinite(label.position) ||
      label.position < 0 ||
      label.position > railMax(label.rail)
    )
      errors.push(`Position ngoài khoảng trên ${label.rail}`);
    if (parseRailValue(String(label?.value ?? "")) === null)
      errors.push(`Giá trị không hợp lệ: ${label?.value}`);
    const roleId = label?.roleId ?? label?.role;
    if (!roleId || !ROLE_PATTERN.test(roleId))
      errors.push("roleId không hợp lệ");
  }
  const template = system?.formulaTemplate;
  if (
    !Array.isArray(template) ||
    !template.some((token) => token?.kind === "value")
  )
    errors.push("formulaTemplate thiếu giá trị");
  const ops = (template || [])
    .filter((token) => token?.kind === "operator")
    .map((token) => token.op);
  if (ops.some((op) => !["+", "-", "−", "×", "÷", "="].includes(op)))
    errors.push("Toán tử không hỗ trợ");
  const english = system?.english;
  if (
    english &&
    (!Number.isFinite(english.side) ||
      !Number.isFinite(english.vertical) ||
      Math.abs(english.side) > 5 ||
      Math.abs(english.vertical) > 5)
  )
    errors.push("Ép phê ngoài khoảng −5..5");
  for (const example of system?.examples || []) {
    errors.push(
      ...validateBosoExample(example).map((e) => `${example?.id || "?"}: ${e}`),
    );
  }
  return errors;
}

export function validateBosoExample(example) {
  const errors = [];
  if (!example?.id) errors.push("Ví dụ thiếu id");
  for (const [id, point] of Object.entries(example?.balls || {})) {
    if (
      !["cue", "one", "two"].includes(id) ||
      !Number.isFinite(point?.x) ||
      !Number.isFinite(point?.y) ||
      point.x < 0 ||
      point.x > 100 ||
      point.y < 0 ||
      point.y > 100
    )
      errors.push(`Bi ${id} ngoài mặt bàn`);
  }
  if (
    !["cue", "one", "two"].filter((id) => example?.balls?.[id]).every(Boolean)
  )
    errors.push("Ví dụ thiếu bi");
  if (
    example?.shot &&
    (!Number.isFinite(example.shot.force) ||
      example.shot.force < 1 ||
      example.shot.force > 100)
  )
    errors.push("Lực ví dụ ngoài 1–100");
  return errors;
}

const LESSON_CATEGORIES = ["Hệ thống", "Né đá", "Gài sườn", "Tips"];
const BLOCK_KINDS = ["text", "diagram", "callout", "diagramPair"];

export function validateLesson(lesson) {
  const errors = [];
  if (!lesson?.id) errors.push("Bài học thiếu id");
  if (!LESSON_CATEGORIES.includes(lesson?.category))
    errors.push(`Danh mục không hợp lệ: ${lesson?.category}`);
  if (!lesson?.title?.trim()) errors.push("Bài học thiếu tiêu đề");
  for (const block of lesson?.blocks || []) {
    if (!BLOCK_KINDS.includes(block?.kind))
      errors.push(`Khối không hỗ trợ: ${block?.kind}`);
  }
  return errors;
}

/** Pure streak reducer: call once per day with an ISO yyyy-mm-dd slice. */
export function updateStreak(streak, isoDay) {
  const clean = {
    current: streak?.current || 0,
    best: streak?.best || 0,
    lastDay: streak?.lastDay || null,
  };
  if (!isoDay) return clean;
  if (clean.lastDay === isoDay) return clean;
  const yesterday = isoFromOffset(isoDay, -1);
  clean.current = clean.lastDay === yesterday ? clean.current + 1 : 1;
  clean.lastDay = isoDay;
  clean.best = Math.max(clean.best, clean.current);
  return clean;
}

function isoFromOffset(isoDay, days) {
  const date = new Date(`${isoDay}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function streakSummary(streak, todayIso) {
  if (!streak?.lastDay) return { current: 0, best: 0, todayDone: false };
  const yesterday = isoFromOffset(todayIso, -1);
  const active =
    streak.lastDay === todayIso || streak.lastDay === yesterday
      ? streak.current
      : 0;
  return {
    current: active,
    best: Math.max(streak.best || 0, active),
    todayDone: streak.lastDay === todayIso,
  };
}

/** Countdown step from remaining ms: 3 → 2 → 1 → null (start). */
export function nextCountdownStep(msLeft) {
  if (!Number.isFinite(msLeft) || msLeft <= 0) return null;
  if (msLeft > 2000) return 3;
  if (msLeft > 1000) return 2;
  return 1;
}

/** @typedef {{id:string,name:string,setId:string,tags:string[],note:string,balls:Object,shot:Object,createdAt:string}} NotebookEntry */
export function createNotebookSet(name) {
  return {
    id: `set-${Date.now()}-${rand()}`,
    name: String(name).trim() || "Bộ mới",
  };
}

export function createNotebookEntry({
  name,
  setId,
  tags = [],
  note = "",
  balls,
  shot,
}) {
  return {
    id: `entry-${Date.now()}-${rand()}`,
    name: String(name).trim() || "Thế bi của tôi",
    setId: setId || null,
    tags: tags.map((tag) => String(tag).trim()).filter(Boolean),
    note: String(note || ""),
    balls: structuredClone(balls),
    shot: shot ? structuredClone(shot) : null,
    createdAt: new Date().toISOString(),
  };
}

export function entryMatchesQuery(entry, query) {
  if (!query) return true;
  const haystack =
    `${entry.name} ${(entry.tags || []).join(" ")}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}

function rand() {
  return Math.random().toString(36).slice(2, 8);
}
