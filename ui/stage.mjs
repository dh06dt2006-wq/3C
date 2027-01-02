/**
 * Khung bàn dùng chung cho Bàn 3D, lớp học, thi đấu và đua bộ số: dựng bàn 3D
 * (hoặc bàn 2D khi máy không có 3D), nút góc nhìn, phóng và toàn màn hình.
 */
import { interpolateShot } from "./replay-model.mjs";
import { animateShot, bindTable, cuePath, tableSvg } from "./table-view.mjs";

/** Đường bi chủ vẽ tới đâu khi bi chạy. */
export const TRAILS = { tat: "Tắt", theo: "Theo bi", ca: "Cả đường" };
export const trailHtml = (mode) =>
  `<div class="duong-bi"><span id="trailName">Đường bi</span><div class="ban-tabs" role="group" aria-labelledby="trailName">${Object.entries(
    TRAILS,
  )
    .map(
      ([id, name]) =>
        `<button type="button" data-trail="${id}" aria-pressed="${id === mode}">${name}</button>`,
    )
    .join("")}</div></div>`;
/** Đổi kiểu đường bi và nhớ cho lần sau; `key` là bàn đấu hay bàn bày tự do. */
export function pickTrail(ctx, root, table, key, mode) {
  ctx.state.trails[key] = mode;
  ctx.save();
  table?.trail(mode);
  for (const b of root.querySelectorAll("[data-trail]"))
    b.setAttribute("aria-pressed", String(b.dataset.trail === mode));
}
export const VIEWS = { toan: "Toàn bàn", co: "Sau cơ", tren: "Trên cao" };

/** @param {{view:string, extra?:string}} options `extra`: lớp phủ riêng của trang */
export function stageHtml({ view, extra = "" }) {
  return `<div class="ban-stage"><div class="ban-canvas" id="banCanvas"><p class="ban-loading" role="status">Đang dựng bàn…</p></div><div class="ban-tabs" role="group" aria-label="Góc nhìn">${Object.entries(
    VIEWS,
  )
    .map(
      ([id, label]) =>
        `<button type="button" data-view="${id}" aria-pressed="${id === view}">${label}</button>`,
    )
    .join(
      "",
    )}</div><div class="ban-tools"><button type="button" data-zoom="0.8" aria-label="Thu nhỏ">−</button><button type="button" data-zoom="1.25" aria-label="Phóng to">+</button><button type="button" data-full aria-pressed="false">Toàn màn hình</button></div>${extra}<p class="ban-tip" id="banTip"></p></div>`;
}

/** Bàn 2D thay thế, cùng các hàm mà trang gọi tới bàn 3D. */
function flatTable(host, { onBallDrag, onPoint, onPen }) {
  let stop = null,
    last = null,
    paths = [],
    trail = "ca",
    strokes = [],
    pointer = null,
    pen = false,
    touch = null;
  const draw = () => {
    if (!last) return;
    host.innerHTML = tableSvg({
      id: "banSvg",
      balls: last.balls,
      labels: last.labels,
      marks: last.marks,
      ray:
        last.ray || (last.toward && { from: last.balls.cue, to: last.toward }),
      paths,
      strokes,
      pointer,
      sight: last.sight,
      swap: last.swap,
      draggable: pen ? [] : last.movable,
      title: "Bàn luyện tập",
    });
    bindTable(
      host.querySelector("#banSvg"),
      () => last.balls,
      (id, point, done) => done && onBallDrag?.(id, point, done),
    );
  };
  const show = (model) => {
    last = model;
    draw();
  };
  const spot = (event) => {
    const svg = host.querySelector("#banSvg");
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    return { x: p.x / 2.84, y: p.y / 1.42 };
  };
  const inside = (p) => p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100;
  const listeners = {
    pointerdown(event) {
      if (!last || event.target.closest(".is-movable")) return;
      const point = spot(event);
      if (!inside(point) || !(pen || last.pointing)) return;
      event.preventDefault();
      touch = pen ? "pen" : "point";
      host.setPointerCapture(event.pointerId);
      if (pen) onPen?.(point, "start");
      else onPoint?.(point, false);
    },
    pointermove(event) {
      if (!touch) return;
      if (touch === "pen") onPen?.(spot(event), "move");
      else onPoint?.(spot(event), false);
    },
    pointerup(event) {
      if (touch === "pen") onPen?.(spot(event), "end");
      else if (touch) onPoint?.(spot(event), true);
      touch = null;
    },
  };
  for (const [type, run] of Object.entries(listeners))
    host.addEventListener(type, run);
  return {
    flat: true,
    show,
    annotate(model) {
      stop?.();
      show(model);
    },
    run(shot, { onDecided, onDone }) {
      // Bàn 2D không vẽ đuôi theo bi được, nên chỉ có cả đường hoặc không.
      paths = trail === "ca" ? [cuePath(shot)] : [];
      show({ ...last, sight: null });
      stop = animateShot(
        host.querySelector("#banSvg"),
        shot,
        interpolateShot,
        () => {
          onDecided?.();
          onDone?.();
        },
      );
    },
    clear() {
      paths = [];
    },
    trail(mode) {
      trail = mode;
      if (mode !== "ca") paths = [];
      draw();
    },
    strokes(list) {
      strokes = list;
      draw();
    },
    pointer(point) {
      pointer = point;
      draw();
    },
    pen(on) {
      pen = on;
      draw();
    },
    stop: () => stop?.(),
    dispose() {
      stop?.();
      for (const [type, run] of Object.entries(listeners))
        host.removeEventListener(type, run);
    },
  };
}
/** Đưa một mô tả bàn (`tableModel`, `aimModel`) lên bàn 3D. */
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
      scene.setLook({ swap: Boolean(model.swap) });
      scene.setBalls(model.balls);
      annotate(model);
      scene.setGhost(model.balls.cue, model.contact);
      scene.setSight(model.sight || null);
      scene.setCue(model.toward && model.balls.cue, model.toward, model.shot);
      scene.setInput({
        balls: model.movable,
        aim: model.aimable,
        point: model.pointing,
      });
    },
    run: scene.run,
    stop: scene.stop,
    skip: scene.skip,
    clear: scene.clearTrail,
    fade: scene.fadeTrail,
    trail: scene.setTrail,
    view: scene.setView,
    zoom: scene.zoomBy,
    strokes: scene.setStrokes,
    pointer: scene.setPointer,
    pen: scene.setPen,
    light: scene.isSoft,
    dispose: scene.dispose,
  };
}

/**
 * Điện thoại: đưa bàn lên sát mép trên để bảng ngắm và nút Đánh cùng lọt màn
 * hình. Người dùng vẫn kéo xuống xem thanh phòng được.
 */
export function bringUp(page) {
  // Đợi app đưa trang mới về đầu xong rồi mới kéo.
  requestAnimationFrame(() => {
    const stage = page.querySelector(".ban-stage").getBoundingClientRect();
    const side = page.querySelector(".ban-panel").getBoundingClientRect();
    if (side.top >= stage.bottom || stage.bottom > innerHeight)
      page.scrollIntoView({ block: "start" });
  });
}

/**
 * Gắn bàn vào khung của `stageHtml`. Bàn dựng xong mới gọi `onTable`; card đồ
 * họa bị ngắt giữa chừng thì gọi `onLost` rồi dựng lại bằng bản nhẹ.
 * @param {{page:HTMLElement, view:string, drag:Object, toast:Function,
 *   onView?:Function, onTable:Function, onLost?:Function}} options
 * @returns {{dispose:()=>void}}
 */
export function mountStage({
  page,
  view: first,
  drag,
  toast,
  onView = () => {},
  onTable,
  onLost = () => {},
}) {
  const host = page.querySelector("#banCanvas");
  let table = null,
    view = first,
    gone = false;
  page.querySelectorAll("[data-view]").forEach((button) =>
    button.addEventListener("click", () => {
      view = button.dataset.view;
      page
        .querySelectorAll("[data-view]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      onView(view);
      table?.view?.(view);
    }),
  );
  page
    .querySelectorAll("[data-zoom]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        table?.zoom?.(Number(button.dataset.zoom)),
      ),
    );
  const fullButton = page.querySelector("[data-full]");
  fullButton.hidden = !document.fullscreenEnabled;
  fullButton.addEventListener("click", () =>
    (document.fullscreenElement
      ? document.exitFullscreen()
      : page.requestFullscreen()
    ).catch(() => toast("Trình duyệt không cho mở toàn màn hình")),
  );
  const onFullscreen = () => {
    const full = document.fullscreenElement === page;
    fullButton.setAttribute("aria-pressed", String(full));
    fullButton.textContent = full ? "Thoát toàn màn hình" : "Toàn màn hình";
    // Khung đổi cỡ thì canh lại cho thấy trọn bàn.
    table?.view?.(view);
  };
  document.addEventListener("fullscreenchange", onFullscreen);

  /** @param {"nhe"} [renderer] ép bản vẽ nhẹ khi card đồ họa bị ngắt hẳn */
  const mount = (renderer) =>
    import("./table-scene.mjs")
      .then(({ mountTableScene }) =>
        mountTableScene(host, {
          ...drag,
          renderer,
          onFail: () => {
            table?.dispose();
            table = null;
            onLost();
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
        host.querySelector(".ban-loading")?.remove();
        table = scene ? sceneTable(scene) : flatTable(host, drag);
        page.classList.toggle("is-flat", !scene);
        onTable(table);
        table.view?.(view);
      });
  mount();
  return {
    dispose() {
      gone = true;
      document.removeEventListener("fullscreenchange", onFullscreen);
      table?.dispose();
    },
  };
}
