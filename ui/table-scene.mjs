/**
 * Sân khấu Bàn 3D: hiện bàn, bi, số trên băng, tia ngắm và cho chạy cú đánh.
 * Chỉ lo phần nhìn và thao tác; đề bài và chấm điểm nằm ở trang và drill-model.
 * Tọa độ nhận vào là 0–100 như mọi nơi khác trong app.
 */
import { DIAMOND_INSET } from "./boso-solver.mjs";
import {
  TABLE_WORLD,
  framePositions,
  interpolateShot,
  toWorld,
} from "./replay-model.mjs";
import {
  RAIL_OUTER,
  RAIL_TOP,
  buildBall,
  buildContactShadow,
  buildCue,
  buildEnvironment,
  buildTable,
  disposeTree,
} from "./table-mesh.mjs";
import { createRenderer } from "./soft-renderer.mjs";
import { timedCuePath } from "./table-view.mjs";

export const ROLE_COLORS = {
  start: "#8fdc9c",
  aim: "#f2c462",
  arrival: "#ff9d93",
};
const { length: L, width: W, radius: R } = TABLE_WORLD;
const BACKGROUND = 0x0a1b16;
const PICK_PIXELS = 34;
/** Phần khung dành cho hàng nút phía trên và dòng nhắc phía dưới, tính bằng px. */
const CLEAR = { top: 62, bottom: 24 };
const toPercent = (p) => ({
  x: (p.x / L + 0.5) * 100,
  y: (p.z / W + 0.5) * 100,
});
const text = (value) => String(value).replace("-", "−").replace(".", ",");
const labelFont = (size) =>
  `700 ${size}px "Be Vietnam Pro", system-ui, sans-serif`;

/** @returns {Promise<Object|null>} null khi máy không bật được 3D */
export async function mountTableScene(
  host,
  {
    onAimDrag = () => {},
    onBallDrag = () => {},
    onPoint = () => {},
    onContact = () => {},
    onPen = () => {},
    onHit = () => {},
    onFail = () => {},
    renderer: wanted,
  } = {},
) {
  const [THREE] = await Promise.all([
    import("../node_modules/three/build/three.module.js"),
    // Số trên băng vẽ một lần lên ảnh, nên font phải có trước.
    document.fonts?.load(labelFont(16)).catch(() => {}),
  ]);
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    "Bàn carom 3D. Phím mũi tên để xoay, phím cộng và trừ để phóng.",
  );
  const renderer = createRenderer(THREE, canvas, wanted);
  if (!renderer) return null;
  host.prepend(canvas);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);
  const environment = buildEnvironment(THREE, renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight(0xe9f2ff, 0x2a1d12, 0.7));
  const lamp = new THREE.DirectionalLight(0xfff1dc, 2.6);
  lamp.position.set(0.5, 3.4, 0.7);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.radius = 5;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.006;
  Object.assign(lamp.shadow.camera, {
    left: -2,
    right: 2,
    top: 1.5,
    bottom: -1.5,
    near: 0.5,
    far: 6,
  });
  scene.add(lamp);
  scene.add(buildTable(THREE).group);
  const balls = {},
    shadows = {};
  for (const id of ["cue", "one", "two"]) {
    balls[id] = buildBall(THREE, id);
    shadows[id] = buildContactShadow(THREE);
    scene.add(balls[id], shadows[id]);
  }
  const cue = buildCue(THREE);
  cue.visible = false;
  scene.add(cue);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let disposed = false,
    lost = false,
    rescue = 0,
    raf = 0,
    dirty = true,
    previous = 0;
  const wake = () => {
    dirty = true;
    if (!raf && !disposed) {
      previous = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };

  // ---- Bi ----
  const spin = new THREE.Quaternion(),
    axis = new THREE.Vector3();
  const placeBall = (id, point, roll = false) => {
    if (!point || !Number.isFinite(point.x)) return;
    const world = toWorld(point);
    const ball = balls[id];
    if (roll) {
      const dx = world.x - ball.position.x,
        dz = world.z - ball.position.z,
        distance = Math.hypot(dx, dz);
      if (distance > 1e-6) {
        axis.set(dz / distance, 0, -dx / distance);
        ball.quaternion.premultiply(spin.setFromAxisAngle(axis, distance / R));
      }
    }
    ball.position.set(world.x, R, world.z);
    shadows[id].position.set(world.x, 0.0008, world.z);
  };
  const setBalls = (next, roll = false) => {
    for (const id of Object.keys(balls)) placeBall(id, next[id], roll);
    wake();
  };
  /** Thi đấu: người cầm bi vàng thì bi chủ màu vàng, bi trắng là bi mục tiêu. */
  let swapped = false;
  const setLook = ({ swap = false } = {}) => {
    if (swap === swapped) return;
    swapped = swap;
    const { cue: a, one: b } = balls;
    [a.material, b.material] = [b.material, a.material];
    [a.userData.soft, b.userData.soft] = [b.userData.soft, a.userData.soft];
    wake();
  };

  // ---- Nhãn số ----
  const labels = new THREE.Group(),
    marks = new THREE.Group(),
    overlay = new THREE.Group();
  scene.add(labels, marks, overlay);
  const sprite = (paint, { size, onTop = false, ratio = 1 }) => {
    const board = document.createElement("canvas");
    board.height = 128;
    board.width = 128 * ratio;
    const pen = board.getContext("2d");
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    paint(pen, board.width, board.height);
    const map = new THREE.CanvasTexture(board);
    map.colorSpace = THREE.SRGBColorSpace;
    const item = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        transparent: true,
        depthTest: !onTop,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    item.userData = { size, ratio };
    if (onTop) item.renderOrder = 5;
    return item;
  };
  const at = (point, height = RAIL_TOP) => {
    const world = toWorld(point);
    return new THREE.Vector3(world.x, height, world.z);
  };
  const clear = (group) => {
    disposeTree(group);
    group.clear();
  };
  /** Số đặt ngoài thành gỗ, hoặc trong lòng bàn sát băng khi `inside`. */
  const labelSpot = ({ rail, read, inside, point }) => {
    const spot = at(point, inside ? 0.03 : RAIL_TOP);
    const back = read === "edge" ? 0 : DIAMOND_INSET;
    const push = inside ? -back - 0.075 : RAIL_OUTER - back + 0.05;
    if (rail === "long-top") spot.z -= push;
    if (rail === "long-bottom") spot.z += push;
    if (rail === "short-left") spot.x -= push;
    if (rail === "short-right") spot.x += push;
    // Số ở sát góc lùi vào một chút để không khuất sau thành băng.
    if (inside) {
      spot.x = Math.max(0.07 - L / 2, Math.min(L / 2 - 0.07, spot.x));
      spot.z = Math.max(0.07 - W / 2, Math.min(W / 2 - 0.07, spot.z));
    }
    return spot;
  };
  let numbersKey = "";
  const setNumbers = (list) => {
    // Kéo điểm đánh gọi tới đây liên tục, nên chỉ vẽ lại khi số thật sự đổi.
    const key = JSON.stringify(list || []);
    if (key === numbersKey) return;
    numbersKey = key;
    clear(labels);
    const placed = [];
    for (const item of list || []) {
      const spot = labelSpot(item);
      // Hai thang nối nhau ở góc bàn cùng một số thì chỉ hiện một lần.
      if (
        placed.some(
          (p) =>
            p.role === item.role &&
            p.value === item.value &&
            p.spot.distanceTo(spot) < 0.25,
        )
      )
        continue;
      placed.push({ ...item, spot });
      const label = sprite(
        (pen, width) => {
          pen.font = labelFont(74);
          pen.lineWidth = 12;
          pen.lineJoin = "round";
          pen.strokeStyle = "rgba(6, 18, 13, 0.85)";
          pen.strokeText(text(item.value), width / 2, 68);
          pen.fillStyle = ROLE_COLORS[item.role];
          pen.fillText(text(item.value), width / 2, 68);
        },
        { size: 0.115 },
      );
      label.position.copy(spot);
      labels.add(label);
    }
    wake();
  };
  /** Ba số đang dùng: đĩa màu đặc, luôn nhìn thấy. */
  const setMarks = (list) => {
    clear(marks);
    for (const item of list || []) {
      const mark = sprite(
        (pen, width) => {
          pen.fillStyle = "rgba(6, 18, 13, 0.6)";
          pen.beginPath();
          pen.arc(64, 64, 63, 0, Math.PI * 2);
          pen.fill();
          pen.fillStyle = ROLE_COLORS[item.role];
          pen.beginPath();
          pen.arc(64, 64, 57, 0, Math.PI * 2);
          pen.fill();
          const label = text(item.text);
          pen.fillStyle = "#10201a";
          pen.font = labelFont(
            label.length > 3 ? 40 : label.length > 2 ? 48 : 64,
          );
          pen.fillText(label, width / 2, 68);
        },
        { size: 0.13, onTop: true },
      );
      mark.position.copy(at(item.point, 0.1));
      mark.userData.role = item.role;
      marks.add(mark);
    }
    wake();
  };

  // ---- Tia, đường bi, mốc chạm băng ----
  /** Dải phẳng bám theo một chuỗi điểm, dày theo mét nhưng không dưới 1,8 px. */
  const ribbon = (points, metres, height, color, opacity) => {
    const width = Math.max(
      metres,
      (1.8 * goal.distance * 2 * Math.tan((camera.fov * Math.PI) / 360)) /
        (canvas.clientHeight || 600),
    );
    const position = [],
      index = [],
      stamps = [];
    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)],
        after = points[Math.min(points.length - 1, i + 1)];
      let nx = -(after.z - before.z),
        nz = after.x - before.x;
      const size = Math.hypot(nx, nz) || 1;
      nx = ((nx / size) * width) / 2;
      nz = ((nz / size) * width) / 2;
      position.push(point.x + nx, height, point.z + nz);
      position.push(point.x - nx, height, point.z - nz);
      stamps.push(point.time ?? 0);
      if (i) {
        const a = i * 2;
        index.push(a - 2, a - 1, a, a, a - 1, a + 1);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(position, 3),
    );
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    mesh.userData.stamps = stamps;
    return mesh;
  };
  const dashes = (from, to, width, height, color, opacity) => {
    const group = new THREE.Group();
    const total = from.distanceTo(to),
      count = Math.max(1, Math.round(total / 0.07));
    for (let i = 0; i < count; i++)
      group.add(
        ribbon(
          [i / count, (i + 0.58) / count].map((t) =>
            new THREE.Vector3().lerpVectors(from, to, t),
          ),
          width,
          height,
          color,
          opacity,
        ),
      );
    return group;
  };
  let ray = null,
    trail = null,
    ghost = null,
    target = null;
  const swap = (old, next) => {
    if (old) {
      disposeTree(old);
      overlay.remove(old);
    }
    if (next) overlay.add(next);
    wake();
    return next;
  };
  /**
   * Tia ngắm. `via` là nơi bi chủ đứng khi bắt đầu đi theo tia; đoạn sau bi
   * vẽ mờ vì đó chỉ là phần kéo dài để đọc điểm đầu.
   */
  const setRay = (line, via) => {
    if (!line) {
      ray = swap(ray, null);
      return;
    }
    const group = new THREE.Group();
    const height = 0.0025;
    const from = at(line.from, 0),
      to = at(line.to, 0),
      middle = at(via, 0);
    for (const [end, width, color, opacity] of [
      [from, 0.007, ROLE_COLORS.start, 0.85],
      [to, 0.009, ROLE_COLORS.aim, 0.95],
    ]) {
      // Tia nằm trên nỉ tới mép băng, rồi chạy tiếp trên mặt gỗ tới nút.
      const reach = (start, stop, half) =>
        stop === start
          ? 1
          : (Math.sign(stop - start) * half - start) / (stop - start);
      const inside = Math.min(
        1,
        reach(middle.x, end.x, L / 2),
        reach(middle.z, end.z, W / 2),
      );
      const edge = new THREE.Vector3().lerpVectors(middle, end, inside);
      group.add(dashes(middle, edge, width, height, color, opacity));
      if (inside < 1)
        group.add(ribbon([edge, end], width, RAIL_TOP + 0.002, color, 0.95));
    }
    ray = swap(ray, group);
  };
  /** Bi mờ ở chỗ bi chủ sẽ chạm bi mục tiêu, và đường ngắm tới đó. */
  const setGhost = (from, contact) => {
    if (!contact) {
      ghost = swap(ghost, null);
      return;
    }
    const group = new THREE.Group();
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(R, 32, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    );
    ball.position.copy(at(contact, R));
    group.add(
      ball,
      dashes(at(from, 0), at(contact, 0), 0.007, 0.0025, 0xffffff, 0.75),
    );
    ghost = swap(ghost, group);
  };
  /**
   * Đường ngắm của bàn đấu: nét liền tới bi mờ ở chỗ chạm đầu tiên. Chạm bi thì
   * thêm chấm đúng chỗ hai bi chạm nhau và hướng bi kia sẽ rời đi.
   * @param {{from:Object, contact:Object, ball:Object|null, color:number,
   *   grip:boolean}|null} sight `grip`: kéo được bi mờ
   */
  let sight = null,
    gripSpot = null;
  const setSight = (next) => {
    gripSpot = next?.grip ? at(next.contact, R) : null;
    if (!next) {
      sight = swap(sight, null);
      return;
    }
    const group = new THREE.Group();
    const from = at(next.from, 0),
      to = at(next.contact, 0);
    group.add(
      // Viền tối bên dưới để nét trắng nổi trên nỉ và trên đường bi cũ.
      ribbon([from, to], 0.021, 0.0022, 0x06120e, 0.45),
      ribbon([from, to], 0.011, 0.0028, 0xffffff, 1),
    );
    const flat = (inner, outer, color, opacity) => {
      const geometry = new THREE.RingGeometry(inner, outer, 40);
      geometry.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      // Ngang tâm bi, để nhìn nghiêng vòng vẫn ôm quanh bi mờ.
      ring.position.copy(to).setY(R);
      return ring;
    };
    const bead = (radius, color, opacity) =>
      new THREE.Mesh(
        new THREE.SphereGeometry(radius, 24, 16),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
          toneMapped: false,
        }),
      );
    const ghostBall = bead(R, 0xffffff, 0.45);
    ghostBall.position.copy(gripSpot || at(next.contact, R));
    group.add(ghostBall);
    if (next.grip) group.add(flat(R * 1.5, R * 1.85, 0xdcab4f, 0.95));
    if (next.ball) {
      const other = at(next.ball, 0);
      const away = other.clone().sub(to).normalize();
      const reach = (start, speed, half) =>
        Math.abs(speed) < 1e-9
          ? Infinity
          : (Math.sign(speed) * half - start) / speed;
      const far = Math.min(
        0.5,
        reach(other.x, away.x, L / 2 - R),
        reach(other.z, away.z, W / 2 - R),
      );
      if (far > 0.06)
        group.add(
          dashes(
            other.clone().addScaledVector(away, R),
            other.clone().addScaledVector(away, far),
            0.009,
            0.0026,
            next.color,
            0.95,
          ),
        );
      const touch = bead(R * 0.3, 0xdcab4f, 1);
      touch.position.copy(to).addScaledVector(away, R).setY(R);
      group.add(touch);
    }
    sight = swap(sight, group);
  };
  /** Vòng sáng tại nơi đề bài cần bi chủ chạm băng. */
  const setTarget = (point) => {
    if (!point) {
      target = swap(target, null);
      return;
    }
    const group = new THREE.Group();
    for (const [inner, outer, opacity] of [
      [0.03, 0.038, 1],
      [0, 0.03, 0.28],
    ]) {
      const geometry = new THREE.RingGeometry(inner, outer, 40);
      geometry.rotateX(-Math.PI / 2);
      const disc = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color: ROLE_COLORS.arrival,
          transparent: true,
          opacity,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      group.add(disc);
    }
    group.position.copy(at(point, RAIL_TOP + 0.001));
    target = swap(target, group);
  };
  /** Số thứ tự 1, 2, 3 tại các lần bi chủ chạm băng. */
  const hitMark = (order, point) => {
    const mark = sprite(
      (pen, width) => {
        pen.fillStyle = "rgba(6, 18, 13, 0.82)";
        pen.beginPath();
        pen.arc(64, 64, 58, 0, Math.PI * 2);
        pen.fill();
        pen.lineWidth = 7;
        pen.strokeStyle = "#ffffff";
        pen.stroke();
        pen.fillStyle = "#ffffff";
        pen.font = labelFont(66);
        pen.fillText(String(order), width / 2, 68);
      },
      { size: 0.075, onTop: true },
    );
    mark.position.copy(at(point, 0.075));
    return mark;
  };

  // ---- Nét vẽ và con trỏ của thầy trò ----
  const board = new THREE.Group();
  scene.add(board);
  const drawn = new Map();
  /** @param {{id:string,color:string,line?:boolean,points:{x,y}[]}[]} list */
  const setStrokes = (list) => {
    const keep = new Set((list || []).map((stroke) => stroke.id));
    for (const [id, old] of drawn)
      if (!keep.has(id)) {
        disposeTree(old.group);
        board.remove(old.group);
        drawn.delete(id);
      }
    for (const { id, color, line, points } of list || []) {
      const key = `${color}:${points.length}:${JSON.stringify(points.at(-1))}`;
      const old = drawn.get(id);
      // Đang vẽ thì chỉ dựng lại nét vừa dài thêm.
      if (old?.key === key) continue;
      if (old) {
        disposeTree(old.group);
        board.remove(old.group);
      }
      const group = new THREE.Group();
      const spots = points.map((p) => at(p, 0));
      if (spots.length > 1) group.add(ribbon(spots, 0.012, 0.004, color, 0.95));
      const [before, end] = spots.slice(-2);
      if (line && end && before.distanceTo(end) > 0.02) {
        // Mũi tên: hai cánh ngắn chếch về phía sau.
        const back = before.clone().sub(end).normalize().multiplyScalar(0.07);
        for (const turn of [0.45, -0.45]) {
          const wing = back.clone();
          wing.x = back.x * Math.cos(turn) - back.z * Math.sin(turn);
          wing.z = back.x * Math.sin(turn) + back.z * Math.cos(turn);
          group.add(
            ribbon([end, end.clone().add(wing)], 0.012, 0.004, color, 0.95),
          );
        }
      }
      board.add(group);
      drawn.set(id, { key, group });
    }
    wake();
  };
  let pointerMark = null;
  /** Chấm sáng nơi người kia đang chỉ. */
  const setPointer = (point, color = "#ff5a4f") => {
    if (pointerMark) {
      disposeTree(pointerMark);
      board.remove(pointerMark);
      pointerMark = null;
    }
    if (point) {
      pointerMark = new THREE.Group();
      for (const [inner, outer, opacity] of [
        [0, 0.016, 1],
        [0.026, 0.036, 0.75],
      ]) {
        const geometry = new THREE.RingGeometry(inner, outer, 32);
        geometry.rotateX(-Math.PI / 2);
        pointerMark.add(
          new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity,
              depthWrite: false,
              toneMapped: false,
            }),
          ),
        );
      }
      pointerMark.position.copy(at(point, 0.005));
      board.add(pointerMark);
    }
    wake();
  };

  // ---- Cơ ----
  let aimLine = null;
  const setCue = (from, toward, shot) => {
    const { english = 0, vertical = 0 } = shot || {};
    if (!from || !toward) {
      cue.visible = false;
      aimLine = null;
      wake();
      return;
    }
    const start = at(from, R),
      direction = at(toward, R).sub(start).setY(0).normalize();
    const turned =
      !aimLine ||
      aimLine.start.distanceTo(start) > 1e-4 ||
      aimLine.direction.distanceTo(direction) > 1e-4;
    aimLine = { start, direction, english, vertical };
    cue.visible = true;
    poseCue(0.05);
    // Góc nhìn sau cơ đi theo cơ, trừ lúc đang kéo điểm đánh vì bàn sẽ xoay
    // ngay dưới ngón tay.
    if (view === "co" && (turned || pulledBack) && !steering()) {
      pulledBack = false;
      applyView();
    }
    wake();
  };
  const poseCue = (gap) => {
    const { start, direction, english, vertical } = aimLine;
    const side = new THREE.Vector3(-direction.z, 0, direction.x);
    const shaft = direction.clone().setY(-0.11).normalize();
    cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaft);
    cue.position
      .copy(start)
      .addScaledVector(side, (english / 5) * R * 0.6)
      .addScaledVector(shaft, -(R + gap));
    cue.position.y += (vertical / 5) * R * 0.6;
  };

  // ---- Máy quay ----
  const focus = new THREE.Vector3(),
    goal = { focus: new THREE.Vector3(), yaw: 0, pitch: 0.6, distance: 4 },
    now = { yaw: 0, pitch: 0.6, distance: 4 };
  let view = "toan",
    // Cơ vừa đánh thì máy quay lùi ra để thấy đủ ba băng.
    pulledBack = false,
    zoom = 1,
    settled = false;
  const corners = [-1, 1].flatMap((x) =>
    [-1, 1].map(
      (z) =>
        new THREE.Vector3(
          x * (L / 2 + RAIL_OUTER + 0.1),
          0.03,
          z * (W / 2 + RAIL_OUTER + 0.1),
        ),
    ),
  );
  const offset = (yaw, pitch, distance) =>
    new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ).multiplyScalar(distance);
  const probe = new THREE.PerspectiveCamera();
  /** Khoảng cách và tâm nhìn để cả bàn cùng hàng số lọt vừa khung hình. */
  const fit = (yaw, pitch) => {
    probe.fov = camera.fov;
    probe.aspect = camera.aspect;
    probe.updateProjectionMatrix();
    const center = new THREE.Vector3();
    const pixels = canvas.clientHeight || 600;
    let distance = 4;
    for (let round = 0; round < 6; round++) {
      let low = 1.2,
        high = 16;
      for (let i = 0; i < 18; i++) {
        distance = (low + high) / 2;
        probe.position.copy(center).add(offset(yaw, pitch, distance));
        probe.lookAt(center);
        probe.updateMatrixWorld();
        const seen = corners.map((c) => c.clone().project(probe));
        const wide =
            Math.max(...seen.map((p) => p.x)) -
            Math.min(...seen.map((p) => p.x)),
          tall =
            Math.max(...seen.map((p) => p.y)) -
            Math.min(...seen.map((p) => p.y));
        if (
          wide > 1.94 ||
          tall > 1.96 - (2 * (CLEAR.top + CLEAR.bottom)) / pixels
        )
          low = distance;
        else high = distance;
      }
      // Dời tâm nhìn để phần trống trên và dưới bằng nhau.
      const ys = corners.map((c) => c.clone().project(probe).y);
      const drift =
        (Math.max(...ys) + Math.min(...ys)) / 2 +
        (CLEAR.top - CLEAR.bottom) / pixels;
      const up = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      center.addScaledVector(
        up,
        (drift * distance * Math.tan((camera.fov * Math.PI) / 360)) /
          Math.max(0.35, Math.sin(pitch)),
      );
    }
    return { center, distance };
  };
  const applyView = () => {
    // Khung càng vuông thì nhìn càng cao để bàn chiếm hết chiều đứng.
    const tilt = Math.max(0.72, Math.min(1.02, 1.5 - camera.aspect * 0.42));
    // Màn hình dọc thì nhìn dọc bàn, nếu nhờ vậy mà bàn to hơn.
    const upright =
      camera.aspect < 1.1 &&
      fit(Math.PI / 2, 0.92).distance < fit(0, tilt).distance;
    if (view === "co" && aimLine && !pulledBack) {
      const { start, direction } = aimLine;
      goal.yaw = Math.atan2(-direction.x, -direction.z);
      goal.pitch = upright ? 0.5 : 0.42;
      goal.focus.copy(start).addScaledVector(direction, 0.55).setY(0);
      goal.distance = upright ? 2.9 : 2.35;
    } else {
      const top = view === "tren";
      goal.yaw = upright ? Math.PI / 2 : 0;
      goal.pitch = top ? 1.5 : upright ? 0.92 : tilt;
      const { center, distance } = fit(goal.yaw, goal.pitch);
      goal.focus.copy(center);
      goal.distance = distance;
    }
    // Quay theo đường ngắn hơn.
    while (goal.yaw - now.yaw > Math.PI) goal.yaw -= Math.PI * 2;
    while (goal.yaw - now.yaw < -Math.PI) goal.yaw += Math.PI * 2;
    wake();
  };
  const setView = (next) => {
    view = next;
    pulledBack = false;
    zoom = 1;
    applyView();
  };
  const moveCamera = (dt) => {
    const to = { ...goal, distance: goal.distance / zoom };
    const keys = ["yaw", "pitch", "distance"];
    const change = keys.reduce(
      (sum, key) => sum + Math.abs(to[key] - now[key]),
      focus.distanceTo(goal.focus),
    );
    // Gần tới nơi thì chốt hẳn, để bản vẽ nhẹ dùng lại được ảnh bàn đã vẽ.
    const jump = !settled || reducedMotion.matches || change <= 0.0008;
    const step = jump ? 1 : 1 - Math.exp(-dt * 7);
    settled = true;
    focus.lerp(goal.focus, step);
    for (const key of keys)
      now[key] = jump ? to[key] : now[key] + (to[key] - now[key]) * step;
    camera.position.copy(focus).add(offset(now.yaw, now.pitch, now.distance));
    camera.lookAt(focus);
    return change > 0.0008;
  };
  /** Nhãn ở xa vẫn đọc được: kích thước chỉ giảm một nửa so với phối cảnh. */
  const scaleLabels = () => {
    const perPixel =
      (2 * Math.tan((camera.fov * Math.PI) / 360)) /
      (canvas.clientHeight || 600);
    const floor = canvas.clientWidth < 520 ? 21 : 25;
    for (const group of [labels, marks, overlay])
      group.traverse((item) => {
        if (!item.isSprite) return;
        const distance = camera.position.distanceTo(item.position);
        const { size, ratio } = item.userData;
        const least = (floor * size) / 0.115;
        const height = Math.max(size, least * perPixel * distance);
        item.scale.set(height * ratio, height, 1);
      });
  };

  // ---- Chạy cú đánh ----
  let play = null,
    // ca: cả đường, để lại sau cú đánh · theo: đuôi ngắn bám sau bi · tat
    trailMode = "ca";
  /** Đuôi của kiểu "theo" dài bằng quãng bi chủ đi trong ngần này giây. */
  const TAIL = 0.35;
  const setTrail = (mode) => {
    trailMode = mode;
    if (!play && mode !== "ca") trail = swap(trail, null);
    wake();
  };
  const stop = () => {
    play = null;
    if (trailMode !== "ca") trail = swap(trail, null);
    wake();
  };
  /**
   * @param {Object} shot kết quả engine
   * @param {{decidedAt:number,onDecided:Function,onDone:Function}} options
   */
  const run = (shot, { decidedAt, onDecided, onDone, speed = 1 }) => {
    trail = swap(trail, null);
    setSight(null);
    const points = timedCuePath(shot).map((p) => ({
      ...toWorld(p),
      time: p.time,
    }));
    const line = ribbon(points, 0.011, 0.003, 0xffffff, 0.8);
    line.geometry.setDrawRange(0, 0);
    const group = new THREE.Group();
    group.add(line);
    trail = swap(trail, group);
    play = {
      shot,
      line,
      time: 0,
      strike: aimLine && !reducedMotion.matches ? 0.75 : 0,
      hits: 0,
      event: 0,
      total: shot.durationMs / 1000,
      decidedAt,
      onDecided,
      onDone,
      speed,
    };
    ray?.traverse((o) => o.material && (o.material.opacity *= 0.45));
    if (reducedMotion.matches) play.time = play.total;
    wake();
  };
  const advance = (dt) => {
    if (play.strike > 0) {
      play.strike = Math.max(0, play.strike - dt);
      const t = 1 - play.strike / 0.75;
      // Kéo cơ ra chậm rồi đẩy tới, đầu tẩy chạm bi đúng lúc bi chạy.
      const gap =
        t < 0.7
          ? 0.05 + Math.sin((t / 0.7) * (Math.PI / 2)) * 0.13
          : 0.18 * (1 - ((t - 0.7) / 0.3) ** 2);
      poseCue(gap);
      if (play.strike === 0 && view === "co") {
        pulledBack = true;
        applyView();
      }
      return;
    }
    const { shot } = play;
    play.time = Math.min(play.total, play.time + dt * play.speed);
    setBalls(framePositions(interpolateShot(shot.frames, play.time)), true);
    if (play.time > 0.25) cue.visible = false;
    const { stamps } = play.line.userData;
    const reached = (time) => {
      const index = stamps.findIndex((stamp) => stamp > time);
      return Math.max(0, (index < 0 ? stamps.length : index) - 1);
    };
    const head = trailMode === "tat" ? 0 : reached(play.time),
      tail =
        trailMode === "theo" ? Math.min(head, reached(play.time - TAIL)) : 0;
    play.line.geometry.setDrawRange(tail * 6, (head - tail) * 6);
    for (; play.event < shot.events.length; play.event++) {
      const event = shot.events[play.event];
      if (event.time > play.time) break;
      onHit(event);
      if (event.type === "cushion" && event.ball === 0 && play.hits < 3) {
        play.hits++;
        if (trailMode === "ca") trail.add(hitMark(play.hits, event.at));
      }
    }
    if (play.onDecided && play.time >= play.decidedAt) {
      const { onDecided } = play;
      play.onDecided = null;
      onDecided();
      if (!play) return;
    }
    if (play.time >= play.total) {
      const { onDone } = play;
      play = null;
      if (trailMode !== "ca") trail = swap(trail, null);
      onDone?.();
    }
  };

  /** Máy yếu thì giảm độ nét một lần, thay vì để hình giật. */
  let slowFrames = 0,
    sharpest = 2;
  const watchSpeed = (dt) => {
    if (sharpest === 1) return;
    slowFrames = Math.max(0, slowFrames + (dt > 0.045 ? 1 : -1));
    if (slowFrames < 12) return;
    sharpest = 1;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.map?.dispose();
    lamp.shadow.map = null;
    fitCanvas();
  };

  // ---- Vòng vẽ: chỉ chạy khi có gì đổi, để máy không nóng ----
  function tick(time) {
    if (disposed) return;
    // Máy yếu thì bỏ bớt khung hình chứ không để bi chạy chậm lại.
    const dt = Math.min(0.25, Math.max(0, (time - previous) / 1000) || 0);
    previous = time;
    dirty = false;
    let moving = false;
    if (!lost && !document.hidden) {
      // `raf` còn khác 0 trong lúc vẽ, nên wake() ở đây chỉ đánh dấu cần vẽ
      // tiếp chứ không đặt thêm một vòng vẽ thứ hai.
      if (play) advance(dt);
      if (disposed) return;
      moving = moveCamera(dt);
      scaleLabels();
      renderer.render(scene, camera);
      moving ||= Boolean(play) || dirty;
      if (moving) watchSpeed(dt);
    }
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  const fitCanvas = () => {
    const width = host.clientWidth,
      height = host.clientHeight;
    if (!width || !height) return false;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, sharpest));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    return true;
  };
  const resize = new ResizeObserver(() => fitCanvas() && applyView());
  resize.observe(host);
  const onVisible = () => !document.hidden && wake();
  document.addEventListener("visibilitychange", onVisible);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    lost = true;
    // Trình duyệt thường trả lại ngay; không thì trang chuyển sang bản vẽ nhẹ.
    clearTimeout(rescue);
    rescue = setTimeout(() => lost && !disposed && onFail(), 1500);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    clearTimeout(rescue);
    wake();
  });

  // ---- Thao tác ----
  let movable = [],
    aimable = false,
    // Chạm vào mặt nỉ để ngắm tới đó; cầm bút thì chạm là vẽ.
    pointing = false,
    pen = false;
  const setInput = (options) => {
    movable = options.balls || [];
    aimable = Boolean(options.aim);
    pointing = Boolean(options.point);
    canvas.classList.toggle("is-aimable", aimable);
  };
  const setPen = (on) => {
    pen = Boolean(on);
    canvas.classList.toggle("is-pen", pen);
  };
  /** Đang kéo hướng ngắm thì máy quay đứng yên, kẻo bàn xoay dưới ngón tay. */
  const steering = () => ["aim", "point", "contact"].includes(grab?.kind);
  const raycaster = new THREE.Raycaster(),
    pointer = new THREE.Vector2(),
    plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const aimRay = (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray;
  };
  const ground = (event, height) => {
    plane.constant = -height;
    const hit = aimRay(event).intersectPlane(plane, new THREE.Vector3());
    return hit && toPercent(hit);
  };
  const pixelsTo = (event, position) => {
    const rect = canvas.getBoundingClientRect();
    const p = position.clone().project(camera);
    return Math.hypot(
      ((p.x + 1) / 2) * rect.width - (event.clientX - rect.left),
      ((1 - p.y) / 2) * rect.height - (event.clientY - rect.top),
    );
  };
  /** Vật dưới con trỏ: đĩa điểm đánh trước, rồi tới bi dời được. */
  const pick = (event) => {
    if (pen) {
      const spot = ground(event, 0);
      const margin = { x: 5, y: 10 };
      return spot &&
        spot.x > -margin.x &&
        spot.x < 100 + margin.x &&
        spot.y > -margin.y &&
        spot.y < 100 + margin.y
        ? { kind: "pen" }
        : null;
    }
    if (play) return null;
    const handle = marks.children.find((m) => m.userData.role === "aim");
    if (aimable && handle && pixelsTo(event, handle.position) < PICK_PIXELS)
      return { kind: "aim" };
    const near = movable
      .map((id) => ({ id, d: pixelsTo(event, balls[id].position) }))
      .sort((a, b) => a.d - b.d)[0];
    const grip = gripSpot ? pixelsTo(event, gripSpot) : Infinity;
    if (pointing && grip < PICK_PIXELS && grip < (near?.d ?? Infinity))
      return { kind: "contact", from: ground(event, 0) };
    if (near && near.d < PICK_PIXELS) return { kind: "ball", id: near.id };
    if (!pointing) return null;
    const spot = ground(event, 0);
    return spot && spot.x > 0 && spot.x < 100 && spot.y > 0 && spot.y < 100
      ? { kind: "point" }
      : null;
  };
  const touches = new Map();
  let grab = null,
    pinch = 0;
  const report = (event, done) => {
    if (grab.kind === "pen" || grab.kind === "point") {
      const point = ground(event, 0);
      if (!point) {
        if (done && grab.kind === "pen") onPen(null, "end");
        return;
      }
      if (grab.kind === "point") onPoint(point, done);
      else {
        onPen(point, done ? "end" : grab.begun ? "move" : "start");
        grab.begun = true;
      }
    } else if (grab.kind === "contact") {
      const point = ground(event, 0);
      if (!point || !grab.from) return;
      const { from } = grab;
      onContact({ x: point.x - from.x, y: point.y - from.y }, !grab.begun);
      grab.begun = true;
    } else if (grab.kind === "aim") {
      const point = ground(event, 0.1);
      if (point) onAimDrag(point, done);
    } else {
      const point = ground(event, R);
      if (point)
        onBallDrag(
          grab.id,
          {
            x: Math.max(1.3, Math.min(98.7, point.x)),
            y: Math.max(2.4, Math.min(97.6, point.y)),
          },
          done,
        );
    }
  };
  // Chạm trúng bi hoặc điểm đánh thì chặn cuộn trang; chỗ khác vẫn cuộn được.
  canvas.addEventListener(
    "touchstart",
    (event) => {
      if (event.touches.length > 1 || pick(event.touches[0]))
        event.preventDefault();
    },
    { passive: false },
  );
  canvas.addEventListener("pointerdown", (event) => {
    touches.set(event.pointerId, event);
    canvas.setPointerCapture(event.pointerId);
    if (touches.size > 1) {
      // Đặt ngón thứ hai để phóng thì bỏ nét vừa chớm vẽ.
      if (grab?.kind === "pen") onPen(null, "cancel");
      grab = null;
      pinch = 0;
      return;
    }
    grab = pick(event) || { kind: "turn", x: event.clientX, y: event.clientY };
    canvas.classList.toggle("is-grabbing", true);
    if (grab.kind === "pen" || grab.kind === "point") report(event, false);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!touches.has(event.pointerId)) {
      if (event.pointerType === "mouse")
        canvas.style.cursor =
          { point: "crosshair", undefined: "" }[pick(event)?.kind] ?? "grab";
      return;
    }
    touches.set(event.pointerId, event);
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      const spread = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) zoom = Math.max(0.7, Math.min(2.6, (zoom * spread) / pinch));
      pinch = spread;
      wake();
      return;
    }
    if (!grab) return;
    if (grab.kind !== "turn") {
      report(event, false);
      return;
    }
    goal.yaw -= (event.clientX - grab.x) * 0.006;
    goal.pitch = Math.max(
      0.16,
      Math.min(1.5, goal.pitch + (event.clientY - grab.y) * 0.005),
    );
    grab.x = event.clientX;
    grab.y = event.clientY;
    wake();
  });
  const release = (event) => {
    if (!touches.delete(event.pointerId)) return;
    if (grab && grab.kind !== "turn" && event.type === "pointerup")
      report(event, true);
    else if (grab?.kind === "pen") onPen(null, "cancel");
    const aimed = steering();
    grab = null;
    pinch = 0;
    canvas.classList.toggle("is-grabbing", false);
    if (aimed && view === "co") applyView();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener(
    "wheel",
    (event) => {
      // Lăn chuột thường để cuộn trang; giữ Ctrl hoặc chụm hai ngón để phóng.
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoom = Math.max(
        0.7,
        Math.min(2.6, zoom * Math.exp(-event.deltaY * 0.0022)),
      );
      wake();
    },
    { passive: false },
  );

  canvas.addEventListener("keydown", (event) => {
    const turn = { ArrowLeft: 0.12, ArrowRight: -0.12 }[event.key];
    const tilt = { ArrowUp: 0.08, ArrowDown: -0.08 }[event.key];
    const scale = { "+": 1.15, "=": 1.15, "-": 1 / 1.15 }[event.key];
    if (!turn && !tilt && !scale) return;
    event.preventDefault();
    if (turn) goal.yaw += turn;
    if (tilt) goal.pitch = Math.max(0.16, Math.min(1.5, goal.pitch + tilt));
    if (scale) zoom = Math.max(0.7, Math.min(2.6, zoom * scale));
    wake();
  });

  return {
    canvas,
    /** Đang dùng bản vẽ nhẹ bằng Canvas thay cho WebGL. */
    isSoft: Boolean(renderer.isSoft),
    setBalls,
    setLook,
    setStrokes,
    setPointer,
    setPen,
    setNumbers,
    setMarks,
    setRay,
    setGhost,
    setSight,
    setTrail,
    setTarget,
    setCue,
    setView,
    setInput,
    zoomBy(factor) {
      zoom = Math.max(0.7, Math.min(2.6, zoom * factor));
      wake();
    },
    clearTrail: () => {
      trail = swap(trail, null);
    },
    /** Đường của cú trước mờ đi để không lẫn với đường ngắm cú này. */
    fadeTrail() {
      trail?.traverse((o) => o.material && (o.material.opacity *= 0.4));
      wake();
    },
    run,
    stop,
    /** Nhảy tới lúc bi dừng; vẫn báo kết quả như chạy hết. */
    skip() {
      if (!play) return;
      play.strike = 0;
      play.time = play.total;
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(rescue);
      resize.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      disposeTree(scene);
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
