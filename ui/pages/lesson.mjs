/**
 * Trang Lớp học: một thầy một trò cùng nhìn một bàn. Bàn bộ số chính là trang
 * Bàn 3D, trang này chỉ nối nó với máy kia, thêm quyền điều khiển và bút vẽ.
 */
import { firstAimOf } from "../aim-model.mjs";
import { FREE } from "../drill-model.mjs";
import { mountFree } from "../free-board.mjs";
import {
  PEN_COLORS,
  STUDENT,
  TEACHER,
  addResult,
  addStroke,
  askControl,
  boardOf,
  fire,
  giveControl,
  isLesson,
  lessonSummary,
  newLesson,
  putBoard,
  setBoard,
  tidyStroke,
  undoStroke,
  wipe,
} from "../lesson-model.mjs";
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
import { num, spotOnTable, trio } from "../online/shape.mjs";
import { innerContext, sharedSystems } from "../race-view.mjs";
import * as table3d from "./table3d.mjs";
import { vi } from "./shared.mjs";

const ROLES = ["thầy", "trò"];
const BOARDS = { boso: "Bộ số", tudo: "Bày tự do" };
const PENS = {
  "": ["Tay", "Xoay bàn, kéo bi và ngắm"],
  ve: ["Vẽ", "Vẽ tay lên bàn"],
  ke: ["Kẻ", "Kẻ đường thẳng có mũi tên"],
  chi: ["Chỉ", "Giữ để chỉ vào một chỗ"],
};

export function render(ctx, param) {
  if (!param) {
    const server = ctx.roomServer();
    return `<section class="room-lobby"><h1>Lớp học</h1><p>Một thầy một trò cùng nhìn một bàn 3D. Thầy bày thế, đánh mẫu, vẽ lên bàn; trao quyền thì trò đánh và thầy thấy từng cú.</p>${server ? `<form id="lessonOpen">${nameField(ctx)}<div class="actions"><button class="button">Mở lớp, tôi là thầy</button></div></form>${joinFormHtml()}` : noServerHtml(ctx)}</section>`;
  }
  const { invite, room } = roomFor(param);
  if (!room) return enterHtml(ctx, invite, "lop");
  return '<div class="room lop"><div id="roomBar"></div><div id="lopBar"></div><div id="lopBody"></div></div>';
}

export const penHtml = (pen) =>
  `<div class="but" role="toolbar" aria-label="Bút vẽ trên bàn">${Object.entries(
    PENS,
  )
    .map(
      ([id, [name, help]]) =>
        `<button type="button" data-pen="${id}" aria-pressed="${id === (pen || "")}" title="${help}">${name}</button>`,
    )
    .join(
      "",
    )}<button type="button" data-pen-undo title="Xóa nét cuối của bạn">Lùi</button><button type="button" data-pen-wipe title="Xóa nét vẽ">Xóa</button></div>`;

/** Ai đang cầm bàn, nút trao quyền, kiểu bàn và kết quả của trò. */
export function lessonBarHtml(ctx, lesson, seat, people, systems) {
  const mine = lesson.control === seat;
  const name = (i) => ctx.escape(people[i]?.name || ROLES[i]);
  const other = people[1 - seat];
  const button = (action, label, off = false, ghost = true) =>
    `<button type="button" class="button${ghost ? " ghost" : ""}" data-lop="${action}"${off ? " disabled" : ""}>${label}</button>`;
  const control =
    seat === TEACHER
      ? mine
        ? other
          ? button("give", `Cho ${name(STUDENT)} đánh`, false, !lesson.asked)
          : ""
        : button("take", "Lấy lại bàn")
      : mine
        ? button("return", "Trả bàn cho thầy")
        : button(
            "ask",
            lesson.asked ? "Đã xin, đợi thầy" : "Xin đánh",
            lesson.asked,
          );
  const who = mine
    ? "Bạn đang cầm bàn."
    : `${name(lesson.control)} đang cầm bàn.`;
  const asked =
    seat === TEACHER && lesson.asked
      ? ` <b>${name(STUDENT)} xin đánh.</b>`
      : "";
  const { shots, right } = lessonSummary(lesson);
  const rows = lesson.log
    .map((entry, i) => {
      const system = systems.find((s) => s.id === entry.systemId);
      const digits = system?.decimals ? 2 : 0;
      const detail =
        entry.answer === null || entry.aim === null
          ? ""
          : `đánh ${vi(entry.aim, digits)}, số chuẩn ${vi(entry.answer, digits)}, `;
      return `<li><b class="${entry.correct ? "is-win" : ""}">${i + 1}. ${entry.correct ? "Đúng" : "Sai"}</b> ${ctx.escape(system?.name || "Thế tự do")}: ${detail}${entry.scored ? "có điểm" : "không điểm"}</li>`;
    })
    .reverse()
    .join("");
  // Chỉ người cầm bàn mới đổi được kiểu bàn, người xem khỏi thấy nút.
  const boards = mine
    ? `<div class="ban-tabs" role="group" aria-label="Kiểu bàn">${Object.entries(
        BOARDS,
      )
        .map(
          ([id, label]) =>
            `<button type="button" data-board="${id}" aria-pressed="${id === lesson.board}">${label}</button>`,
        )
        .join("")}</div>`
    : "";
  return `<div class="lop-bar"><p role="status">${who}${asked}</p>${control}${boards}${shots ? `<details class="lop-so"><summary>Trò đúng ${right}/${shots}</summary><ol>${rows}</ol></details>` : ""}</div>`;
}

function bindRoom(ctx, room) {
  const { client } = room;
  const bar = document.querySelector("#lopBar");
  const body = document.querySelector("#lopBody");
  // Trạng thái bàn đi theo phòng, nên sang trang khác rồi về vẫn còn.
  const own = (room.lesson ||= {
    ban: table3d.tableState(),
    free: newLesson().free,
    view: "toan",
    pen: "",
    seen: null,
  });
  const inner = innerContext(ctx, own.ban);
  let board = null,
    leave = null,
    table = null,
    control = null,
    pending = null,
    timer = 0,
    lastKey = "",
    live = null,
    theirs = null;
  const lesson = () => (isLesson(client.doc) ? client.doc : null);
  /** Hai máy chạy hai bản app thì máy cũ có thể thiếu bộ số mới. */
  const known = (boso) =>
    !boso ||
    boso.systemId === FREE ||
    sharedSystems(ctx).some((s) => s.id === boso.systemId);
  const seat = () => client.seat;
  const can = () =>
    client.status === "open" && lesson()?.control === client.seat;

  // ---- Nét vẽ ----
  const drawStrokes = () =>
    table?.strokes(
      [
        ...(lesson()?.strokes || []),
        ...[live, theirs].filter(Boolean).map(tidyStroke),
      ].map(({ id, by, line, points }) => ({
        id,
        line,
        points,
        color: PEN_COLORS[by],
      })),
    );
  const sendStroke = throttle(
    (stroke) => client.relay({ k: "net", stroke }),
    90,
  );
  const sendPointer = throttle((p) => client.relay({ k: "tro", p }), 60);
  const onPen = (point, step) => {
    if (own.pen === "chi") {
      const p = step === "end" || step === "cancel" ? null : point;
      table.pointer(p, PEN_COLORS[seat()]);
      sendPointer(p);
      return;
    }
    if (step === "start")
      live = {
        id: `${seat()}-${Date.now().toString(36)}`,
        by: seat(),
        line: own.pen === "ke",
        points: [point, point],
      };
    else if (!live) return;
    else if (step === "move") {
      if (live.line) live.points[1] = point;
      else live.points.push(point);
    } else {
      const done = live;
      live = null;
      sendStroke.cancel();
      if (step === "end") client.update((now) => addStroke(now, done));
      client.relay({ k: "net", stroke: null });
      drawStrokes();
      return;
    }
    sendStroke(tidyStroke(live));
    drawStrokes();
  };

  // ---- Bàn của mình → máy kia ----
  const snapshot = () =>
    board === "boso" ? { boso: boardOf(own.ban) } : { free: own.free };
  const ballsIn = ({ boso, free }) =>
    JSON.stringify(
      free
        ? free.balls
        : boso?.mode === "tu-dat"
          ? boso.place.balls
          : boso?.drill?.balls,
    );
  const push = () => {
    clearTimeout(timer);
    timer = 0;
    if (!can() || link.api?.running()) return;
    const patch = snapshot();
    const key = JSON.stringify(patch);
    if (key === lastKey) return;
    lastKey = key;
    client.update((now) => {
      // Đổi thế bi thì nét vẽ cũ không còn đúng chỗ.
      const same =
        ballsIn(patch) ===
        ballsIn(board === "boso" ? { boso: now.boso } : { free: now.free });
      return putBoard(now, seat(), {
        ...patch,
        settled: now.run.n,
        strokes: same ? now.strokes : [],
      });
    });
  };
  const sendLive = throttle((message) => client.relay(message), 90);
  const link = {
    can,
    onPen,
    records: () => seat() === STUDENT,
    onTable(next) {
      table = next;
      table.pen(Boolean(own.pen));
      drawStrokes();
    },
    /** `dragging`: còn đang kéo, gửi nhanh cho máy kia thấy rồi lưu sau. */
    changed(dragging) {
      if (!can()) return;
      if (!dragging) {
        push();
        return;
      }
      if (board === "boso")
        sendLive(
          own.ban.mode === "tu-dat"
            ? { k: "bi", balls: own.ban.place.balls }
            : { k: "danh", aim: own.ban.aim },
        );
      else sendLive({ k: "ngam", balls: own.free.balls, aim: own.free.aim });
      clearTimeout(timer);
      timer = setTimeout(push, 400);
    },
    fired(sample) {
      clearTimeout(timer);
      sendLive.cancel();
      const patch = snapshot();
      client.update((now) => fire(now, seat(), patch, sample));
      own.seen = lesson()?.run.n ?? own.seen;
    },
    finished({ system, drill, aim, result }) {
      if (seat() !== STUDENT || !can() || own.ban.mode === "tu-dat") return;
      client.update((now) =>
        addResult(now, {
          systemId: system?.id || null,
          aim: system ? aim : null,
          answer: system ? drill.numbers.aim : null,
          correct: result.correct,
          scored: result.scored,
        }),
      );
    },
    settled() {
      if (!pending) return;
      const next = pending;
      pending = null;
      // Ra khỏi hàm đang chấm cú đánh rồi mới thay trạng thái.
      queueMicrotask(() => load(next) && link.api.sync());
    },
  };

  // ---- Máy kia → bàn của mình ----
  const load = (patch) => {
    const key = JSON.stringify(patch);
    lastKey = key;
    if (key === JSON.stringify(snapshot())) return false;
    if (patch.boso) Object.assign(own.ban, structuredClone(patch.boso));
    else own.free = structuredClone(patch.free);
    return true;
  };
  const patchOf = (now) =>
    now.board === "boso" ? { boso: now.boso } : { free: now.free };
  const receive = (now) => {
    const patch = patchOf(now);
    if (now.board === "boso" && !now.boso) return;
    if (own.seen !== null && now.run.n > own.seen && now.run.n > now.settled) {
      // Máy kia vừa đánh: bày đúng thế của họ rồi cho chạy cùng cú đó.
      own.seen = now.run.n;
      pending = null;
      load(patch);
      link.api.sync();
      link.api.shoot(now.run.sample);
      return;
    }
    own.seen = now.run.n;
    if (
      link.api.running() &&
      now.settled === own.seen &&
      (now.board === "tudo" || ballsIn(patch) === ballsIn(snapshot()))
    ) {
      // Máy kia xong trước một chút; đợi bi bên này dừng rồi mới thay.
      pending = patch;
      return;
    }
    pending = null;
    if (load(patch)) link.api.sync();
  };
  const mount = (now) => {
    leave?.();
    table = null;
    board = now.board;
    const extra = penHtml(own.pen);
    if (board === "boso") {
      if (now.boso) load({ boso: now.boso });
      body.innerHTML = table3d.render(inner, undefined, { extra });
      leave = table3d.bind(inner, undefined, link);
    } else {
      load({ free: now.free });
      leave = mountFree(inner, body, own, link, { extra });
    }
    // Điện thoại nằm ngang: thanh lớp đẩy bàn khỏi màn hình thì kéo bàn lên.
    const stage = body.querySelector(".ban-stage");
    if (
      client.people[1 - seat()] &&
      stage.getBoundingClientRect().bottom > innerHeight + 80
    )
      stage.scrollIntoView({ block: "start" });
  };
  const drawBar = (now) => {
    const open = bar.querySelector("details")?.open;
    bar.innerHTML = lessonBarHtml(
      ctx,
      now,
      seat(),
      client.people,
      ctx.systems(),
    );
    if (open && bar.querySelector("details"))
      bar.querySelector("details").open = true;
  };
  const refresh = () => {
    if (client.status === "open" && client.doc === null && seat() === TEACHER)
      client.update((old) => (old ? null : newLesson()));
    const now = lesson();
    if (!now) {
      bar.innerHTML = "";
      if (client.doc !== null && client.seat !== null)
        body.innerHTML =
          '<p class="empty-note" role="alert">Lớp này mở bằng bản app khác. Cả hai cùng tải lại trang rồi mở lớp mới.</p>';
      return;
    }
    drawBar(now);
    if (now.board === "boso" && !known(now.boso)) {
      leave?.();
      leave = null;
      board = null;
      body.innerHTML =
        '<p class="empty-note" role="alert">Máy này chưa có bộ số đang dạy. Tải lại trang để lấy bản mới nhất.</p>';
      return;
    }
    if (board !== now.board) {
      // Vừa vào lớp thì không chạy lại cú đã đánh trước đó.
      own.seen = now.run.n;
      control = now.control;
      mount(now);
      return;
    }
    if (!can()) receive(now);
    if (control !== now.control) {
      control = now.control;
      if (!link.api.running()) link.api.sync();
      if (now.control === seat())
        ctx.toast(
          seat() === STUDENT ? "Thầy cho bạn đánh" : "Bàn đã về tay bạn",
        );
    }
    drawStrokes();
  };
  const onRelay = (message) => {
    if (message?.k === "tro") {
      const p = spotOnTable(message.p) ? message.p : null;
      table?.pointer(p, PEN_COLORS[1 - seat()]);
    } else if (message?.k === "net") {
      const { stroke } = message;
      const good =
        stroke?.points?.length >= 2 &&
        stroke.points.length <= 200 &&
        stroke.points.every(spotOnTable);
      theirs = good
        ? {
            id: `k-${String(stroke.id).slice(0, 30)}`,
            by: 1 - seat(),
            line: Boolean(stroke.line),
            points: stroke.points,
          }
        : null;
      drawStrokes();
    } else if (can() || !link.api || link.api.running()) return;
    else if (message?.k === "danh" && board === "boso" && num(message.aim))
      link.api.aim(message.aim);
    else if (message?.k === "bi" && board === "boso" && trio(message.balls))
      link.api.place(message.balls);
    else if (message?.k === "ngam" && board === "tudo" && trio(message.balls)) {
      link.api.place(message.balls);
      link.api.aim(message.aim);
    }
  };
  const onClick = (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const { lop, board: next, pen } = button.dataset;
    if (lop) {
      push();
      const to = { give: STUDENT, take: TEACHER, return: TEACHER }[lop];
      client.update((now) =>
        lop === "ask" ? askControl(now) : giveControl(now, seat(), to),
      );
    } else if (next) {
      push();
      client.update((now) => {
        const changed = setBoard(now, seat(), next);
        // Sang bày tự do thì mang theo thế đang dạy.
        const balls =
          now.boso?.mode === "tu-dat"
            ? now.boso.place.balls
            : now.boso?.drill?.balls;
        return changed && next === "tudo" && balls
          ? {
              ...changed,
              free: {
                balls,
                aim: firstAimOf(balls),
                from: null,
                result: null,
              },
            }
          : changed;
      });
    } else if (pen !== undefined) {
      own.pen = pen;
      for (const b of body.querySelectorAll("[data-pen]"))
        b.setAttribute("aria-pressed", String(b.dataset.pen === pen));
      table?.pen(Boolean(pen));
    } else if ("penUndo" in button.dataset)
      client.update((now) => undoStroke(now, seat()));
    else if ("penWipe" in button.dataset)
      client.update((now) => wipe(now, seat()));
  };
  const rootNode = bar.parentElement;
  rootNode.addEventListener("click", onClick);
  const off = [
    client.on("doc", ({ local, by }) => {
      const now = lesson();
      // Thay đổi của chính máy này đã nằm trên bàn rồi.
      if ((local || by === seat()) && now && board === now.board && can()) {
        own.seen = now.run.n;
        drawBar(now);
        drawStrokes();
      } else refresh();
    }),
    client.on("relay", onRelay),
    bindRoomBar(ctx, document.querySelector("#roomBar"), room, {
      roles: ROLES,
      home: "#lop",
      onChange: refresh,
    }),
    () => rootNode.removeEventListener("click", onClick),
  ];
  refresh();
  return () => {
    push();
    clearTimeout(timer);
    off.forEach((stop) => stop());
    leave?.();
  };
}

export function bind(ctx, param) {
  const main = document.querySelector("main");
  if (param) {
    const { invite, room } = roomFor(param);
    // Vừa mở trang thì bộ số chưa tải; app vẽ lại khi đủ dữ liệu.
    if (room) return ctx.roomsReady() ? bindRoom(ctx, room) : undefined;
    bindEnter(ctx, main, invite);
    bindLobby(ctx, main, "lop");
    return undefined;
  }
  bindLobby(ctx, main, "lop");
  let stopOpening = null;
  main.querySelector("#lessonOpen")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = takeName(ctx, main);
    if (!name) return;
    event.submitter.disabled = true;
    stopOpening = openRoom(ctx, "lop", name);
  });
  return () => stopOpening?.();
}
