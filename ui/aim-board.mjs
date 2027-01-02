/**
 * Bảng ngắm tự do: hình phóng to chỗ chạm, chỗ chọc bi, lực. Thi đấu và phần bày
 * bi tự do của lớp học dùng chung. Hướng cơ còn chọn được ngay trên bàn: chạm lên
 * nỉ để ngắm tới đó, kéo bi mờ để dời điểm chạm.
 */
import {
  AIM_LIMITS,
  aimAtBall,
  angleTo,
  blockedByRail,
  firstContact,
  railAt,
  shotFromAim,
  tidyAim,
  tidyAngle,
} from "./aim-model.mjs";
import { ballControlSpin } from "./replay-model.mjs";

/** Tên ba bi dưới mắt người đánh; `swap` là người cầm bi vàng. */
export const ballNames = (swap) => ({
  cue: swap ? "vàng" : "trắng",
  one: swap ? "trắng" : "vàng",
  two: "đỏ",
});
/** Mô tả bàn cho `stage.mjs`. `steer`: máy này được đổi hướng ngắm. */
export function aimModel({
  balls,
  aim = null,
  swap = false,
  movable = [],
  steer = false,
}) {
  const model = {
    balls,
    swap,
    shot: null,
    labels: [],
    marks: [],
    ray: null,
    via: balls.cue,
    contact: null,
    target: null,
    movable,
    aimable: false,
    pointing: steer,
  };
  if (!aim) return model;
  const tidy = tidyAim(aim);
  model.shot = tidy;
  model.toward = shotFromAim(balls, tidy).aimPoint;
  const hit = firstContact(balls, tidy.angle);
  model.sight = {
    from: balls.cue,
    contact: hit.at,
    ball: hit.kind === "ball" ? balls[hit.id] : null,
    color: INK[lookOf(hit.id, swap)],
    grip: steer,
  };
  return model;
}
const INK = { yellow: 0xffd84a, white: 0xf4f1e6, red: 0xff6a5e };
const lookOf = (id, swap) =>
  id === "two" ? "red" : (id === "one") === swap ? "white" : "yellow";

// ---- Hình phóng to chỗ chạm, nhìn từ sau cơ ----
const VIEW = { width: 240, height: 104, middle: 120 };
/** Bán kính bi trên hình khi chạm bi; khi chạm băng thì hình rộng 0,9 m. */
const BIG = 33;
const PER_METRE = VIEW.width / 0.9;
/** Vạch độ dày dưới hình; vạch ¾ và ¼ quá sát nhau nên không ghi chữ. */
const MARKS = [
  [0, "đầy"],
  [0.25, ""],
  [0.5, "½"],
  [0.75, ""],
];
function ballCloseUp(hit, swap) {
  const { middle } = VIEW;
  const x = (middle + hit.offset * 2 * BIG).toFixed(1);
  const marks = MARKS.flatMap(([offset, name]) =>
    (offset ? [-offset, offset] : [0]).map((side) => {
      const at = middle + side * 2 * BIG;
      return `<path d="M${at} 80v6"/><text x="${at}" y="98">${name}</text>`;
    }),
  ).join("");
  return `<g class="nh-vach">${marks}</g><circle class="nh-bi is-${lookOf(hit.id, swap)}" cx="${middle}" cy="42" r="${BIG}"/><circle class="nh-chu is-${swap ? "yellow" : "white"}" cx="${x}" cy="42" r="${BIG}"/><path class="nh-tam" d="M${x} 4v76"/>`;
}
function railCloseUp(hit, angle, swap) {
  const { width, middle } = VIEW;
  const rail = railAt(hit.at, angle);
  const spots = rail.diamonds.map((d) => middle + rail.along(d) * PER_METRE);
  const from = Math.max(0, Math.min(...spots)),
    to = Math.min(width, Math.max(...spots));
  const wide = (to - from).toFixed(1);
  const dots = spots
    .filter((x) => x >= -4 && x <= width + 4)
    .map((x) => `<circle cx="${x.toFixed(1)}" cy="16" r="3.4"/>`)
    .join("");
  return `<rect class="nh-go" x="${from.toFixed(1)}" y="2" width="${wide}" height="28"/><rect class="nh-bang" x="${from.toFixed(1)}" y="30" width="${wide}" height="26"/><g class="nh-nut">${dots}</g><circle class="nh-chu is-${swap ? "yellow" : "white"}" cx="${middle}" cy="66" r="20"/><path class="nh-tam" d="M${middle} 4v96"/>`;
}
export function closeUp(balls, aim, swap) {
  const hit = firstContact(balls, aim.angle);
  return hit.kind === "ball"
    ? ballCloseUp(hit, swap)
    : railCloseUp(hit, aim.angle, swap);
}
/** Dời điểm chạm sang phải `units` đơn vị của hình phóng to. */
function slideContact(balls, aim, units) {
  const hit = firstContact(balls, aim.angle);
  return hit.kind === "ball"
    ? aimAtBall(balls, hit.id, hit.offset + units / (2 * BIG))
    : tidyAngle(
        angleTo(balls.cue, railAt(hit.at, aim.angle).slide(units / PER_METRE)),
      );
}
export function contactText(balls, aim, swap) {
  if (blockedByRail(balls.cue, aim.angle))
    return "Bi đang sát băng, không được đánh thẳng vào băng đó";
  const hit = firstContact(balls, aim.angle);
  if (hit.kind === "rail") return "Chạm băng trước";
  return `Chạm bi ${ballNames(swap)[hit.id]}, dày ${hit.full}%${hit.side === "chính diện" ? "" : ` ${hit.side}`}`;
}
export function spinText({ english, vertical }) {
  const parts = [
    english && `${english > 0 ? "phải" : "trái"} ${Math.abs(english)}`,
    vertical && `${vertical > 0 ? "đầu bi" : "đuôi bi"} ${Math.abs(vertical)}`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Giữa bi";
}
const spot = ({ english, vertical }) =>
  `left:${50 + english * 8}%;top:${50 - vertical * 8}%`;

export function aimBoardHtml({ balls, aim, swap = false, off = false }) {
  const disabled = off ? " disabled" : "";
  return `<div class="ngam" id="aimBoard">
<div class="ngam-huong"><button type="button" class="ban-step" data-turn="-1" aria-label="Xoay cơ sang trái"${disabled}>‹</button><svg class="ngam-hinh" id="aimZoom" viewBox="0 0 ${VIEW.width} ${VIEW.height}" tabindex="${off ? -1 : 0}" role="group" aria-disabled="${off}" aria-label="Điểm chạm phóng to, nhìn từ sau cơ. Kéo ngang hoặc dùng phím trái phải để dời.">${closeUp(balls, aim, swap)}</svg><button type="button" class="ban-step" data-turn="1" aria-label="Xoay cơ sang phải"${disabled}>›</button><output id="aimContact" aria-live="polite">${contactText(balls, aim, swap)}</output></div>
<div class="ngam-choc"><div class="ball-control${swap ? " target-control" : ""}" id="aimSpin" tabindex="${off ? -1 : 0}" role="group" aria-disabled="${off}" aria-label="Chỗ chọc bi chủ. Phím mũi tên để dời, Home về giữa."><i style="${spot(aim)}"></i></div><output id="aimSpinText">${spinText(aim)}</output></div>
<div class="ngam-luc"><label for="aimForce">Lực <output id="aimForceText" for="aimForce">${aim.force}</output></label><input id="aimForce" type="range" min="${AIM_LIMITS.force[0]}" max="${AIM_LIMITS.force[1]}" value="${aim.force}"${disabled}/></div>
</div>`;
}
/** Đổi số trên bảng mà không dựng lại, để tay đang kéo không bị nhả. */
export function showAim(panel, { balls, aim, swap = false }) {
  const find = (id) => panel.querySelector(`#${id}`);
  if (!find("aimBoard")) return;
  find("aimContact").textContent = contactText(balls, aim, swap);
  find("aimZoom").innerHTML = closeUp(balls, aim, swap);
  find("aimSpin").querySelector("i").style.cssText = spot(aim);
  find("aimSpinText").textContent = spinText(aim);
  find("aimForceText").textContent = aim.force;
  const slider = find("aimForce");
  if (Number(slider.value) !== aim.force) slider.value = String(aim.force);
}

/**
 * Gắn thao tác một lần cho cả khung; khung dựng lại bên trong vẫn chạy.
 * @param {HTMLElement} panel
 * @param {{get:()=>Object|null, set:(patch:Object)=>void, balls:()=>Object}} options
 *   `get` trả null khi không được ngắm
 * @returns {()=>void} hàm dọn
 */
export function bindAimBoard(panel, { get, set, balls }) {
  let timer = 0,
    // Đang kéo trên hình phóng to: bi đang nhắm và khoảng cách từ ngón tay tới
    // tâm bi chủ, hoặc chỗ ngón tay lần trước khi trượt dọc băng.
    held = null;
  const release = () => {
    clearTimeout(timer);
    timer = 0;
    held = null;
  };
  const turn = (side, step) => {
    const aim = get();
    if (!aim) return release();
    set({ angle: tidyAngle(aim.angle + side * step) });
    return undefined;
  };
  // Giữ nút thì xoay liên tục, càng lâu càng nhanh.
  panel.addEventListener("pointerdown", (event) => {
    const button = event.target.closest("[data-turn]");
    if (button && !button.disabled) {
      const side = Number(button.dataset.turn);
      let count = 0;
      const again = () => {
        turn(side, count < 8 ? 0.1 : count < 25 ? 0.3 : 1);
        timer = setTimeout(again, count++ ? 60 : 380);
      };
      release();
      again();
    }
    const zoom = event.target.closest("#aimZoom");
    if (zoom && get()) {
      event.preventDefault();
      zoom.setPointerCapture(event.pointerId);
      zoom.focus({ preventScroll: true });
      const x = unitsAt(zoom, event);
      const hit = firstContact(balls(), get().angle);
      if (hit.kind === "ball") {
        // Bấm ngoài bi chủ thì bi chủ nhảy tới đó, rồi kéo tiếp từ đấy.
        const away = x - VIEW.middle - hit.offset * 2 * BIG;
        held = { id: hit.id, away: Math.abs(away) > BIG ? 0 : away };
        follow(x);
      } else held = { x };
    }
    const pad = event.target.closest("#aimSpin");
    if (!pad || !get()) return;
    event.preventDefault();
    pad.setPointerCapture(event.pointerId);
    pad.focus({ preventScroll: true });
    choose(pad, event);
  });
  const choose = (pad, event) => {
    const box = pad.getBoundingClientRect();
    set(
      ballControlSpin(
        ((event.clientX - box.left) / box.width - 0.5) / 0.4,
        ((event.clientY - box.top) / box.height - 0.5) / 0.4,
      ),
    );
  };
  const follow = (x) => {
    const { id, away } = held;
    const offset = (x - away - VIEW.middle) / (2 * BIG);
    set({ angle: aimAtBall(balls(), id, offset) });
  };
  const unitsAt = (zoom, event) => {
    const box = zoom.getBoundingClientRect();
    return ((event.clientX - box.left) / box.width) * VIEW.width;
  };
  panel.addEventListener("pointermove", (event) => {
    const zoom = event.target.closest?.("#aimZoom");
    if (zoom?.hasPointerCapture(event.pointerId) && held && get()) {
      const x = unitsAt(zoom, event);
      if (held.id) follow(x);
      else {
        set({ angle: slideContact(balls(), get(), x - held.x) });
        held = { x };
      }
    }
    const pad = event.target.closest?.("#aimSpin");
    if (pad?.hasPointerCapture(event.pointerId) && get()) choose(pad, event);
  });
  for (const type of ["pointerup", "pointercancel"])
    addEventListener(type, release);
  panel.addEventListener("click", (event) => {
    // Bàn phím bấm nút thì không có pointerdown.
    const button = event.target.closest("[data-turn]");
    if (button && event.detail === 0) turn(Number(button.dataset.turn), 0.1);
  });
  panel.addEventListener("input", (event) => {
    if (event.target.id === "aimForce" && get())
      set({ force: Number(event.target.value) });
  });
  panel.addEventListener("keydown", (event) => {
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (side && event.target.closest?.("#aimZoom") && get()) {
      event.preventDefault();
      set({
        angle: slideContact(balls(), get(), side * (event.shiftKey ? 8 : 1)),
      });
      return;
    }
    const aim = event.target.closest?.("#aimSpin") && get();
    if (!aim) return;
    const move = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
      Home: [-aim.english, -aim.vertical],
    }[event.key];
    if (!move) return;
    event.preventDefault();
    const { english, vertical } = tidyAim({
      ...aim,
      english: aim.english + move[0],
      vertical: aim.vertical + move[1],
    });
    set({ english, vertical });
  });
  return () => {
    release();
    for (const type of ["pointerup", "pointercancel"])
      removeEventListener(type, release);
  };
}
