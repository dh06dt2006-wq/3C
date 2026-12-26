/** Máy tính bộ số: kéo bi, chọn điểm trúng, xem điểm đầu và điểm đánh. */
import {
  ORIENTATIONS,
  orientationById,
  scaleLabels,
  scaleRange,
  solveSystem,
  suggestOrientation,
} from "../boso-solver.mjs";
import {
  cueRoute,
  measureRoute,
  runShot,
  solveBallFirst,
} from "../../physics/route.mjs";
import { bindTable, cuePath, tableSvg } from "../table-view.mjs";
import { contactDescription } from "../replay-model.mjs";
import { MIN_REFERENCE_SHOTS, tableOffset } from "../profile-model.mjs";
import {
  badgeHtml,
  equationHtml,
  legendHtml,
  numberMarks,
  routeName,
  shownNumbers,
  sourcesHtml,
  vi,
} from "./shared.mjs";

/** Thế mở đầu giải được ở cả hai kiểu đánh, để đổi kiểu không gặp ngay lỗi. */
const DEFAULTS = {
  "bo-50": {
    balls: {
      cue: { x: 22.1, y: 87.1 },
      one: { x: 24.9, y: 58.3 },
      two: { x: 70, y: 88 },
    },
    arrival: 20,
  },
  "plus-system": {
    balls: {
      cue: { x: 62.9, y: 91.9 },
      one: { x: 69.3, y: 66.1 },
      two: { x: 6.1, y: 75.5 },
    },
    arrival: 6.5,
  },
};
export function calcState(systemId = "bo-50") {
  return {
    systemId,
    ...structuredClone(DEFAULTS[systemId] || DEFAULTS["bo-50"]),
    orientation: "auto",
    mode: "rail",
    ep: 2,
    useCorrection: false,
    tableName: "",
    simulated: null,
  };
}
const usableSystems = (ctx) =>
  ctx.state.content.systems.filter((system) => system.scales);
const systemOf = (ctx) =>
  usableSystems(ctx).find((s) => s.id === ctx.state.calc.systemId) ||
  usableSystems(ctx)[0];

function solve(ctx) {
  const { calc, tableOffsets } = ctx.state;
  const system = systemOf(ctx);
  const table = tableOffsets.find((item) => item.name === calc.tableName);
  const offset = table?.systemId === system.id ? tableOffset(table) || 0 : 0;
  const orientation =
    calc.orientation === "auto"
      ? suggestOrientation(system, calc.balls.cue, calc.arrival)
      : orientationById(calc.orientation);
  const input = {
    system,
    arrival: calc.arrival,
    orientation,
    useCorrection: calc.useCorrection,
    tableOffset: offset,
  };
  if (calc.mode === "rail")
    return {
      system,
      orientation,
      offset,
      result: solveSystem({ ...input, origin: calc.balls.cue }),
    };
  const base = solveSystem({ ...input, origin: calc.balls.one });
  const ball = solveBallFirst({
    ...input,
    balls: calc.balls,
    targetBall: "one",
    ep: calc.ep,
    force: Math.min(100, system.conditions.force + 15),
    spinSide: base.spinSide || 1,
    tableProfile: ctx.tableProfile(),
  });
  return {
    system,
    orientation,
    offset,
    ball: ball.ok ? ball : null,
    result: ball.ok ? ball.solution : ball,
  };
}
const shotOf = (solved, calc) =>
  solved.ball
    ? { ...solved.ball.config, vertical: 0, delivery: "Vừa" }
    : {
        targetBall: "one",
        cutAngle: 0,
        force: solved.system.conditions.force,
        english: solved.result.spinSide * calc.ep,
        vertical: 0,
        delivery: "Vừa",
        aimPoint: solved.result.aimPoint,
      };
/** Chỗ gác bi vàng khi chỉ xem đường bi chủ: bốn góc rồi giữa hai băng ngắn. */
const PARKING = [
  { x: 1.6, y: 3.2 },
  { x: 98.4, y: 3.2 },
  { x: 1.6, y: 96.8 },
  { x: 98.4, y: 96.8 },
  { x: 1.6, y: 50 },
  { x: 98.4, y: 50 },
];
/** Đánh băng trước thì chỉ mô phỏng bi chủ, gác bi vàng ở chỗ không cản đường. */
function runAlone(cue, shot, tableProfile) {
  const far = PARKING.filter(
    (spot) => Math.hypot((spot.x - cue.x) * 2, spot.y - cue.y) > 12,
  );
  let last = null;
  for (const one of far) {
    last = runShot({ cue, one }, shot, tableProfile);
    const route = cueRoute(last);
    if (!route.steps.slice(0, 3).some((step) => step.kind === "ball"))
      return last;
  }
  return last;
}
export function simulate(ctx, solved = solve(ctx)) {
  const { calc } = ctx.state;
  const shot = (calc.mode === "rail" ? runAlone : runShot)(
    calc.mode === "rail" ? calc.balls.cue : calc.balls,
    shotOf(solved, calc),
    ctx.tableProfile(),
  );
  const route = cueRoute(shot);
  const third = route.leg?.rails[2];
  return {
    measured: measureRoute(solved.system, route),
    path: cuePath(shot, third ? third.time + 0.6 : Infinity),
  };
}

const sideName = (side) => (side > 0 ? "phải" : "trái");
function answerHtml(ctx, solved) {
  const { system, result, ball, offset } = solved;
  const { calc } = ctx.state;
  if (!result.ok)
    return `<div class="calc-empty" role="status"><b>Chưa tính được</b><p>${ctx.escape(result.reason)}</p></div>`;
  const d = system.decimals;
  const adjusted = result.correction || offset;
  const numbers = shownNumbers(system, result, adjusted);
  const steps = [];
  if (result.correction)
    steps.push(
      `Sai số tại điểm đầu ${vi(result.start, d)}: ${result.correction > 0 ? "cộng" : "trừ"} ${vi(Math.abs(result.correction), 1)} vào điểm trúng`,
    );
  if (offset)
    steps.push(
      `Bàn này chạy ${offset > 0 ? "dài" : "ngắn"} ${vi(Math.abs(offset), 1)}: ${offset > 0 ? "tăng" : "giảm"} điểm đánh tương ứng`,
    );
  const shot = shotOf(solved, calc);
  const facts = [
    `Ép phê ${sideName(shot.english)} ${Math.abs(shot.english)} EP`,
    `Lực khoảng ${shot.force}/100`,
    ball
      ? `Chạm bi vàng ${contactDescription(shot.cutAngle)}`
      : "Đánh thẳng vào băng",
  ];
  const measured = calc.simulated?.measured;
  return `${equationHtml(system, numbers)}
${adjusted ? `<p class="calc-note">${steps.join(". ")}. Vì vậy phép tính không còn tròn như công thức gốc.</p>` : ""}
<ul class="calc-facts">${facts.map((f) => `<li>${f}</li>`).join("")}</ul>
${result.standard ? "" : `<p class="calc-note">Điểm đầu nằm ngoài vùng chuẩn ${system.conditions.standardStart.map((v) => vi(v)).join("–")}. Số này chỉ để tham khảo.</p>`}
${ball && Math.abs(ball.measured.residual) > system.tolerance.near ? `<p class="calc-note is-warning">Sau khi chạm bi, đường bi lệch khỏi công thức: mô phỏng về khoảng ${vi(ball.measured.arrival, d)} thay vì ${vi(result.arrival, d)}.</p>` : ""}
${ball?.kiss ? '<p class="calc-note is-warning">Mô phỏng thấy nguy cơ đá bi ở đường này.</p>' : ""}
${
  calc.simulated
    ? `<p class="calc-note" role="status">${measured?.arrival !== undefined ? `Mô phỏng: bi chạm băng ba ở ${vi(measured.arrival, d)}, công thức tính ${vi(result.arrival, d)}.` : "Mô phỏng: bi chủ không đi đủ ba băng của bộ số từ vị trí này."}</p>`
    : ""
}`;
}
function tableHtml(ctx, solved) {
  const { calc } = ctx.state;
  const { system, orientation, result } = solved;
  return tableSvg({
    id: "calcTable",
    balls: calc.mode === "rail" ? { cue: calc.balls.cue } : calc.balls,
    draggable: calc.mode === "rail" ? ["cue"] : ["cue", "one", "two"],
    labels: scaleLabels(system, orientation),
    marks: result.ok
      ? numberMarks(
          system,
          shownNumbers(system, result, result.correction || solved.offset),
          orientation,
        )
      : [],
    ray: result.ok ? result.ray : null,
    paths: calc.simulated ? [calc.simulated.path] : [],
    title: `Bàn tính ${system.name}, kéo bi để đổi thế`,
  });
}

function offsetHtml(ctx, solved) {
  const { calc, tableOffsets } = ctx.state;
  const system = solved.system;
  const own = tableOffsets.filter((t) => t.systemId === system.id);
  const table = own.find((t) => t.name === calc.tableName);
  const value = table ? tableOffset(table) : null;
  return `<details class="card calc-offset"${table ? " open" : ""}><summary>Bù theo bàn bạn hay tập</summary>
<p>Đánh ít nhất ${MIN_REFERENCE_SHOTS} cú mốc trên bàn thật rồi nhập nơi bi chạm băng ba. App lấy độ lệch giữa của các cú đó để bù cho mọi phép tính sau.</p>
<form id="offsetForm" class="inline-form"><label>Tên bàn<input name="name" list="offsetTables" required value="${ctx.escape(calc.tableName)}" placeholder="Ví dụ: Bàn 3, CLB quen"/><datalist id="offsetTables">${own.map((t) => `<option value="${ctx.escape(t.name)}"></option>`).join("")}</datalist></label>
<label>Điểm đầu<input name="start" type="number" step="0.5" required/></label><label>Điểm đánh<input name="aim" type="number" step="0.5" required/></label><label>Điểm trúng thật<input name="actual" type="number" step="0.5" required/></label><button class="button">Thêm cú mốc</button></form>
${
  table
    ? `<p role="status">${value === null ? `Đã có ${table.shots.length}/${MIN_REFERENCE_SHOTS} cú mốc, chưa đủ để bù.` : `Bàn chạy ${value === 0 ? "đúng công thức" : `${value > 0 ? "dài" : "ngắn"} hơn ${vi(Math.abs(value), 1)}`} qua ${table.shots.length} cú.`}</p><table class="data-table"><thead><tr><th>Đầu</th><th>Đánh</th><th>Tính ra</th><th>Thật</th><th>Lệch</th></tr></thead><tbody>${table.shots.map((s) => `<tr><td>${vi(s.start, 1)}</td><td>${vi(s.aim, 1)}</td><td>${vi(s.expected, 1)}</td><td>${vi(s.actual, 1)}</td><td>${s.actual > s.expected ? "+" : ""}${vi(s.actual - s.expected, 1)}</td></tr>`).join("")}</tbody></table><button type="button" class="text-button" id="offsetClear">Xóa số đo của bàn này</button>`
    : ""
}</details>`;
}

export function render(ctx) {
  const { calc } = ctx.state;
  const system = systemOf(ctx);
  if (!system) return '<p class="empty-note">Chưa tải được dữ liệu bộ số.</p>';
  const solved = solve(ctx);
  const [low, high] = scaleRange(system.scales.arrival);
  const correction = system.corrections?.[0];
  const own = ctx.state.tableOffsets.filter((t) => t.systemId === system.id);
  return `<section class="page-head"><p class="eyebrow">MÁY TÍNH BỘ SỐ</p><h1>Kéo bi, đọc số</h1><p>Đặt bi chủ như ngoài bàn, chọn nơi cần chạm trên băng thứ ba. App tính điểm đánh và vẽ đường ngắm.</p></section>
<section class="calc-layout"><div class="calc-stage">${tableHtml(ctx, solved)}${legendHtml()}<div class="calc-answer" aria-live="polite">${answerHtml(ctx, solved)}</div>
<div class="actions"><button type="button" class="button" id="calcSimulate"${solved.result.ok ? "" : " disabled"}>Chạy thử mô phỏng</button><button type="button" class="button ghost" id="calcPractice"${solved.result.ok ? "" : " disabled"}>Đánh trên bàn 3D</button></div></div>
<aside class="calc-controls card"><label>Bộ số<select id="calcSystem">${usableSystems(
    ctx,
  )
    .map(
      (s) =>
        `<option value="${s.id}"${s.id === system.id ? " selected" : ""}>${ctx.escape(s.name)}</option>`,
    )
    .join("")}</select></label>${badgeHtml(ctx, system)}
<fieldset><legend>Cú đánh</legend><label class="choice"><input type="radio" name="calcMode" value="rail"${calc.mode === "rail" ? " checked" : ""}/> Đánh băng trước</label><label class="choice"><input type="radio" name="calcMode" value="ball"${calc.mode === "ball" ? " checked" : ""}/> Chạm bi vàng trước</label></fieldset>
<label>Điểm trúng <output id="calcArrivalValue">${vi(calc.arrival, system.decimals)}</output><input id="calcArrival" type="range" min="${low}" max="${high}" step="${system.decimals ? 0.5 : 1}" value="${calc.arrival}"/></label>
<label>Hướng đánh<select id="calcOrientation"><option value="auto">Tự chọn theo vị trí bi chủ</option>${ORIENTATIONS.map((o) => `<option value="${o.id}"${calc.orientation === o.id ? " selected" : ""}>${routeName(system, o)}</option>`).join("")}</select></label>
<p class="hint" id="calcRoute">Đang tính: ${routeName(system, solved.orientation)}</p>
<label>Ép phê<select id="calcEp">${[1, 2, 3, 4].map((ep) => `<option value="${ep}"${calc.ep === ep ? " selected" : ""}>${ep} EP</option>`).join("")}</select></label>
${correction ? `<label class="choice"><input type="checkbox" id="calcCorrection"${calc.useCorrection ? " checked" : ""}/> ${ctx.escape(correction.label)}</label><p class="hint">Theo <a href="${ctx.escape(system.sources[correction.source].url)}" target="_blank" rel="noreferrer">${ctx.escape(system.sources[correction.source].title)}</a>. ${ctx.escape(correction.note || "")}</p>` : ""}
${own.length ? `<label>Bù theo bàn<select id="calcTableName"><option value="">Không bù</option>${own.map((t) => `<option value="${ctx.escape(t.name)}"${t.name === calc.tableName ? " selected" : ""}>${ctx.escape(t.name)}</option>`).join("")}</select></label>` : ""}
</aside></section>${offsetHtml(ctx, solved)}
<section class="card"><h2>Khi nào dùng ${ctx.escape(system.name)}</h2><ul>${system.conditions.notes.map((item) => `<li>${ctx.escape(item)}</li>`).join("")}</ul>${sourcesHtml(ctx, system)}</section>`;
}

export function bind(ctx) {
  const root = document;
  const { calc } = ctx.state;
  const change = (patch) => {
    Object.assign(calc, patch, { simulated: null });
    ctx.rerender();
  };
  const on = (selector, event, handler) =>
    root.querySelector(selector)?.addEventListener(event, handler);
  /** Khi đang kéo chỉ vẽ lại số và tia, giữ nguyên phần tử bi đang được giữ. */
  const refresh = () => {
    calc.simulated = null;
    const solved = solve(ctx);
    const svg = root.querySelector("#calcTable");
    const next = new DOMParser()
      .parseFromString(tableHtml(ctx, solved), "text/html")
      .querySelector("svg");
    const balls = [...svg.querySelectorAll(".tv-bi")];
    [...svg.children].forEach((node) => {
      if (!balls.includes(node)) node.remove();
    });
    for (const node of [...next.children])
      if (!node.classList.contains("tv-bi"))
        svg.insertBefore(document.importNode(node, true), balls[0]);
    root.querySelector(".calc-answer").innerHTML = answerHtml(ctx, solved);
    root.querySelector("#calcRoute").textContent =
      `Đang tính: ${routeName(solved.system, solved.orientation)}`;
    for (const id of ["#calcSimulate", "#calcPractice"])
      root.querySelector(id).disabled = !solved.result.ok;
  };
  let frame = 0;
  bindTable(
    root.querySelector("#calcTable"),
    () => calc.balls,
    (id, point, done) => {
      calc.balls[id] = point;
      // Chạm bi trước cần hàng chục lần mô phỏng, nên chỉ tính khi thả tay.
      if (calc.mode === "ball" && !done) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refresh);
    },
  );
  on("#calcSystem", "change", (e) => {
    ctx.state.calc = { ...calcState(e.target.value), mode: calc.mode };
    ctx.rerender();
  });
  root
    .querySelectorAll('[name="calcMode"]')
    .forEach((input) =>
      input.addEventListener("change", () => change({ mode: input.value })),
    );
  on("#calcArrival", "input", (e) => {
    calc.arrival = Number(e.target.value);
    root.querySelector("#calcArrivalValue").textContent = vi(
      calc.arrival,
      systemOf(ctx).decimals,
    );
    if (calc.mode === "rail") refresh();
  });
  on("#calcArrival", "change", () => calc.mode === "ball" && refresh());
  on("#calcOrientation", "change", (e) =>
    change({ orientation: e.target.value }),
  );
  on("#calcEp", "change", (e) => change({ ep: Number(e.target.value) }));
  on("#calcCorrection", "change", (e) =>
    change({ useCorrection: e.target.checked }),
  );
  on("#calcTableName", "change", (e) => change({ tableName: e.target.value }));
  on("#calcSimulate", "click", () => {
    const solved = solve(ctx);
    if (!solved.result.ok) return;
    calc.simulated = simulate(ctx, solved);
    ctx.rerender();
  });
  on("#calcPractice", "click", () => {
    const solved = solve(ctx);
    if (!solved.result.ok) return;
    const { system, orientation, result } = solved;
    ctx.openInPractice({
      balls: calc.balls,
      shot: shotOf(solved, calc),
      guide: {
        system: system.name,
        marks: numberMarks(
          system,
          shownNumbers(system, result, result.correction || solved.offset),
          orientation,
        ),
        ray: result.ray,
      },
    });
  });
  on("#offsetForm", "submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    const system = systemOf(ctx);
    const start = Number(data.start),
      aim = Number(data.aim);
    const expected =
      system.formulaTemplate[1].op === "+" ? start + aim : start - aim;
    ctx.state.tableOffsets = addReferenceShot(ctx.state.tableOffsets, {
      name: data.name.trim(),
      systemId: system.id,
      shot: { start, aim, expected, actual: Number(data.actual) },
    });
    ctx.save();
    change({ tableName: data.name.trim() });
  });
  on("#offsetClear", "click", () => {
    ctx.state.tableOffsets = ctx.state.tableOffsets.filter(
      (t) => !(t.name === calc.tableName && t.systemId === calc.systemId),
    );
    ctx.save();
    change({ tableName: "" });
  });
}
export function addReferenceShot(tables, { name, systemId, shot }) {
  const found = tables.find((t) => t.name === name && t.systemId === systemId);
  if (!found) return [...tables, { name, systemId, shots: [shot] }];
  return tables.map((t) =>
    t === found ? { ...t, shots: [...t.shots, shot] } : t,
  );
}
