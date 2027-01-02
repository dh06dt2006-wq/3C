/**
 * Trang Thi đấu: chọn kiểu đấu, đấu với máy, và phòng đấu online (trận 3 băng
 * hoặc đua bộ số).
 */
import { LEVELS } from "../../physics/bot.mjs";
import { shotFromAim, tidyAim } from "../aim-model.mjs";
import {
  CLOCKS,
  TARGETS,
  average,
  ballsFor,
  isMatch,
  newMatch,
  playShot,
} from "../match-model.mjs";
import { mountMatch } from "../match-view.mjs";
import { throttle } from "../online/room-client.mjs";
import {
  bindEnter,
  bindLobby,
  bindRoomBar,
  enterHtml,
  joinFormHtml,
  nameField,
  noServerHtml,
  openRoom,
  roomFor,
  takeName,
} from "../online/room-ui.mjs";
import { num, oneOf, shape } from "../online/shape.mjs";
import { MAX_MATCHES } from "../profile-model.mjs";
import {
  ROUNDS,
  SECONDS,
  isRace,
  newRace,
  raceWinner,
  startRound,
} from "../race-model.mjs";
import { findDrill, mountRace, raceSystems } from "../race-view.mjs";
import { vi } from "./shared.mjs";

export const BOT = "may";
const ROLES = ["chủ phòng", "khách"];
export const duelState = () => ({
  kind: "tran",
  rival: "may",
  level: "vua",
  target: 10,
  clock: 0,
  rounds: 5,
  seconds: 45,
  system: null,
  /** Trận với máy đang dở; rời trang rồi quay lại vẫn còn. */
  match: null,
});
const setup = (ctx) => (ctx.state.duel ||= duelState());

const choice = (name, items, active, label) =>
  `<fieldset class="chon"><legend>${label}</legend><div class="ban-tabs">${items
    .map(
      ([id, text]) =>
        `<button type="button" data-set="${name}" data-value="${id}" aria-pressed="${String(id) === String(active)}">${text}</button>`,
    )
    .join("")}</div></fieldset>`;
export function historyHtml(ctx) {
  const list = (ctx.state.matches || []).slice(-8).reverse();
  if (!list.length) return "";
  return `<section class="tran-cu"><h2>Các trận gần đây</h2><ol>${list
    .map((m) => {
      const day = new Date(m.ts);
      const result = m.won === null ? "Hòa" : m.won ? "Thắng" : "Thua";
      const extra =
        m.kind === "tran"
          ? `trung bình ${vi(m.average || 0, 2)}`
          : `đúng ${m.right}/${m.rounds} vòng`;
      return `<li><b class="${m.won ? "is-win" : ""}">${result} ${m.score[0]}–${m.score[1]}</b><span>${ctx.escape(m.rival)}</span><small>${m.kind === "tran" ? "Trận 3 băng" : "Đua bộ số"}, ${extra}, ${day.getDate()}/${day.getMonth() + 1}</small></li>`;
    })
    .join("")}</ol></section>`;
}
function setupHtml(ctx) {
  const d = setup(ctx);
  const online = d.kind === "dua" || d.rival === "ban";
  const server = ctx.roomServer();
  const systems = raceSystems(ctx, null);
  const match = `${choice(
    "rival",
    [
      ["may", "Máy"],
      ["ban", "Bạn online"],
    ],
    d.rival,
    "Đối thủ",
  )}${
    d.rival === "may"
      ? choice(
          "level",
          Object.entries(LEVELS).map(([id, l]) => [id, l.name]),
          d.level,
          "Sức của máy",
        )
      : ""
  }${choice(
    "target",
    TARGETS.map((n) => [n, n]),
    d.target,
    "Chạm mấy điểm",
  )}${choice("clock", Object.entries(CLOCKS), d.clock, "Thời gian mỗi cú")}`;
  const race = `${choice(
    "rounds",
    ROUNDS.map((n) => [n, `${n} vòng`]),
    d.rounds,
    "Số vòng",
  )}${choice(
    "seconds",
    SECONDS.map((n) => [n, `${n} giây`]),
    d.seconds,
    "Thời gian mỗi vòng",
  )}<label class="chon-bo">Bộ số<select id="duaSystem"><option value="">Trộn mọi bộ</option>${systems.map((s) => `<option value="${ctx.escape(s.id)}"${s.id === d.system ? " selected" : ""}>${ctx.escape(s.name)}</option>`).join("")}</select></label>`;
  const about =
    d.kind === "tran"
      ? d.rival === "may"
        ? "Mỗi người một bi chủ. Ăn điểm thì đánh tiếp, trượt thì đổi lượt."
        : "Mỗi người một bi chủ, thay phiên đánh trên cùng một bàn. Mở phòng rồi gửi mã cho bạn mình."
      : "Hai người nhận cùng một thế. Ai tính đúng điểm đánh được 2 điểm; cùng đúng thì người nhanh hơn thêm 1.";
  const resume =
    d.match && !d.match.over
      ? `<div class="room-note"><p>Trận với máy đang dở, tỉ số ${d.match.score[0]}–${d.match.score[1]}.</p><a class="button ghost" href="#dau/${BOT}">Đánh tiếp</a></div>`
      : "";
  const start = !online
    ? `<div class="actions"><button type="button" class="button" data-start>Vào trận</button></div>`
    : server
      ? `<form id="duelOpen">${nameField(ctx)}<div class="actions"><button class="button">Mở phòng</button></div></form>`
      : noServerHtml(ctx);
  return `<section class="room-lobby duel"><h1>Thi đấu</h1>${resume}${choice(
    "kind",
    [
      ["tran", "Trận 3 băng"],
      ["dua", "Đua bộ số"],
    ],
    d.kind,
    "Kiểu đấu",
  )}<p>${about}</p>${d.kind === "tran" ? match : race}${start}${server ? joinFormHtml() : ""}</section>${historyHtml(ctx)}`;
}

export function render(ctx, param) {
  if (param === BOT)
    return setup(ctx).match ? '<div id="duelRoot"></div>' : setupHtml(ctx);
  if (!param) return setupHtml(ctx);
  const { invite, room } = roomFor(param);
  if (!room) return enterHtml(ctx, invite, "dau");
  return `<div class="room"><div id="roomBar"></div><div id="duelRoot"></div></div>`;
}

/** Ghi một trận đã xong; tải lại trang giữa chừng không ghi trận đó hai lần. */
function record(ctx, entry) {
  const old = ctx.state.matches || [];
  if (old.some((item) => item.id === entry.id)) return;
  ctx.state.matches = [
    ...old,
    { ts: new Date().toISOString(), ...entry },
  ].slice(-MAX_MATCHES);
  ctx.save();
}
function recordMatch(ctx, match, seat, room) {
  const { winner } = match.over;
  record(ctx, {
    id: `${room}-${match.n}-${match.score.join("-")}-${match.innings.join("-")}`,
    kind: "tran",
    rival: match.players[1 - seat].name,
    target: match.target,
    score: [match.score[seat], match.score[1 - seat]],
    average: Number(average(match, seat).toFixed(3)),
    best: match.best[seat],
    won: winner === null ? null : winner === seat,
  });
}
function recordRace(ctx, race, seat, rival, room) {
  const winner = raceWinner(race);
  const time = race.log.flatMap((r) => r.answers.map((a) => a?.ms || 0));
  record(ctx, {
    id: `${room}-${time.reduce((sum, ms) => sum + ms, 0)}`,
    kind: "dua",
    rival,
    score: [race.score[seat], race.score[1 - seat]],
    rounds: race.log.length,
    right: race.log.filter((r) => r.answers[seat]?.correct).length,
    won: winner === null ? null : winner === seat,
  });
}

// ---- Đấu với máy ----
const coin = () => (Math.random() < 0.5 ? 0 : 1);
function startBot(ctx, starter = coin()) {
  const d = setup(ctx);
  d.match = newMatch({
    names: [ctx.state.roomName || "Bạn", `Máy ${LEVELS[d.level].name}`],
    target: d.target,
    clock: d.clock,
    starter,
  });
}
function bindBot(ctx) {
  const d = setup(ctx);
  const listeners = new Set();
  let worker = null,
    timer = 0;
  const set = (next) => {
    const ended = next.over && !d.match.over;
    d.match = next;
    if (ended) recordMatch(ctx, next, 0, `may-${Date.now()}`);
    for (const run of [...listeners]) run();
  };
  const stop = () => {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
  };
  const leave = mountMatch(ctx, document.querySelector("#duelRoot"), {
    seat: 0,
    home: "#dau",
    match: () => d.match,
    update(run) {
      const next = run(d.match);
      if (!next) return false;
      set(next);
      return true;
    },
    onMatch(run) {
      listeners.add(run);
      return () => listeners.delete(run);
    },
    rivalTurn(match, { aim }) {
      stop();
      const began = Date.now();
      worker = new Worker(new URL("../coach-worker.mjs", import.meta.url), {
        type: "module",
      });
      const play = (chosen) => {
        if (d.match.n !== match.n || d.match.over) return;
        set(playShot(d.match, shotFromAim(ballsFor(d.match), chosen)).next);
      };
      worker.onmessage = ({ data }) => {
        stop();
        if (data.type === "error") {
          ctx.toast("Máy không tìm được cú đánh, bạn đánh tiếp nhé");
          play(tidyAim({ force: 60 }));
          return;
        }
        // Cho người chơi thấy máy ngắm đâu trước khi đánh.
        const wait = Math.max(0, 700 - (Date.now() - began));
        timer = setTimeout(() => {
          aim(data.result.aim);
          timer = setTimeout(() => play(data.result.aim), 1100);
        }, wait);
      };
      worker.postMessage({
        type: "bot",
        balls: ballsFor(match),
        level: d.level,
        opening: match.opening,
      });
    },
    again() {
      startBot(ctx, 1 - d.match.starter);
      ctx.rerender();
    },
  });
  return () => {
    stop();
    leave();
  };
}

// ---- Phòng online ----
const isOptions = shape({
  target: oneOf(TARGETS),
  clock: (v) => num(v) && String(v) in CLOCKS,
});
/** Phòng trận: tùy chọn do chủ phòng đặt, và trận đang đánh. */
export const isMatchRoom = (doc) =>
  Boolean(doc) &&
  isOptions(doc.options) &&
  (doc.match === null || isMatch(doc.match));
const validRoom = (kind, doc) =>
  doc !== null && (kind === "dua" ? isRace(doc) : isMatchRoom(doc));

function bindRoom(ctx, room) {
  const { client } = room;
  const root = document.querySelector("#duelRoot");
  const d = setup(ctx);
  let leave = null,
    mounted = null,
    awaySince = null;
  const doc = () => (validRoom(client.kind, client.doc) ? client.doc : null);
  const host = () => client.seat === 0;
  const names = () => client.people.map((p) => p?.name || "Khách");
  /** Chủ phòng vào lần đầu: ghi tùy chọn vừa chọn ở trang Thi đấu. */
  const prepare = () => {
    if (client.status !== "open" || client.doc !== null || !host()) return;
    client.update((old) =>
      old
        ? null
        : client.kind === "dua"
          ? newRace({
              rounds: d.rounds,
              seconds: d.seconds,
              system: d.system,
            })
          : { options: { target: d.target, clock: d.clock }, match: null },
    );
  };
  const freshMatch = (options, starter) =>
    newMatch({ names: names(), ...options, starter });
  const waitHtml = () => {
    const now = doc();
    if (client.status === "closed" || client.seat === null) return "";
    if (client.doc !== null && !now)
      return '<p class="empty-note" role="alert">Phòng này mở bằng bản app khác. Cả hai cùng tải lại trang rồi mở phòng mới.</p>';
    if (!now || !client.peer) return "";
    const terms =
      client.kind === "dua"
        ? `Đua bộ số, ${now.options.rounds} vòng, mỗi vòng ${now.options.seconds} giây.`
        : `Trận 3 băng, chạm ${now.options.target}. Thời gian mỗi cú: ${CLOCKS[now.options.clock].toLowerCase()}.`;
    return `<section class="room-ready"><h1>Đủ hai người</h1><p>${terms}</p>${host() ? '<div class="actions"><button type="button" class="button" data-begin>Bắt đầu</button></div>' : '<p class="hint" role="status">Đợi chủ phòng bấm bắt đầu.</p>'}</section>`;
  };
  const playing = () => {
    const now = doc();
    if (!now) return null;
    if (client.kind === "dua") return now.phase === "cho" ? null : "dua";
    return now.match ? "tran" : null;
  };
  const finished = () => {
    const now = doc();
    const { seat } = client;
    if (!now || seat === null) return;
    if (client.kind === "dua") {
      if (now.phase === "xong")
        recordRace(ctx, now, seat, names()[1 - seat], room.code);
    } else if (now.match?.over) recordMatch(ctx, now.match, seat, room.code);
  };
  const common = () => ({ seat: client.seat, home: "#dau" });
  const onDoc = (run) => client.on("doc", () => doc() && run());
  const mount = () => {
    const wanted = client.seat === null ? null : playing();
    if (wanted === mounted && mounted) return;
    leave?.();
    leave = null;
    mounted = wanted;
    if (!wanted) {
      root.innerHTML = waitHtml();
      return;
    }
    if (wanted === "dua") {
      leave = mountRace(ctx, root, {
        ...common(),
        host: host(),
        people: () => client.people,
        race: () => doc() || newRace(client.doc?.options),
        update: (run) => client.update(run),
        onRace: onDoc,
        again: () =>
          client.update((race) =>
            race.phase === "xong" ? newRace(race.options) : null,
          ),
      });
      return;
    }
    const send = throttle((aim) => client.relay({ k: "aim", aim }), 90);
    leave = mountMatch(ctx, root, {
      ...common(),
      match: () => doc()?.match || null,
      update: (run) =>
        client.update((old) => {
          const match = old?.match && run(old.match);
          return match ? { ...old, match } : null;
        }),
      onMatch: onDoc,
      showAim: send,
      onAim: (run) =>
        client.on("relay", (m) => m?.k === "aim" && run(tidyAim(m.aim))),
      awaySince: () => awaySince,
      again: () =>
        client.update((old) =>
          old?.match?.over
            ? {
                ...old,
                match: freshMatch(old.options, 1 - old.match.starter),
              }
            : null,
        ),
    });
  };
  const refresh = () => {
    prepare();
    const away = client.status === "open" && !client.peer?.online;
    awaySince = away ? awaySince || Date.now() : null;
    finished();
    mount();
    // Đang đợi thì dòng chữ đổi theo người vào ra.
    if (!mounted) root.innerHTML = waitHtml();
  };
  const begin = async (event) => {
    const button = event.target.closest("[data-begin]");
    if (!button) return;
    if (client.kind !== "dua") {
      // Tung đồng xu một lần ở ngoài: hàm đổi trận có thể phải chạy lại.
      const starter = coin();
      client.update((old) =>
        old.match ? null : { ...old, match: freshMatch(old.options, starter) },
      );
      return;
    }
    button.disabled = true;
    button.textContent = "Đang bày thế đầu…";
    const drill = await findDrill(ctx, doc()?.options.system);
    client.update((race) => (race.round ? null : startRound(race, drill)));
  };
  root.addEventListener("click", begin);
  const offDoc = client.on("doc", refresh);
  const offBar = bindRoomBar(ctx, document.querySelector("#roomBar"), room, {
    roles: ROLES,
    home: "#dau",
    onChange: refresh,
  });
  refresh();
  return () => {
    root.removeEventListener("click", begin);
    offDoc();
    offBar();
    leave?.();
  };
}

export function bind(ctx, param) {
  const main = document.querySelector("main");
  if (param === BOT && setup(ctx).match) return bindBot(ctx);
  if (param && param !== BOT) {
    const { invite, room } = roomFor(param);
    // Vừa mở trang thì bộ số chưa tải; app vẽ lại khi đủ dữ liệu.
    if (room) return ctx.roomsReady() ? bindRoom(ctx, room) : undefined;
    bindEnter(ctx, main, invite);
    bindLobby(ctx, main, "dau");
    return undefined;
  }
  const d = setup(ctx);
  bindLobby(ctx, main, "dau");
  const lobby = main.querySelector(".duel");
  let stopOpening = null;
  lobby.addEventListener("click", (event) => {
    const { set, value, start } = event.target.closest("button")?.dataset || {};
    if (set) {
      d[set] = typeof d[set] === "number" ? Number(value) : value;
      ctx.rerender();
      document
        .querySelector(`[data-set="${set}"][data-value="${value}"]`)
        ?.focus();
    } else if (start !== undefined) {
      startBot(ctx);
      ctx.go(`#dau/${BOT}`);
    }
  });
  lobby.addEventListener("change", ({ target }) => {
    if (target.id === "duaSystem") d.system = target.value || null;
  });
  lobby.querySelector("#duelOpen")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = takeName(ctx, lobby);
    if (!name) return;
    event.submitter.disabled = true;
    stopOpening = openRoom(ctx, d.kind === "dua" ? "dua" : "dau", name);
  });
  return () => stopOpening?.();
}
