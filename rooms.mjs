/**
 * Phòng online chạy ngay trong server của app, để thử trên máy mình hoặc chơi
 * trong cùng mạng. Bản đưa lên mạng nằm ở relay/worker.mjs, dùng chung lõi.
 */
import { WebSocketServer } from "ws";
import { LIMITS, Room, codeOfPath } from "./relay/room.mjs";

const STUN = [{ urls: ["stun:stun.cloudflare.com:3478"] }];

export function attachRooms(server, { limits = LIMITS } = {}) {
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: LIMITS.size * 4,
  });
  /** @type {Map<string, {room:Room, links:Set, timer:any}>} */
  const rooms = new Map();
  const open = (code) => {
    let entry = rooms.get(code);
    if (!entry) {
      const links = new Set();
      entry = { links, timer: 0 };
      entry.room = new Room(null, {
        now: () => Date.now(),
        sockets: () => links,
        save: () => {},
        ice: async () => STUN,
      });
      rooms.set(code, entry);
    }
    clearTimeout(entry.timer);
    return entry;
  };
  const sweep = (code, entry) => {
    if (entry.links.size) return;
    clearTimeout(entry.timer);
    if (!entry.room.data) {
      rooms.delete(code);
      return;
    }
    entry.timer = setTimeout(() => rooms.delete(code), limits.idle);
    entry.timer.unref?.();
  };

  server.on("upgrade", (request, socket, head) => {
    const { pathname } = new URL(request.url, "http://localhost");
    const code = codeOfPath(pathname);
    const { origin, host } = request.headers;
    // Trang ở nơi khác không được mượn trình duyệt của người dùng để vào phòng.
    const sameSite =
      origin && URL.canParse(origin) && new URL(origin).host === host;
    if (!code || !sameSite) {
      socket.end(`HTTP/1.1 ${code ? 403 : 404} Refused\r\n\r\n`);
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => {
      const entry = open(code);
      const link = {
        seat: null,
        send: (message) =>
          ws.readyState === 1 && ws.send(JSON.stringify(message)),
        close: (status, reason) => ws.close(status, reason),
      };
      entry.links.add(link);
      ws.on("message", (raw, binary) => {
        const text = binary ? null : raw.toString();
        if (text === "ping") ws.send("pong");
        else entry.room.receive(link, text);
      });
      ws.on("error", () => ws.terminate());
      ws.on("close", () => {
        entry.room.leave(link);
        entry.links.delete(link);
        sweep(code, entry);
      });
    });
  });
  return {
    rooms,
    close() {
      for (const ws of sockets.clients) ws.terminate();
      for (const entry of rooms.values()) clearTimeout(entry.timer);
    },
  };
}
