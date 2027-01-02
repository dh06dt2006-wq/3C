/** Các mảnh giao diện của phòng online: sảnh, màn vào phòng, thanh phòng. */
import { REASONS } from "./room-client.mjs";
import {
  cleanServer,
  createRoom,
  currentRoom,
  findInvite,
  inviteLink,
  joinRoom,
  leaveRoom,
  onRoomChange,
  readInvite,
  resumeRoom,
  roomHash,
  serverName,
} from "./session.mjs";
import { VOICE_ERRORS, VOICE_TEXT } from "./voice.mjs";

const GUIDE = "https://github.com/dh06dt2006-wq/3C/blob/main/relay/README.md";
const KIND_NAMES = { lop: "Lớp học", dau: "Trận 3 băng", dua: "Đua bộ số" };

export const nameField = (ctx) =>
  `<label class="room-name">Tên của bạn<input id="roomName" maxlength="24" autocomplete="nickname" placeholder="Tên để người kia thấy" value="${ctx.escape(ctx.state.roomName || "")}"/></label>`;
/** Đọc và nhớ tên; bỏ trống thì nhắc và trả null. */
export function takeName(ctx, root) {
  const input = root.querySelector("#roomName");
  const name = input.value.replace(/\s+/g, " ").trim();
  if (!name) {
    input.focus();
    ctx.toast("Nhập tên để người kia biết bạn là ai");
    return null;
  }
  ctx.state.roomName = name;
  ctx.save();
  return name;
}
export const joinFormHtml = () =>
  `<form id="roomJoin" class="room-join"><label for="roomCode">Có mã phòng rồi?</label><div><input id="roomCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Gõ mã hoặc dán đường dẫn mời"/><button class="button ghost">Vào phòng</button></div></form>`;
/** Chỗ thay cho nút mở phòng khi trang chưa nối với máy chủ nào. */
export function noServerHtml(ctx) {
  if (ctx.roomServer()) return "";
  if (!ctx.roomsReady())
    return '<p class="empty-note" role="status">Đang tải…</p>';
  return `<div class="room-note" role="note"><h2>Chưa có máy chủ phòng</h2><p>Dạy và đấu online cần một máy chủ nhỏ để hai máy tìm thấy nhau. Chủ trang mở miễn phí trên Cloudflare theo <a href="${GUIDE}" target="_blank" rel="noreferrer">hướng dẫn này</a>, rồi dán địa chỉ vào đây.</p><form id="roomServer"><label for="roomServerUrl">Địa chỉ máy chủ</label><div><input id="roomServerUrl" inputmode="url" autocomplete="off" spellcheck="false" placeholder="3c-phong.ten-ban.workers.dev"/><button class="button ghost">Lưu</button></div></form></div>`;
}
/** Gắn ô nhập mã và ô địa chỉ máy chủ; cả hai có thể không có trên trang. */
export function bindLobby(ctx, root, page) {
  root.querySelector("#roomJoin")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const invite = findInvite(root.querySelector("#roomCode").value);
    if (!invite) {
      ctx.toast("Mã phòng gồm 6 chữ và số, ví dụ AB2CD3");
      return;
    }
    ctx.go(roomHash(invite.page || page, invite.code, invite.server));
  });
  root.querySelector("#roomServer")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const server = cleanServer(root.querySelector("#roomServerUrl").value);
    if (!server) {
      ctx.toast("Địa chỉ chưa đúng. Nó có dạng 3c-phong.ten-ban.workers.dev");
      return;
    }
    ctx.setRoomServer(server);
    ctx.rerender();
  });
}
/** Mở phòng rồi chuyển sang địa chỉ của phòng. */
export function openRoom(ctx, kind, name) {
  const { server, own } = ctx.roomServer();
  const go = () => {
    const room = currentRoom();
    if (room?.client.status !== "open") return;
    stop();
    ctx.go(roomHash(kind, room.code, own));
  };
  const stop = onRoomChange((room) => {
    if (room?.client.status === "closed") {
      stop();
      ctx.toast(REASONS[room.client.reason] || REASONS["khong-noi-duoc"]);
      leaveRoom();
      ctx.rerender();
      return;
    }
    go();
  });
  createRoom({ kind, name, server, ownServer: own });
  go();
  return stop;
}

/**
 * Phòng ứng với địa chỉ đang mở.
 * @returns {{invite:Object|null, room:Object|null}} `room` là null khi phải hỏi
 *   tên trước khi vào
 */
export function roomFor(param) {
  const invite = readInvite(param);
  return { invite, room: invite && resumeRoom(invite.code) };
}
export function enterHtml(ctx, invite, page) {
  if (!invite)
    return `<section class="room-lobby"><h1>Mã phòng không đúng</h1><p>Kiểm lại đường dẫn mời, hoặc nhập mã ở đây.</p>${joinFormHtml()}</section>`;
  const server = ctx.roomServer(invite.server);
  if (!server)
    return `<section class="room-lobby"><h1>Vào phòng ${invite.code}</h1>${noServerHtml(ctx)}</section>`;
  return `<section class="room-lobby"><h1>Vào phòng ${invite.code}</h1><p>${page === "lop" ? "Bạn được mời vào một lớp học 3 băng." : "Bạn được mời vào một trận đấu."}</p>${server.own ? `<p class="hint">Phòng này dùng máy chủ ${ctx.escape(serverName(server.own))}.</p>` : ""}<form id="roomEnter">${nameField(ctx)}<div class="actions"><button class="button">Vào phòng</button></div></form></section>`;
}
export function bindEnter(ctx, root, invite) {
  root.querySelector("#roomEnter")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = takeName(ctx, root);
    if (!name) return;
    const { server, own } = ctx.roomServer(invite.server);
    joinRoom({ code: invite.code, name, server, ownServer: own });
    ctx.rerender();
  });
}

const dot = (person) =>
  `<i class="room-dot${person?.online ? " is-on" : ""}" aria-hidden="true"></i>`;
/**
 * Thanh phòng: ai đang ở đây, mic, mời, rời.
 * @param {{roles:string[]}} options cách gọi người ở hai chỗ ngồi
 */
export function roomBarHtml(ctx, room, { roles }) {
  const { client, voice, code } = room;
  if (client.status === "closed")
    return `<div class="room-bar is-closed" role="alert"><p>${ctx.escape(REASONS[client.reason] || "Phòng đã đóng.")}</p><button type="button" class="button ghost" data-room="again">Vào lại</button><button type="button" class="text-button" data-room="leave">Thoát</button></div>`;
  if (client.seat === null)
    return `<div class="room-bar" role="status"><p>Đang vào phòng ${code}…</p><button type="button" class="text-button" data-room="leave">Thôi</button></div>`;
  const person = (seat) => {
    const who = client.people[seat];
    if (!who) return "";
    const talking =
      seat === client.seat ? voice.state === "on" : voice.peer === "on";
    return `<span class="room-person">${dot(who)}<b>${ctx.escape(who.name)}</b> <small>${roles[seat]}${seat === client.seat ? ", bạn" : ""}${who.online ? "" : ", mất mạng"}${talking ? ", đang mở mic" : ""}</small></span>`;
  };
  const trouble =
    client.status === "retry"
      ? '<p class="room-trouble" role="status">Mất mạng, đang nối lại…</p>'
      : voice.error
        ? `<p class="room-trouble" role="alert">${VOICE_ERRORS[voice.error] || "Chưa bật được mic. Thử lại sau."}</p>`
        : voice.blocked
          ? '<button type="button" class="text-button" data-room="hear">Bấm để nghe người kia</button>'
          : voice.link === "failed"
            ? '<p class="room-trouble" role="status">Mạng của hai bên chặn đường tiếng. Hai người gọi tạm bằng app khác.</p>'
            : "";
  const waiting = client.peer
    ? ""
    : `<div class="room-wait"><p>Gửi mã này cho người kia</p><output class="room-code" aria-label="Mã phòng ${[...code].join(" ")}">${code}</output><button type="button" class="button" data-room="invite">Gửi đường dẫn mời</button></div>`;
  return `<div class="room-bar"><div class="room-people">${person(0)}${person(1)}</div><div class="room-tools"><button type="button" class="button ghost" data-room="mic" aria-pressed="${voice.state === "on"}"${voice.state === "asking" ? " disabled" : ""}>${VOICE_TEXT[voice.state]}</button>${client.peer ? `<button type="button" class="text-button" data-room="invite">Mã ${code}</button>` : ""}${client.seat === 0 && client.peer ? '<button type="button" class="text-button" data-room="kick">Mời ra</button>' : ""}<button type="button" class="text-button" data-room="leave">Rời phòng</button></div>${trouble}${waiting}</div>`;
}
/** Gắn nút của thanh phòng và vẽ lại thanh mỗi khi có gì đổi. */
export function bindRoomBar(ctx, host, room, { roles, home, onChange }) {
  const { client, voice } = room;
  const draw = () => {
    const active = host.contains(document.activeElement)
      ? document.activeElement.dataset.room
      : null;
    host.innerHTML = roomBarHtml(ctx, room, { roles });
    if (active) host.querySelector(`[data-room="${active}"]`)?.focus();
  };
  const click = async (event) => {
    const action = event.target.closest("[data-room]")?.dataset.room;
    if (action === "mic") voice.toggle();
    else if (action === "hear") voice.unblock();
    else if (action === "leave") {
      leaveRoom();
      ctx.go(home);
    } else if (action === "again") {
      const { name } = client;
      const { code, ownServer } = room;
      joinRoom({ code, name, server: client.server, ownServer });
      ctx.rerender();
    } else if (action === "kick") {
      if (confirm(`Mời ${client.people[1].name} ra khỏi phòng?`)) client.kick();
    } else if (action === "invite") {
      const url = inviteLink(room);
      const title = `3C Coach: ${KIND_NAMES[client.kind]}, mã ${room.code}`;
      // Điện thoại có bảng chia sẻ sẵn; máy tính thì chép vào bộ nhớ tạm.
      if (navigator.share && matchMedia("(pointer: coarse)").matches)
        await navigator.share({ title, url }).catch(() => {});
      else
        await navigator.clipboard.writeText(url).then(
          () => ctx.toast("Đã chép đường dẫn mời"),
          () => prompt("Chép đường dẫn mời:", url),
        );
    }
  };
  host.addEventListener("click", click);
  const off = [
    client.on("status", () => {
      draw();
      onChange?.();
    }),
    client.on("people", () => {
      draw();
      onChange?.();
    }),
    voice.onChange(draw),
    () => host.removeEventListener("click", click),
  ];
  draw();
  return () => off.forEach((stop) => stop());
}
