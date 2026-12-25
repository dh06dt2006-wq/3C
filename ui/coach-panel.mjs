import { positionKey } from "../physics/coach.mjs";
import { contactDescription } from "./replay-model.mjs";
const element = (tag, text, className) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (className) e.className = className;
  return e;
};
function layoutDiagram(balls) {
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 284 142");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Thế ba bi sau khi dừng");
  const rect = document.createElementNS(ns, "rect");
  rect.setAttribute("width", "284");
  rect.setAttribute("height", "142");
  rect.setAttribute("fill", "#1748a0");
  svg.append(rect);
  for (const [id, color] of Object.entries({
    cue: "#fff",
    one: "#ffda40",
    two: "#f35d60",
  })) {
    const p = balls[id];
    if (!p) continue;
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", String(p.x * 2.84));
    c.setAttribute("cy", String(p.y * 1.42));
    c.setAttribute("r", "3.075");
    c.setAttribute("fill", color);
    svg.append(c);
  }
  return svg;
}
function parameters(config) {
  return `${config.aimPoint ? "Băng trước" : contactDescription(config.cutAngle)} · Lực ${config.force}/100 · Ép phê ${config.english} · Retro/đầu bi ${config.vertical}`;
}
function detailParameters(config) {
  const target = config.targetBall === "two" ? "bi đỏ" : "bi vàng";
  const aim = config.aimPoint
    ? `điểm băng (${config.aimPoint.x.toFixed(0)}, ${config.aimPoint.y.toFixed(0)})`
    : "điểm chạm trên bi mục tiêu";
  return `Đánh ${target} · ${aim} · ra cơ ${config.delivery || "Vừa"} · lực ${config.force}/100 · ép phê ngang ${config.english} · retro/đầu bi ${config.vertical}`;
}
export function mountCoachPanel(
  host,
  { getContext, canApply, onApply, onReplay },
) {
  const panel = element("section", null, "coach-panel");
  panel.setAttribute("aria-label", "Trợ lý chiến thuật");
  const header = element("div", null, "coach-header"),
    title = element("strong", "Trợ lý chiến thuật"),
    button = element("button", "Phân tích thế bi");
  button.type = "button";
  header.append(title, button);
  const status = element(
    "p",
    "Tìm cách ghi điểm và thế đánh tiếp bằng mô phỏng cục bộ.",
  );
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const note = element(
    "small",
    "Gợi ý theo engine hiện tại, chưa hiệu chuẩn trên bàn thật. Độ ổn định là số lần ghi điểm trong 4 phép thử sai lệch nhỏ, không phải xác suất thành công.",
  );
  const list = element("div", null, "coach-options");
  panel.append(header, status, note, list);
  host.append(panel);
  const compactView = matchMedia("(max-width: 720px)");
  const syncAnalysisLayout = () => {
    for (const [index, detail] of [
      ...list.querySelectorAll(".coach-analysis"),
    ].entries())
      detail.open = index === 0 || !compactView.matches;
  };
  compactView.addEventListener("change", syncAnalysisLayout);
  let worker = null,
    timer = null,
    lastKey = null,
    resultKey = null,
    disposed = false;
  let page = 0;
  let requestedOpen = false;
  const cache = new Map();
  function stop() {
    clearTimeout(timer);
    timer = null;
    worker?.terminate();
    worker = null;
    button.textContent = "Phân tích lại";
  }
  function show(result) {
    if (requestedOpen) {
      requestedOpen = false;
      requestAnimationFrame(() => {
        if (!disposed)
          panel.scrollIntoView({ block: "start", behavior: "smooth" });
      });
    }
    resultKey = result.key;
    page = 0;
    status.textContent = result.options.length
      ? `Đã thử ${result.checked} cấu hình · tìm được ${result.scoringCount} cú ghi điểm. Chọn phương án để xem đường đi.`
      : `Chưa tìm được cú ghi điểm trong ${result.checked} cấu hình đã thử. Không có nghĩa thế này không đánh được; thử chỉnh thế hoặc phân tích lại.`;
    const pageSize = 8;
    const renderPage = () => {
      list.replaceChildren();
      const start = page * pageSize;
      for (const [offset, option] of result.options
        .slice(start, start + pageSize)
        .entries()) {
        const index = start + offset;
        const card = element("article", null, "coach-option");
        card.append(
          element(
            "h3",
            `${index + 1}. ${option.label} · ${option.result.cushions} băng trước đủ hai bi`,
          ),
          element("p", parameters(option.config)),
          element("p", detailParameters(option.config), "coach-detail"),
        );
        const analysis = element("details", null, "coach-analysis");
        analysis.open = index === 0 || !compactView.matches;
        analysis.append(element("summary", "Kỹ thuật và thế bi để lại"));
        analysis.append(
          element("p", `Kỹ thuật: ${option.explanation.technique}`),
          ...(option.explanation.diamond
            ? [element("p", `Điểm ngắm: ${option.explanation.diamond}`)]
            : []),
          element("small", option.explanation.system, "coach-system-note"),
          element(
            "p",
            `Độ ổn định: ${option.robust}/4 thử nghiệm · ${option.robust < 3 ? "Khó, cần canh chính xác" : "Biên sai số tốt hơn trong các thử nghiệm"}`,
          ),
          element("p", option.events.join(" → ")),
        );
        analysis.append(
          element("strong", "Thế bi để lại"),
          layoutDiagram(option.final),
        );
        analysis.append(
          element(
            "p",
            option.next.found
              ? `Cú tiếp theo đã tìm được · ổn định ${option.next.robust}/4 phép thử.`
              : `Chưa tìm thấy cú tiếp trong ${option.next.checked} cấu hình thử nhanh.`,
          ),
        );
        if (option.next.found) {
          const details = element("details");
          details.append(
            element("summary", "Thông số cú tiếp theo"),
            element("p", parameters(option.next.config)),
          );
          analysis.append(details);
        }
        card.append(analysis);
        const apply = element("button", "Áp dụng & xem đường bi");
        apply.type = "button";
        apply.dataset.coachApply = String(index);
        apply.disabled = !canApply();
        apply.onclick = () => {
          if (
            !canApply() ||
            positionKey(getContext().balls, getContext().tableProfile) !==
              result.key
          ) {
            status.textContent =
              "Thế bi đã đổi hoặc đang đánh. Phân tích lại thế hiện tại.";
            return;
          }
          onApply(structuredClone(option.config));
          status.textContent = `Đã áp dụng phương án ${index + 1}. Xem đường dự đoán rồi nhấn Đánh thử/Đánh tiếp khi sẵn sàng.`;
        };
        card.append(apply);
        const replay = element("button", "▶ Replay đường bi");
        replay.type = "button";
        replay.className = "coach-replay-button";
        replay.onclick = () => {
          if (!onReplay?.(structuredClone(option.replay)))
            status.textContent = "Chưa thể mở replay khi cú đánh đang bị khóa.";
        };
        card.append(replay);
        list.append(card);
      }
      if (result.options.length > pageSize) {
        const nav = element("div", null, "coach-pagination");
        const previous = element("button", "← Trước");
        previous.type = "button";
        previous.disabled = page === 0;
        previous.onclick = () => {
          page -= 1;
          renderPage();
        };
        const next = element("button", "Sau →");
        next.type = "button";
        next.disabled = page >= Math.ceil(result.options.length / pageSize) - 1;
        next.onclick = () => {
          page += 1;
          renderPage();
        };
        nav.append(
          previous,
          element(
            "span",
            `Trang ${page + 1}/${Math.ceil(result.options.length / pageSize)} · ${result.options.length} phương án`,
          ),
          next,
        );
        list.append(nav);
      }
      syncAnalysisLayout();
    };
    renderPage();
  }
  function start() {
    stop();
    if (disposed || !canApply()) return;
    const context = structuredClone(getContext()),
      key = positionKey(context.balls, context.tableProfile);
    lastKey = key;
    list.replaceChildren();
    resultKey = null;
    if (cache.has(key)) {
      show(cache.get(key));
      return;
    }
    status.textContent =
      "Đang tìm phương án ghi điểm và kiểm tra cú tiếp theo…";
    button.textContent = "Dừng phân tích";
    try {
      worker = new Worker(new URL("./coach-worker.mjs", import.meta.url), {
        type: "module",
      });
    } catch {
      status.textContent =
        "Không khởi chạy được trợ lý. Hãy mở app qua localhost và thử lại.";
      button.textContent = "Phân tích lại";
      return;
    }
    const request = worker;
    worker.onmessage = ({ data }) => {
      if (worker !== request || disposed) return;
      if (
        disposed ||
        positionKey(getContext().balls, getContext().tableProfile) !== key
      ) {
        stop();
        return;
      }
      if (data.type === "progress")
        status.textContent = `Đang kiểm tra ${data.checked}/${data.total} cách đánh…`;
      if (data.type === "error") {
        stop();
        status.textContent = data.message;
      }
      if (data.type === "result") {
        stop();
        if (cache.size >= 5) cache.delete(cache.keys().next().value);
        cache.set(key, data.result);
        show(data.result);
      }
    };
    worker.onerror = () => {
      if (worker !== request || disposed) return;
      stop();
      status.textContent =
        "Phân tích gặp lỗi. Bạn có thể thử lại; bàn tập vẫn sử dụng bình thường.";
    };
    worker.postMessage(context);
  }
  button.onclick = () => {
    if (worker) {
      stop();
      status.textContent = "Đã dừng phân tích.";
    } else start();
  };
  function refresh() {
    if (disposed) return;
    const ctx = getContext(),
      key = positionKey(ctx.balls, ctx.tableProfile),
      allowed = canApply();
    for (const apply of list.querySelectorAll("[data-coach-apply]"))
      apply.disabled = !allowed || resultKey !== key;
    button.disabled = !allowed;
    if (!allowed) {
      if (worker || timer) stop();
      return;
    }
    if (key !== lastKey) {
      stop();
      lastKey = key;
      resultKey = null;
      list.replaceChildren();
      status.textContent = "Thế bi mới · chuẩn bị phân tích…";
      timer = setTimeout(() => {
        timer = null;
        start();
      }, 600);
    }
  }
  refresh();
  return {
    refresh,
    open() {
      requestedOpen = Boolean(worker || timer);
      panel.scrollIntoView({ block: "start", behavior: "smooth" });
    },
    dispose() {
      disposed = true;
      stop();
      compactView.removeEventListener("change", syncAnalysisLayout);
      panel.remove();
    },
  };
}
