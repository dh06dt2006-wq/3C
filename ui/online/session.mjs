/**
 * Phòng đang mở của máy này. Nằm ngoài các trang để chuyển trang không làm rớt
 * phòng, và nhớ trong tab để tải lại trang thì vào lại đúng chỗ.
 */
import { CODE_ALPHABET, CODE_LENGTH, isCode } from "../../relay/room.mjs";
import { RoomClient } from "./room-client.mjs";
import { Voice } from "./voice.mjs";

const KEY = "3c-room";
const CREATE_TRIES = 4;
/** Trang mở từng loại phòng. */
export const ROOM_PAGES = { lop: "lop", dau: "dau", dua: "dau" };

let current = null;
const listeners = new Set();
export const currentRoom = () => current;
/** Báo khi vào hoặc rời phòng, để thanh trên cùng hiện đường quay lại. */
export function onRoomChange(run) {
  listeners.add(run);
  return () => listeners.delete(run);
}
const announce = () => {
  for (const run of [...listeners]) run(current);
};

const random = (size) => crypto.getRandomValues(new Uint8Array(size));
export function newCode(bytes = random(CODE_LENGTH * 2)) {
  // Bỏ các byte làm lệch xác suất; thiếu thì lấy phần dư, mã vẫn hợp lệ.
  const fair = 256 - (256 % CODE_ALPHABET.length);
  const good = [...bytes].filter((b) => b < fair);
  return [...good, ...bytes]
    .slice(0, CODE_LENGTH)
    .map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length])
    .join("");
}
const newToken = () =>
  [...random(20)].map((b) => b.toString(16).padStart(2, "0")).join("");

const LOCAL = /^(localhost|127\.0\.0\.1)$/;
/** Chuẩn hóa địa chỉ máy chủ người dùng dán vào; sai thì trả null. */
export function cleanServer(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const scheme = LOCAL.test(raw.split(/[:/]/)[0]) ? "ws" : "wss";
  let url;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `${scheme}://${raw}`);
  } catch {
    return null;
  }
  const secure = { "https:": "wss:", "wss:": "wss:" }[url.protocol];
  const local = LOCAL.test(url.hostname);
  const plain = local && { "http:": "ws:", "ws:": "ws:" }[url.protocol];
  return secure || plain ? `${secure || plain}//${url.host}` : null;
}
/** "#lop/AB2CD3" hoặc "#lop/AB2CD3@phong.example" → mã và máy chủ riêng. */
export function readInvite(param) {
  const [code, server] = String(param || "").split("@");
  const upper = code.toUpperCase();
  return isCode(upper)
    ? { code: upper, server: server ? cleanServer(server) : null }
    : null;
}
/** Người dùng gõ mã, hoặc dán cả đường dẫn mời. */
export function findInvite(value) {
  const raw = String(value || "").trim();
  const link = /#(lop|dau)\/([^\s?&]+)/.exec(raw);
  const invite = readInvite(link ? link[2] : raw.replace(/[\s-]/g, ""));
  return invite && { ...invite, page: link?.[1] || null };
}
/** Tên máy chủ cho người đọc; `cleanServer` đọc lại được. */
export const serverName = (server) => server.replace(/^wss?:\/\//, "");
/** "#lop/AB2CD3", kèm máy chủ riêng nếu trang không tự biết địa chỉ đó. */
export const roomHash = (kind, code, ownServer) =>
  `#${ROOM_PAGES[kind]}/${code}${ownServer ? `@${serverName(ownServer)}` : ""}`;
export const inviteLink = ({ client, code, ownServer }) =>
  `${location.origin}${location.pathname}${roomHash(client.kind, code, ownServer)}`;

const remember = (room) => {
  try {
    if (!room) sessionStorage.removeItem(KEY);
    else
      sessionStorage.setItem(
        KEY,
        JSON.stringify({
          code: room.code,
          kind: room.client.kind,
          token: room.client.token,
          name: room.client.name,
          server: room.client.server,
          ownServer: room.ownServer,
        }),
      );
  } catch {
    // Trình duyệt chặn lưu: vẫn chơi được, chỉ không tự vào lại sau khi tải lại.
  }
};
const recall = () => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
};

function begin(options, { ownServer = null, onTaken = null } = {}) {
  leaveRoom();
  const client = new RoomClient(options);
  const room = { code: options.code, client, ownServer, voice: null };
  room.voice = new Voice(client);
  client.on("status", (status) => {
    if (current !== room) return;
    if (status === "open") remember(room);
    if (status === "closed") {
      room.voice.stop();
      if (client.reason === "trung-ma" && onTaken) {
        onTaken();
        return;
      }
      remember(null);
    }
    announce();
  });
  current = room;
  client.connect();
  announce();
  return room;
}
/** Mở phòng mới; mã trùng thì đổi mã khác rồi thử lại. */
export function createRoom({ kind, name, server, ownServer }, tries = 1) {
  return begin(
    { kind, name, server, code: newCode(), token: newToken(), create: true },
    {
      ownServer,
      onTaken:
        tries < CREATE_TRIES
          ? () => createRoom({ kind, name, server, ownServer }, tries + 1)
          : null,
    },
  );
}
export function joinRoom({ code, name, server, ownServer }) {
  return begin({ code, name, server, token: newToken() }, { ownServer });
}
/** Tải lại trang khi đang ở trong phòng: vào lại bằng đúng chỗ cũ. */
export function resumeRoom(code) {
  if (current?.code === code && current.client.status !== "closed")
    return current;
  const saved = recall();
  if (saved?.code !== code) return null;
  return begin(saved, { ownServer: saved.ownServer });
}
export function leaveRoom() {
  if (!current) return;
  const room = current;
  current = null;
  room.voice.stop();
  if (room.client.status !== "closed") room.client.leave();
  remember(null);
  announce();
}

if (typeof document !== "undefined")
  for (const [target, type] of [
    [document, "visibilitychange"],
    [window, "online"],
  ])
    target.addEventListener(
      type,
      () => !document.hidden && current?.client.wake(),
    );
