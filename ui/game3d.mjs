import { mountCoachPanel } from "./coach-panel.mjs";
import { simulatePhysicsShot } from "../physics/engine.mjs";
import { ballSurfacePixels } from "./ball-surface.mjs";
import { DIAMOND_INSET } from "./boso-solver.mjs";

import {
  TABLE_WORLD,
  WORLD_PHYSICS,
  spinFromContact,
  toWorld,
  framePositions,
  interpolateShot,
  aimGeometry,
  caromResult,
  impactBallIndex,
  CURRENT_SHOT,
  contactDescription,
  horizontalAimAngle,
  surfaceContactAngle,
  ballControlSpin,
  ballControlCut,
  cameraDamping,
  cameraPitch,
  MAX_CUT_ANGLE,
  cushionAimPoint,
  nextShotBalls,
} from "./replay-model.mjs";
export {
  TABLE_WORLD,
  WORLD_PHYSICS,
  spinFromContact,
  toWorld,
  framePositions,
  interpolateShot,
};
export const SCENE_PRESETS = {
  tournament: { background: 0x101820, cloth: 0x1952ba, light: 3 },
  club: { background: 0x211b16, cloth: 0x126348, light: 2.5 },
  training: { background: 0x111c25, cloth: 0x28586b, light: 2 },
};
const GUIDE_COLORS = { start: "#8fdc9c", aim: "#f2c462", arrival: "#ff9d93" };
export function restoreSavedReplay(config) {
  if (!config?.balls?.cue || !config?.balls?.one)
    throw new TypeError("Replay thiếu vị trí bi");
  return simulatePhysicsShot(structuredClone(config));
}
export function replayEvents(shot) {
  const names = ["Bi chủ", "Bi vàng", "Bi đỏ"];
  return (shot?.events || []).map((event) => ({
    time: event.time,
    label:
      event.type === "collision"
        ? (event.balls || []).map((index) => names[index]).join(" → ")
        : `Chạm băng ${event.axis === "x" ? "ngắn" : "dài"}`,
  }));
}

export async function mountGame3D(
  host,
  {
    balls,
    onContact = () => {},
    getBalls = () => balls,
    getConfig = () => null,
    getDraft = () => ({}),
    getHUD = () => ({
      turn: 1,
      score: 0,
      target: "Luyện tập 3C",
      seconds: null,
    }),
    onStart = () => {},
    onResult = () => {},
    onInvalidate = () => {},
    onTarget = () => {},
    onRecommendation = () => {},
    onNext = () => {},
    onRepeat = () => {},
    onResetOrigin = () => {},
    onReplay = () => false,
    getPrevious = () => null,
    getGuide = () => null,
  },
) {
  const THREE = await import("../node_modules/three/build/three.module.js");
  host.innerHTML =
    '<div class="game-hud"><strong>3C · Bàn luyện tập</strong><span role="status" aria-live="polite" data-status>Chọn điểm chạm rồi thực hiện cú đánh</span></div><canvas aria-label="Bàn carom 3D tương tác"></canvas><div class="game-toolbar"><label>Camera<select data-camera><option value="player">Người chơi</option><option value="top">Trên cao</option><option value="orbit">Toàn bàn</option><option value="follow">Theo bi</option></select></label><button data-shoot>Đánh thử</button><button data-pause disabled>Tạm dừng</button><button data-reset>Đặt lại</button><label>Tốc độ<select data-speed><option>1</option><option>0.5</option><option>0.25</option><option>0.1</option></select></label><label class="game-seek">Replay<input data-seek type="range" min="0" max="1000" value="0" disabled></label></div><p class="hint">Kéo trên bàn để chỉnh điểm ngắm; chạm trực tiếp bi hoặc băng để chọn điểm tiếp xúc. Bật “Xoay góc nhìn” ngoài bàn khi muốn xoay camera; giữ hai ngón để phóng to.</p>';
  const canvas = host.querySelector("canvas");
  const stage = document.createElement("div");
  stage.className = "game-stage";
  canvas.replaceWith(stage);
  stage.append(canvas);
  canvas.style.cursor = "crosshair";
  const primaryActions = document.createElement("div");
  primaryActions.className = "game-primary-actions";
  primaryActions.setAttribute("role", "group");
  primaryActions.setAttribute("aria-label", "Thực hiện cú đánh");
  stage.after(primaryActions);
  const stageControls = document.createElement("div");
  stageControls.className = "game-stage-controls";
  stage.append(stageControls);
  const rotateButton = document.createElement("button");
  rotateButton.type = "button";
  rotateButton.className = "game-rotate-button";
  rotateButton.textContent = "Xoay góc nhìn: Tắt";
  rotateButton.setAttribute("aria-pressed", "false");
  host.querySelector(".game-toolbar").prepend(rotateButton);
  const stats = document.createElement("div");
  stats.className = "game-stats";
  host.querySelector(".game-hud").append(stats);
  const power = document.createElement("label");
  power.className = "game-power";
  power.textContent = "Lực ";
  const meter = document.createElement("input");
  meter.type = "range";
  meter.min = 1;
  meter.max = 100;
  meter.step = 1;
  meter.setAttribute("aria-label", "Lực đánh trên bàn 3D");
  meter.oninput = () => {
    if (getConfig()) return;
    const input = host
      .closest(".shot-layout")
      ?.querySelector('[data-shot="force"]');
    if (input) {
      input.value = meter.value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
  power.append(meter);
  const powerValue = document.createElement("output");
  power.append(powerValue);
  host.append(power);
  let hudTime = -1;
  const expand = document.createElement("button");
  expand.type = "button";
  expand.textContent = "Mở rộng bàn";
  expand.setAttribute("aria-expanded", "false");
  host.querySelector(".game-toolbar").append(expand);
  expand.onclick = () => {
    const expanded = host.classList.toggle("expanded");
    expand.textContent = expanded ? "Thu gọn bàn" : "Mở rộng bàn";
    expand.setAttribute("aria-expanded", String(expanded));
  };
  host
    .querySelector(".game-toolbar")
    .insertAdjacentHTML(
      "beforeend",
      '<label>Chạm bi<select data-contact-preset><option value="0">Chính diện</option><option value="-15">Dày trái</option><option value="15">Dày phải</option><option value="-50">Mỏng trái</option><option value="50">Mỏng phải</option></select></label>',
    );
  host
    .querySelector(".game-toolbar")
    .insertAdjacentHTML(
      "afterbegin",
      '<label>Bi ca-de<select data-target><option value="one">Bi vàng</option><option value="two">Bi đỏ</option></select></label><button data-aim aria-pressed="false">Canh dày/mỏng</button><output data-thickness></output>',
    );
  const ballControls = document.createElement("div");
  ballControls.className = "game-ball-controls";
  ballControls.innerHTML =
    '<div><strong>Bi chủ · Ép phê / Retro</strong><div class="ball-control cue-control" data-spin-ball tabindex="0" role="group" aria-label="Chọn ép phê và retro trên bi chủ"><i></i></div><output data-spin-label>Ép phê 0 · Retro 0</output><small>Chạm/kéo trên bi · phím mũi tên · Home về giữa</small></div><div><strong>Bi ca-de · Dày / mỏng</strong><div class="ball-control target-control" data-cut-ball tabindex="0" role="slider" aria-label="Điểm chạm bi ca-de" aria-valuemin="-60" aria-valuemax="60" aria-valuenow="0"><i></i></div><output data-cut-label>Chính diện</output><small>Chạm trái/phải · ← → · Home về giữa</small></div>';
  host.querySelector(".game-toolbar").after(ballControls);
  ballControls
    .querySelector("[data-cut-ball]")
    .setAttribute("aria-valuemin", String(-MAX_CUT_ANGLE));
  ballControls
    .querySelector("[data-cut-ball]")
    .setAttribute("aria-valuemax", String(MAX_CUT_ANGLE));
  const shotActions = document.createElement("div");
  shotActions.className = "game-shot-actions";
  shotActions.innerHTML =
    "<button data-next disabled>Đánh tiếp từ thế cuối</button><button data-repeat>Đánh lại cú trước</button><button data-origin>Đặt lại thế ban đầu</button>";
  host.append(shotActions);
  const nextButton = shotActions.querySelector("[data-next]");
  primaryActions.append(host.querySelector("[data-shoot]"), nextButton);
  const repeatButton = shotActions.querySelector("[data-repeat]");
  repeatButton.disabled = !getPrevious();
  const targetSelect = host.querySelector("[data-target]");
  const aimButton = host.querySelector("[data-aim]");
  targetSelect.closest("label").hidden = true;
  aimButton.hidden = true;
  host.querySelector("[data-thickness]").hidden = true;
  const delivery = document.createElement("div");
  delivery.className = "game-delivery";
  delivery.setAttribute("role", "group");
  delivery.setAttribute("aria-label", "Hệ số lực");
  delivery.innerHTML =
    '<strong>Hệ số lực</strong><button type="button" data-delivery="Mềm">×0,78</button><button type="button" data-delivery="Vừa">×1</button><button type="button" data-delivery="Xuyên cơ">×1,12</button>';
  host.querySelector(".game-toolbar").after(delivery);
  delivery.onclick = (event) => {
    const choice = event.target.closest("[data-delivery]");
    if (!choice || getConfig() || inFlight || archived) return;
    const input = host
      .closest(".shot-layout")
      ?.querySelector('[data-shot="delivery"]');
    if (!input) return;
    input.value = choice.dataset.delivery;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  stageControls.append(ballControls, delivery);
  const lockControl = document.createElement("button");
  lockControl.type = "button";
  lockControl.className = "button";
  lockControl.textContent = "Khóa thông số cú đánh";
  lockControl.onclick = () => document.querySelector("#lockShot")?.click();
  primaryActions.append(lockControl);
  const unlockControl = document.createElement("button");
  unlockControl.type = "button";
  unlockControl.className = "button ghost";
  unlockControl.textContent = "Chỉnh lại cú đánh";
  unlockControl.onclick = () =>
    document.querySelector(".shot-controls #lockShot + button")?.click();
  primaryActions.append(unlockControl);
  host.querySelector(".hint").textContent =
    "Kéo trên bàn để chỉnh điểm ngắm của bi mục tiêu. Chạm trực tiếp bi hoặc băng để chọn điểm tiếp xúc; bật Xoay góc nhìn khi cần đổi camera.";
  host
    .querySelector(".game-toolbar")
    .insertAdjacentHTML(
      "beforeend",
      '<label>Không gian<select data-environment><option value="tournament">Tournament</option><option value="club">Club</option><option value="training">Training</option></select></label><label>Đồ họa<select data-quality><option value="high">Chi tiết</option><option value="low">Tiết kiệm</option></select></label>',
    );
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    host.innerHTML =
      '<p role="status">Thiết bị chưa bật được 3D. Bạn vẫn có thể luyện trên bàn 2D phía trên.</p>';
    return { dispose() {} };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#101820");
  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 30);
  const ambient = new THREE.HemisphereLight(0xd9efff, 0x34200f, 2);
  scene.add(ambient);
  const light = new THREE.DirectionalLight(0xffffff, 3);
  light.position.set(0, 4, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  scene.add(light);
  const mesh = (geometry, color, x, y, z) => {
    const result = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0 }),
    );
    result.position.set(x, y, z);
    result.castShadow = true;
    result.receiveShadow = true;
    scene.add(result);
    return result;
  };
  const frame = (
    outerWidth,
    outerLength,
    innerWidth,
    innerLength,
    depth,
    color,
    bottom,
  ) => {
    const shape = new THREE.Shape();
    shape.moveTo(-outerWidth / 2, -outerLength / 2);
    shape.lineTo(outerWidth / 2, -outerLength / 2);
    shape.lineTo(outerWidth / 2, outerLength / 2);
    shape.lineTo(-outerWidth / 2, outerLength / 2);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-innerWidth / 2, -innerLength / 2);
    hole.lineTo(-innerWidth / 2, innerLength / 2);
    hole.lineTo(innerWidth / 2, innerLength / 2);
    hole.lineTo(innerWidth / 2, -innerLength / 2);
    hole.closePath();
    shape.holes.push(hole);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
      steps: 1,
    });
    geometry.rotateX(-Math.PI / 2);
    return mesh(geometry, color, 0, bottom, 0);
  };
  mesh(new THREE.BoxGeometry(3.32, 0.19, 1.9), 0x3c241b, 0, -0.12, 0);
  frame(3.32, 1.9, 2.95, 1.53, 0.12, 0x754a30, -0.065);
  const cloth = mesh(
    new THREE.BoxGeometry(2.84, 0.03, 1.42),
    0x1952ba,
    0,
    -0.015,
    0,
  );
  cloth.material.roughness = 0.95;
  frame(2.95, 1.53, 2.84, 1.42, 0.09, 0x1643a0, -0.03);
  mesh(new THREE.BoxGeometry(8, 0.05, 8), 0x22201d, 0, -0.8, 0);
  for (let i = 0; i < 20; i++)
    mesh(
      new THREE.BoxGeometry(0.39, 0.015, 8),
      i % 2 ? 0x49372a : 0x403025,
      (i - 9.5) * 0.4,
      -0.765,
      0,
    );
  for (const x of [-1.2, 1.2])
    for (const z of [-0.55, 0.55])
      mesh(new THREE.BoxGeometry(0.15, 0.65, 0.15), 0x30231c, x, -0.45, z);
  for (let i = 1; i < 8; i++)
    for (const z of [-0.71 - DIAMOND_INSET, 0.71 + DIAMOND_INSET])
      mesh(
        new THREE.SphereGeometry(0.012, 8, 6),
        0xf4e9c8,
        (i / 8 - 0.5) * 2.84,
        0.06,
        z,
      );
  for (let i = 1; i < 4; i++)
    for (const x of [-1.42 - DIAMOND_INSET, 1.42 + DIAMOND_INSET])
      mesh(
        new THREE.SphereGeometry(0.012, 8, 6),
        0xf4e9c8,
        x,
        0.06,
        (i / 4 - 0.5) * 1.42,
      );
  const ballMeshes = {};
  for (const [id, color] of Object.entries({
    cue: 0xfff8e7,
    one: 0xffcd25,
    two: 0xcf2434,
  })) {
    const ball = mesh(
      new THREE.SphereGeometry(TABLE_WORLD.radius, 32, 20),
      color,
      0,
      0,
      0,
    );
    ball.material.roughness = 0.8;
    const surface = new THREE.DataTexture(
      ballSurfacePixels(color),
      512,
      256,
      THREE.RGBAFormat,
    );
    surface.colorSpace = THREE.SRGBColorSpace;
    surface.magFilter = THREE.LinearFilter;
    surface.minFilter = THREE.LinearMipmapLinearFilter;
    surface.generateMipmaps = true;
    surface.needsUpdate = true;
    ball.material.color.setHex(0xffffff);
    ball.material.map = surface;
    ballMeshes[id] = ball;
  }
  const cue = mesh(
    new THREE.CylinderGeometry(0.003, 0.009, 1.1, 12),
    0xc99c58,
    0,
    0,
    0,
  );
  const ghost = mesh(
    new THREE.SphereGeometry(TABLE_WORLD.radius, 24, 16),
    0xffffff,
    0,
    0,
    0,
  );
  const railMarker = mesh(
    new THREE.TorusGeometry(0.045, 0.004, 8, 32),
    0x80ffb5,
    0,
    0.09,
    0,
  );
  railMarker.rotation.x = Math.PI / 2;
  railMarker.castShadow = false;
  const targetRing = mesh(
    new THREE.TorusGeometry(TABLE_WORLD.radius * 1.45, 0.002, 8, 40),
    0xffd67a,
    0,
    0.003,
    0,
  );
  targetRing.rotation.x = Math.PI / 2;
  targetRing.castShadow = false;
  ghost.material.transparent = true;
  ghost.material.opacity = 0.24;
  ghost.castShadow = false;
  const marker = mesh(
    new THREE.SphereGeometry(
      TABLE_WORLD.radius * 1.001,
      24,
      8,
      0,
      Math.PI * 2,
      0,
      0.14,
    ),
    0x80ffb5,
    0,
    0,
    0,
  );
  const flash = mesh(
    new THREE.SphereGeometry(0.045, 16, 10),
    0xffdc84,
    0,
    0,
    0,
  );
  const spinMarker = mesh(
    new THREE.SphereGeometry(
      TABLE_WORLD.radius * 1.001,
      24,
      8,
      0,
      Math.PI * 2,
      0,
      0.12,
    ),
    0x142d8a,
    0,
    0,
    0,
  );
  spinMarker.castShadow = false;
  flash.material.transparent = true;
  flash.material.opacity = 0;
  flash.castShadow = false;
  const soundButton = document.createElement("button");
  soundButton.type = "button";
  soundButton.textContent = "Âm thanh: Tắt";
  soundButton.setAttribute("aria-pressed", "false");
  host.querySelector(".game-toolbar").append(soundButton);
  let audio = null,
    soundEnabled = false,
    flashTime = 0,
    impactPinned = false;
  soundButton.onclick = () => {
    soundEnabled = !soundEnabled;
    soundButton.textContent = `Âm thanh: ${soundEnabled ? "Bật" : "Tắt"}`;
    soundButton.setAttribute("aria-pressed", String(soundEnabled));
    if (soundEnabled) {
      const Audio = globalThis.AudioContext;
      if (Audio) {
        audio ??= new Audio();
        audio.resume().catch(() => {});
      }
    }
  };
  const collisionSound = (event) => {
    if (!soundEnabled || !audio) return;
    const oscillator = audio.createOscillator(),
      gain = audio.createGain();
    oscillator.frequency.value = event.type === "collision" ? 650 : 220;
    gain.gain.setValueAtTime(0.06, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.07);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    if (new URLSearchParams(location.search).get("diagnostics") === "1")
      host.dataset.soundEvents = String(
        Number(host.dataset.soundEvents || 0) + 1,
      );
    oscillator.stop(audio.currentTime + 0.08);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  };
  const paths = [];
  const routeLabel = document.createElement("label");
  routeLabel.className = "game-route-toggle";
  routeLabel.innerHTML = '<input type="checkbox" data-routes> Đường dự đoán';
  host.querySelector(".game-toolbar").append(routeLabel);
  const routesToggle = routeLabel.querySelector("input");
  routesToggle.checked = true;
  const diamondGuide = document.createElement("output");
  diamondGuide.className = "diamond-guide";
  diamondGuide.setAttribute("aria-live", "polite");
  diamondGuide.textContent =
    "Bộ số trên bàn: băng dài 0–8 diamond · băng ngắn 0–4 diamond";
  routeLabel.append(diamondGuide);
  routesToggle.onchange = () => {
    for (const path of paths) path.visible = routesToggle.checked;
    diamondGuide.hidden = !routesToggle.checked;
  };
  const options = document.createElement("details");
  options.className = "game-options";
  options.innerHTML =
    '<summary>Cài đặt bàn & hỗ trợ ngắm</summary><div class="game-options-body"></div>';
  host.append(options);
  const optionsBody = options.querySelector("div");
  for (const selector of [
    "[data-environment]",
    "[data-quality]",
    "[data-contact-preset]",
  ])
    optionsBody.append(host.querySelector(selector).closest("label"));
  optionsBody.append(routeLabel, soundButton);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let positions = structuredClone(balls),
    shot = null,
    archived = null,
    reviewing = false,
    inFlight = false,
    aimMode = false,
    rotateEnabled = false,
    completedShot = null,
    time = 0,
    running = false,
    previous = 0,
    raf,
    disposed = false,
    yaw = 0.5,
    zoom = 1,
    drag = null,
    view = "player",
    strikeTime = 0;
  const contacts = new Map();
  let pinchDistance = 0;

  const config = () => {
    if (archived) return archived;
    const locked = getConfig();
    if (locked) return locked;
    const value = (key) =>
      host.closest(".shot-layout")?.querySelector(`[data-shot="${key}"]`)
        ?.value;
    return {
      force: Number(value("force") || 5),
      ...CURRENT_SHOT,
      targetBall: getDraft().targetBall || "one",
      aimPoint: getDraft().aimPoint || null,
      english: Number(value("english") || 0),
      vertical: Number(value("vertical") || 0),
      delivery: value("delivery") || "Vừa",
      tableProfile: getDraft().tableProfile || "tournament",
      cutAngle: Number(host.dataset.cutAngle ?? getDraft().cutAngle ?? 0),
    };
  };
  const setPositions = (next) => {
    positions = next;
    for (const [id, point] of Object.entries(next)) {
      if (!point || !Number.isFinite(point.x)) continue;
      const world = toWorld(point);
      const ball = ballMeshes[id];
      const dx = world.x - ball.position.x,
        dz = world.z - ball.position.z;
      ball.rotateZ(-dx / TABLE_WORLD.radius);
      ball.rotateX(dz / TABLE_WORLD.radius);
      ball.position.set(world.x, world.y, world.z);
    }
  };
  const clearPaths = () => {
    for (const path of paths) {
      scene.remove(path);
      path.geometry.dispose();
      path.material.map?.dispose();
      path.material.dispose();
    }
    paths.length = 0;
  };
  /** Tia và ba số của bộ số đang luyện, vẽ ngang tầm nút trên thành bàn. */
  const drawGuide = () => {
    const guide = getGuide();
    if (!guide) return;
    const height = 0.075;
    const at = (p) => {
      const world = toWorld(p);
      return new THREE.Vector3(world.x, height, world.z);
    };
    const ray = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        at(guide.ray.from),
        at(guide.ray.to),
      ]),
      new THREE.LineBasicMaterial({ color: 0xffd67a }),
    );
    const labels = guide.marks.map((mark) => {
      const board = document.createElement("canvas");
      board.width = board.height = 128;
      const pen = board.getContext("2d");
      pen.fillStyle = GUIDE_COLORS[mark.role];
      pen.beginPath();
      pen.arc(64, 64, 60, 0, Math.PI * 2);
      pen.fill();
      pen.fillStyle = "#10201a";
      pen.font = `700 ${String(mark.text).length > 2 ? 48 : 68}px system-ui, sans-serif`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(mark.text, 64, 70);
      const map = new THREE.CanvasTexture(board);
      map.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, depthTest: false }),
      );
      label.scale.set(0.15, 0.15, 1);
      label.position.copy(at(mark.point)).setY(0.16);
      return label;
    });
    for (const object of [ray, ...labels]) {
      object.visible = routesToggle.checked;
      scene.add(object);
      paths.push(object);
    }
  };
  const preview = () => {
    if (inFlight) return;
    completedShot = null;
    nextButton.disabled = true;
    impactPinned = false;
    flashTime = 0;
    reviewing = false;
    onInvalidate();
    cue.visible = true;
    const angle = String(config().cutAngle || 0);
    targetSelect.value = config().targetBall || "one";
    for (const choice of delivery.querySelectorAll("[data-delivery]")) {
      const selected = choice.dataset.delivery === config().delivery;
      choice.setAttribute("aria-pressed", String(selected));
      choice.classList.toggle("active", selected);
    }
    host.querySelector("[data-thickness]").textContent = config().aimPoint
      ? "Băng trước"
      : contactDescription(Number(angle));
    for (const id of ["one", "two"]) {
      ballMeshes[id].material.emissive.setHex(
        id === targetSelect.value ? 0x51451b : 0,
      );
      ballMeshes[id].material.emissiveIntensity = 0.35;
    }
    const preset = host.querySelector("[data-contact-preset]");
    if (![...preset.options].some((option) => option.value === angle)) {
      const option = document.createElement("option");
      option.value = angle;
      option.textContent = `Tùy chỉnh ${angle}°`;
      preset.append(option);
    }
    preset.value = angle;
    clearPaths();
    shot = simulatePhysicsShot({ balls, ...config(), ...WORLD_PHYSICS });
    for (const [id, color] of Object.entries({
      cue: 0xffffff,
      one: 0xffd33a,
      two: 0xff605c,
    })) {
      const points = shot.frames
        .map((frame) => toWorld(framePositions(frame)[id]))
        .map((point) => new THREE.Vector3(point.x, 0.006, point.z));
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.45,
        }),
      );
      scene.add(line);
      line.visible = routesToggle.checked;
      paths.push(line);
    }
    const first = shot.events[0];
    const firstCushion = shot.events.find(
      (event) => event.type === "cushion" && event.ball === 0,
    );
    if (firstCushion) {
      const frame =
        shot.frames.find((item) => item.time >= firstCushion.time) ||
        shot.frames.at(-1);
      const point = framePositions(frame).cue;
      const longRail = firstCushion.axis === "y";
      const number = point[longRail ? "x" : "y"] / (longRail ? 12.5 : 25);
      diamondGuide.textContent = `Mốc băng đầu: ${longRail ? "băng dài" : "băng ngắn"} · diamond ${number.toFixed(1)}/${longRail ? "8" : "4"} · tính từ góc chuẩn`;
    } else {
      diamondGuide.textContent =
        "Chưa có lần chạm băng · dùng thang băng dài 0–8 / băng ngắn 0–4 diamond";
    }
    if (first) {
      const end = toWorld(
          framePositions(interpolateShot(shot.frames, first.time)).cue,
        ),
        start = toWorld(balls.cue);
      const guide = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(start.x, 0.034, start.z),
          new THREE.Vector3(end.x, 0.034, end.z),
        ]),
        new THREE.LineDashedMaterial({
          color: 0xaee7ff,
          dashSize: 0.035,
          gapSize: 0.025,
          transparent: true,
          opacity: 0.65,
        }),
      );
      guide.computeLineDistances();
      scene.add(guide);
      paths.push(guide);
      guide.userData.firstContact = true;
    }
    drawGuide();
    setPositions(balls);
    if (new URLSearchParams(location.search).get("diagnostics") === "1")
      host.dataset.arrangement = JSON.stringify(balls);
    time = 0;
    host.querySelector("[data-seek]").value = "0";
    host.querySelector("[data-seek]").disabled = false;
    pause.disabled = true;
    updateEvents();
  };
  const cameraFocus = new THREE.Vector3();
  const orbitFocus = new THREE.Vector3();
  const previousCameraPosition = new THREE.Vector3();
  const previousCameraRotation = new THREE.Quaternion();
  const reducedCameraMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let cameraReady = false,
    orbitRadius = 3.16,
    pitch = 0.6;
  const enterOrbit = () => {
    orbitFocus.copy(cameraFocus);
    const offset = camera.position.clone().sub(orbitFocus);
    orbitRadius = Math.max(0.7, offset.length());
    yaw = Math.atan2(offset.x, offset.z);
    pitch = cameraPitch(Math.atan2(offset.y, Math.hypot(offset.x, offset.z)));
    zoom = 1;
    view = "orbit";
    host.querySelector("[data-camera]").value = view;
  };
  const fixedPlayerDirection = new THREE.Vector3()
    .subVectors(
      toWorld(balls[getDraft().targetBall || "one"]),
      toWorld(balls.cue),
    )
    .normalize();
  const updateCamera = (dt) => {
    previousCameraPosition.copy(camera.position);
    previousCameraRotation.copy(camera.quaternion);

    const p = ballMeshes.cue.position;
    const target = new THREE.Vector3(0, 0, 0);
    if (view === "top") {
      // Keep the view stable while selecting contact points; fit every cue direction.
      const anchor = toWorld(balls.cue);
      const minX = Math.min(-1.66, anchor.x - 1.25),
        maxX = Math.max(1.66, anchor.x + 1.25);
      const minZ = Math.min(-0.95, anchor.z - 1.25),
        maxZ = Math.max(0.95, anchor.z + 1.25);
      const fit =
        Math.max(
          3.6,
          (maxZ - minZ) / (2 * Math.tan(Math.PI / 8)),
          (maxX - minX) / (2 * Math.tan(Math.PI / 8) * camera.aspect),
        ) * 1.18;
      target.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
      camera.position.set(target.x, fit / zoom, target.z + 0.001);
    } else if (view === "player") {
      const a = rotateEnabled
        ? (config().aimPoint
            ? new THREE.Vector3(
                toWorld(config().aimPoint).x,
                TABLE_WORLD.radius,
                toWorld(config().aimPoint).z,
              )
            : ballMeshes[config().targetBall || "one"].position
          )
            .clone()
            .sub(p)
            .normalize()
        : fixedPlayerDirection.clone();
      camera.position
        .copy(p)
        .add(
          new THREE.Vector3(
            (-a.x * 2.5) / zoom,
            1.8 / zoom,
            (-a.z * 2.5) / zoom,
          ),
        );
      target.copy(p).add(a.multiplyScalar(0.5));
    } else if (view === "follow") {
      camera.position.set(p.x - 0.7, 0.8 / zoom, p.z + 0.9);
      target.copy(p);
    } else {
      target.copy(orbitFocus);
      const distance = orbitRadius / zoom;
      camera.position.set(
        target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
        target.y + Math.sin(pitch) * distance,
        target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
      );
    }
    const alpha = cameraReady
      ? cameraDamping(dt, reducedCameraMotion.matches)
      : 1;
    cameraFocus.lerp(target, alpha);
    camera.lookAt(cameraFocus);
    const desiredRotation = camera.quaternion.clone();
    camera.position.lerpVectors(previousCameraPosition, camera.position, alpha);
    camera.quaternion
      .copy(previousCameraRotation)
      .slerp(desiredRotation, alpha);
    cameraReady = true;
  };
  const resize = new ResizeObserver(() => {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
  resize.observe(canvas);
  const status = host.querySelector("[data-status]"),
    seek = host.querySelector("[data-seek]"),
    pause = host.querySelector("[data-pause]");
  // Keep the first-cushion readout directly below the shot status so it is
  // visible alongside the confirmed contact/thickness state.
  status.insertAdjacentElement("afterend", diamondGuide);
  const chooseContact = (angle) => {
    if (inFlight) return;
    if (getConfig() || archived) {
      status.textContent =
        "Cú đánh đã khóa. Mở cấu hình mới để chỉnh điểm chạm.";
      return;
    }
    host.dataset.cutAngle = String(angle);
    onContact(angle);
    preview();
    status.textContent = `Điểm chạm ${angle.toFixed(0)}°`;
  };
  host.querySelector("[data-contact-preset]").onchange = (event) =>
    chooseContact(Number(event.target.value));
  const applySpin = (english, vertical) => {
    if (inFlight || getConfig() || archived) return;
    for (const [key, value] of Object.entries({ english, vertical })) {
      const input = host
        .closest(".shot-layout")
        ?.querySelector(`[data-shot="${key}"]`);
      if (input) {
        input.value = String(value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  };
  for (const kind of ["spin", "cut"]) {
    const pad = host.querySelector(`[data-${kind}-ball]`);
    const pick = (event) => {
      if (inFlight || getConfig() || archived) return;
      const rect = pad.getBoundingClientRect(),
        x = ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      if (kind === "spin") {
        const spin = ballControlSpin(x, y);
        applySpin(spin.english, spin.vertical);
      } else chooseContact(ballControlCut(x));
    };
    pad.onpointerdown = (event) => {
      event.preventDefault();
      pad.setPointerCapture(event.pointerId);
      pick(event);
    };
    pad.onpointermove = (event) => {
      if (pad.hasPointerCapture(event.pointerId)) pick(event);
    };
    pad.onpointerup = (event) => {
      if (pad.hasPointerCapture(event.pointerId)) {
        pick(event);
        pad.releasePointerCapture(event.pointerId);
      }
    };
    pad.onkeydown = (event) => {
      if (
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(
          event.key,
        )
      )
        return;
      event.preventDefault();
      if (kind === "cut")
        chooseContact(
          event.key === "Home"
            ? 0
            : Math.max(
                -MAX_CUT_ANGLE,
                Math.min(
                  MAX_CUT_ANGLE,
                  (config().cutAngle || 0) +
                    (event.key === "ArrowLeft"
                      ? 5
                      : event.key === "ArrowRight"
                        ? -5
                        : 0),
                ),
              ),
        );
      else {
        const dx =
            event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0,
          dy = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
        applySpin(
          event.key === "Home"
            ? 0
            : Math.max(-5, Math.min(5, (config().english || 0) + dx)),
          event.key === "Home"
            ? 0
            : Math.max(-5, Math.min(5, (config().vertical || 0) + dy)),
        );
      }
    };
  }
  const setAimMode = (enabled) => {
    aimMode = enabled;
    aimButton.setAttribute("aria-pressed", String(enabled));
    aimButton.textContent = enabled
      ? "Chạm trên bi hoặc băng"
      : "Canh dày/mỏng";
    canvas.style.cursor = rotateEnabled ? "grab" : "crosshair";
  };
  rotateButton.onclick = () => {
    rotateEnabled = !rotateEnabled;
    rotateButton.setAttribute("aria-pressed", String(rotateEnabled));
    rotateButton.textContent = rotateEnabled
      ? "Xoay góc nhìn: Bật"
      : "Xoay góc nhìn: Tắt";
    canvas.style.cursor = rotateEnabled ? "grab" : "crosshair";
    status.textContent = rotateEnabled
      ? "Kéo trên bàn để xoay góc nhìn"
      : "Kéo trên bàn để chỉnh điểm ngắm";
  };
  targetSelect.onchange = () => {
    if (inFlight || getConfig() || archived) return;
    onTarget(targetSelect.value);
    delete host.dataset.cutAngle;
    onContact(0);
    preview();
    setAimMode(true);
  };
  aimButton.onclick = () => {
    if (inFlight || getConfig() || archived) return;
    setAimMode(!aimMode);
  };
  host.querySelector("[data-environment]").onchange = (event) => {
    const preset = SCENE_PRESETS[event.target.value];
    scene.background.setHex(preset.background);
    cloth.material.color.setHex(preset.cloth);
    light.intensity = preset.light;
  };
  host.querySelector("[data-quality]").onchange = (event) => {
    const high = event.target.value === "high";
    renderer.shadowMap.enabled = high;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, high ? 1.5 : 1));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  };
  const eventList = document.createElement("div");
  eventList.className = "game-events";
  eventList.setAttribute("aria-label", "Các mốc va chạm");
  host.append(eventList);
  const showImpact = (event) => {
    const id = ["cue", "one", "two"][impactBallIndex(event)];
    const point = framePositions(interpolateShot(shot.frames, event.time))[id];
    const world = toWorld(point);
    flash.position.set(world.x, world.y, world.z);
    flashTime = 0.35;
  };
  const seekTo = (seconds) => {
    running = false;
    reviewing = true;
    cue.visible = false;
    strikeTime = 0;
    pause.disabled = false;
    pause.textContent = "Tiếp tục";
    time = seconds;
    const impact = shot.events.find(
      (event) => Math.abs(event.time - time) < 0.0001,
    );
    impactPinned = Boolean(impact);
    if (impact) showImpact(impact);
    setPositions(framePositions(interpolateShot(shot.frames, time)));
    seek.value = String((time / (shot.durationMs / 1000)) * 1000);
    status.textContent = `Replay · ${time.toFixed(2)} giây`;
  };
  const updateEvents = () => {
    eventList.replaceChildren();
    for (const event of replayEvents(shot)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${event.time.toFixed(2)}s · ${event.label}`;
      button.onclick = () => seekTo(event.time);
      eventList.append(button);
    }
  };
  host.querySelector("[data-camera]").onchange = (event) => {
    if (event.target.value === "orbit") enterOrbit();
    else view = event.target.value;
  };
  const play = () => {
    if (inFlight || contextLost) return;
    setAimMode(false);
    archived = null;
    balls = structuredClone(getConfig()?.balls || getBalls());
    preview();
    updateEvents();
    running = true;
    inFlight = true;
    strikeTime = 0.45;
    pause.disabled = false;
    pause.textContent = "Tạm dừng";
    status.textContent = "Đang ra cơ";
    onStart();
  };
  host.querySelector("[data-shoot]").onclick = play;
  pause.onclick = () => {
    running = !running;
    if (running) impactPinned = false;
    pause.textContent = running ? "Tạm dừng" : "Tiếp tục";
  };
  host.querySelector("[data-reset]").onclick = () => {
    if (inFlight) return;
    running = false;
    archived = null;
    balls = structuredClone(getConfig()?.balls || getBalls());
    cue.visible = true;
    pause.disabled = true;
    preview();
    status.textContent = "Sẵn sàng ngắm";
  };
  nextButton.onclick = () => {
    if (!inFlight && completedShot?.settled && !archived) onNext(completedShot);
  };
  repeatButton.onclick = () => {
    if (!inFlight && getPrevious()) onRepeat();
  };
  shotActions.querySelector("[data-origin]").onclick = () => {
    if (!inFlight) onResetOrigin();
  };
  seek.oninput = () =>
    seekTo(((Number(seek.value) / 1000) * shot.durationMs) / 1000);
  const selectContact = (event) => {
    if (getConfig() || archived || inFlight) {
      status.textContent = "Cú đánh đã khóa";
      return false;
    }
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      (-(event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(
      [ballMeshes.cue, ballMeshes.one, ballMeshes.two],
      true,
    )[0];
    if (!hit) {
      const point = raycaster.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), -TABLE_WORLD.radius),
        new THREE.Vector3(),
      );
      if (!point) return false;
      const rail = cushionAimPoint({
        x: (point.x / TABLE_WORLD.length + 0.5) * 100,
        y: (point.z / TABLE_WORLD.width + 0.5) * 100,
      });
      if (!rail) return false;
      onContact(0, rail);
      delete host.dataset.cutAngle;
      preview();
      setAimMode(false);
      status.textContent = "Đã chọn băng trước · click bi để đổi sang chạm bi";
      return true;
    }
    let object = hit.object;
    while (
      object.parent &&
      object !== ballMeshes.cue &&
      object !== ballMeshes.one &&
      object !== ballMeshes.two
    )
      object = object.parent;
    const local = hit.point.clone().sub(object.position);
    if (object === ballMeshes.cue) {
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(
        camera.quaternion,
      );
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const spin = spinFromContact(
        local.dot(right) / TABLE_WORLD.radius,
        local.dot(up) / TABLE_WORLD.radius,
      );
      for (const [key, value] of Object.entries(spin)) {
        const input = host
          .closest(".shot-layout")
          ?.querySelector(`[data-shot="${key}"]`);
        if (input) {
          input.value = String(value);
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      marker.position.copy(hit.point);
      status.textContent = `Ép phê ${spin.english} · Retro/đầu bi ${spin.vertical}`;
    } else {
      const id = object === ballMeshes.two ? "two" : "one";
      onTarget(id);
      targetSelect.value = id;
      marker.position.copy(hit.point);
      const hitPoint = {
        x: (hit.point.x / TABLE_WORLD.length + 0.5) * 100,
        y: (hit.point.z / TABLE_WORLD.width + 0.5) * 100,
      };
      chooseContact(surfaceContactAngle(balls.cue, balls[id], hitPoint));
      setAimMode(false);
    }
    return true;
  };
  canvas.onpointerdown = (event) => {
    contacts.set(event.pointerId, { x: event.clientX, y: event.clientY });
    drag = {
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      aiming: !rotateEnabled,
    };
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = (event) => {
    if (!contacts.has(event.pointerId)) return;
    contacts.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (contacts.size === 2) {
      setAimMode(false);
      const [a, b] = [...contacts.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance)
        zoom = Math.max(0.6, Math.min(2, (zoom * distance) / pinchDistance));
      pinchDistance = distance;
      if (drag) {
        drag.moved = true;
        drag.aiming = false;
      }
      return;
    }
    if (!drag) return;
    if (new URLSearchParams(location.search).get("diagnostics") === "1")
      host.dataset.pointerMode = drag.aiming ? "aim" : "rotate";
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (drag.aiming) {
      drag.moved = true;
      if (!selectContact(event) && !getConfig() && !archived && !inFlight)
        chooseContact(
          horizontalAimAngle(config().cutAngle || 0, dx, canvas.clientWidth),
        );
      drag.x = event.clientX;
      drag.y = event.clientY;
      return;
    }
    if (
      !drag.moved &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) <= 3
    )
      return;
    if (view !== "orbit") enterOrbit();
    drag.moved = true;
    yaw += dx * 0.005;
    pitch = cameraPitch(pitch + dy * 0.004);
    drag.x = event.clientX;
    drag.y = event.clientY;
  };
  canvas.onpointerup = (event) => {
    if (contacts.size === 1 && drag?.aiming && !inFlight) {
      if (!drag.moved) selectContact(event);
      setAimMode(false);
      if (drag.moved)
        status.textContent =
          "Đã chốt · " + contactDescription(config().cutAngle || 0);
    } else if (contacts.size === 1 && drag && !drag.moved && !inFlight)
      selectContact(event);
    contacts.delete(event.pointerId);
    pinchDistance = 0;
    const remaining = [...contacts.values()][0];
    drag = remaining
      ? {
          x: remaining.x,
          y: remaining.y,
          startX: remaining.x,
          startY: remaining.y,
          moved: true,
          aiming: !rotateEnabled,
        }
      : null;
  };
  canvas.onpointercancel = (event) => {
    contacts.clear();
    pinchDistance = 0;
    drag = null;
  };
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const delta =
        event.deltaY *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? canvas.clientHeight
            : 1);
      zoom = Math.max(
        0.6,
        Math.min(
          2,
          zoom * Math.exp(-Math.max(-120, Math.min(120, delta)) * 0.0015),
        ),
      );
    },
    { passive: false },
  );
  const change = (event) => {
    if (event.target.matches('[data-shot="contact"]'))
      delete host.dataset.cutAngle;
    if (event.target.matches("[data-shot]")) {
      running = false;
      archived = null;
      balls = structuredClone(getBalls());
      preview();
    }
  };
  host.closest(".shot-layout")?.addEventListener("input", change);
  host.closest(".shot-layout")?.addEventListener("change", change);
  const arrangementObserver = new MutationObserver(() => {
    if (running || archived) return;
    const next = getBalls();
    if (JSON.stringify(next) !== JSON.stringify(balls)) {
      balls = structuredClone(next);
      preview();
    }
  });
  const surface = host.closest(".shot-layout")?.querySelector("#tableSurface");
  if (surface)
    arrangementObserver.observe(surface, {
      subtree: true,
      attributes: true,
      attributeFilter: ["style"],
    });
  let contextLost = false;
  if (new URLSearchParams(location.search).get("diagnostics") === "1") {
    const lose = document.createElement("button");
    lose.type = "button";
    lose.textContent = "Test ngắt 3D";
    lose.onclick = () => renderer.forceContextLoss();
    const restore = document.createElement("button");
    restore.type = "button";
    restore.textContent = "Test phục hồi 3D";
    restore.onclick = () => renderer.forceContextRestore();
    host.querySelector(".game-toolbar").append(lose, restore);
  }
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
    host.classList.add("context-lost");
    running = false;
    inFlight = false;
    completedShot = null;
    onInvalidate();
    host.querySelector("[data-shoot]").disabled = true;
    pause.disabled = true;
    status.textContent = "3D bị gián đoạn. Bàn 2D phía dưới vẫn sử dụng được.";
  });
  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    host.classList.remove("context-lost");
    host.querySelector("[data-shoot]").disabled = false;
    running = false;
    preview();
    status.textContent = "Đã khôi phục 3D · sẵn sàng ngắm";
  });
  const coach = mountCoachPanel(host, {
    getContext: () => ({
      balls: structuredClone(getBalls()),
      tableProfile: config().tableProfile || "tournament",
    }),
    canApply: () => !inFlight && !getConfig() && !contextLost,
    onApply: (recommendation) => {
      archived = null;
      reviewing = false;
      onRecommendation(recommendation);
      onTarget(recommendation.targetBall);
      delete host.dataset.cutAngle;
      onContact(recommendation.cutAngle, recommendation.aimPoint);
      routesToggle.checked = true;
      preview();
      status.textContent = "Đã áp dụng gợi ý · đường bi đã cập nhật";
    },
    onReplay,
  });
  const coachButton = document.createElement("button");
  coachButton.type = "button";
  coachButton.textContent = "Gợi ý cách đánh";
  coachButton.onclick = () => coach.open();
  primaryActions.append(coachButton);
  preview();
  const start = performance.now();
  let frames = 0;
  const animate = (now) => {
    if (disposed) return;
    if (contextLost || document.hidden) {
      previous = now;
      raf = requestAnimationFrame(animate);
      return;
    }
    const dt = Math.min(0.05, (now - previous) / 1000 || 0);
    previous = now;
    if (running && strikeTime > 0) {
      strikeTime = Math.max(0, strikeTime - dt);
      cue.visible = true;
    } else if (running && shot) {
      cue.visible = false;
      const from = time;
      time += dt * Number(host.querySelector("[data-speed]").value);
      for (const event of shot.events) {
        if (event.time > from && event.time <= time) {
          collisionSound(event);
          showImpact(event);
        }
      }
      setPositions(framePositions(interpolateShot(shot.frames, time)));
      seek.value = String(
        Math.min(1000, (time / (shot.durationMs / 1000)) * 1000),
      );
      status.textContent = `Đường bi · ${time.toFixed(1)} giây`;
      if (time >= shot.durationMs / 1000) {
        setPositions(shot.final);
        running = false;
        inFlight = false;
        reviewing = true;
        const result = caromResult(shot.events);
        status.textContent = `${result.scored ? "✓ Có điểm 3C" : "Chưa có điểm"} · ${result.cushions} băng bi chủ · ${result.targets}/2 bi mục tiêu`;
        pause.disabled = true;
        if (!archived) {
          completedShot = shot;
          nextButton.disabled = !shot.settled;
          onResult(shot);
        }
        if (!archived && shot.settled) {
          clearPaths();
          balls = nextShotBalls(shot);
          onNext(shot, false);
          onContact(0);
          host.querySelector("[data-thickness]").textContent =
            contactDescription(0);
          delete host.dataset.cutAngle;
          reviewing = false;
          cue.visible = true;
          host.querySelector("[data-shoot]").textContent = "Đánh tiếp";
          status.textContent += " · Sẵn sàng đánh tiếp từ thế cuối";
        }
        if (!shot.settled && shot.replay.runToRest)
          status.textContent =
            "Đã chạm giới hạn bảo vệ; bi chưa dừng. Chưa thể đánh tiếp.";
      }
    }
    const geometry = config().aimPoint
      ? {
          ghost: toWorld(config().aimPoint),
          contact: toWorld(config().aimPoint),
        }
      : aimGeometry(
          balls.cue,
          balls[config().targetBall || "one"],
          config().cutAngle || 0,
        );
    const p = ballMeshes.cue.position,
      aim = new THREE.Vector3(
        geometry.ghost.x,
        geometry.ghost.y,
        geometry.ghost.z,
      )
        .sub(p)
        .normalize();
    cue.position
      .copy(p)
      .add(
        aim
          .clone()
          .multiplyScalar(
            -0.62 -
              (strikeTime > 0
                ? Math.sin((strikeTime / 0.45) * Math.PI) * 0.12
                : 0),
          ),
      );
    const elevatedAim = aim.clone();
    elevatedAim.y = -0.15;
    elevatedAim.normalize();
    cue.position.y += 0.62 * 0.15;
    cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), elevatedAim);
    const setup = config();
    for (const path of paths)
      if (path.userData.firstContact)
        path.visible = !running && !reviewing && !archived;
    const spinPad = host.querySelector("[data-spin-ball]"),
      cutPad = host.querySelector("[data-cut-ball]");
    spinPad.querySelector("i").style.left = `${50 + (setup.english || 0) * 8}%`;
    spinPad.querySelector("i").style.top = `${50 - (setup.vertical || 0) * 8}%`;
    host.querySelector("[data-spin-label]").textContent =
      `Ép phê ${setup.english || 0} · Retro/đầu bi ${setup.vertical || 0}`;
    cutPad.querySelector("i").style.left =
      `${50 - Math.sin(((setup.cutAngle || 0) * Math.PI) / 180) * 45}%`;
    cutPad.setAttribute(
      "aria-valuenow",
      String(Math.round(setup.cutAngle || 0)),
    );
    cutPad.setAttribute(
      "aria-disabled",
      String(inFlight || Boolean(getConfig()) || Boolean(archived)),
    );
    spinPad.setAttribute("aria-disabled", cutPad.getAttribute("aria-disabled"));
    cutPad.classList.toggle("red", setup.targetBall === "two");
    host.querySelector("[data-cut-label]").textContent = setup.aimPoint
      ? "Băng trước · chạm bi để đổi"
      : contactDescription(setup.cutAngle || 0);

    const offset = new THREE.Vector3(-aim.z, 0, aim.x).multiplyScalar(
      ((setup.english || 0) / 5) * TABLE_WORLD.radius * 0.65,
    );
    cue.position.add(offset);
    cue.position.y += ((setup.vertical || 0) / 5) * TABLE_WORLD.radius * 0.65;
    ghost.position.set(geometry.ghost.x, geometry.ghost.y, geometry.ghost.z);
    const selected = toWorld(balls[config().targetBall || "one"]);
    targetRing.position.set(selected.x, 0.003, selected.z);
    railMarker.visible =
      Boolean(config().aimPoint) && !running && !archived && !reviewing;
    railMarker.position.set(geometry.contact.x, 0.09, geometry.contact.z);
    targetRing.visible =
      !config().aimPoint && !running && !archived && !reviewing;
    ghost.visible = !config().aimPoint && !running && !archived && !reviewing;
    marker.visible = !running && !archived && !reviewing;
    if (!running) {
      marker.position.set(selected.x, selected.y, selected.z);
      marker.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(
          geometry.contact.x - selected.x,
          geometry.contact.y - selected.y,
          geometry.contact.z - selected.z,
        ).normalize(),
      );
    }
    if (config().aimPoint && !running) {
      marker.position.set(geometry.contact.x, 0.09, geometry.contact.z);
      marker.rotation.set(0, 0, 0);
    }
    flashTime = Math.max(0, flashTime - dt);
    flash.material.opacity = impactPinned ? 0.4 : (flashTime / 0.35) * 0.45;
    updateCamera(dt);
    const screenRight = new THREE.Vector3(1, 0, 0).applyQuaternion(
      camera.quaternion,
    );
    const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(
      camera.quaternion,
    );
    const sx = ((setup.english || 0) / 5) * TABLE_WORLD.radius * 0.6,
      sy = ((setup.vertical || 0) / 5) * TABLE_WORLD.radius * 0.6;
    const forward = camera.position
      .clone()
      .sub(p)
      .normalize()
      .multiplyScalar(
        Math.sqrt(Math.max(0, TABLE_WORLD.radius ** 2 - sx * sx - sy * sy)),
      );
    const spinDirection = screenRight
      .multiplyScalar(sx)
      .add(screenUp.multiplyScalar(sy))
      .add(forward)
      .normalize();
    spinMarker.position.copy(p);
    spinMarker.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      spinDirection,
    );
    spinMarker.visible = !running && !archived && !reviewing;
    renderer.render(scene, camera);
    if (Math.floor(now / 250) !== hudTime) {
      hudTime = Math.floor(now / 250);
      coach.refresh();
      const hud = getHUD();
      stats.textContent = `Lượt ${hud.turn} · ${hud.score} lượt có điểm · ${hud.target}${hud.seconds === null ? "" : ` · ${hud.seconds}s`}`;
      meter.value = String(setup.force || 5);
      meter.disabled = Boolean(getConfig() || archived) || inFlight;
      host.querySelector("[data-contact-preset]").disabled =
        Boolean(getConfig() || archived) || inFlight;
      for (const choice of delivery.querySelectorAll("[data-delivery]"))
        choice.disabled = Boolean(getConfig() || archived) || inFlight;
      lockControl.hidden = Boolean(getConfig());
      unlockControl.hidden = !getConfig();
      lockControl.disabled = unlockControl.disabled = inFlight;
      targetSelect.disabled = aimButton.disabled =
        Boolean(getConfig() || archived) || inFlight;
      host.querySelector("[data-shoot]").disabled = inFlight || contextLost;
      host.querySelector("[data-reset]").disabled = inFlight;
      for (const selector of [
        "#executeShot",
        "#lockShot",
        "[data-start-practice]",
      ]) {
        const control = document.querySelector(selector);
        if (control) control.disabled = inFlight;
      }
      repeatButton.disabled = inFlight || !getPrevious();
      shotActions.querySelector("[data-origin]").disabled = inFlight;
      meter.title = String(meter.value) + "/" + (setup.powerScale || 20);
      powerValue.textContent = meter.title;
      for (const input of host
        .closest(".shot-layout")
        ?.querySelectorAll("[data-shot]") || [])
        input.disabled = Boolean(getConfig()) || inFlight;
    }
    frames++;
    host.dataset.fps = String(Math.round(frames / ((now - start) / 1000)));
    raf = requestAnimationFrame(animate);
  };
  raf = requestAnimationFrame(animate);
  return {
    play,
    isBusy: () => inFlight,
    loadReplay(replay) {
      if (inFlight || getConfig() || !replay || contextLost || disposed)
        return false;
      let restored;
      try {
        restored = restoreSavedReplay(replay);
      } catch {
        return false;
      }
      running = false;
      strikeTime = 0;
      onInvalidate();
      archived = structuredClone(replay);
      shot = restored;
      balls = structuredClone(replay.balls);
      clearPaths();
      cue.visible = false;
      seekTo(0);
      updateEvents();
      running = true;
      inFlight = true;
      reviewing = false;
      pause.disabled = false;
      pause.textContent = "Tạm dừng";
      status.textContent =
        "Replay đang chạy · Tạm dừng hoặc kéo thanh Replay để xem lại";
      host.scrollIntoView({ block: "start", behavior: "smooth" });
      return true;
    },
    isAvailable: () => !contextLost && !disposed,
    dispose() {
      disposed = true;
      coach.dispose();
      cancelAnimationFrame(raf);
      audio?.close().catch(() => {});
      resize.disconnect();
      arrangementObserver.disconnect();
      host.closest(".shot-layout")?.removeEventListener("input", change);
      host.closest(".shot-layout")?.removeEventListener("change", change);
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
