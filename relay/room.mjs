/**
 * Lõi phòng online, dùng chung cho Cloudflare (worker.mjs) và server Node của
 * app (rooms.mjs). Phòng không biết luật chơi: nó giữ hai chỗ ngồi, một tài liệu
 * chung có số thứ tự, và chuyển tin giữa hai máy. Luật nằm ở app.
 */
// Bỏ các chữ dễ đọc nhầm khi đọc mã qua điện thoại: I, L, O, 0, 1.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const KINDS = ["lop", "dau", "dua"];
export const LIMITS = {
  /** Tin dài nhất, tính theo ký tự. Nét vẽ và thế bi chỉ vài nghìn. */
  size: 64 * 1024,
  name: 24,
  /** Mỗi máy gửi đều tối đa ngần này tin một giây, được dồn tới `burst`. */
  perSecond: 40,
  burst: 120,
  /** Chỗ của người rớt mạng giữ riêng cho họ ngần này, rồi người khác vào được. */
  hold: 20_000,
  /** Phòng trống bị xóa sau ngần này. */
  idle: 30 * 60_000,
};
const CODE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
export const isCode = (code) => typeof code === "string" && CODE.test(code);
/** "/room/AB2CD3" → "AB2CD3"; đường dẫn khác trả null. */
export function codeOfPath(pathname) {
  const code = /^\/room\/([^/]+)$/.exec(pathname)?.[1];
  return isCode(code) ? code : null;
}

const cleanName = (name) =>
  String(name ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.name) || "Khách";
const isToken = (token) =>
  typeof token === "string" && token.length >= 16 && token.length <= 64;

/**
 * @typedef {{seat:number|null, send:(message:Object)=>void,
 *   close:(code:number, reason:string)=>void}} Socket
 * `seat` là null cho tới khi máy đó xin vào và được nhận.
 */
export class Room {
  /**
   * @param {Object|null} data phần cần lưu, null khi phòng chưa có
   * @param {{now:()=>number, sockets:()=>Iterable<Socket>,
   *   save:(data:Object|null)=>void, ice:()=>Promise<Object[]>}} host
   */
  constructor(data, host) {
    this.data = data;
    this.host = host;
    this.budgets = new WeakMap();
  }

  /** Nhận một tin; trả về khi đã xử lý xong để nơi gọi lưu đúng thứ tự. */
  async receive(socket, raw) {
    if (typeof raw !== "string" || raw.length > LIMITS.size)
      return this.refuse(socket, "qua-lon");
    if (!this.spend(socket)) return this.refuse(socket, "qua-nhanh");
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return undefined;
    }
    if (socket.seat === null)
      return message?.type === "hello" ? this.join(socket, message) : undefined;
    // Chỗ này đã bị người khác ngồi hoặc bị mời ra thì bỏ qua tin gửi muộn.
    if (!this.data?.seats[socket.seat]) return undefined;
    switch (message?.type) {
      case "doc":
        return this.write(socket, message);
      case "relay":
        return this.others(socket, {
          type: "relay",
          by: socket.seat,
          d: message.d,
        });
      case "ice":
        return socket.send({ type: "ice", servers: await this.host.ice() });
      case "kick":
        return socket.seat === 0 ? this.free(1, "moi-ra") : undefined;
      case "bye":
        return this.free(socket.seat, "roi-phong");
      default:
        return undefined;
    }
  }

  /** Giới hạn nhịp gửi theo kiểu xô nước: dồn một lúc thì được, gửi mãi thì không. */
  spend(socket) {
    const now = this.host.now();
    const last = this.budgets.get(socket) || { left: LIMITS.burst, at: now };
    const left =
      Math.min(
        LIMITS.burst,
        last.left + ((now - last.at) / 1000) * LIMITS.perSecond,
      ) - 1;
    this.budgets.set(socket, { left: Math.max(0, left), at: now });
    return left >= 0;
  }
  refuse(socket, reason) {
    socket.send({ type: "error", reason });
    socket.close(4000, reason);
  }

  online(seat) {
    return [...this.host.sockets()].some((socket) => socket.seat === seat);
  }
  join(socket, { token, name, kind, create }) {
    if (!isToken(token)) return this.refuse(socket, "khong-hop-le");
    if (create) {
      // Mất mạng ngay sau khi mở phòng thì máy gửi lại lời mở; đó vẫn là chủ phòng.
      const mine = this.data?.seats[0]?.token === token;
      if (this.data && !mine) return this.refuse(socket, "trung-ma");
      if (!KINDS.includes(kind)) return this.refuse(socket, "khong-hop-le");
      this.data ||= { kind, rev: 0, doc: null, seats: [null, null] };
    }
    if (!this.data) return this.refuse(socket, "khong-co-phong");
    const seat = this.seatFor(token);
    if (seat < 0) return this.refuse(socket, "phong-day");
    // Cùng một người mở lại từ nơi khác: nơi cũ nhường chỗ.
    for (const other of [...this.host.sockets()])
      if (other !== socket && other.seat === seat) {
        other.seat = null;
        other.close(4001, "mo-noi-khac");
      }
    this.data.seats[seat] = { token, name: cleanName(name), leftAt: null };
    socket.seat = seat;
    this.host.save(this.data);
    const { kind: own, rev, doc } = this.data;
    socket.send({
      type: "welcome",
      seat,
      kind: own,
      rev,
      doc,
      people: this.people(),
    });
    return this.others(socket, { type: "people", people: this.people() });
  }
  /** Chỗ cũ của mình, rồi chỗ trống, rồi chỗ của người đã rớt mạng quá lâu. */
  seatFor(token) {
    const { seats } = this.data;
    const own = seats.findIndex((seat) => seat?.token === token);
    if (own >= 0) return own;
    const empty = seats.indexOf(null);
    if (empty >= 0) return empty;
    const gone = (i) =>
      !this.online(i) &&
      this.host.now() - (seats[i].leftAt ?? 0) >= LIMITS.hold;
    return gone(1) ? 1 : gone(0) ? 0 : -1;
  }
  people() {
    return this.data.seats.map(
      (seat, i) => seat && { name: seat.name, online: this.online(i) },
    );
  }
  others(socket, message) {
    for (const other of this.host.sockets())
      if (other !== socket && other.seat !== null) other.send(message);
  }
  /**
   * Ghi tài liệu chung. Hai máy ghi cùng lúc thì chỉ bản tới trước được nhận;
   * máy kia nhận bản mới nhất để tự tính lại.
   */
  write(socket, { rev, doc }) {
    if (rev !== this.data.rev)
      return socket.send({
        type: "conflict",
        rev: this.data.rev,
        doc: this.data.doc,
      });
    this.data.rev++;
    this.data.doc = doc ?? null;
    this.host.save(this.data);
    const message = {
      type: "doc",
      rev: this.data.rev,
      doc: this.data.doc,
      by: socket.seat,
    };
    socket.send(message);
    return this.others(socket, message);
  }
  /** Máy mất kết nối: giữ chỗ để người đó quay lại. */
  leave(socket) {
    const { seat } = socket;
    if (seat === null) return;
    socket.seat = null;
    const own = this.data?.seats[seat];
    if (!own || this.online(seat)) return;
    own.leftAt = this.host.now();
    this.host.save(this.data);
    this.others(socket, { type: "people", people: this.people() });
  }
  /** Bỏ hẳn một chỗ: người đó bấm rời phòng, hoặc bị chủ phòng mời ra. */
  free(seat, reason) {
    if (!this.data.seats[seat]) return;
    this.data.seats[seat] = null;
    const leaving = [...this.host.sockets()].filter((s) => s.seat === seat);
    for (const socket of leaving) {
      socket.seat = null;
      socket.close(4002, reason);
    }
    if (this.data.seats.every((own) => !own)) {
      this.data = null;
      this.host.save(null);
      return;
    }
    this.host.save(this.data);
    this.others(null, { type: "people", people: this.people() });
  }
}
