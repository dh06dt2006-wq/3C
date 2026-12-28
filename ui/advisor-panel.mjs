/**
 * Bảng "Thế này dùng bộ nào?" trên trang Đánh tự do. Chế độ học bắt người học chọn trước
 * rồi mới hiện đáp án; chế độ tra cứu hiện ngay.
 */
import { positionKey } from "../physics/coach.mjs";
import { orientationById } from "./boso-solver.mjs";
import { equationHtml, numberMarks } from "./pages/shared.mjs";

const VERDICTS = {
  fit: "Hợp bộ số",
  near: "Gần đúng",
  none: "Không theo bộ số",
};
/** Người học chọn đúng khi có đường đánh khớp bộ đã chọn, hoặc đúng là không có. */
export function gradeChoice(choice, result) {
  if (choice === "none") return result.systemCount === 0;
  return result.options.some(
    (o) => o.systemId === choice && o.verdict !== "none",
  );
}
/** Tia và ba số để vẽ lên bàn 3D cho một phương án. */
export function guideFor(system, option) {
  if (!system) return null;
  const orientation = orientationById(option.orientation);
  const marks = numberMarks(system, option.numbers, orientation);
  return marks.length === 3
    ? {
        system: system.name,
        marks,
        ray: { from: marks[0].point, to: marks[1].point },
      }
    : null;
}

export function mountAdvisorPanel(
  host,
  { getContext, systems, escape, canApply, onApply, onAnswer },
) {
  const panel = document.createElement("section");
  panel.className = "card advisor-panel";
  panel.setAttribute("aria-label", "Chọn bộ số cho thế bi");
  host.append(panel);
  const cache = new Map();
  const state = {
    mode: "learn",
    status: "idle",
    progress: "",
    result: null,
    key: null,
    choice: null,
    graded: null,
  };
  let worker = null;
  const contextKey = () => {
    const { balls, tableProfile } = getContext();
    return positionKey(balls, tableProfile);
  };
  const stop = () => {
    worker?.terminate();
    worker = null;
  };
  const reveal = () =>
    state.result && (state.mode === "lookup" || state.choice !== null);

  function optionHtml(option, index) {
    const system = systems.find((s) => s.id === option.systemId);
    return `<article class="advisor-option is-${option.verdict}"><h3>${VERDICTS[option.verdict]}${system ? `: ${escape(system.name)}` : ""}</h3>${system ? equationHtml(system, option.numbers, option.shot.english) : ""}<ul>${option.reasons.map((r) => `<li>${escape(r)}</li>`).join("")}</ul>${option.kissRisk ? '<p class="is-wrong">Nguy cơ đá bi trước khi ghi điểm.</p>' : ""}<p class="hint">Ổn định ${option.robust}/4 lần thử lệch nhẹ · lực ${option.shot.force}/100</p><button type="button" class="button ghost" data-advice="${index}">Đặt cú này lên bàn</button></article>`;
  }
  function draw() {
    const { result } = state;
    const choices = [
      ...systems.map((s) => [s.id, s.name]),
      ["none", "Không bộ nào"],
    ];
    const running = state.status === "running";
    panel.innerHTML = `<div class="advisor-head"><h2>Thế này dùng bộ nào?</h2><div class="tabs" role="group" aria-label="Chế độ"><button type="button" data-advisor-mode="learn" aria-pressed="${state.mode === "learn"}" class="${state.mode === "learn" ? "active" : ""}">Tự chọn trước</button><button type="button" data-advisor-mode="lookup" aria-pressed="${state.mode === "lookup"}" class="${state.mode === "lookup" ? "active" : ""}">Xem ngay</button></div></div>
<div class="actions">${running ? '<button type="button" class="button ghost" data-advisor-stop>Dừng phân tích</button>' : `<button type="button" class="button" data-advisor-start>${result ? "Phân tích lại" : "Phân tích thế bi"}</button>`}</div>
<p role="status" aria-live="polite">${escape(state.progress)}</p>
${
  state.mode === "learn" && state.choice === null && state.status !== "idle"
    ? `<fieldset><legend>Bạn chọn bộ nào?</legend>${choices.map(([id, name]) => `<button type="button" class="button ghost" data-advisor-choice="${id}">${escape(name)}</button>`).join(" ")}</fieldset>`
    : ""
}
${state.mode === "learn" && state.choice !== null && !result ? '<p class="hint">Đã ghi lựa chọn. Đáp án hiện khi phân tích xong.</p>' : ""}
${
  reveal()
    ? `${state.graded === null ? "" : `<p class="${state.graded ? "is-ok" : "is-wrong"}">${state.graded ? "Bạn chọn đúng." : `Bạn chọn ${escape(choices.find(([id]) => id === state.choice)[1])}. Xem lý do bên dưới.`}</p>`}${result.options.length ? `<div class="advisor-options">${result.options.map(optionHtml).join("")}</div>` : "<p>Chưa tìm được cú ghi điểm nào cho thế này trong phạm vi đã thử.</p>"}<p class="hint">Kết quả từ mô phỏng, chưa đối chiếu với bàn thật.</p>`
    : ""
}`;
    bind();
  }
  function settle() {
    if (state.result && state.choice !== null && state.graded === null) {
      state.graded = gradeChoice(state.choice, state.result);
      onAnswer(state.graded, state.choice, state.result);
    }
  }
  function finish(result) {
    state.result = result;
    state.status = "done";
    state.progress = result.systemCount
      ? `Tìm được ${result.scoringCount} cú ghi điểm, ${result.systemCount} cú đi theo bộ số.`
      : `Tìm được ${result.scoringCount} cú ghi điểm, không cú nào khớp bộ số đang có.`;
    // Ở chế độ học, chưa chọn thì không để lộ kết quả qua dòng trạng thái.
    if (state.mode === "learn" && state.choice === null)
      state.progress = "Đã phân tích xong. Chọn bộ số để xem đáp án.";
    settle();
    draw();
  }
  function start() {
    stop();
    const key = contextKey();
    Object.assign(state, {
      key,
      result: null,
      choice: null,
      graded: null,
      status: "running",
      progress: "Đang thử các cách đánh…",
    });
    if (cache.has(key)) return finish(cache.get(key));
    try {
      worker = new Worker(new URL("./coach-worker.mjs", import.meta.url), {
        type: "module",
      });
    } catch {
      state.status = "idle";
      state.progress =
        "Không khởi chạy được bộ phân tích. Hãy mở app qua địa chỉ localhost.";
      return draw();
    }
    const request = worker;
    const fail = (message) => {
      if (worker !== request) return;
      stop();
      state.status = "idle";
      state.progress = message;
      draw();
    };
    worker.onerror = () => fail("Phân tích gặp lỗi. Bấm Phân tích để thử lại.");
    worker.onmessage = ({ data }) => {
      if (worker !== request) return;
      if (data.type === "error") return fail(data.message);
      if (data.type === "progress") {
        state.progress = `Đang thử ${data.checked}/${data.total} cách đánh…`;
        const line = panel.querySelector('[role="status"]');
        if (line) line.textContent = state.progress;
        return;
      }
      stop();
      if (cache.size >= 5) cache.delete(cache.keys().next().value);
      cache.set(key, data.result);
      finish(data.result);
    };
    const { balls, tableProfile } = getContext();
    worker.postMessage({
      type: "advise",
      balls: structuredClone(balls),
      tableProfile,
      systems: structuredClone(systems),
    });
    draw();
  }
  function bind() {
    const click = (selector, handler) =>
      panel
        .querySelectorAll(selector)
        .forEach((node) => node.addEventListener("click", () => handler(node)));
    click("[data-advisor-start]", start);
    click("[data-advisor-stop]", () => {
      stop();
      Object.assign(state, { status: "idle", progress: "Đã dừng phân tích." });
      draw();
    });
    click("[data-advisor-mode]", (node) => {
      state.mode = node.dataset.advisorMode;
      if (state.result) finish(state.result);
      else draw();
    });
    click("[data-advisor-choice]", (node) => {
      state.choice = node.dataset.advisorChoice;
      if (state.result) finish(state.result);
      else draw();
    });
    click("[data-advice]", (node) => {
      if (!canApply()) {
        state.progress = "Đang đánh hoặc đã khóa cú đánh, chưa đổi được.";
        return draw();
      }
      if (contextKey() !== state.key) {
        state.progress = "Thế bi đã đổi. Phân tích lại thế hiện tại.";
        return draw();
      }
      const option = state.result.options[Number(node.dataset.advice)];
      onApply(
        structuredClone(option.shot),
        guideFor(
          systems.find((s) => s.id === option.systemId),
          option,
        ),
      );
    });
  }
  draw();
  return {
    dispose() {
      stop();
      panel.remove();
    },
  };
}
