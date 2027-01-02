/**
 * Màn đánh một trận 3 băng: bảng điểm, bàn, bảng ngắm, đồng hồ. Không biết đối
 * thủ là máy hay người ở xa; `port` lo việc đó.
 */
import { aimBoardHtml, aimModel, bindAimBoard, showAim } from "./aim-board.mjs";
import {
  angleTo,
  blockedByRail,
  dragContact,
  firstAimOf,
  firstContact,
  shotFromAim,
  tidyAim,
} from "./aim-model.mjs";
import {
  average,
  ballsFor,
  forfeit,
  passTurn,
  playShot,
  sameOutcome,
  simulate,
} from "./match-model.mjs";
import { vi } from "./pages/shared.mjs";
import {
  bringUp,
  mountStage,
  pickTrail,
  stageHtml,
  trailHtml,
} from "./stage.mjs";

/** Đối thủ rớt mạng quá ngần này thì người còn lại được xử thắng. */
export const CLAIM_MS = 60_000;
const swapped = (match, seat) => match.players[seat].ball === "yellow";

export function scoreHtml(ctx, match, seat, { clock = null } = {}) {
  const box = (i) => {
    const { name, ball } = match.players[i];
    const on = !match.over && match.turn === i;
    return `<div class="tran-nguoi${on ? " is-on" : ""}"><p><i class="tran-bi is-${ball}" aria-hidden="true"></i>${ctx.escape(name)}${i === seat ? ' <span class="visually-hidden">(bạn)</span>' : ""}</p><b>${match.score[i]}</b><small>${match.innings[i]} lượt, TB ${vi(average(match, i), 2)}</small></div>`;
  };
  const turn = match.over
    ? "Hết trận"
    : `${match.closing ? "Lượt cuối. " : ""}${match.turn === seat ? "Tới lượt bạn" : `Lượt của ${ctx.escape(match.players[match.turn].name)}`}${match.run ? `, loạt ${match.run}` : ""}`;
  return `<div class="tran-diem">${box(seat)}${box(1 - seat)}</div><p class="tran-luot"><span role="status">${turn}</span><span>Chạm ${match.target}</span>${clock === null ? "" : `<span class="tran-gio${clock <= 10 ? " is-gap" : ""}">${clock} giây</span>`}</p>`;
}
/** Chuyện vừa xảy ra, kể từ phía người dùng. */
export function lastText(match, seat) {
  const { last } = match;
  if (!last) return "";
  const who = last.by === seat ? "Bạn" : match.players[last.by].name;
  if (last.kind === "het-gio") return `${who} hết giờ, mất lượt.`;
  if (last.kind !== "danh") return "";
  const result = last.scored
    ? `${who} ghi điểm, ${last.cushions} băng.`
    : {
        "mo-man": `${who} không có điểm: cú mở màn phải chạm thẳng bi đỏ trước.`,
        "thieu-bi": `${who} chưa chạm đủ hai bi.`,
        "thieu-bang": `${who} chạm đủ hai bi nhưng mới ${last.cushions} băng.`,
      }[last.reason];
  return `${result}${last.moved?.length ? " Bi dính nhau nên được đặt lại." : ""}`;
}
export function overText(match, seat) {
  const { winner, reason } = match.over;
  const rival = match.players[1 - seat].name;
  if (winner === null) return { title: "Hòa", detail: "Hai bên cùng về đích." };
  const won = winner === seat;
  const detail = {
    "bo-cuoc": won ? `${rival} xin thua.` : "Bạn xin thua.",
    "mat-mang": won
      ? `${rival} mất kết nối quá lâu.`
      : "Bạn mất kết nối quá lâu.",
  }[reason];
  return {
    title: won ? "Bạn thắng" : `${rival} thắng`,
    detail:
      detail ||
      `Loạt dài nhất: bạn ${match.best[seat]}, ${rival} ${match.best[1 - seat]}.`,
  };
}
export function overHtml(ctx, match, seat) {
  const { title, detail } = overText(match, seat);
  return `<div class="ban-result ${match.over.winner === seat ? "is-good" : ""}" role="status"><h2>${ctx.escape(title)}</h2><p>${ctx.escape(detail)}</p></div>`;
}

/**
 * @param {HTMLElement} root
 * @param {Object} port
 * @param {number} port.seat chỗ của người dùng
 * @param {()=>Object} port.match trận hiện tại
 * @param {(run:(match:Object)=>Object|null)=>boolean} port.update ghi trận mới
 * @param {(run:Function)=>Function} port.onMatch báo khi trận đổi
 * @param {(aim:Object)=>void} [port.showAim] cho máy kia thấy mình đang ngắm
 * @param {(run:Function)=>Function} [port.onAim] máy kia đang ngắm
 * @param {(match:Object, api:Object)=>void} [port.rivalTurn] tới lượt máy đánh
 * @param {()=>number|null} [port.awaySince] đối thủ mất mạng từ lúc nào
 * @param {()=>void} port.again đấu lại · @param {string} port.home
 */
export function mountMatch(ctx, root, port) {
  const { seat } = port;
  const v = (ctx.state.matchView ||= { view: "toan" });
  root.innerHTML = `<section class="ban tran tran-ngam">${stageHtml({ view: v.view })}<aside class="ban-panel" id="banPanel"><div id="tranDiem"></div><p class="tran-tin" id="tranTin" role="status"></p><div id="tranNgam"></div><div id="banActions"></div>${trailHtml(ctx.state.trails.match)}</aside></section>`;
  const find = (id) => root.querySelector(`#${id}`);
  const tip = find("banTip");
  let table = null,
    // Trận đang hiện trên bàn; chậm hơn trận thật trong lúc bi còn lăn.
    shown = port.match(),
    aim = null,
    // Điểm chạm lúc bắt đầu kéo bi mờ.
    held = null,
    rivalAim = null,
    running = null,
    deadline = 0,
    left = null,
    gone = false;

  const myTurn = () => !shown.over && !running && shown.turn === seat;
  const draw = () => {
    if (gone) return;
    find("tranDiem").innerHTML = scoreHtml(ctx, shown, seat, { clock: left });
    find("tranTin").textContent = lastText(shown, seat);
    drawControls();
    paint();
  };
  const drawControls = () => {
    const host = find("tranNgam");
    const actions = find("banActions");
    if (shown.over) {
      host.innerHTML = overHtml(ctx, shown, seat);
      actions.innerHTML = `<div class="actions"><button type="button" class="button" data-tran="again">Đấu lại</button><a class="button ghost" href="${port.home}">Xong</a></div>`;
      return;
    }
    const balls = ballsFor(shown);
    const swap = swapped(shown, shown.turn);
    if (myTurn()) {
      host.innerHTML = aimBoardHtml({ balls, aim, swap });
      actions.innerHTML = `<div class="actions"><button type="button" class="button" data-tran="shoot"${blockedByRail(balls.cue, aim.angle) ? " disabled" : ""}>Đánh</button><button type="button" class="text-button" data-tran="forfeit">Xin thua</button></div>`;
      return;
    }
    host.innerHTML = "";
    const away = port.awaySince?.();
    const claim = away && Date.now() - away >= CLAIM_MS;
    actions.innerHTML = running
      ? `<div class="actions"><button type="button" class="button ghost" data-tran="skip">Bỏ qua, xem kết quả</button></div>`
      : `<div class="actions">${claim ? '<button type="button" class="button ghost" data-tran="claim">Nhận thắng vì đối thủ mất mạng</button>' : ""}<button type="button" class="text-button" data-tran="forfeit">Xin thua</button></div>`;
  };
  const paint = () => {
    if (!table || running) return;
    const swap = swapped(shown, shown.turn);
    const mine = myTurn();
    table.show(
      aimModel({
        balls: ballsFor(shown),
        aim: shown.over ? null : mine ? aim : rivalAim,
        swap,
        steer: mine,
      }),
    );
    tip.textContent =
      mine && !v.aimed && !table.flat
        ? "Chạm bàn để ngắm, kéo bi mờ để dời điểm chạm."
        : "";
  };
  const setAim = (patch) => {
    if (!myTurn()) return;
    aim = tidyAim({ ...aim, ...patch });
    const balls = ballsFor(shown);
    showAim(root, { balls, aim, swap: swapped(shown, seat) });
    const shoot = root.querySelector('[data-tran="shoot"]');
    if (shoot) shoot.disabled = blockedByRail(balls.cue, aim.angle);
    paint();
    port.showAim?.(aim);
  };

  /** Vào lượt mới: đặt lại hướng ngắm, đồng hồ, và gọi máy nếu tới lượt máy. */
  const beginTurn = () => {
    rivalAim = null;
    table?.fade?.();
    left = null;
    deadline = 0;
    if (!shown.over) {
      const balls = ballsFor(shown);
      if (shown.turn === seat) aim = firstAimOf(balls);
      if (shown.opening && shown.turn === seat)
        // Cú mở màn phải chạm bi đỏ, nên ngắm sẵn vào đó.
        aim = tidyAim({ ...aim, angle: angleTo(balls.cue, balls.two) });
      if (shown.clock) {
        deadline = Date.now() + shown.clock * 1000;
        left = shown.clock;
      }
      if (shown.turn !== seat)
        port.rivalTurn?.(shown, {
          aim: (next) => {
            rivalAim = next;
            paint();
          },
        });
    }
    draw();
  };
  const settle = () => {
    shown = running.next;
    running = null;
    beginTurn();
    // Trong lúc bi lăn, trận có thể đã đi tiếp.
    advance();
  };
  const animate = (next, shot) => {
    const { last } = next;
    const swap = swapped(next, last.by);
    table?.stop();
    table?.clear();
    const config = last.config;
    const model = aimModel({ balls: last.from, swap });
    const aimed = { ...model, toward: config.aimPoint, shot: config };
    running = { next };
    tip.textContent = find("tranTin").textContent = "";
    table?.show(aimed);
    drawControls();
    if (!table) {
      settle();
      return;
    }
    table.run(shot, {
      decidedAt: Infinity,
      onDecided: () => {},
      onDone: () => !gone && running?.next === next && settle(),
    });
  };
  /** Trận vừa đổi: có cú đánh mới thì cho bi chạy, không thì vẽ luôn. */
  const advance = (known = null) => {
    if (running || gone) return;
    const next = port.match();
    const same = ["n", "turn", "over"].every(
      (key) => next?.[key] === shown[key],
    );
    if (!next || same) return;
    const { last } = next;
    if (next.n === shown.n + 1 && last?.kind === "danh") {
      const shot = known || simulate(last.from, last.config);
      if (!known && last.by !== seat) {
        // Máy này tính lại cú của người kia; lệch thì vẫn theo người đánh.
        const check = playShot(shown, last.config).next;
        if (last.by !== shown.turn || !sameOutcome(check, next))
          ctx.toast("Hai máy tính lệch nhau, lấy kết quả của người đánh");
      }
      animate(next, shot);
      return;
    }
    table?.stop();
    table?.clear();
    shown = next;
    beginTurn();
  };
  const shoot = () => {
    if (!myTurn()) return;
    const config = shotFromAim(ballsFor(shown), aim);
    const from = shown;
    const { shot, next } = playShot(from, config);
    const sent = port.update((match) => (match?.n === from.n ? next : null));
    if (sent) advance(shot);
  };

  const ticker = setInterval(() => {
    if (!running && deadline && !shown.over) {
      const now = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (now !== left) {
        left = now;
        find("tranDiem").innerHTML = scoreHtml(ctx, shown, seat, {
          clock: left,
        });
      }
      if (!now && shown.turn === seat) {
        const from = shown;
        deadline = 0;
        port.update((match) => (match?.n === from.n ? passTurn(match) : null));
        advance();
      }
    }
    // Hiện nút nhận thắng đúng lúc đủ thời gian chờ.
    const away = port.awaySince?.();
    const claim = Boolean(away && Date.now() - away >= CLAIM_MS);
    if (claim !== Boolean(root.querySelector('[data-tran="claim"]')))
      if (!running && !shown.over && !myTurn()) drawControls();
  }, 250);

  const onClick = (event) => {
    const action = event.target.closest("[data-tran]")?.dataset.tran;
    if (action === "shoot") shoot();
    else if (action === "skip") {
      if (table?.skip) table.skip();
      else {
        table?.stop();
        if (running) settle();
      }
    } else if (action === "forfeit") {
      if (confirm("Xin thua trận này?"))
        port.update((match) => (match.over ? null : forfeit(match, seat)));
      advance();
    } else if (action === "claim") {
      port.update((match) =>
        match.over ? null : forfeit(match, 1 - seat, "mat-mang"),
      );
      advance();
    } else if (action === "again") port.again();
    const mode = event.target.closest("[data-trail]")?.dataset.trail;
    if (mode) pickTrail(ctx, root, table, "match", mode);
  };
  root.addEventListener("click", onClick);
  const offAim = bindAimBoard(root, {
    get: () => (myTurn() ? aim : null),
    set: setAim,
    balls: () => ballsFor(shown),
  });
  const stage = mountStage({
    page: root.querySelector(".ban"),
    view: v.view,
    toast: ctx.toast,
    drag: {
      onPoint: (point) => {
        if (!myTurn()) return;
        v.aimed = true;
        setAim({ angle: angleTo(ballsFor(shown).cue, point) });
      },
      onContact: (delta, begins) => {
        if (!myTurn()) return;
        v.aimed = true;
        const balls = ballsFor(shown);
        if (begins) held = firstContact(balls, aim.angle);
        setAim({ angle: dragContact(balls, held, delta) });
      },
    },
    onView: (next) => (v.view = next),
    onLost: () => {
      table = null;
      if (running) settle();
    },
    onTable: (next) => {
      table = next;
      table.trail(ctx.state.trails.match);
      paint();
    },
  });
  const offMatch = port.onMatch(() => advance());
  const offRival = port.onAim?.((next) => {
    if (running || shown.turn === seat) return;
    rivalAim = tidyAim(next);
    paint();
  });
  beginTurn();
  bringUp(root.querySelector(".ban"));
  return () => {
    gone = true;
    clearInterval(ticker);
    offMatch();
    offRival?.();
    offAim();
    root.removeEventListener("click", onClick);
    stage.dispose();
  };
}
