/**
 * Máy chủ phòng trên Cloudflare: mỗi phòng là một Durable Object. Dùng WebSocket
 * ngủ đông nên phòng chờ không tốn thời gian tính phí của gói miễn phí.
 */
import { DurableObject } from "cloudflare:workers";
import { LIMITS, Room, codeOfPath } from "./room.mjs";

const STUN = [{ urls: ["stun:stun.cloudflare.com:3478"] }];
/**
 * Máy chủ trung chuyển âm thanh (TURN) là phần thêm: chỉ cần khi hai người ở
 * mạng chặn nối thẳng. Không có khóa thì chỉ dùng STUN.
 */
async function iceServers(env) {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return STUN;
  try {
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 4 * 3600 }),
      },
    );
    if (!response.ok) return STUN;
    return (await response.json()).iceServers || STUN;
  } catch {
    return STUN;
  }
}

export class RoomObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.links = new Map();
    // Trả lời "ping" mà không đánh thức phòng.
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
    ctx.blockConcurrencyWhile(async () => {
      const data = (await ctx.storage.get("room")) || null;
      this.room = new Room(data, {
        now: () => Date.now(),
        sockets: () => ctx.getWebSockets().map((ws) => this.link(ws)),
        save: (next) =>
          next ? ctx.storage.put("room", next) : ctx.storage.deleteAll(),
        ice: () => iceServers(env),
      });
    });
  }
  /** Phòng ngủ dậy thì biến trong bộ nhớ mất, chỗ ngồi đọc lại từ kết nối. */
  link(ws) {
    let link = this.links.get(ws);
    if (!link) {
      let seat = ws.deserializeAttachment()?.seat ?? null;
      link = {
        get seat() {
          return seat;
        },
        set seat(value) {
          seat = value;
          ws.serializeAttachment({ seat });
        },
        send(message) {
          try {
            ws.send(JSON.stringify(message));
          } catch {
            // Kết nối vừa đóng; sự kiện đóng sẽ dọn chỗ ngồi.
          }
        },
        close(code, reason) {
          try {
            ws.close(code, reason);
          } catch {
            // Đã đóng rồi.
          }
        },
      };
      this.links.set(ws, link);
    }
    return link;
  }
  async fetch() {
    if (this.ctx.getWebSockets().length >= 8)
      return new Response("Phòng đang quá tải", { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) {
    await this.room.receive(this.link(ws), raw);
  }
  async webSocketClose(ws) {
    await this.drop(ws);
  }
  async webSocketError(ws) {
    await this.drop(ws);
  }
  async drop(ws) {
    this.room.leave(this.link(ws));
    this.links.delete(ws);
    try {
      ws.close();
    } catch {
      // Phía kia đã đóng.
    }
    // Hẹn giờ dọn phòng; có người quay lại thì lần hẹn này không xóa gì.
    await this.ctx.storage.setAlarm(Date.now() + LIMITS.idle);
  }
  async alarm() {
    if (this.ctx.getWebSockets().length) return;
    this.room.data = null;
    await this.ctx.storage.deleteAll();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/")
      return new Response("3C Coach: máy chủ phòng đang chạy.\n", {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    const code = codeOfPath(url.pathname);
    if (!code) return new Response("Không tìm thấy", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket")
      return new Response("Cần kết nối WebSocket", { status: 426 });
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim());
    if (!allowed.includes(request.headers.get("Origin")))
      return new Response("Trang này không được dùng máy chủ", { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};
