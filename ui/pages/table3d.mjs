/**
 * Trang Bàn 3D: chọn bộ số và thế bi, chọn điểm đánh ngay trên bàn, đánh rồi
 * xem mình lệch bao nhiêu. Máy không có 3D thì dùng bàn 2D với cùng bài tập.
 */
import { atEp, isPlayable, placeLevels } from "../boso-model.mjs";
import {
  numberNear,
  orientationById,
  scaleLabels,
  scaleRange,
} from "../boso-solver.mjs";
import {
  FREE,
  aimDrill,
  aimRange,
  aimStep,
  aimTolerance,
  canPlace,
  drillsOf,
  firstAim,
  freeControl,
  freeShot,
  isRailFirst,
  judgeDrill,
  placeDrill,
  playDrill,
  randomDrill,
  toDrill,
  turnedDrill,
} from "../drill-model.mjs";
import {
  aimGeometry,
  contactDescription,
  interpolateShot,
} from "../replay-model.mjs";
import { createAttempt } from "../skill-model.mjs";
import { animateShot, bindTable, cuePath, tableSvg } from "../table-view.mjs";
import {
  arrivalRail,
  equationHtml,
  legendHtml,
  numberMarks,
  routeName,
  shownNumbers,
  vi,
} from "./shared.mjs";

const MODES = {
  mau: "Thế mẫu",
  "ngau-nhien": "Ngẫu nhiên",
  "tu-dat": "Tự đặt bi",
};
const HELPS = {
  tinh: [
    "Tính hộ",
    "Ba số hiện ngay khi bạn đổi điểm đánh. Lượt này không tính điểm.",
  ],
  so: ["Hiện số", "Số nằm trên băng, bạn tự đọc điểm đầu rồi tính."],
  khong: ["Không số", "Giấu số và tia ngắm, như trên bàn thật."],
};
const FIRSTS = { rail: "Đánh băng trước", one: "Chạm bi vàng trước" };
const VIEWS = { toan: "Toàn bàn", co: "Sau cơ", tren: "Trên cao" };
/** Tìm thế ngẫu nhiên quá lâu thì lấy một thế mẫu rồi lật sang hướng khác. */
const SEARCH_MS = 1200;

export const tableState = (systemId = "bo-50") => ({
  systemId,
  mode: "mau",
  help: "so",
  view: "toan",
  index: 0,
  drill: null,
  aim: null,
  // ngam: đang ngắm · chay: bi đang chạy · xong: đã có kết quả
  phase: "ngam",
  sample: false,
  counted: false,
  result: null,
  place: {
    balls: {
      cue: { x: 24, y: 72 },
      one: { x: 44, y: 46 },
      two: { x: 80, y: 30 },
    },
    arrival: null,
    first: "rail",
    ep: 2,
    moved: false,
  },
});
const view = (ctx) => (ctx.state.ban ||= tableState());
const systemsOf = (ctx) => ctx.state.content.systems.filter(isPlayable);
const systemOf = (ctx) =>
  systemsOf(ctx).find((s) => s.id === view(ctx).systemId) || null;
const drillsHere = (ctx) => drillsOf(ctx.state.content, view(ctx).systemId);
const isFree = (ctx) => view(ctx).systemId === FREE;

function setDrill(ctx, drill) {
  const v = view(ctx);
  const system = systemOf(ctx);
  Object.assign(v, {
    drill,
    phase: "ngam",
    sample: false,
    // Đã xem mẫu hoặc nhờ tính hộ thì lượt này chỉ để tập, không tính điểm.
    counted: Boolean(system && v.help === "tinh"),
    result: null,
    aim: drill
      ? system
        ? firstAim(drill, system)
        : freeControl(drill).first
      : null,
  });
}
function openIndex(ctx, index) {
  const v = view(ctx);
  const drills = drillsHere(ctx);
  v.index = drills.length ? (index + drills.length) % drills.length : 0;
  setDrill(ctx, drills[v.index] || null);
}
function setSystem(ctx, systemId) {
  const v = view(ctx);
  v.systemId = systemId;
  if (systemId === FREE) v.mode = "mau";
  v.place.arrival = null;
  if (systemOf(ctx)?.railOnly) v.place.first = "rail";
  startMode(ctx);
}
function startMode(ctx) {
  const v = view(ctx);
  if (v.mode === "mau") openIndex(ctx, 0);
  else {
    setDrill(ctx, null);
    if (v.mode !== "tu-dat") return;
    if (v.place.moved) solvePlace(ctx);
    else resetPlace(ctx);
  }
}
/** Địa chỉ #ban/<bộ số | thế mẫu | kiểu tập>; mỗi địa chỉ chỉ áp một lần. */
function applyParam(ctx, param) {
  const v = view(ctx);
  if (!systemsOf(ctx).length || (v.param === param && (v.drill || v.placed)))
    return;
  const first = v.param === undefined && !v.drill;
  v.param = param;
  if (MODES[param]) {
    v.mode = param;
    startMode(ctx);
    return;
  }
  const systems = [...systemsOf(ctx).map((s) => s.id), FREE];
  if (systems.includes(param)) {
    v.mode = "mau";
    setSystem(ctx, param);
    return;
  }
  for (const id of param ? systems : []) {
    const index = drillsOf(ctx.state.content, id).findIndex(
      (drill) => drill.id === param,
    );
    if (index < 0) continue;
    Object.assign(v, { mode: "mau", systemId: id });
    openIndex(ctx, index);
    return;
  }
  if (first || (!v.drill && v.mode === "mau")) setSystem(ctx, v.systemId);
}
/** Mở một thế bi có sẵn số từ trang khác, ví dụ câu luyện mắt. */
export function openDrill(state, system, item) {
  const v = (state.ban ||= tableState());
  Object.assign(v, { systemId: system.id, mode: "mau", param: "the" });
  v.pending = toDrill({ ...item, id: null }, system);
}

/**
 * Thế ban đầu của Tự đặt bi lấy từ một thế mẫu cùng kiểu cú, nên chắc chắn có
 * điểm đánh để người học bắt đầu dời bi từ đó.
 */
function resetPlace(ctx) {
  const { place } = view(ctx);
  const drill = drillsHere(ctx)
    .filter((d) => isRailFirst(d) === (place.first === "rail"))
    .at(-1);
  Object.assign(
    place,
    drill
      ? {
          balls: drill.balls,
          arrival: drill.numbers.arrival,
          ep: Math.abs(drill.shot.english),
        }
      : { balls: tableState().place.balls, arrival: null },
    { moved: false },
  );
  solvePlace(ctx);
}
function solvePlace(ctx) {
  const v = view(ctx);
  const system = systemOf(ctx);
  const { place } = v;
  const [low, high] = scaleRange(system.scales.arrival);
  const levels = placeLevels(system);
  if (!levels.includes(place.ep)) place.ep = levels[0];
  place.arrival ??= Math.round((low + (high - low) * 0.35) / 5) * 5 || high / 2;
  v.placed = placeDrill({
    system,
    balls: place.balls,
    arrival: place.arrival,
    first: place.first,
    ep: place.ep,
  });
}

/** Cú đánh ứng với lựa chọn hiện tại của người học. */
function chosenShot(ctx) {
  const v = view(ctx);
  if (v.mode === "tu-dat") return v.placed;
  if (!v.drill) return { ok: false, reason: "" };
  const system = systemOf(ctx);
  if (!system)
    return {
      ok: true,
      shot: v.sample ? v.drill.shot : freeShot(v.drill, v.aim),
    };
  // Khi đã có kết quả thì bàn hiện đường đúng, để so với đường bi vừa chạy.
  const answer = v.sample || v.phase === "xong";
  return aimDrill(v.drill, system, answer ? v.drill.numbers.aim : v.aim);
}
/**
 * Mọi thứ cần vẽ lên bàn, dùng chung cho bàn 3D và bàn 2D.
 * Thuần: chỉ đọc trạng thái, nên kiểm thử được mà không cần trình duyệt.
 */
export function tableModel(ctx) {
  const v = view(ctx);
  const system = systemOf(ctx);
  const placing = v.mode === "tu-dat";
  const balls = placing ? v.place.balls : v.drill?.balls;
  if (!balls) return null;
  const chosen = chosenShot(ctx);
  const orientation = orientationById(
    placing ? v.placed.orientation : v.drill.orientation,
  );
  const reveal = placing || v.sample || v.phase === "xong";
  const showNumbers = system && (reveal || v.help !== "khong");
  const numbers = placing ? v.placed.numbers : v.drill.numbers;
  const model = {
    balls,
    shot: chosen.ok ? chosen.shot : null,
    labels: showNumbers ? scaleLabels(system, orientation) : [],
    marks: [],
    ray: null,
    via: balls.cue,
    contact: null,
    target: null,
    movable: placing && v.phase !== "chay" ? ["cue", "one", "two"] : [],
    aimable: Boolean(
      system && !placing && v.phase === "ngam" && v.help !== "khong",
    ),
  };
  if (system && numbers) {
    const all = numberMarks(system, numbers, orientation);
    const goal = all.find((mark) => mark.role === "arrival");
    if (reveal || v.help !== "khong") model.target = goal?.point || null;
    if (reveal) model.marks = all;
    else if (v.help !== "khong" && chosen.ok) {
      const live = numberMarks(
        system,
        { ...numbers, start: chosen.start, aim: v.aim },
        orientation,
      );
      // Điểm đánh đi từng 1/4 số ở Plus System nên ghi đủ hai chữ số lẻ.
      model.marks = live
        .filter((mark) => mark.role !== "start" || v.help === "tinh")
        .map((mark) =>
          mark.role === "aim" ? { ...mark, text: aimText(ctx) } : mark,
        );
    }
    if (chosen.ok && chosen.ray && (reveal || v.help !== "khong"))
      model.ray = chosen.ray;
  }
  if (!chosen.ok) return model;
  const { shot } = chosen;
  if (shot.aimPoint) model.toward = shot.aimPoint;
  else {
    const target = balls[shot.targetBall];
    const { ghost } = aimGeometry(balls.cue, target, shot.cutAngle);
    model.contact = {
      x: (ghost.x / 2.84 + 0.5) * 100,
      y: (ghost.z / 1.42 + 0.5) * 100,
    };
    model.toward = model.contact;
    model.via = model.contact;
  }
  return model;
}

// ---- Khung bên cạnh bàn ----
const tabs = (items, active, name, extra = "") =>
  `<div class="ban-tabs" role="group" ${extra}>${Object.entries(items)
    .map(
      ([id, label]) =>
        `<button type="button" data-${name}="${id}" aria-pressed="${id === active}">${Array.isArray(label) ? label[0] : label}</button>`,
    )
    .join("")}</div>`;
const side = (english) =>
  english
    ? `Ép phê ${english > 0 ? "phải" : "trái"} ${vi(Math.abs(english), 1)} EP`
    : "Không ép phê";
const ballName = (id) => (id === "two" ? "đỏ" : "vàng");
function factsHtml(shot, system) {
  const first = shot.aimPoint
    ? "Đánh băng trước"
    : `Chạm bi ${ballName(shot.targetBall)} trước`;
  const height = shot.vertical
    ? `<li>${shot.vertical > 0 ? "Đầu bi" : "Đuôi bi"} ${vi(Math.abs(shot.vertical), 1)}</li>`
    : "";
  const worth = system?.spinValue
    ? `, tính ${vi(Math.abs(shot.english) * system.spinValue)}`
    : "";
  return `<ul class="ban-facts"><li>${first}</li><li>${side(shot.english)}${worth}</li>${height}<li>Lực ${shot.force}/100</li></ul>`;
}
/** Các thế mẫu đã đánh đúng ít nhất một lần. */
const solvedIds = (ctx) =>
  new Set(
    ctx.state.attempts
      .filter((a) => a.kind === "ban3d" && a.score === 100 && a.drillId)
      .map((a) => a.drillId),
  );
function pickerHtml(ctx) {
  const v = view(ctx);
  if (v.mode === "ngau-nhien")
    return `<div class="ban-pick"><b>Thế ngẫu nhiên</b><button type="button" class="text-button" data-next>Đổi thế khác</button></div>`;
  const drills = drillsHere(ctx),
    solved = solvedIds(ctx);
  if (!v.drill?.id) return `<div class="ban-pick"><b>Thế đang mở</b></div>`;
  return `<div class="ban-pick"><button type="button" class="ban-step" data-prev aria-label="Thế trước">‹</button><b>Thế ${v.index + 1}/${drills.length}</b><button type="button" class="ban-step" data-next aria-label="Thế sau">›</button></div>
<ol class="ban-dots" aria-label="Các thế bi, đã đánh đúng ${drills.filter((d) => solved.has(d.id)).length}/${drills.length}">${drills
    .map(
      (d, i) =>
        `<li><button type="button" data-drill="${i}" class="${solved.has(d.id) ? "is-done" : ""}"${i === v.index ? ' aria-current="true"' : ""} aria-label="Thế ${i + 1}${solved.has(d.id) ? ", đã đúng" : ""}">${i + 1}</button></li>`,
    )
    .join("")}</ol>`;
}
function aimText(ctx) {
  const v = view(ctx);
  if (systemOf(ctx)) return vi(v.aim, systemOf(ctx).decimals ? 2 : 0);
  return freeControl(v.drill).kind === "cut"
    ? contactDescription(v.aim)
    : `${vi(v.aim, 1)} nút`;
}
function controlHtml(ctx) {
  const v = view(ctx);
  const system = systemOf(ctx);
  const free = system ? null : freeControl(v.drill);
  const [low, high] = free ? free.range : aimRange(v.drill, system);
  const step = free ? free.step : aimStep(system);
  const name = system
    ? "Điểm đánh"
    : free.kind === "cut"
      ? "Độ dày"
      : "Chỗ chạm băng";
  const off = v.phase === "ngam" ? "" : " disabled";
  return `<div class="ban-aim${free ? " is-free" : ""}"><label for="banAim">${name}</label><div><button type="button" class="ban-step" data-nudge="-1" aria-label="Giảm"${off}>−</button><output id="banAimValue" for="banAim">${aimText(ctx)}</output><button type="button" class="ban-step" data-nudge="1" aria-label="Tăng"${off}>+</button></div><input id="banAim" type="range" min="${low}" max="${high}" step="${step}" value="${v.aim}"${off}/></div>
<div id="banLive">${liveHtml(ctx)}</div>`;
}
/** Dòng dưới điểm đánh, đổi theo từng nấc kéo. */
function liveHtml(ctx) {
  const v = view(ctx);
  const system = systemOf(ctx);
  if (v.phase !== "ngam" || !v.drill || !system) return "";
  const chosen = chosenShot(ctx);
  if (!chosen.ok) return `<p class="is-wrong">${ctx.escape(chosen.reason)}</p>`;
  const thickness = isRailFirst(v.drill)
    ? ""
    : `<p class="hint">App chỉnh độ dày cho khớp: ${contactDescription(chosen.shot.cutAngle)}.</p>`;
  const { start, arrival } = chosen;
  return `${v.help === "tinh" ? equationHtml(system, { start, aim: v.aim, arrival }, v.drill.shot.english) : ""}${thickness}`;
}
function resultHtml(ctx) {
  const v = view(ctx);
  const { result } = v;
  if (!result) return "";
  const system = systemOf(ctx);
  const n = (value) => vi(value, system?.decimals ? 2 : 0);
  let title, detail;
  if (!system) {
    title = result.scored ? "Có điểm" : "Chưa có điểm";
    detail = result.scored
      ? `Bi chủ chạm ${result.cushions} băng trước khi ăn đủ hai bi.`
      : "Bấm Xem mẫu để thấy một cách ghi điểm.";
  } else {
    const { numbers } = v.drill;
    const landed =
      result.arrival === null ? "" : ` Bi về ${vi(result.arrival, 1)}.`;
    title = result.correct
      ? result.scored
        ? "Đúng số, có điểm"
        : "Đúng số, chưa ăn đủ hai bi"
      : "Chưa đúng số";
    detail = result.correct
      ? `Bạn đánh vào ${n(v.aim)}, số chuẩn là ${n(numbers.aim)}.${landed}`
      : `Bạn đánh vào ${n(v.aim)}, số chuẩn là ${n(numbers.aim)}.${landed} Đề cần ${n(numbers.arrival)}.`;
  }
  const kiss = result.kiss ? " Hai bi chạm nhau trên đường đi (đá bi)." : "";
  return `<div class="ban-result ${result.correct ? "is-good" : "is-bad"}"><h2>${title}</h2><p>${detail}${kiss}</p>${system ? equationHtml(system, v.drill.numbers, v.drill.shot.english) : ""}</div>`;
}
function actionsHtml(ctx) {
  const v = view(ctx);
  if (v.phase === "chay")
    return `<div class="actions"><button type="button" class="button ghost" data-skip>Bỏ qua, xem kết quả</button></div>`;
  if (v.phase === "xong")
    return `<div class="actions"><button type="button" class="button" data-next>Thế tiếp</button><button type="button" class="button ghost" data-again>Đánh lại</button><button type="button" class="text-button" data-sample>Xem mẫu</button></div>`;
  const ok = chosenShot(ctx).ok;
  return `<div class="actions"><button type="button" class="button" data-shoot${ok ? "" : " disabled"}>Đánh</button><button type="button" class="button ghost" data-sample>Xem mẫu</button></div>`;
}
function drillHtml(ctx) {
  const v = view(ctx);
  const system = systemOf(ctx);
  if (!v.drill)
    return `${pickerHtml(ctx)}<p class="empty-note" role="status">${v.mode === "ngau-nhien" ? "Đang bày thế bi…" : "Bộ số này chưa có thế mẫu. Thử Ngẫu nhiên hoặc Tự đặt bi."}</p>`;
  const { numbers, shot } = v.drill;
  const answer = system
    ? equationHtml(system, numbers, shot.english)
    : `<p>${shot.aimPoint ? "Bi chủ chạm băng trước." : contactDescription(shot.cutAngle)}</p>`;
  const control =
    v.phase === "xong"
      ? `<div role="status">${resultHtml(ctx)}</div>`
      : v.sample
        ? `<div class="ban-result" role="status"><h2>Cú mẫu</h2>${answer}</div>`
        : controlHtml(ctx);
  const route = `${factsHtml(shot, system)}${system ? `<p class="hint">${routeName(system, orientationById(v.drill.orientation))}</p>` : ""}`;
  const task = system
    ? `Đưa bi chủ về <b class="tv-arrival">${vi(numbers.arrival, system.decimals)}</b> ở ${arrivalRail(system)}. Đánh vào số mấy?`
    : "Chỉnh cú đánh để bi chủ đi đủ ba băng rồi ăn cả hai bi.";
  return `${pickerHtml(ctx)}<p class="ban-task">${task}</p>${v.phase === "xong" ? "" : route}${control}<div id="banActions">${actionsHtml(ctx)}</div>`;
}
function placeHtml(ctx) {
  const v = view(ctx);
  const system = systemOf(ctx);
  const { place, placed } = v;
  const [low, high] = scaleRange(system.scales.arrival);
  const levels = placeLevels(system);
  return `<p class="ban-task">Kéo ba bi tới chỗ bạn muốn. App tính ngay điểm đánh.</p>
${system.railOnly ? "" : tabs(FIRSTS, place.first, "first", 'aria-label="Cú đánh"')}
<div class="ban-aim"><label for="banArrival">Điểm trúng</label><div><output id="banArrivalValue" class="tv-arrival" for="banArrival">${vi(place.arrival, system.decimals)}</output></div><input id="banArrival" type="range" min="${low}" max="${high}" step="${system.decimals ? 0.5 : 1}" value="${place.arrival}"/></div>
${
  levels.length > 1
    ? `<label class="ban-ep">Ép phê<select id="banEp">${levels
        .map(
          (ep) =>
            `<option value="${ep}"${place.ep === ep ? " selected" : ""}>${ep} EP</option>`,
        )
        .join("")}</select></label>`
    : ""
}
<div id="banLive" role="status">${placeLiveHtml(ctx)}</div>
<div id="banActions">${v.phase === "chay" ? actionsHtml(ctx) : `<div class="actions"><button type="button" class="button" data-shoot${placed.ok ? "" : " disabled"}>Đánh thử</button><button type="button" class="button ghost" data-reset-balls>Đặt lại bi</button></div>`}</div>`;
}
function placeLiveHtml(ctx) {
  const v = view(ctx);
  const system = systemOf(ctx);
  const { place, placed, result } = v;
  if (!placed.ok)
    return placed.reason
      ? `<p class="is-wrong">${ctx.escape(placed.reason)}</p>`
      : '<p class="hint">Thả bi để app tính điểm đánh.</p>';
  const after = result
    ? `<p class="${result.scored ? "is-ok" : ""}">${result.arrival === null ? "Bi chủ không đi đúng đường băng của bộ số." : `Bi về ${vi(result.arrival, 1)}.`} ${result.scored ? "Có điểm." : "Chưa ăn đủ hai bi."}</p>`
    : "";
  const thickness = placed.shot.aimPoint
    ? ""
    : `<p class="hint">Độ dày: ${contactDescription(placed.shot.cutAngle)}.</p>`;
  const own = atEp(system, place.ep);
  return `${equationHtml(own, shownNumbers(own, placed.numbers))}${factsHtml(placed.shot, system)}${thickness}${after}`;
}
export function panelHtml(ctx) {
  const v = view(ctx);
  const systems = systemsOf(ctx);
  const free = isFree(ctx);
  const modes = free ? { mau: MODES.mau } : MODES;
  const system = systemOf(ctx);
  return `<h1>Bàn 3D</h1>
<label class="ban-system">Luyện<select id="banSystem">${systems.map((s) => `<option value="${s.id}"${s.id === v.systemId ? " selected" : ""}>${ctx.escape(s.name)}</option>`).join("")}<option value="${FREE}"${free ? " selected" : ""}>Thế tự do, không bộ số</option></select></label>
${free ? "" : tabs(modes, v.mode, "mode", 'aria-label="Kiểu tập"')}
${v.mode === "tu-dat" ? placeHtml(ctx) : drillHtml(ctx)}
${system && v.mode !== "tu-dat" ? `<div class="ban-help"><span>Trợ giúp</span>${tabs(HELPS, v.help, "help", 'aria-label="Mức trợ giúp"')}<p class="hint">${HELPS[v.help][1]}</p></div>` : ""}
${system ? `${legendHtml()}<p class="hint">${v.mode === "tu-dat" ? "" : `Cho phép lệch ${vi(aimTolerance(system), 2)} khi chấm điểm đánh. `}<a href="#learn">Cách tính ${ctx.escape(system.name)}</a></p>` : ""}
<p class="hint">Số chạy đúng trên bàn thi đấu mô phỏng. App chưa đo theo bàn thật.</p>
${v.light ? '<p class="hint">Trình duyệt này đang tắt tăng tốc đồ họa nên app dùng bản 3D nhẹ, mọi bài tập vẫn như cũ. Muốn hình chi tiết hơn, bật "tăng tốc đồ họa" (hoặc "tăng tốc phần cứng") trong phần cài đặt của trình duyệt rồi mở lại.</p>' : ""}`;
}

export function render(ctx, param) {
  if (!systemsOf(ctx).length)
    return '<p class="empty-note">Chưa tải được dữ liệu bộ số.</p>';
  applyParam(ctx, param);
  const v = view(ctx);
  // Rời trang đúng lúc đang kéo bi thì số chưa kịp tính.
  if (v.mode === "tu-dat" && !v.placed.ok && !v.placed.reason) solvePlace(ctx);
  if (v.pending) {
    setDrill(ctx, v.pending);
    v.pending = null;
  }
  return `<section class="ban"><div class="ban-stage"><div class="ban-canvas" id="banCanvas"><p class="ban-loading" role="status">Đang dựng bàn…</p></div>${tabs(VIEWS, v.view, "view", 'aria-label="Góc nhìn"')}<div class="ban-tools"><button type="button" data-zoom="0.8" aria-label="Thu nhỏ">−</button><button type="button" data-zoom="1.25" aria-label="Phóng to">+</button><button type="button" data-full aria-pressed="false">Toàn màn hình</button></div><p class="ban-tip" id="banTip"></p></div><aside class="ban-panel" id="banPanel">${panelHtml(ctx)}</aside></section>`;
}

/**
 * Cuộn thêm bao nhiêu px để thấy khung kết quả. Khi xếp dọc, bàn dính ở trên và
 * thanh nút dính ở dưới nên chỉ còn khoảng giữa hai thứ đó.
 */
export function revealOffset({ box, stage, side, bar, height }) {
  const gap = 12;
  const top = (side ? 0 : stage) + gap,
    bottom = height - bar - gap;
  if (box.top < top) return box.top - top;
  return box.bottom > bottom ? Math.min(box.bottom - bottom, box.top - top) : 0;
}

/** Bàn 2D thay thế, cùng các hàm mà trang gọi tới bàn 3D. */
function flatTable(host, { onBallDrag }) {
  let stop = null,
    last = null,
    paths = [];
  const show = (model) => {
    last = model;
    host.innerHTML = tableSvg({
      id: "banSvg",
      balls: model.balls,
      labels: model.labels,
      marks: model.marks,
      ray: model.ray,
      paths,
      draggable: model.movable,
      title: "Bàn luyện tập",
    });
    bindTable(
      host.querySelector("#banSvg"),
      () => last.balls,
      (id, point, done) => done && onBallDrag(id, point, done),
    );
  };
  return {
    flat: true,
    show,
    annotate(model) {
      stop?.();
      show(model);
    },
    run(shot, { onDecided, onDone }) {
      paths = [cuePath(shot)];
      show(last);
      stop = animateShot(
        host.querySelector("#banSvg"),
        shot,
        interpolateShot,
        () => {
          onDecided();
          onDone();
        },
      );
    },
    clear() {
      paths = [];
    },
    stop: () => stop?.(),
    dispose: () => stop?.(),
  };
}
/** Đưa `tableModel` lên bàn 3D. */
function sceneTable(scene) {
  /** Hiện số mà không động tới bi, dùng khi bi còn đang lăn. */
  const annotate = (model) => {
    const active = new Set(model.marks.map((m) => `${m.role}:${m.value}`));
    scene.setNumbers(
      model.labels.filter((l) => !active.has(`${l.role}:${l.value}`)),
    );
    scene.setMarks(model.marks);
    scene.setTarget(model.target);
    scene.setRay(model.ray, model.via);
  };
  return {
    annotate,
    show(model) {
      scene.setBalls(model.balls);
      annotate(model);
      scene.setGhost(model.balls.cue, model.contact);
      scene.setCue(model.toward && model.balls.cue, model.toward, model.shot);
      scene.setInput({ balls: model.movable, aim: model.aimable });
    },
    run: scene.run,
    stop: scene.stop,
    skip: scene.skip,
    clear: scene.clearTrail,
    view: scene.setView,
    zoom: scene.zoomBy,
    light: scene.isSoft,
    dispose: scene.dispose,
  };
}

export function bind(ctx) {
  const panel = document.querySelector("#banPanel");
  if (!panel) return undefined;
  const v = view(ctx);
  const canvasHost = document.querySelector("#banCanvas");
  const tip = document.querySelector("#banTip");
  let table = null,
    gone = false,
    timer = 0,
    rest = 0,
    skip = null;

  const paint = () => {
    // Bi đang chạy thì để yên bàn; bàn tự báo lại khi có kết quả.
    if (!table || v.phase === "chay") return;
    clearTimeout(rest);
    const model = tableModel(ctx);
    if (v.phase === "xong") {
      table.annotate(model);
      tip.textContent = "";
      return;
    }
    // Bi của cú trước có thể còn lăn; đổi bài thì dừng lại.
    table.stop();
    if (!model) return;
    table.show(model);
    // Nhắc cách thao tác tới khi người dùng đã tự kéo được một lần.
    const drag = model.movable.length
      ? !v.place.moved && "Kéo bi để dời."
      : model.aimable && !v.movedAim && "Kéo đĩa vàng để đổi điểm đánh.";
    tip.textContent = (!table.flat && drag) || "";
  };
  /** Dựng lại khung bên cạnh mà không làm mất chỗ đứng của người dùng phím. */
  const drawPanel = () => {
    const active = panel.contains(document.activeElement)
      ? document.activeElement
      : null;
    const [name, value] = Object.entries(active?.dataset || {})[0] || [];
    const key = active?.id
      ? `#${active.id}`
      : name &&
        `[data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${value}"]`;
    panel.innerHTML = panelHtml(ctx);
    if (!active) return;
    const again =
      (key && panel.querySelector(`${key}:not(:disabled)`)) ||
      panel.querySelector("#banActions button:not(:disabled)");
    again?.focus({ preventScroll: true });
  };
  const refresh = () => {
    if (gone) return;
    drawPanel();
    paint();
  };
  /** Đổi điểm đánh mà không dựng lại khung, để thanh trượt không bị nhả. */
  const setAim = (value) => {
    if (v.phase !== "ngam" || !v.drill) return;
    const slider = panel.querySelector("#banAim");
    const next = Math.max(
      Number(slider.min),
      Math.min(Number(slider.max), value),
    );
    if (next === v.aim) return;
    v.aim = next;
    slider.value = String(next);
    panel.querySelector("#banAimValue").textContent = aimText(ctx);
    panel.querySelector("#banLive").innerHTML = liveHtml(ctx);
    panel.querySelector("[data-shoot]").disabled = !chosenShot(ctx).ok;
    paint();
  };
  const reveal = () => {
    const box = panel.querySelector(".ban-result")?.getBoundingClientRect();
    if (!box) return;
    const stage = canvasHost.closest(".ban-stage").getBoundingClientRect();
    const actions = panel.querySelector("#banActions");
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const top = revealOffset({
      box,
      stage: stage.height,
      side: box.left >= stage.right,
      bar:
        getComputedStyle(actions).position === "sticky"
          ? actions.offsetHeight
          : 0,
      // Trên điện thoại thanh nút nằm trên thanh điều hướng, không sát đáy.
      height: innerHeight - (parseFloat(getComputedStyle(actions).bottom) || 0),
    });
    if (top) scrollBy({ top, behavior: calm ? "auto" : "smooth" });
  };
  const search = () => {
    clearTimeout(timer);
    if (v.mode !== "ngau-nhien" || v.drill) return;
    const system = systemOf(ctx);
    const begin = performance.now();
    const step = () => {
      if (gone || v.mode !== "ngau-nhien" || v.drill) return;
      let drill = randomDrill(system, { tries: 1 });
      if (!drill && performance.now() - begin > SEARCH_MS) {
        const drills = drillsHere(ctx);
        if (drills.length) drill = turnedDrill(drills);
        else if (performance.now() - begin > SEARCH_MS * 8) {
          v.mode = "tu-dat";
          startMode(ctx);
          refresh();
          ctx.toast("Chưa bày được thế ngẫu nhiên cho bộ này");
          return;
        }
      }
      if (!drill) {
        timer = setTimeout(step, 0);
        return;
      }
      setDrill(ctx, drill);
      refresh();
    };
    timer = setTimeout(step, 30);
  };
  const nextDrill = (step = 1) => {
    table?.stop();
    table?.clear?.();
    if (v.mode === "ngau-nhien" || !v.drill?.id) {
      if (v.mode === "ngau-nhien") setDrill(ctx, null);
      else openIndex(ctx, 0);
    } else openIndex(ctx, v.index + step);
    refresh();
    search();
  };
  const finish = (shot) => {
    const placing = v.mode === "tu-dat";
    const system = systemOf(ctx);
    const drill = placing ? { ...v.placed, balls: v.place.balls } : v.drill;
    const aim = placing ? drill.numbers.aim : v.aim;
    const result = judgeDrill(drill, system, aim, shot);
    const watched = v.sample;
    v.sample = false;
    if (placing || !watched) v.result = result;
    v.phase = placing || watched ? "ngam" : "xong";
    // Chỉ lần đánh đầu của mỗi thế được tính.
    if (!placing && !watched && !v.counted)
      ctx.recordAttempt(
        createAttempt({
          kind: "ban3d",
          skill: system ? "calculate" : "aim",
          drillId: v.drill.id,
          systemId: system?.id || null,
          score: result.correct ? 100 : 0,
          metrics: { aim, off: result.off, scored: result.scored },
        }),
      );
    // Xem mẫu rồi thì đáp án đã lộ, các lần sau chỉ để tập.
    if (!placing) v.counted = true;
    drawPanel();
    if (v.phase !== "xong") return;
    paint();
    reveal();
  };
  const shoot = (sample = false) => {
    if (v.phase === "chay" || !table) return;
    v.sample = sample;
    v.result = null;
    const chosen = chosenShot(ctx);
    if (!chosen.ok) {
      v.sample = false;
      return;
    }
    clearTimeout(rest);
    table.stop();
    table.show(tableModel(ctx));
    tip.textContent = "";
    v.phase = "chay";
    drawPanel();
    const drill =
      v.mode === "tu-dat" ? { ...v.placed, balls: v.place.balls } : v.drill;
    const shot = playDrill(drill, chosen.shot);
    const { decidedAt } = judgeDrill(drill, systemOf(ctx), v.aim, shot);
    skip = () => {
      if (table.skip) table.skip();
      else {
        table.stop();
        finish(shot);
      }
    };
    table.run(shot, {
      decidedAt,
      onDecided: () => finish(shot),
      onDone: () => {
        // Sau cú mẫu hoặc cú thử thì đặt lại bi, đường bi vẫn còn trên bàn.
        if (v.phase === "ngam") rest = setTimeout(paint, 900);
      },
    });
  };
  const onDrag = {
    onAimDrag: (point) => {
      const system = systemOf(ctx);
      if (!system || !v.drill) return;
      v.movedAim = true;
      const near = numberNear(
        system.scales.aim,
        orientationById(v.drill.orientation),
        point,
        aimStep(system),
      );
      setAim(near.value);
    },
    onBallDrag: (id, point, done) => {
      if (v.mode !== "tu-dat" || v.phase === "chay") return;
      v.place.moved = true;
      const next = { ...v.place.balls, [id]: point };
      if (canPlace(next)) v.place.balls = next;
      else if (!done) return;
      v.result = null;
      table.clear?.();
      const update = () => {
        if (gone || v.mode !== "tu-dat") return;
        panel.querySelector("#banLive").innerHTML = placeLiveHtml(ctx);
        panel.querySelector("[data-shoot]").disabled = !v.placed.ok;
        paint();
      };
      clearTimeout(timer);
      if (v.place.first === "rail") solvePlace(ctx);
      else {
        // Chạm bi trước phải dò nhiều độ dày, mất vài trăm ms, nên chỉ tính
        // khi đã thả tay và sau khi bi đã vẽ xong ở chỗ mới.
        v.placed = { ...v.placed, ok: false, numbers: null, reason: null };
        if (done)
          timer = setTimeout(() => {
            solvePlace(ctx);
            update();
          }, 40);
      }
      update();
    },
  };
  panel.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const { dataset } = button;
    if (dataset.mode) {
      table?.stop();
      table?.clear?.();
      v.mode = dataset.mode;
      v.phase = "ngam";
      v.result = null;
      startMode(ctx);
      refresh();
      search();
    } else if (dataset.first) {
      if (v.phase === "chay") return;
      v.place.first = dataset.first;
      v.result = null;
      table?.clear?.();
      if (v.place.moved) solvePlace(ctx);
      else resetPlace(ctx);
      refresh();
    } else if (dataset.help) {
      v.help = dataset.help;
      if (v.help === "tinh") v.counted = true;
      refresh();
    } else if (dataset.nudge)
      setAim(
        Math.round(
          (v.aim +
            Number(dataset.nudge) *
              Number(panel.querySelector("#banAim").step)) *
            100,
        ) / 100,
      );
    else if ("shoot" in dataset) {
      table?.clear?.();
      shoot();
    } else if ("sample" in dataset) {
      table?.clear?.();
      v.phase = "ngam";
      shoot(true);
    } else if ("again" in dataset) {
      table?.stop();
      table?.clear?.();
      Object.assign(v, { phase: "ngam", result: null });
      refresh();
    } else if ("skip" in dataset) skip?.();
    else if ("next" in dataset) nextDrill(1);
    else if ("prev" in dataset) nextDrill(-1);
    else if (dataset.drill) nextDrill(Number(dataset.drill) - v.index);
    else if ("resetBalls" in dataset) {
      v.result = null;
      table?.clear?.();
      resetPlace(ctx);
      refresh();
    }
  });
  panel.addEventListener("input", (event) => {
    const { id, value } = event.target;
    if (id === "banAim") setAim(Number(value));
    if (id !== "banArrival") return;
    v.place.arrival = Number(value);
    v.result = null;
    panel.querySelector("#banArrivalValue").textContent = vi(
      v.place.arrival,
      systemOf(ctx).decimals,
    );
    if (v.place.first === "rail") {
      solvePlace(ctx);
      panel.querySelector("#banLive").innerHTML = placeLiveHtml(ctx);
      paint();
    }
  });
  panel.addEventListener("change", (event) => {
    const { id, value } = event.target;
    if (id === "banSystem") {
      table?.stop();
      table?.clear?.();
      v.phase = "ngam";
      setSystem(ctx, value);
      refresh();
      search();
      panel.querySelector("#banSystem").focus();
      return;
    }
    if (id === "banEp") v.place.ep = Number(value);
    else if (id !== "banArrival") return;
    v.result = null;
    table?.clear?.();
    solvePlace(ctx);
    refresh();
  });
  document.querySelectorAll("[data-view]").forEach((button) =>
    button.addEventListener("click", () => {
      v.view = button.dataset.view;
      document
        .querySelectorAll("[data-view]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      table?.view?.(v.view);
    }),
  );

  const page = canvasHost.closest(".ban");
  document
    .querySelectorAll("[data-zoom]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        table?.zoom?.(Number(button.dataset.zoom)),
      ),
    );
  const fullButton = document.querySelector("[data-full]");
  fullButton.hidden = !document.fullscreenEnabled;
  fullButton.addEventListener("click", () =>
    (document.fullscreenElement
      ? document.exitFullscreen()
      : page.requestFullscreen()
    ).catch(() => ctx.toast("Trình duyệt không cho mở toàn màn hình")),
  );
  const onFullscreen = () => {
    const full = document.fullscreenElement === page;
    fullButton.setAttribute("aria-pressed", String(full));
    fullButton.textContent = full ? "Thoát toàn màn hình" : "Toàn màn hình";
    // Khung đổi cỡ thì canh lại cho thấy trọn bàn.
    table?.view?.(v.view);
  };
  document.addEventListener("fullscreenchange", onFullscreen);

  /** @param {"nhe"} [renderer] ép bản vẽ nhẹ khi card đồ họa bị ngắt hẳn */
  const mount = (renderer) =>
    import("../table-scene.mjs")
      .then(({ mountTableScene }) =>
        mountTableScene(canvasHost, {
          ...onDrag,
          renderer,
          onFail: () => {
            table?.dispose();
            table = null;
            // Cú đang chạy dở thì bỏ, người học đánh lại.
            if (v.phase === "chay")
              Object.assign(v, { phase: "ngam", sample: false });
            mount("nhe");
          },
        }),
      )
      .catch((error) => {
        console.error(error);
        return null;
      })
      .then((scene) => {
        if (gone) {
          scene?.dispose();
          return;
        }
        canvasHost.querySelector(".ban-loading")?.remove();
        table = scene ? sceneTable(scene) : flatTable(canvasHost, onDrag);
        v.light = Boolean(table.light);
        page.classList.toggle("is-flat", !scene);
        const model = tableModel(ctx);
        if (model) table.show(model);
        refresh();
        table.view?.(v.view);
        search();
      });
  mount();

  return () => {
    gone = true;
    document.removeEventListener("fullscreenchange", onFullscreen);
    clearTimeout(timer);
    clearTimeout(rest);
    if (v.phase === "chay") Object.assign(v, { phase: "ngam", sample: false });
    table?.dispose();
  };
}
