/** Màn đua bộ số: cùng một thế, mỗi người tự tính và đánh, rồi so kết quả. */
import { isPlayable } from "./boso-model.mjs";
import { numberNear, orientationById } from "./boso-solver.mjs";
import {
  aimStep,
  drillsOf,
  judgeDrill,
  playDrill,
  randomDrill,
  turnedDrill,
} from "./drill-model.mjs";
import {
  answerRound,
  closeRound,
  finishRace,
  isLastRound,
  raceWinner,
  startRound,
} from "./race-model.mjs";
import {
  aimText,
  chosenShot,
  controlHtml,
  factsHtml,
  setDrill,
  systemOf,
  tableModel,
  tableState,
} from "./pages/table3d.mjs";
import { arrivalRail, equationHtml, routeName, vi } from "./pages/shared.mjs";
import { bringUp, mountStage, stageHtml } from "./stage.mjs";

/** Xem kết quả mỗi vòng ngần này rồi máy chủ phòng tự sang vòng sau. */
export const SHOW_MS = 12_000;
/** Người kia quá giờ thêm ngần này mà chưa gửi thì bỏ qua vòng đó của họ. */
export const GRACE_MS = 5000;
const SEARCH_MS = 1500;

/** Bộ số máy nào cũng có. Bộ tự thêm chỉ nằm ở máy này nên không chơi chung được. */
export const sharedSystems = ({ state: { content } }) =>
  content.official || content.systems;
/** Bộ số dùng trong vòng này; đua trộn thì không lặp bộ vừa ra. */
export function raceSystems(ctx, id, last = null) {
  const all = sharedSystems(ctx).filter(
    (s) => isPlayable(s) && s.sources?.length,
  );
  const own = all.filter((s) => s.id === id);
  return own.length ? own : all.filter((s) => s.id !== last);
}
/**
 * Một thế mới cho vòng đua. Tìm từng bước ngắn để giao diện không đứng; lâu quá
 * thì lật một thế mẫu.
 */
export async function findDrill(ctx, systemId, last, random = Math.random) {
  const systems = raceSystems(ctx, systemId, last);
  const system = systems[Math.floor(random() * systems.length)];
  const end = Date.now() + SEARCH_MS;
  let drill = null;
  while (!drill && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    drill = randomDrill(system, { random, tries: 1 });
  }
  drill ||= turnedDrill(drillsOf(ctx.state.content, system.id), { random });
  return { ...drill, id: null, name: "" };
}
/** Trang Bàn 3D đọc trạng thái ở `state.ban`; đua và lớp dùng một bản riêng. */
export function innerContext(ctx, ban) {
  const state = Object.create(ctx.state, {
    ban: { value: ban, writable: true, enumerable: true },
    content: { value: { ...ctx.state.content, systems: sharedSystems(ctx) } },
  });
  return { ...ctx, state };
}

export function raceScoreHtml(ctx, race, people, seat, left = null) {
  const box = (i) => {
    const done = race.phase === "choi" && race.answers[i];
    return `<div class="tran-nguoi${done ? " is-on" : ""}"><p>${ctx.escape(people[i]?.name || "Đã rời phòng")}${i === seat ? ' <span class="visually-hidden">(bạn)</span>' : ""}</p><b>${race.score[i]}</b><small>${race.phase === "xem" ? `vòng này ${race.gained[i] ? `+${race.gained[i]}` : "0"}` : done ? "đã đánh" : race.phase === "choi" ? "đang tính" : ""}</small></div>`;
  };
  return `<div class="tran-diem">${box(seat)}${box(1 - seat)}</div><p class="tran-luot"><span>Vòng ${race.round}/${race.options.rounds}</span>${left === null ? "" : `<span class="tran-gio${left <= 10 ? " is-gap" : ""}">${left} giây</span>`}</p>`;
}
const off = (answer, system) =>
  answer?.aim === null || !answer
    ? "không đánh"
    : `đánh ${vi(answer.aim, system.decimals ? 2 : 0)}, ${answer.correct ? "đúng" : `lệch ${vi(Math.abs(answer.off), system.decimals ? 2 : 0)}`}, ${vi(answer.ms / 1000, 1)} giây`;
export function revealHtml(ctx, race, people, seat, system) {
  const [mine, theirs] = [race.answers[seat], race.answers[1 - seat]];
  const gain = race.gained[seat];
  return `<div class="ban-result ${mine?.correct ? "is-good" : "is-bad"}" role="status"><h2>${mine?.correct ? `Đúng số, +${gain} điểm` : "Chưa đúng số"}</h2><p>Bạn ${off(mine, system)}.</p><p>${ctx.escape(people[1 - seat]?.name || "Người kia")} ${off(theirs, system)}.</p>${equationHtml(system, race.drill.numbers, race.drill.shot.english)}</div>`;
}
export function raceOverHtml(ctx, race, people, seat) {
  const winner = raceWinner(race);
  const right = (i) =>
    race.log.filter((round) => round.answers[i]?.correct).length;
  const title =
    winner === null
      ? "Hòa"
      : winner === seat
        ? "Bạn thắng"
        : `${ctx.escape(people[winner]?.name || "Người kia")} thắng`;
  return `<div class="ban-result ${winner === seat ? "is-good" : ""}" role="status"><h2>${title}</h2><p>Bạn đúng ${right(seat)}/${race.log.length} vòng, người kia đúng ${right(1 - seat)}.</p></div>`;
}

/**
 * @param {Object} port như `mountMatch`: `seat`, `race()`, `update(run)`,
 *   `onRace(run)`, `people()`, `again()`, `home`, `host` (máy này bày thế)
 */
export function mountRace(ctx, root, port) {
  const { seat } = port;
  const settings = (ctx.state.matchView ||= { view: "toan" });
  const ban = Object.assign(tableState(), { help: "so" });
  const inner = innerContext(ctx, ban);
  root.innerHTML = `<section class="ban tran">${stageHtml({ view: settings.view })}<aside class="ban-panel" id="banPanel"><div id="tranDiem"></div><div id="duaBai"></div><div id="banActions"></div></aside></section>`;
  const find = (id) => root.querySelector(`#${id}`);
  let table = null,
    round = 0,
    phase = "",
    begun = 0,
    shownAt = 0,
    left = null,
    gone = false,
    busy = false;

  const race = () => port.race();
  const answered = () => Boolean(race().answers[seat]);
  const drawScore = () => {
    find("tranDiem").innerHTML = raceScoreHtml(
      ctx,
      race(),
      port.people(),
      seat,
      left,
    );
  };
  const draw = () => {
    if (gone) return;
    const now = race();
    drawScore();
    const body = find("duaBai"),
      actions = find("banActions");
    actions.innerHTML = "";
    if (now.phase === "xong") {
      body.innerHTML = raceOverHtml(ctx, now, port.people(), seat);
      actions.innerHTML = `<div class="actions"><button type="button" class="button" data-dua="again">Đua lại</button><a class="button ghost" href="${port.home}">Xong</a></div>`;
      return;
    }
    const system = systemOf(inner);
    if (!ban.drill || !system) {
      body.innerHTML =
        '<p class="empty-note" role="status">Đang bày thế bi…</p>';
      return;
    }
    if (now.phase === "xem") {
      body.innerHTML = revealHtml(ctx, now, port.people(), seat, system);
      actions.innerHTML = port.host
        ? `<div class="actions"><button type="button" class="button" data-dua="next">${isLastRound(now) ? "Xem kết quả chung" : "Vòng tiếp"}</button></div>`
        : "";
      return;
    }
    const { numbers } = ban.drill;
    body.innerHTML = `<p class="ban-task"><b class="dua-bo">${ctx.escape(system.name)}</b> Đưa bi chủ về <b class="tv-arrival">${vi(numbers.arrival, system.decimals)}</b> ở ${arrivalRail(system)}. Đánh vào số mấy?</p><p class="hint">${ctx.escape(system.rule)}. ${routeName(system, orientationById(ban.drill.orientation))}.</p>${factsHtml(ban.drill.shot, system)}${answered() ? '<p class="empty-note" role="status">Đã gửi. Đợi người kia đánh xong.</p>' : controlHtml(inner)}`;
    if (!answered())
      actions.innerHTML = `<div class="actions"><button type="button" class="button" data-dua="shoot"${chosenShot(inner).ok ? "" : " disabled"}>Đánh</button></div>`;
  };
  const paint = () => {
    if (!table || busy) return;
    const model = ban.drill && tableModel(inner);
    if (!model) return;
    model.aimable &&= !answered();
    if (ban.phase === "xong") table.annotate(model);
    else table.show(model);
  };
  const setAim = (value) => {
    if (race().phase !== "choi" || answered()) return;
    const slider = root.querySelector("#banAim");
    if (!slider) return;
    const next = Math.max(
      Number(slider.min),
      Math.min(Number(slider.max), value),
    );
    if (next === ban.aim) return;
    ban.aim = next;
    slider.value = String(next);
    root.querySelector("#banAimValue").textContent = aimText(inner);
    root.querySelector('[data-dua="shoot"]').disabled = !chosenShot(inner).ok;
    paint();
  };
  const shoot = () => {
    const now = race();
    if (now.phase !== "choi" || answered()) return;
    const system = systemOf(inner);
    const chosen = chosenShot(inner);
    const ms = Math.min(Date.now() - begun, now.options.seconds * 1000);
    const own = now.round;
    let answer = { aim: ban.aim, ms, off: null, correct: false, scored: false };
    let shot = null;
    if (chosen.ok) {
      shot = playDrill(ban.drill, chosen.shot);
      const {
        off: gap,
        correct,
        scored,
      } = judgeDrill(ban.drill, system, ban.aim, shot);
      answer = { aim: ban.aim, ms, off: gap, correct, scored };
    }
    if (table && shot) {
      busy = true;
      table.stop();
      const model = tableModel(inner);
      table.show({ ...model, aimable: false });
      table.run(shot, {
        decidedAt: Infinity,
        onDecided: () => {},
        onDone: () => (busy = false),
      });
    }
    left = null;
    port.update((r) => answerRound(r, seat, own, answer));
  };
  /** Chủ phòng tìm sẵn thế của vòng sau trong lúc hai người đang tính. */
  let upcoming = null;
  const prepare = () => {
    const now = race();
    if (!port.host || isLastRound(now)) return;
    upcoming = findDrill(ctx, now.options.system, now.drill?.systemId);
  };
  const nextRound = async () => {
    const now = race();
    if (!port.host || now.phase !== "xem") return;
    if (isLastRound(now)) {
      port.update(finishRace);
      return;
    }
    if (!upcoming) prepare();
    const drill = await upcoming;
    if (!gone)
      port.update((r) => (r.round === now.round ? startRound(r, drill) : null));
  };
  /** Cuộc đua vừa đổi: sang vòng mới thì bày thế, xong vòng thì hiện đáp án. */
  const sync = () => {
    if (gone) return;
    const now = race();
    if (!now) return;
    if (now.drill && now.round !== round) {
      round = now.round;
      busy = false;
      table?.stop();
      table?.clear();
      ban.systemId = now.drill.systemId;
      setDrill(inner, now.drill);
      begun = Date.now();
      upcoming = null;
      // Để bàn vẽ xong thế mới rồi mới tìm thế sau.
      setTimeout(() => !gone && prepare(), 600);
    }
    if (now.phase !== phase) {
      phase = now.phase;
      shownAt = Date.now();
      if (phase === "xem" && ban.drill) {
        ban.phase = "xong";
        // Đợi bi của mình dừng hẳn mới đè số lên thì lâu, nên hiện luôn.
        busy = false;
      }
    }
    draw();
    paint();
  };
  const ticker = setInterval(() => {
    const now = race();
    if (!now) return;
    if (now.phase === "choi") {
      const passed = Date.now() - begun;
      const limit = now.options.seconds * 1000;
      const next = answered()
        ? null
        : Math.max(0, Math.ceil((limit - passed) / 1000));
      if (next !== left) {
        left = next;
        drawScore();
      }
      // Hết giờ thì lấy số đang chọn.
      if (next === 0) shoot();
      if (port.host && passed > limit + GRACE_MS)
        port.update((r) => closeRound(r, now.round));
    } else if (now.phase === "xem") {
      left = null;
      if (Date.now() - shownAt > SHOW_MS) nextRound();
    }
  }, 200);

  const onClick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { dua, nudge } = button.dataset;
    if (nudge)
      setAim(
        Math.round(
          (ban.aim +
            Number(nudge) * Number(root.querySelector("#banAim").step)) *
            100,
        ) / 100,
      );
    else if (dua === "shoot") shoot();
    else if (dua === "next") nextRound();
    else if (dua === "again") port.again();
  };
  const onInput = (event) =>
    event.target.id === "banAim" && setAim(Number(event.target.value));
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  const stage = mountStage({
    page: root.querySelector(".ban"),
    view: settings.view,
    toast: ctx.toast,
    drag: {
      onAimDrag: (point) => {
        const system = systemOf(inner);
        if (!system || !ban.drill) return;
        setAim(
          numberNear(
            system.scales.aim,
            orientationById(ban.drill.orientation),
            point,
            aimStep(system),
          ).value,
        );
      },
    },
    onView: (next) => (settings.view = next),
    onLost: () => {
      table = null;
      busy = false;
    },
    onTable: (next) => {
      table = next;
      paint();
    },
  });
  const offRace = port.onRace(sync);
  sync();
  bringUp(root.querySelector(".ban"));
  return () => {
    gone = true;
    clearInterval(ticker);
    offRace();
    root.removeEventListener("click", onClick);
    root.removeEventListener("input", onInput);
    stage.dispose();
  };
}
