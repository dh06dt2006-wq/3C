/**
 * Dựng hình bàn carom, bi và cơ bằng Three.js. Kích thước tính theo mét, mặt nỉ
 * ở y = 0, gốc tọa độ giữa bàn. Dùng chung cho Bàn 3D và trang Đánh tự do.
 */
import { ballSurfacePixels } from "./ball-surface.mjs";
import { DIAMOND_INSET } from "./boso-solver.mjs";
import { TABLE_WORLD } from "./replay-model.mjs";

const L = TABLE_WORLD.length,
  W = TABLE_WORLD.width,
  R = TABLE_WORLD.radius;
/** Mép ngoài của thành gỗ và độ cao mặt gỗ. */
export const RAIL_OUTER = 0.165;
export const RAIL_TOP = 0.048;
export const FLOOR = -0.79;
/** Mặt cắt [cách mép băng, độ cao] từ trong ra ngoài; bản vẽ nhẹ dùng chung. */
export const CUSHION_PROFILE = [
  [0.022, 0.0],
  [0.006, 0.026],
  [0.001, 0.033],
  [0.0, 0.037],
  [0.002, 0.0405],
  [0.008, 0.0425],
  [0.05, 0.0455],
];
export const WOOD_PROFILE = [
  [0.05, 0.043],
  [0.0505, 0.0465],
  [0.053, RAIL_TOP],
  [RAIL_OUTER - 0.012, RAIL_TOP],
  [RAIL_OUTER - 0.004, RAIL_TOP - 0.003],
  [RAIL_OUTER, RAIL_TOP - 0.011],
  [RAIL_OUTER, -0.035],
  [RAIL_OUTER - 0.006, -0.043],
];
export const APRON_PROFILE = [
  [RAIL_OUTER - 0.006, -0.043],
  [RAIL_OUTER - 0.022, -0.05],
  [RAIL_OUTER - 0.03, -0.17],
  [RAIL_OUTER - 0.05, -0.185],
  [-0.2, -0.185],
];
/** Bốn thành bàn: hàm đổi (cách mép băng, vị trí dọc 0–1) thành (x, z). */
export const TABLE_SIDES = [
  (d, t) => [(t * 2 - 1) * (L / 2 + d), -(W / 2 + d)],
  (d, t) => [L / 2 + d, (t * 2 - 1) * (W / 2 + d)],
  (d, t) => [(1 - t * 2) * (L / 2 + d), W / 2 + d],
  (d, t) => [-(L / 2 + d), (1 - t * 2) * (W / 2 + d)],
];
export const LEG_SPOTS = [-1.12, 1.12].flatMap((x) =>
  [-0.5, 0.5].map((z) => [x, z]),
);
export const BALL_COLORS = { cue: 0xfff8e7, one: 0xffcd25, two: 0xcf2434 };

/** Số giả ngẫu nhiên cố định để vân gỗ và nỉ không đổi giữa các lần mở. */
function noise(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}
function canvasTexture(THREE, size, paint) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = size;
  paint(canvas.getContext("2d"), ...size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
const woodTexture = (THREE) =>
  canvasTexture(THREE, [1024, 256], (pen, width, height) => {
    const random = noise(11);
    pen.fillStyle = "#65361f";
    pen.fillRect(0, 0, width, height);
    for (let i = 0; i < 260; i++) {
      const y = random() * height,
        sway = 2 + random() * 7,
        phase = random() * Math.PI * 2;
      pen.strokeStyle =
        random() < 0.55
          ? `rgba(34, 14, 7, ${0.06 + random() * 0.18})`
          : `rgba(168, 100, 58, ${0.04 + random() * 0.12})`;
      pen.lineWidth = 0.6 + random() * 2.2;
      pen.beginPath();
      // Vân lặp đúng một chu kỳ để nối liền khi trải dọc thành bàn.
      for (let x = 0; x <= width; x += 32)
        pen.lineTo(x, y + Math.sin((x / width) * Math.PI * 2 + phase) * sway);
      pen.stroke();
    }
  });
const clothTexture = (THREE) =>
  canvasTexture(THREE, [256, 256], (pen, width, height) => {
    const random = noise(5);
    const image = pen.createImageData(width, height);
    for (let i = 0; i < image.data.length; i += 4) {
      const tone = 226 + random() * 29;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = tone;
      image.data[i + 3] = 255;
    }
    pen.putImageData(image, 0, 0);
  });

/**
 * Kéo một mặt cắt chạy quanh bàn, bốn góc ghép chéo 45°.
 * @param {number[][]} profile các điểm [cách mép băng, độ cao], từ trong ra ngoài
 */
function ring(THREE, profile, repeat = 1) {
  const position = [],
    uv = [],
    index = [];
  TABLE_SIDES.forEach((at, side) => {
    const span = side % 2 ? W : L;
    const base = position.length / 3;
    let across = 0;
    profile.forEach(([d, h], i) => {
      if (i) across += Math.hypot(d - profile[i - 1][0], h - profile[i - 1][1]);
      for (const t of [0, 1]) {
        const [x, z] = at(d, t);
        position.push(x, h, z);
        uv.push(
          ((t - 0.5) * (span + 2 * d) * repeat) / 1.6 + side * 0.37,
          across * repeat * 2.2,
        );
      }
    });
    for (let i = 0; i < profile.length - 1; i++) {
      const a = base + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(position, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Vị trí mọi nút trên thành gỗ, đơn vị mét. */
export function diamondPoints() {
  const points = [];
  for (let i = 1; i < 8; i++)
    for (const side of [-1, 1])
      points.push([(i / 8 - 0.5) * L, side * (W / 2 + DIAMOND_INSET)]);
  for (let i = 1; i < 4; i++)
    for (const side of [-1, 1])
      points.push([side * (L / 2 + DIAMOND_INSET), (i / 4 - 0.5) * W]);
  return points;
}

/** @returns {{group: THREE.Group, setCloth: (color: number) => void}} */
export function buildTable(THREE, { cloth = 0x1c5fb8 } = {}) {
  const group = new THREE.Group();
  const add = (geometry, material, { cast = true, receive = true } = {}) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    group.add(mesh);
    return mesh;
  };
  const grain = woodTexture(THREE);
  const wood = new THREE.MeshPhysicalMaterial({
    map: grain,
    roughness: 0.42,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
    flatShading: true,
  });
  const dark = new THREE.MeshStandardMaterial({
    map: grain,
    color: 0xe6d6cc,
    roughness: 0.6,
    flatShading: true,
  });
  const weave = clothTexture(THREE);
  const flat = new THREE.MeshStandardMaterial({
    map: weave,
    roughness: 0.96,
  });
  const cushion = new THREE.MeshStandardMaterial({
    map: weave,
    roughness: 0.92,
  });
  // Băng sẫm hơn mặt nỉ một chút để mép băng hiện rõ khi nhìn từ trên.
  const setCloth = (color) => {
    flat.color.setHex(color);
    cushion.color.setHex(color).multiplyScalar(0.72);
  };
  setCloth(cloth);
  const bed = new THREE.PlaneGeometry(L + 0.06, W + 0.06);
  bed.rotateX(-Math.PI / 2);
  const bedUv = bed.attributes.uv;
  for (let i = 0; i < bedUv.count; i++)
    bedUv.setXY(i, bedUv.getX(i) * 24, bedUv.getY(i) * 12);
  add(bed, flat, { cast: false });
  add(ring(THREE, CUSHION_PROFILE, 8), cushion);
  add(ring(THREE, WOOD_PROFILE), wood);
  add(ring(THREE, APRON_PROFILE), dark);
  const pearl = new THREE.MeshStandardMaterial({
    color: 0xfff6dd,
    roughness: 0.25,
    emissive: 0xfff0c8,
    emissiveIntensity: 0.18,
  });
  const dot = new THREE.CircleGeometry(0.0085, 20);
  dot.rotateX(-Math.PI / 2);
  for (const [x, z] of diamondPoints())
    add(dot, pearl, { cast: false }).position.set(x, RAIL_TOP + 0.0006, z);
  const height = -0.18 - FLOOR;
  const leg = new THREE.CylinderGeometry(0.085, 0.062, height, 4, 1);
  leg.rotateY(Math.PI / 4);
  const foot = new THREE.CylinderGeometry(0.05, 0.055, 0.03, 24);
  const steel = new THREE.MeshStandardMaterial({
    color: 0xb9bec4,
    roughness: 0.3,
    metalness: 0.9,
  });
  for (const [x, z] of LEG_SPOTS) {
    add(leg, dark).position.set(x, -0.18 - height / 2, z);
    add(foot, steel).position.set(x, FLOOR + 0.015, z);
  }
  // Sàn tối dần ra ngoài để bàn tan vào nền trang, không thấy mép.
  const pool = canvasTexture(THREE, [512, 512], (pen, width) => {
    const glow = pen.createRadialGradient(256, 256, 30, 256, 256, width / 2);
    glow.addColorStop(0, "rgba(74, 66, 52, 1)");
    glow.addColorStop(0.5, "rgba(34, 38, 31, 0.85)");
    glow.addColorStop(1, "rgba(8, 28, 21, 0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, width, width);
  });
  const ground = new THREE.CircleGeometry(4.2, 64);
  ground.rotateX(-Math.PI / 2);
  const floor = add(
    ground,
    new THREE.MeshStandardMaterial({
      map: pool,
      transparent: true,
      roughness: 0.85,
    }),
    { cast: false },
  );
  floor.position.y = FLOOR;
  // Sàn trong suốt ở rìa nên phải vẽ trước, nếu không sẽ phủ mờ nhãn số.
  floor.renderOrder = -1;
  group.userData.soft = { kind: "table", cloth: flat, cushion };
  return { group, setCloth };
}

export function buildBall(THREE, id) {
  const color = BALL_COLORS[id];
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
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(R, 48, 32),
    new THREE.MeshPhysicalMaterial({
      map: surface,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    }),
  );
  ball.castShadow = true;
  ball.receiveShadow = true;
  ball.userData.soft = { kind: "ball", color };
  return ball;
}
/** Bóng tiếp xúc mờ dưới bi, giúp bi trông như nằm trên nỉ. */
export function buildContactShadow(THREE) {
  const map = canvasTexture(THREE, [64, 64], (pen) => {
    const fade = pen.createRadialGradient(32, 32, 2, 32, 32, 32);
    fade.addColorStop(0, "rgba(0, 0, 0, 0.62)");
    fade.addColorStop(0.45, "rgba(0, 0, 0, 0.28)");
    fade.addColorStop(1, "rgba(0, 0, 0, 0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
  });
  const geometry = new THREE.PlaneGeometry(R * 3.2, R * 3.2);
  geometry.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  shadow.position.y = 0.0008;
  shadow.userData.soft = { kind: "shadow" };
  return shadow;
}
/** Cây cơ; gốc tọa độ ở đầu tẩy, thân chạy về phía −Y. */
export function buildCue(THREE) {
  const cue = new THREE.Group();
  const part = (top, bottom, length, y, material) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(top, bottom, length, 24),
      new THREE.MeshPhysicalMaterial({ roughness: 0.35, ...material }),
    );
    mesh.position.y = y - length / 2;
    mesh.castShadow = true;
    mesh.userData.soft = { kind: "rod", top, bottom, length };
    cue.add(mesh);
  };
  part(0.0056, 0.0058, 0.005, 0, { color: 0x2f6fb0, roughness: 0.95 });
  part(0.0058, 0.006, 0.012, -0.005, { color: 0xf7f3e6 });
  part(0.006, 0.0105, 0.67, -0.017, { color: 0xe3bf86, clearcoat: 0.6 });
  part(0.0108, 0.0108, 0.014, -0.687, { color: 0xd9b25a, metalness: 0.8 });
  part(0.0106, 0.0135, 0.3, -0.701, { color: 0x3a1c12, clearcoat: 0.8 });
  part(0.0135, 0.0148, 0.24, -1.001, { color: 0x15181a, roughness: 0.9 });
  part(0.0148, 0.0152, 0.16, -1.241, { color: 0x3a1c12, clearcoat: 0.8 });
  return cue;
}
/** Ánh sáng phản chiếu lên bi và gỗ: vài tấm đèn trên trần, không cần file ảnh. */
export function buildEnvironment(THREE, renderer) {
  // Bản vẽ nhẹ tự tô sáng, không dùng ảnh phản chiếu.
  if (renderer.isSoft) return { texture: null, dispose() {} };
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0c1512);
  const panel = (x, y, z, width, depth, power) => {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.08, depth),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1, 0.95, 0.86).multiplyScalar(power),
      }),
    );
    lamp.position.set(x, y, z);
    room.add(lamp);
  };
  panel(0, 4, 0, 6, 1.1, 9);
  panel(-5, 2.2, 3, 0.8, 3, 1.6);
  panel(5, 2.2, -3, 0.8, 3, 1.6);
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.03);
  room.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
  generator.dispose();
  return target;
}
export function disposeTree(root) {
  const seen = new Set();
  root.traverse((object) => {
    for (const item of [object.geometry, object.material].flat()) {
      if (!item || seen.has(item)) continue;
      seen.add(item);
      item.map?.dispose();
      item.dispose();
    }
  });
}
