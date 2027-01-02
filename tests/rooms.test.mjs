import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { WebSocket } from "ws";
import {
  CODE_ALPHABET,
  LIMITS,
  Room,
  codeOfPath,
  isCode,
} from "../relay/room.mjs";
import { attachRooms } from "../rooms.mjs";
import { RoomClient, throttle } from "../ui/online/room-client.mjs";

const token = (name) => name.padEnd(20, "-");
/** Phòng giả lập trong bộ nhớ, đồng hồ chỉnh được. */
function lab() {
  let now = 1000;
  const links = new Set();
  const saved = [];
  const room = new Room(null, {
    now: () => now,
    sockets: () => links,
    save: (data) => saved.push(structuredClone(data)),
    ice: async () => [{ urls: ["stun:x"] }],
  });
  const plug = () => {
    const link = {
      seat: null,
      inbox: [],
      closed: null,
      send: (message) => link.inbox.push(structuredClone(message)),
      close: (code, reason) => {
        link.closed = { code, reason };
        room.leave(link);
        links.delete(link);
      },
      say: (message) => room.receive(link, JSON.stringify(message)),
      last: (type) => link.inbox.filter((m) => m.type === type).at(-1),
    };
    links.add(link);
    return link;
  };
  const enter = async (name, extra = {}) => {
    const link = plug();
    await link.say({ type: "hello", token: token(name), name, ...extra });
    return link;
  };
  return { room, plug, enter, saved, skip: (ms) => (now += ms), links };
}

test("mã phòng chỉ dùng chữ dễ đọc và lấy đúng từ đường dẫn", () => {
  for (const unclear of "ILO01") assert.ok(!CODE_ALPHABET.includes(unclear));
  assert.equal(new Set(CODE_ALPHABET).size, CODE_ALPHABET.length);
  assert.ok(isCode("AB2CD3"));
  for (const bad of ["ab2cd3", "AB2CD", "AB2CD34", "AB2CDO", "", null])
    assert.ok(!isCode(bad));
  assert.equal(codeOfPath("/room/AB2CD3"), "AB2CD3");
  for (const path of ["/room/", "/room/AB2CD3/x", "/AB2CD3", "/room/../AB2CD3"])
    assert.equal(codeOfPath(path), null);
});

test("người mở phòng ngồi chỗ 0, người vào sau chỗ 1, người thứ ba bị từ chối", async () => {
  const { enter } = lab();
  const host = await enter("thay", { create: true, kind: "lop" });
  assert.equal(host.last("welcome").seat, 0);
  const guest = await enter("tro");
  const welcome = guest.last("welcome");
  assert.equal(welcome.seat, 1);
  assert.equal(welcome.kind, "lop");
  assert.deepEqual(welcome.people, [
    { name: "thay", online: true },
    { name: "tro", online: true },
  ]);
  assert.deepEqual(host.last("people").people, welcome.people);
  // Mã thông hành của người này không được lộ sang người kia.
  assert.doesNotMatch(JSON.stringify(guest.inbox), /thay-----/);
  const third = await enter("khach");
  assert.equal(third.last("error").reason, "phong-day");
  assert.equal(third.closed.code, 4000);
});

test("vào phòng chưa mở, mở trùng mã hoặc sai kiểu phòng đều bị từ chối", async () => {
  const { enter, plug, room } = lab();
  assert.equal((await enter("a")).last("error").reason, "khong-co-phong");
  const odd = await enter("a", { create: true, kind: "cuop" });
  assert.equal(odd.last("error").reason, "khong-hop-le");
  assert.equal(room.data, null);
  await enter("a", { create: true, kind: "dau" });
  const other = await enter("b", { create: true, kind: "dau" });
  assert.equal(other.last("error").reason, "trung-ma");
  // Chưa xin vào mà gửi tin khác thì không có tác dụng gì.
  const silent = plug();
  await silent.say({ type: "doc", rev: 0, doc: { hack: true } });
  assert.equal(room.data.doc, null);
  const short = plug();
  await short.say({ type: "hello", token: "ngan" });
  assert.equal(short.last("error").reason, "khong-hop-le");
});

test("rớt mạng thì giữ chỗ, quay lại đúng chỗ cũ với bản mới nhất", async () => {
  const { enter, skip } = lab();
  const host = await enter("thay", { create: true, kind: "lop" });
  const guest = await enter("tro");
  guest.close(1006, "");
  assert.equal(host.last("people").people[1].online, false);
  await host.say({ type: "doc", rev: 0, doc: { n: 1 } });
  skip(LIMITS.hold / 2);
  const stranger = await enter("la");
  assert.equal(stranger.last("error").reason, "phong-day");
  const back = await enter("tro");
  assert.equal(back.last("welcome").seat, 1);
  assert.deepEqual(back.last("welcome").doc, { n: 1 });
  assert.equal(host.last("people").people[1].online, true);
  // Quá thời gian giữ chỗ thì người khác vào thay được.
  back.close(1006, "");
  skip(LIMITS.hold);
  assert.equal((await enter("la")).last("welcome").seat, 1);
});

test("mở lại từ tab khác thì tab cũ bị ngắt và không ghi được nữa", async () => {
  const { enter, room } = lab();
  const first = await enter("thay", { create: true, kind: "lop" });
  const second = await enter("thay");
  assert.equal(second.last("welcome").seat, 0);
  assert.equal(first.closed.reason, "mo-noi-khac");
  await first.say({ type: "doc", rev: 0, doc: "cu" });
  assert.equal(room.data.doc, null);
});

test("hai máy ghi cùng lúc: bản tới trước được nhận, máy kia nhận bản mới", async () => {
  const { enter, room } = lab();
  const a = await enter("a", { create: true, kind: "dau" });
  const b = await enter("b");
  await a.say({ type: "doc", rev: 0, doc: "A" });
  await b.say({ type: "doc", rev: 0, doc: "B" });
  assert.deepEqual(b.last("conflict"), { type: "conflict", rev: 1, doc: "A" });
  assert.deepEqual(a.last("doc"), { type: "doc", rev: 1, doc: "A", by: 0 });
  assert.equal(room.data.doc, "A");
  await b.say({ type: "relay", d: { goc: 3 } });
  assert.deepEqual(a.last("relay"), { type: "relay", by: 1, d: { goc: 3 } });
  assert.equal(b.last("relay"), undefined);
  await b.say({ type: "ice" });
  assert.deepEqual(b.last("ice").servers, [{ urls: ["stun:x"] }]);
});

test("chỉ chủ phòng mời ra được; rời hết thì xóa phòng", async () => {
  const { enter, room, saved } = lab();
  const host = await enter("a", { create: true, kind: "dau" });
  const guest = await enter("b");
  await guest.say({ type: "kick" });
  assert.equal(host.closed, null);
  await host.say({ type: "kick" });
  assert.deepEqual(guest.closed, { code: 4002, reason: "moi-ra" });
  assert.equal(host.last("people").people[1], null);
  await host.say({ type: "bye" });
  assert.equal(room.data, null);
  assert.equal(saved.at(-1), null);
});

test("tin quá dài, quá dày hoặc hỏng không làm sập phòng", async () => {
  const { enter, room, skip } = lab();
  const a = await enter("a", { create: true, kind: "dau" });
  await room.receive(a, "{hỏng");
  await room.receive(a, "null");
  assert.equal(a.closed, null);
  const big = await enter("b");
  await room.receive(big, `"${"x".repeat(LIMITS.size)}"`);
  assert.equal(big.last("error").reason, "qua-lon");
  // Gửi đều trong giới hạn thì không bị ngắt.
  for (let i = 0; i < 400; i++) {
    skip(1000 / LIMITS.perSecond);
    await a.say({ type: "relay", d: i });
  }
  assert.equal(a.closed, null);
  for (let i = 0; i < LIMITS.burst + 2 && !a.closed; i++)
    await a.say({ type: "relay", d: i });
  assert.equal(a.last("error").reason, "qua-nhanh");
});

// ---- Chạy thật qua WebSocket ----
async function online(t) {
  const server = createServer((_, res) => res.end("ok"));
  const hub = attachRooms(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.finish("xong");
    hub.close();
    await new Promise((resolve) => server.close(resolve));
  });
  const Socket = class extends WebSocket {
    constructor(url) {
      super(url, { origin: `http://127.0.0.1:${port}` });
    }
  };
  const join = (name, extra = {}) => {
    const client = new RoomClient({
      server: `ws://127.0.0.1:${port}`,
      code: "AB2CD3",
      token: token(name),
      name,
      Socket,
      ...extra,
    });
    clients.push(client);
    return client.connect();
  };
  return { join, hub, port };
}
const until = async (check, what) => {
  const end = Date.now() + 4000;
  while (!check()) {
    assert.ok(Date.now() < end, `Đợi quá lâu: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

test("hai máy cùng ghi liên tục vẫn ra một kết quả, không mất thay đổi nào", async (t) => {
  const { join } = await online(t);
  const a = join("a", { create: true, kind: "dau" });
  await until(() => a.status === "open", "a vào phòng");
  const b = join("b");
  await until(() => b.status === "open" && a.peer, "b vào phòng");
  a.update(() => ({ a: 0, b: 0 }));
  await until(() => b.doc, "b thấy tài liệu");
  for (let i = 0; i < 25; i++) {
    a.update((doc) => ({ ...doc, a: doc.a + 1 }));
    b.update((doc) => ({ ...doc, b: doc.b + 1 }));
    if (i % 5 === 0) await new Promise((resolve) => setTimeout(resolve, 2));
  }
  const done = (c) => !c.queue.length && c.doc.a === 25 && c.doc.b === 25;
  await until(() => done(a) && done(b), "hai bên khớp nhau");
  assert.deepEqual(a.shared, b.shared);
  // Thay đổi không còn hợp lệ trên bản mới thì tự bỏ, không ghi đè.
  const guard = (name) => (doc) => (doc.first ? null : { ...doc, first: name });
  a.update(guard("a"));
  b.update(guard("b"));
  await until(() => !a.queue.length && !b.queue.length, "xong");
  await until(() => a.doc.first === b.doc.first, "cùng một người");
});

test("thay đổi có may rủi: bản gửi đi đúng là bản đang hiện trên máy mình", async (t) => {
  const { join } = await online(t);
  const a = join("a", { create: true, kind: "dau" });
  await until(() => a.status === "open", "a vào phòng");
  const b = join("b");
  await until(() => b.status === "open" && a.peer, "b vào phòng");
  for (let round = 1; round <= 12; round++) {
    let tosses = 0;
    a.update(() => ({ round, toss: ++tosses }));
    const shown = a.doc;
    await until(() => b.doc?.round === round && !a.queue.length, "đã nhận");
    assert.equal(tosses, 1);
    assert.deepEqual(b.doc, shown);
    assert.deepEqual(a.doc, shown);
  }
});

test("đứt kết nối giữa chừng: tự nối lại và gửi nốt phần chưa gửi", async (t) => {
  const { join, hub } = await online(t);
  const a = join("a", { create: true, kind: "lop" });
  await until(() => a.status === "open", "a vào phòng");
  const b = join("b");
  await until(() => a.peer?.online, "b vào phòng");
  const seen = [];
  a.on("people", (people) => seen.push(people[1]?.online));
  b.socket.terminate();
  b.update(() => ({ luc: "mat-mang" }));
  await until(() => b.status === "retry", "b biết đã mất mạng");
  await until(() => a.doc?.luc === "mat-mang", "phần gửi nốt tới nơi");
  assert.equal(b.status, "open");
  assert.equal(b.seat, 1);
  assert.ok(seen.includes(false) && seen.at(-1) === true);
  const ice = await b.ice();
  assert.match(ice[0].urls[0], /^stun:/);
  a.leave();
  assert.equal(a.reason, "roi-phong");
  await until(() => b.people[0] === null, "b thấy a đã rời");
  b.leave();
  await until(() => !hub.rooms.size, "phòng được dọn");
});

test("vào phòng không có thì báo lý do và không thử lại mãi", async (t) => {
  const { join, port } = await online(t);
  const lost = join("x");
  await until(() => lost.status === "closed", "bị từ chối");
  assert.equal(lost.reason, "khong-co-phong");
  // Trang lạ không mở được phòng trên server này.
  const status = await new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/room/AB2CD3`, {
      origin: "https://trang-la.example",
    });
    ws.on("unexpected-response", (_, response) => resolve(response.statusCode));
    ws.on("error", () => {});
  });
  assert.equal(status, 403);
});

test("không tới được máy chủ thì dừng sau vài lần thử", () => {
  const jobs = [];
  const clock = {
    setTimeout: (run) => jobs.push(run),
    clearTimeout: () => {},
  };
  class Dead {
    readyState = 3;
    constructor() {
      Dead.count = (Dead.count || 0) + 1;
      queueMicrotask(() => {});
      this.close = () => {};
    }
  }
  const client = new RoomClient({
    server: "ws://khong-co",
    code: "AB2CD3",
    token: token("a"),
    name: "a",
    Socket: Dead,
    clock,
  });
  client.connect();
  for (let i = 0; i < 10 && client.status !== "closed"; i++) {
    client.socket.onclose({ code: 1006, reason: "" });
    jobs.pop()?.();
  }
  assert.equal(client.status, "closed");
  assert.equal(client.reason, "khong-noi-duoc");
  assert.equal(Dead.count, 4);
});

test("gửi dồn dập thì gộp lại nhưng luôn gửi lần cuối", () => {
  let job = null;
  const clock = {
    setTimeout: (run) => (job = run),
    clearTimeout: () => (job = null),
  };
  const sent = [];
  const send = throttle((value) => sent.push(value), 80, clock);
  send(1);
  send(2);
  send(3);
  assert.deepEqual(sent, [1]);
  job();
  assert.deepEqual(sent, [1, 3]);
  job();
  send(4);
  assert.deepEqual(sent, [1, 3, 4]);
});
