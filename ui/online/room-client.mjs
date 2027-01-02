/**
 * Một đầu của phòng online: giữ kết nối, tự nối lại, và giữ tài liệu chung khớp
 * với máy kia. Không đụng DOM; kiểm thử thay được WebSocket và đồng hồ.
 */
const PING_MS = 20_000;
const RETRY_MS = [400, 1000, 2000, 4000, 8000];
/** Mã đóng mà máy chủ gửi khi không cho vào nữa; gặp thì không nối lại. */
const FINAL_CODES = new Set([4000, 4001, 4002]);

export const REASONS = {
  "khong-co-phong": "Không có phòng này, hoặc phòng đã đóng.",
  "phong-day": "Phòng đã đủ hai người.",
  "trung-ma": "Mã phòng vừa bị trùng.",
  "mo-noi-khac": "Phòng đang mở ở tab khác, nên tab này đã ngắt.",
  "moi-ra": "Chủ phòng đã mời bạn ra.",
  "roi-phong": "Bạn đã rời phòng.",
  "qua-nhanh": "Máy gửi quá nhiều tin nên bị ngắt. Vào lại phòng để tiếp tục.",
  "qua-lon": "Dữ liệu quá lớn nên phòng đã ngắt. Vào lại phòng để tiếp tục.",
  "khong-hop-le": "Máy chủ không nhận yêu cầu này. Tải lại trang rồi thử lại.",
  "khong-noi-duoc": "Không nối được tới máy chủ phòng.",
};

export class RoomClient {
  /**
   * @param {{server:string, code:string, token:string, name:string,
   *   kind?:string, create?:boolean, Socket?:typeof WebSocket,
   *   clock?:{setTimeout:Function, clearTimeout:Function}}} options
   */
  constructor({
    server,
    code,
    token,
    name,
    kind = null,
    create = false,
    Socket = globalThis.WebSocket,
    clock = globalThis,
  }) {
    Object.assign(this, { server, code, token, name, kind, create, Socket });
    this.clock = {
      set: (run, ms) => clock.setTimeout(run, ms),
      clear: (id) => clock.clearTimeout(id),
    };
    /** connecting · open · retry · closed */
    this.status = "connecting";
    this.reason = null;
    this.seat = null;
    this.people = [null, null];
    this.rev = 0;
    this.shared = null;
    this.doc = null;
    this.queue = [];
    this.sent = 0;
    this.tries = 0;
    this.everOpen = false;
    this.listeners = new Map();
    this.iceWaiters = [];
  }
  on(type, run) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(run);
    return () => this.listeners.get(type).delete(run);
  }
  emit(type, value) {
    for (const run of [...(this.listeners.get(type) || [])]) run(value);
  }
  setStatus(status, reason = null) {
    this.status = status;
    this.reason = reason;
    this.emit("status", status);
  }

  connect() {
    let socket;
    try {
      socket = new this.Socket(`${this.server}/room/${this.code}`);
    } catch {
      this.finish("khong-noi-duoc");
      return this;
    }
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.send({
        type: "hello",
        token: this.token,
        name: this.name,
        kind: this.kind,
        create: this.create,
      });
      this.beat();
    };
    socket.onmessage = ({ data }) => {
      if (this.socket === socket) this.read(data);
    };
    socket.onclose = ({ code, reason }) => {
      if (this.socket !== socket) return;
      this.clock.clear(this.pinger);
      if (this.status === "closed") return;
      if (FINAL_CODES.has(code)) this.finish(this.refused || reason);
      else this.retry();
    };
    socket.onerror = () => {};
    return this;
  }
  /** Mạng chập chờn thì đóng kết nối mà không báo; quá hạn trả lời là biết. */
  beat() {
    this.clock.clear(this.pinger);
    this.pinger = this.clock.set(() => {
      this.sendRaw("ping");
      this.pinger = this.clock.set(() => this.drop(), PING_MS / 2);
    }, PING_MS);
  }
  drop() {
    const { socket } = this;
    this.socket = null;
    socket?.close();
    if (this.status !== "closed") this.retry();
  }
  retry() {
    this.clock.clear(this.pinger);
    this.sent = 0;
    // Chưa vào được lần nào: thử vài lần rồi báo, để người dùng kiểm mã và mạng.
    if (!this.everOpen && this.tries >= 3) {
      this.finish("khong-noi-duoc");
      return;
    }
    const wait = RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)];
    this.tries++;
    this.setStatus(this.everOpen ? "retry" : "connecting");
    this.clock.clear(this.retrier);
    this.retrier = this.clock.set(() => this.connect(), wait);
  }
  /** Điện thoại vừa mở lại app: thử nối ngay, không đợi hết giờ chờ. */
  wake() {
    if (this.status === "retry") {
      this.clock.clear(this.retrier);
      this.connect();
    } else if (this.status === "open") {
      this.sendRaw("ping");
      this.clock.clear(this.pinger);
      this.pinger = this.clock.set(() => this.drop(), 4000);
    }
  }
  finish(reason) {
    this.clock.clear(this.pinger);
    this.clock.clear(this.retrier);
    const { socket } = this;
    this.socket = null;
    socket?.close();
    this.setStatus("closed", reason);
  }
  /** Rời hẳn: nhả chỗ ngồi để người khác vào được. */
  leave() {
    this.send({ type: "bye" });
    this.finish("roi-phong");
  }
  kick() {
    this.send({ type: "kick" });
  }

  sendRaw(text) {
    if (this.socket?.readyState !== 1) return false;
    this.socket.send(text);
    return true;
  }
  send(message) {
    return this.sendRaw(JSON.stringify(message));
  }
  read(data) {
    this.beat();
    if (data === "pong") return;
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    switch (message.type) {
      case "welcome":
        this.seat = message.seat;
        this.kind = message.kind;
        this.people = message.people;
        this.tries = 0;
        this.sent = 0;
        this.everOpen = true;
        // Lần nối lại sau này là vào lại phòng cũ, không mở phòng mới.
        this.create = false;
        this.accept(message);
        this.setStatus("open");
        this.emit("people", this.people);
        this.emit("doc", { by: null });
        this.flush();
        break;
      case "people":
        this.people = message.people;
        this.emit("people", this.people);
        break;
      case "doc":
        // Bản của chính mình đã được nhận thì các thay đổi trong đó xong việc.
        if (message.by === this.seat && this.sent) {
          this.queue.splice(0, this.sent);
          this.sent = 0;
        }
        this.accept(message);
        this.emit("doc", { by: message.by });
        this.flush();
        break;
      case "conflict":
        this.sent = 0;
        this.accept(message);
        this.emit("doc", { by: null });
        this.flush();
        break;
      case "relay":
        this.emit("relay", message.d);
        break;
      case "ice":
        for (const done of this.iceWaiters.splice(0)) done(message.servers);
        break;
      case "error":
        this.refused = message.reason;
        break;
    }
  }

  // ---- Tài liệu chung ----
  accept({ rev, doc }) {
    this.rev = rev;
    this.shared = doc;
    this.doc = this.replay();
  }
  /** Bản máy chủ cộng các thay đổi của mình chưa được nhận. */
  replay() {
    let doc = this.shared;
    for (const change of this.queue) doc = this.apply(change, doc) ?? doc;
    return doc;
  }
  /**
   * Chạy một thay đổi trên `doc`. Cùng một bản gốc thì dùng lại kết quả cũ, nên
   * bản gửi đi luôn đúng là bản đang hiện trên máy này.
   */
  apply(change, doc) {
    if (change.from !== doc) {
      change.next = change.run(doc);
      change.from = doc;
    }
    return change.next;
  }
  /**
   * Đổi tài liệu. `run(doc)` nhận bản mới nhất, trả bản sau khi đổi, hoặc null
   * khi không còn áp dụng được. Nó có thể chạy lại trên bản khác nếu máy kia vừa
   * ghi trước, nên phải tự kiểm điều kiện (đúng lượt, đúng số thứ tự).
   */
  update(run) {
    const change = { run, from: undefined, next: null };
    const next = this.apply(change, this.doc);
    if (next === null || next === undefined) return false;
    this.queue.push(change);
    this.doc = next;
    this.emit("doc", { by: this.seat, local: true });
    this.flush();
    return true;
  }
  flush() {
    if (this.status !== "open" || this.sent || !this.queue.length) return;
    let doc = this.shared;
    const live = [];
    for (const change of this.queue) {
      const next = this.apply(change, doc);
      if (next === null || next === undefined) continue;
      live.push(change);
      doc = next;
    }
    this.queue = live;
    if (!live.length) return;
    if (this.send({ type: "doc", rev: this.rev, doc })) this.sent = live.length;
  }
  /** Tin chớp nhoáng cho máy kia: tia ngắm, con trỏ. Mất thì thôi. */
  relay(d) {
    return this.send({ type: "relay", d });
  }
  /** Địa chỉ máy chủ trung gian để nối âm thanh. */
  ice() {
    return new Promise((resolve) => {
      if (!this.send({ type: "ice" })) {
        resolve([]);
        return;
      }
      this.iceWaiters.push(resolve);
      this.clock.set(() => resolve([]), 5000);
    });
  }
  /** Người ngồi chỗ kia, hoặc null khi chưa ai vào. */
  get peer() {
    return this.seat === null ? null : this.people[1 - this.seat];
  }
}

/** Gọi nhiều lần thì chỉ chạy mỗi `ms` một lần, lần cuối luôn được chạy. */
export function throttle(run, ms, clock = globalThis) {
  let timer = null,
    latest = null;
  const fire = () => {
    timer = null;
    if (!latest) return;
    const args = latest;
    latest = null;
    run(...args);
    timer = clock.setTimeout(fire, ms);
  };
  const call = (...args) => {
    latest = args;
    if (!timer) fire();
  };
  call.cancel = () => {
    clock.clearTimeout(timer);
    timer = null;
    latest = null;
  };
  return call;
}
