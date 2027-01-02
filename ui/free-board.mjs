/**
 * Bàn tự do trong lớp học: kéo bi bày thế bất kỳ, ngắm hướng bất kỳ rồi đánh.
 * Nối với máy kia qua `link` như trang Bàn 3D.
 */
import { aimBoardHtml, aimModel, bindAimBoard, showAim } from "./aim-board.mjs";
import {
  angleTo,
  blockedByRail,
  dragContact,
  firstContact,
  shotFromAim,
  tidyAim,
} from "./aim-model.mjs";
import { canPlace } from "./drill-model.mjs";
import { cueRoute } from "../physics/route.mjs";
import { simulate } from "./match-model.mjs";
import { mountStage, pickTrail, stageHtml, trailHtml } from "./stage.mjs";

/** Đọc kết quả một cú tự do: đủ hai bi, đủ ba băng chưa. */
export function freeResult(shot) {
  const route = cueRoute(shot);
  const count = (kind) => route.steps.filter((s) => s.kind === kind).length;
  return {
    scored: route.scored,
    cushions: count("rail"),
    balls: count("ball"),
  };
}
export function freeResultText(result) {
  if (!result) return "";
  if (result.scored) return `Có điểm, ${result.cushions} băng.`;
  return result.balls < 2
    ? "Chưa chạm đủ hai bi."
    : `Chạm đủ hai bi nhưng mới ${result.cushions} băng.`;
}
export function freePanelHtml(free, { off = false, running = false } = {}) {
  const { balls, aim, from, result } = free;
  const disabled = off ? " disabled" : "";
  const actions = running
    ? '<button type="button" class="button ghost" data-skip>Bỏ qua, xem kết quả</button>'
    : `<button type="button" class="button" data-free="shoot"${off || blockedByRail(balls.cue, aim.angle) ? " disabled" : ""}>Đánh</button>${from ? `<button type="button" class="button ghost" data-free="back"${disabled}>Đặt lại thế trước</button>` : ""}`;
  return `<p class="ban-task">Kéo bi để bày thế. Chạm lên bàn để ngắm, kéo bi mờ để dời điểm chạm.</p>${running ? "" : aimBoardHtml({ balls, aim, off })}${result && !running ? `<p class="${result.scored ? "is-ok" : ""}" role="status">${freeResultText(result)}</p>` : ""}<div id="banActions"><div class="actions">${actions}</div></div>`;
}

/**
 * @param {HTMLElement} root
 * @param {{free:Object, view:string}} v trạng thái, giữ nguyên khi rời trang
 * @param {Object} link như `bind` của trang Bàn 3D
 */
export function mountFree(ctx, root, v, link, { extra = "" } = {}) {
  root.innerHTML = `<section class="ban">${stageHtml({ view: v.view, extra })}<aside class="ban-panel"><div id="banPanel"></div>${trailHtml(ctx.state.trails.free)}</aside></section>`;
  const panel = root.querySelector("#banPanel");
  let table = null,
    held = null,
    running = null,
    gone = false;
  const can = () => link.can() && !running;
  const paint = () => {
    if (!table || running) return;
    table.show(
      aimModel({
        balls: v.free.balls,
        aim: v.free.aim,
        movable: can() ? ["cue", "one", "two"] : [],
        steer: can(),
      }),
    );
  };
  const draw = () => {
    if (gone) return;
    panel.innerHTML = freePanelHtml(v.free, {
      off: !link.can(),
      running: Boolean(running),
    });
    paint();
  };
  const set = (patch, live) => {
    v.free = { ...v.free, ...patch };
    link.changed(live);
  };
  const setAim = (patch) => {
    if (!can()) return;
    set({ aim: tidyAim({ ...v.free.aim, ...patch }) }, true);
    showAim(panel, v.free);
    const shoot = panel.querySelector('[data-free="shoot"]');
    if (shoot)
      shoot.disabled = blockedByRail(v.free.balls.cue, v.free.aim.angle);
    paint();
  };
  const finish = (next) => {
    running = null;
    v.free = next;
    table?.clear();
    draw();
    link.changed(false);
    link.settled();
  };
  const play = () => {
    const { balls, aim } = v.free;
    const config = shotFromAim(balls, aim);
    const shot = simulate(balls, config, ctx.tableProfile());
    const next = {
      balls: shot.final,
      aim,
      from: balls,
      result: freeResult(shot),
    };
    table?.stop();
    table?.clear();
    table?.show({
      ...aimModel({ balls }),
      toward: config.aimPoint,
      shot: config,
    });
    running = { next };
    draw();
    if (!table) {
      finish(next);
      return;
    }
    table.run(shot, {
      decidedAt: Infinity,
      onDecided: () => {},
      onDone: () => !gone && running?.next === next && finish(next),
    });
  };
  const onClick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if ("skip" in button.dataset) {
      if (table?.skip) table.skip();
      else if (running) {
        table?.stop();
        finish(running.next);
      }
      return;
    }
    if (!can()) return;
    if (button.dataset.free === "shoot") {
      link.fired(false);
      play();
    } else if (button.dataset.free === "back") {
      set({ balls: v.free.from, from: null, result: null }, false);
      draw();
    }
  };
  const onTrail = (event) => {
    const mode = event.target.closest("[data-trail]")?.dataset.trail;
    if (mode) pickTrail(ctx, root, table, "free", mode);
  };
  root.addEventListener("click", onTrail);
  panel.addEventListener("click", onClick);
  const offAim = bindAimBoard(panel, {
    get: () => (can() ? v.free.aim : null),
    set: setAim,
    balls: () => v.free.balls,
  });
  const stage = mountStage({
    page: root.querySelector(".ban"),
    view: v.view,
    toast: ctx.toast,
    drag: {
      onPen: link.onPen,
      onPoint: (point) => setAim({ angle: angleTo(v.free.balls.cue, point) }),
      onContact: (delta, begins) => {
        const { balls, aim } = v.free;
        if (begins) held = firstContact(balls, aim.angle);
        setAim({ angle: dragContact(balls, held, delta) });
      },
      onBallDrag: (id, point, done) => {
        if (!can()) return;
        const balls = { ...v.free.balls, [id]: point };
        if (canPlace(balls)) set({ balls, from: null, result: null }, !done);
        else if (!done) return;
        if (done) draw();
        else {
          showAim(panel, v.free);
          paint();
        }
      },
    },
    onView: (next) => (v.view = next),
    onLost: () => {
      table = null;
      if (running) finish(running.next);
    },
    onTable: (next) => {
      table = next;
      table.trail(ctx.state.trails.free);
      link.onTable(table);
      draw();
    },
  });
  link.api = {
    sync() {
      table?.stop();
      running = null;
      if (!v.free.result) table?.clear();
      draw();
    },
    aim(aim) {
      v.free = { ...v.free, aim: tidyAim(aim) };
      showAim(panel, v.free);
      paint();
    },
    place(balls) {
      v.free = { ...v.free, balls };
      paint();
    },
    shoot: play,
    running: () => Boolean(running),
  };
  draw();
  return () => {
    gone = true;
    offAim();
    root.removeEventListener("click", onTrail);
    panel.removeEventListener("click", onClick);
    stage.dispose();
  };
}
