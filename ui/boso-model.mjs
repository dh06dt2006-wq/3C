/**
 * Bộ số (diamond number systems) — pure data model, no DOM.
 * Rail model: 3C table is 2.84 × 1.42 m (aspect 2:1). Long rails carry
 * 9 diamond points (position 0–8), short rails 5 points (position 0–4).
 * Coordinates are the same 0–100 percent space used by tableMarkup and
 * simulatePhysicsShot({aimPoint}).
 * @typedef {{x:number,y:number}} Point
 * @typedef {{rail:string,position:number,value:string,roleId:string}} RailLabel
 * @typedef {{kind:'value'|'operator'|'result',roleId?:string,op?:string}} FormulaToken
 * @typedef {{systems:Array<Object>,lessons:Array<Object>,courses:Array<Object>,layouts:Array<Object>}} BosoDoc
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
 * Evaluate a one-equation formula template, e.g. `start − aim = arrival`.
 * Tokens: {kind:'value'|'result', roleId} and {kind:'operator', op}; operators
 * apply left to right. Values resolve from `values` (roleId → number | "6½").
 * Exactly one token may be missing, in any position; it is solved for.
 * Returns {ok:true, result, solved?} or {ok:false, error}.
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
  if (ops.some((op) => !["+", "-", "×", "÷", "="].includes(op)))
    return { ok: false, error: "Toán tử không hỗ trợ" };
  if (ops.filter((op) => op === "=").length > 1)
    return { ok: false, error: "Công thức chỉ có một dấu =" };
  const resolve = (token) => {
    // Hằng số nằm ngay trong công thức có `value`; còn lại lấy theo vai trò.
    const raw = token.value !== undefined ? token.value : values[token.roleId];
    const num =
      typeof raw === "number" ? raw : parseRailValue(String(raw ?? ""));
    return Number.isFinite(num) ? num : null;
  };
  // Mỗi vế là danh sách {op, token, value}; phần tử đầu coi như cộng.
  const sides = [[]];
  let op = "+";
  for (const token of normalized) {
    if (token.kind === "operator") {
      if (token.op === "=") {
        sides.push([]);
        op = "+";
      } else op = token.op;
      continue;
    }
    sides.at(-1).push({ op, token, value: resolve(token) });
    op = "+";
  }
  if (sides.length !== 2) return { ok: false, error: "Công thức thiếu dấu =" };
  const missing = sides.flat().filter((term) => term.value === null);
  if (missing.length > 1)
    return { ok: false, error: `Còn ${missing.length} giá trị chưa điền` };
  const fold = (terms) =>
    terms.reduce((total, term) => apply(total, term.op, term.value), 0);
  if (missing.length === 0) {
    const holder = sides.find((side) =>
      side.some((term) => term.token.kind === "result"),
    );
    return { ok: true, result: fold(holder || sides[1]) };
  }
  const own = sides.find((side) => side.includes(missing[0]));
  const at = own.indexOf(missing[0]);
  // Gỡ các phép tính đứng sau ẩn số, rồi đảo phép tính ngay trước nó.
  let target = fold(sides.find((side) => side !== own));
  for (const term of own.slice(at + 1).reverse())
    target = apply(target, INVERSE[term.op], term.value);
  const known = fold(own.slice(0, at));
  const result =
    at === 0 || missing[0].op === "+"
      ? target - known
      : missing[0].op === "-"
        ? known - target
        : missing[0].op === "×"
          ? target / known
          : known / target;
  if (!Number.isFinite(result))
    return { ok: false, error: "Không chia được cho 0" };
  return { ok: true, result, solved: missing[0].token.roleId };
}
const INVERSE = { "+": "-", "-": "+", "×": "÷", "÷": "×" };

function apply(total, op, value) {
  if (op === "+") return total + value;
  if (op === "-") return total - value;
  if (op === "×") return total * value;
  return total / value;
}
/**
 * Công thức có giá trị ép phê (`spinValue` cho mỗi EP) thì mỗi mức ép phê là một
 * phép tính khác. Trả bộ số với giá trị đó đã điền sẵn; bộ khác giữ nguyên.
 */
const byEp = new WeakMap();
export function atEp(system, ep) {
  if (!system?.spinValue) return system;
  const [low, high] = system.conditions.ep;
  const level = clamp(Math.abs(ep), low, high);
  if (!byEp.has(system)) byEp.set(system, new Map());
  const known = byEp.get(system);
  if (!known.has(level))
    known.set(level, {
      ...system,
      level,
      formulaTemplate: system.formulaTemplate.map((token) =>
        token.roleId === "spin"
          ? { ...token, value: level * system.spinValue }
          : token,
      ),
    });
  return known.get(level);
}
const span = ([low, high]) =>
  Array.from({ length: high - low + 1 }, (_, i) => low + i);
/** Các mức ép phê người học được chọn khi tính số bằng bộ này. */
export function epChoices(system) {
  const own = system.conditions?.ep;
  const fixed =
    system.spinValue ||
    system.tableEp ||
    system.simulated === false ||
    own?.[1] === 0;
  return span(fixed ? own : [1, 4]);
}
/** Các mức ép phê dùng để bày thế bi, nơi mô phỏng chạy khớp công thức. */
export const tableLevels = (system) => span(system.tableEp || [2, 2]);
/** Mức ép phê chọn được khi tự đặt bi trên Bàn 3D. */
export const placeLevels = (system) =>
  system.tableEp ? tableLevels(system) : epChoices(system);
/**
 * Bộ có thang số nhưng engine chạy lệch công thức thì chỉ dùng để tính, không
 * đưa lên bàn mô phỏng, luyện mắt hay phần gợi ý bộ số.
 */
export const isPlayable = (system) =>
  Boolean(system?.scales) && system.simulated !== false;

/** Giá trị nội suy giữa các mốc [điểm đầu, số] của một bảng tra. */
export function correctionAt(table, start) {
  const points = table?.points;
  if (!points?.length) return 0;
  if (start <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1],
      [x1, y1] = points[i];
    if (start <= x1) return y0 + ((y1 - y0) * (start - x0)) / (x1 - x0);
  }
  return points.at(-1)[1];
}
/** Số phụ tra theo điểm đầu (Bộ 50 bốn băng), rỗng với bộ không có bảng. */
export const extraNumbers = (system, start) =>
  system.startTable ? { extra: correctionAt(system.startTable, start) } : {};

const covers = (range, value) =>
  !range || (value >= range[0] - 1e-9 && value <= range[1] + 1e-9);
/**
 * Công thức áp dụng cho một cặp điểm đầu, điểm trúng. Hệ 3-6-9 đổi phép tính
 * theo từng khoảng (`formulas`); bộ khác chỉ có một công thức.
 */
export function formulaAt(system, { start, arrival }) {
  const own = (system.formulas || []).find(
    (item) => covers(item.start, start) && covers(item.arrival, arrival),
  );
  return own?.template || system.formulaTemplate;
}
/** Điểm trúng theo công thức, hoặc null khi công thức còn thiếu giá trị. */
export function predict(system, start, aim) {
  const values = { start, aim, ...extraNumbers(system, start) };
  const solve = (template) => {
    const { ok, result } = evaluateFormulaTemplate(template, values);
    return ok ? result : null;
  };
  for (const item of system.formulas || []) {
    if (!covers(item.start, start)) continue;
    const arrival = solve(item.template);
    if (arrival !== null && covers(item.arrival, arrival)) return arrival;
  }
  return system.formulas ? null : solve(system.formulaTemplate);
}
/** Điểm đánh theo công thức khi đã biết điểm đầu và điểm trúng. */
export function aimFor(system, start, arrival) {
  const { ok, result } = evaluateFormulaTemplate(
    formulaAt(system, { start, arrival }),
    { start, arrival, ...extraNumbers(system, start) },
  );
  return ok ? result : null;
}
/** Bộ ghi điểm đánh ở vế kết quả, ví dụ "đầu × trúng = đánh". */
export const givesAim = (system) =>
  system.formulaTemplate.at(-1).roleId === "aim";
/**
 * Làm tròn số đo được mà phép tính vẫn đúng: hai số đem tính được làm tròn theo
 * bước `unit`, số còn lại lấy từ công thức. Bộ "đầu × trúng = đánh" thì điểm
 * trúng suy từ điểm đánh rồi mới làm tròn.
 */
export function roundNumbers(system, { start, aim }, unit) {
  const tidy = (value) => value && Number(value.toFixed(6));
  const snap = (value) => tidy(Math.round(value / unit) * unit);
  const first = snap(start);
  const target = givesAim(system) ? null : snap(aim);
  const arrival =
    target === null
      ? snap(predict(system, first, aim))
      : tidy(predict(system, first, target));
  return {
    start: first,
    aim: target ?? tidy(aimFor(system, first, arrival)),
    arrival,
  };
}

/**
 * Các thành phần của phép tính với số đã điền, theo đúng thứ tự trong công thức.
 * Công thức tính lần lượt từ trái sang, nên nhân chia đứng sau cộng trừ thì phần
 * trước nó được đặt trong ngoặc.
 */
export function equationTerms(system, numbers) {
  const all = { ...numbers, ...extraNumbers(system, numbers.start) };
  const sides = [[]];
  for (const token of formulaAt(system, numbers)) {
    if (token.op === "=") sides.push([]);
    else if (token.kind === "operator") sides.at(-1).push({ op: token.op });
    else
      sides.at(-1).push({
        role: token.roleId,
        value: token.value ?? all[token.roleId],
        ...(token.name ? { name: token.name } : {}),
      });
  }
  const wrapped = sides.map((terms) => {
    const sum = terms.findIndex((t) => t.op === "+" || t.op === "−");
    const product = terms.findIndex((t) => t.op === "×" || t.op === "÷");
    return sum < 0 || product < sum
      ? terms
      : [
          { op: "(" },
          ...terms.slice(0, product),
          { op: ")" },
          ...terms.slice(product),
        ];
  });
  return [...wrapped[0], { op: "=" }, ...wrapped[1]];
}
/** Số kiểu Việt; số âm đứng sau một dấu tính thì nằm trong ngoặc. */
export function termText({ value }, before, digits = 2) {
  const text = String(Number(value.toFixed(digits)))
    .replace("-", "−")
    .replace(".", ",");
  return value < 0 && before && before.op !== "(" ? `(${text})` : text;
}
/** "18 + 10 − 20 = 8" hoặc "(14 − 6) ÷ 2 = 4". */
export const formulaText = (system, numbers) =>
  equationTerms(system, numbers)
    .map((term, i, all) => term.op || termText(term, all[i - 1]))
    .join(" ")
    .replace("( ", "(")
    .replace(" )", ")");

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
  if (doc.schemaVersion !== 2) errors.push("schemaVersion phải là 2");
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
  const systemById = new Map((doc.systems || []).map((s) => [s.id, s]));
  for (const course of doc.courses || [])
    errors.push(
      ...validateCourse(course, systemById.get(course?.systemId)).map(
        (e) => `${course?.id || "?"}: ${e}`,
      ),
    );
  for (const layout of doc.layouts || [])
    errors.push(
      ...validateBosoExample(layout).map((e) => `${layout?.id || "?"}: ${e}`),
    );
  return errors;
}

/** Giáo trình: mỗi bài đủ năm bước hiểu, xem, tính, đánh thử, ghi kết quả. */
export function validateCourse(course, system) {
  const errors = [];
  if (!system) return ["Bộ số của giáo trình không tồn tại"];
  if (!course.sources?.length) errors.push("Thiếu nguồn");
  for (const lesson of course.lessons || []) {
    const at = lesson.id || "?";
    if (!lesson.title?.trim() || !lesson.goal?.trim())
      errors.push(`${at}: thiếu tên hoặc mục tiêu`);
    if (!lesson.learn?.length) errors.push(`${at}: thiếu phần lý thuyết`);
    if (!lesson.compute?.length) errors.push(`${at}: thiếu câu tính`);
    for (const question of lesson.compute || [])
      if (!question.ask?.trim() || !Number.isFinite(question.answer))
        errors.push(`${at}: câu tính thiếu đề hoặc đáp án`);
    if (!lesson.play?.length) errors.push(`${at}: thiếu thế bi đánh thử`);
    for (const index of lesson.play || [])
      if (!system.examples?.[index])
        errors.push(`${at}: thế bi ${index} không tồn tại`);
    if (!lesson.record?.trim()) errors.push(`${at}: thiếu phần ghi kết quả`);
  }
  if (!course.lessons?.length) errors.push("Chưa có bài học");
  return errors;
}

const ROLE_PATTERN = /^[a-zA-Z][a-zA-Z0-9-]*$/;

const onRail = (rail, position) =>
  Number.isFinite(position) && position >= 0 && position <= railMax(rail);
/** Bộ số có thang phải đủ ba vai trò, đường băng, điều kiện, sai số và nguồn. */
function validateScales(system) {
  const errors = [];
  for (const role of ["start", "aim", "arrival"]) {
    const segments = system.scales[role];
    if (!segments?.length) errors.push(`Thiếu thang ${role}`);
    for (const s of segments || []) {
      if (!RAILS[s?.rail]) errors.push(`Rail không hợp lệ: ${s?.rail}`);
      else if (!onRail(s.rail, s.from) || !onRail(s.rail, s.to))
        errors.push(`Thang ${role} vượt ngoài ${s.rail}`);
      if (s?.from === s?.to) errors.push(`Thang ${role} chỉ có một nút`);
      if (!["ray", "edge"].includes(s?.read))
        errors.push(`Thang ${role} thiếu cách đọc`);
      if (!Number.isFinite(s?.value) || !s?.step || !Number.isFinite(s.step))
        errors.push(`Thang ${role} thiếu giá trị hoặc bước`);
    }
  }
  if (
    !Array.isArray(system.route) ||
    system.route.length < 2 ||
    system.route.length > 4 ||
    system.route.some((rail) => !RAILS[rail])
  )
    errors.push("Thiếu thứ tự băng, hoặc không phải hai tới bốn băng");
  const { fit, near, aim } = system.tolerance || {};
  if (!(aim > 0 && fit > 0 && near >= fit)) errors.push("Thiếu mức sai số");
  const { conditions } = system;
  if (
    conditions?.runningSide &&
    !["left", "right"].includes(conditions.runningSide)
  )
    errors.push("Bên ép phê không hợp lệ");
  const spin = system.formulaTemplate?.some((t) => t?.roleId === "spin");
  if (Boolean(spin) !== Boolean(system.spinValue))
    errors.push("Công thức và giá trị ép phê không khớp nhau");
  if (system.spinValue && !(conditions?.ep?.[0] >= 0))
    errors.push("Bộ có giá trị ép phê phải ghi khoảng ép phê");
  const levels = system.tableEp;
  if (levels && !(levels[0] >= 0 && levels[1] >= levels[0]))
    errors.push("Mức ép phê trên bàn mô phỏng không hợp lệ");
  if (system.simulated === false && system.examples?.length)
    errors.push("Bộ chưa mô phỏng được thì không có thế mẫu");
  for (const table of system.corrections || []) {
    const points = table?.points || [];
    if (
      points.length < 2 ||
      points.some(
        (p, index) =>
          !p.every(Number.isFinite) || (index && p[0] <= points[index - 1][0]),
      )
    )
      errors.push("Bảng sai số phải có mốc tăng dần");
    if (!system.sources?.[table?.source])
      errors.push("Bảng sai số thiếu nguồn");
  }
  return errors;
}

export function validateBosoSystem(system) {
  const errors = [];
  if (!system?.id || !/^[a-z0-9-]+$/.test(system.id))
    errors.push("id phải gồm chữ thường, số, dấu gạch ngang");
  if (!/^\d+\.\d+\.\d+$/.test(system?.version || ""))
    errors.push("version phải theo semver");
  if (!system?.name?.trim()) errors.push("Thiếu tên hệ thống");
  if (system?.scales) errors.push(...validateScales(system));
  else if (!system?.railLabels?.length) errors.push("Thiếu thang số");
  for (const label of system?.railLabels || []) {
    if (!RAILS[label?.rail]) errors.push(`Rail không hợp lệ: ${label?.rail}`);
    else if (!onRail(label.rail, label.position))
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
  for (const source of system?.sources || [])
    if (!source?.title?.trim() || !/^https?:\/\//.test(source?.url || ""))
      errors.push("Nguồn cần tên và đường dẫn");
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
  if (!example?.balls?.cue || !example?.balls?.one)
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
