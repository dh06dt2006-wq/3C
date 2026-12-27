/**
 * Vẽ cảnh bàn carom 3D bằng Canvas 2D, dùng khi trình duyệt không có WebGL
 * hoặc chỉ có WebGL chạy bằng CPU (laptop tắt tăng tốc đồ họa, máy ảo, remote).
 *
 * Nhận đúng cảnh Three.js mà WebGLRenderer nhận, nên máy quay, kéo thả và hoạt
 * cảnh không phải viết lại. Không có bộ đệm độ sâu: thứ tự vẽ dựa vào việc bàn
 * là một cái khay lồi — thành phía xa, rồi vật trong lòng bàn, rồi thành phía gần.
 */
import { TABLE_WORLD } from "./replay-model.mjs";
import {
  APRON_PROFILE,
  CUSHION_PROFILE,
  FLOOR,
  LEG_SPOTS,
  RAIL_OUTER,
  RAIL_TOP,
  TABLE_SIDES,
  WOOD_PROFILE,
  diamondPoints,
} from "./table-mesh.mjs";

const { length: L, width: W, radius: R } = TABLE_WORLD;
const NEAR = 0.03;
/** Hướng tới đèn, cùng chỗ với đèn của bản WebGL. */
const SUN = [0.5, 3.4, 0.7].map((v) => v / Math.hypot(0.5, 3.4, 0.7));
const OUTWARD = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const WOOD = [128, 60, 32];
const APRON = [70, 32, 18];
const SPOTS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const SPOT_SIZE = 0.105;

const css = ([r, g, b], alpha = 1) =>
  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
/** Màu một mặt phẳng dưới đèn trần. */
const lit = (color, normal, lift = 0) => {
  const sun = Math.max(
    0,
    normal[0] * SUN[0] + normal[1] * SUN[1] + normal[2] * SUN[2],
  );
  const gain = 0.24 + 0.76 * sun;
  return color.map((v) => Math.min(255, v * gain + lift * sun));
};

/**
 * Cắt đa giác ở mặt phẳng ngay trước máy quay.
 * @param {number[][]} points tọa độ thuần nhất [X, Y, w]
 */
export function clipNear(points, near = NEAR) {
  const kept = [];
  points.forEach((b, i) => {
    const a = points[(i + points.length - 1) % points.length];
    if (a[2] >= near !== b[2] >= near) {
      const t = (near - a[2]) / (b[2] - a[2]);
      kept.push(a.map((v, k) => v + (b[k] - v) * t));
    }
    if (b[2] >= near) kept.push(b);
  });
  return kept;
}
/** Thành bàn nằm giữa máy quay và mặt nỉ, nên phải vẽ sau các bi. */
export function isNearSide(side, eye) {
  const [nx, nz] = OUTWARD[side];
  return eye.x * nx + eye.z * nz > (nx ? L : W) / 2;
}

export function createSoftRenderer(THREE, canvas) {
  const pen = canvas.getContext("2d", { alpha: false });
  if (!pen) return null;
  const back = document.createElement("canvas");
  const backPen = back.getContext("2d", { alpha: false });
  const matrix = new THREE.Matrix4(),
    eye = new THREE.Vector3(),
    point = new THREE.Vector3(),
    other = new THREE.Vector3(),
    turn = new THREE.Matrix4();
  let width = 1,
    height = 1,
    ratio = 1,
    focal = 1,
    backKey = "",
    e = matrix.elements;

  // ---- Chiếu điểm ----
  const project = (x, y, z) => [
    e[0] * x + e[4] * y + e[8] * z + e[12],
    e[1] * x + e[5] * y + e[9] * z + e[13],
    e[3] * x + e[7] * y + e[11] * z + e[15],
  ];
  const flat = ([x, y, w]) => [
    ((x / w + 1) / 2) * width,
    ((1 - y / w) / 2) * height,
  ];
  /** Chỗ trên màn hình và số px ứng với một mét ở đó; null nếu sau lưng máy. */
  const spot = (x, y, z) => {
    const p = project(x, y, z);
    if (p[2] < NEAR) return null;
    const [sx, sy] = flat(p);
    return { x: sx, y: sy, metre: focal / p[2], depth: p[2] };
  };
  const trace = (ctx, points) => {
    const shown = clipNear(points.map((p) => project(...p)));
    if (shown.length < 3) return false;
    shown.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...flat(p)));
    ctx.closePath();
    return true;
  };
  const face = (ctx, points, fill, seam = true) => {
    ctx.beginPath();
    if (!trace(ctx, points)) return;
    ctx.fillStyle = fill;
    ctx.fill();
    // Viền cùng màu che khe hở răng cưa giữa hai mặt kề nhau.
    if (!seam) return;
    ctx.strokeStyle = fill;
    ctx.lineWidth = ratio * 0.8;
    ctx.stroke();
  };
  const disc = (x, y, z, radius, steps = 24) =>
    Array.from({ length: steps }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      return [x + Math.cos(a) * radius, y, z + Math.sin(a) * radius];
    });
  const segment = (ctx, a, b) => {
    const ends = [project(...a), project(...b)];
    if (ends[0][2] < NEAR && ends[1][2] < NEAR) return;
    for (const i of [0, 1])
      if (ends[i][2] < NEAR) {
        const o = ends[1 - i],
          t = (NEAR - o[2]) / (ends[i][2] - o[2]);
        ends[i] = o.map((v, k) => v + (ends[i][k] - v) * t);
      }
    ctx.moveTo(...flat(ends[0]));
    ctx.lineTo(...flat(ends[1]));
  };

  // ---- Bàn ----
  /** Một thành bàn theo mặt cắt; bỏ những mặt quay lưng về máy. */
  const drawProfile = (ctx, side, profile, color, { sheen = 0 } = {}) => {
    const at = TABLE_SIDES[side],
      [nx, nz] = OUTWARD[side];
    for (let i = 0; i < profile.length - 1; i++) {
      const [d1, h1] = profile[i],
        [d2, h2] = profile[i + 1];
      const size = Math.hypot(h2 - h1, d2 - d1) || 1;
      const out = (h1 - h2) / size,
        up = (d2 - d1) / size;
      const normal = [nx * out, up, nz * out];
      const [mx, mz] = at(d1, 0.5);
      const facing =
        normal[0] * (eye.x - mx) +
        normal[1] * (eye.y - h1) +
        normal[2] * (eye.z - mz);
      if (facing <= 0) continue;
      const corner = (d, h, t) => {
        const [x, z] = at(d, t);
        return [x, h, z];
      };
      face(
        ctx,
        [
          corner(d1, h1, 0),
          corner(d1, h1, 1),
          corner(d2, h2, 1),
          corner(d2, h2, 0),
        ],
        css(lit(color, normal, sheen)),
      );
    }
  };
  /** Vân gỗ: vài sợi chạy dọc thành, đậm nhạt xen kẽ. */
  const drawGrain = (ctx, side) => {
    const at = TABLE_SIDES[side];
    const from = 0.058,
      to = RAIL_OUTER - 0.014;
    for (let i = 0; i < 9; i++) {
      const d = from + ((to - from) * (i + 0.5)) / 9;
      const sway = ((i * 37) % 7) * 0.0009;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const bend = (t) => d + Math.sin(t * 9 + i * 1.7 + side) * sway;
        const [x1, z1] = at(bend(k / 10), k / 10),
          [x2, z2] = at(bend((k + 1) / 10), (k + 1) / 10);
        segment(ctx, [x1, RAIL_TOP, z1], [x2, RAIL_TOP, z2]);
      }
      ctx.strokeStyle =
        i % 3 === 1 ? "rgba(214, 140, 92, 0.16)" : "rgba(30, 10, 4, 0.2)";
      ctx.lineWidth = ratio * (1 + (i % 3) * 0.7);
      ctx.stroke();
    }
    // Cạnh ngoài bắt sáng.
    ctx.beginPath();
    const [x1, z1] = at(RAIL_OUTER - 0.008, 0),
      [x2, z2] = at(RAIL_OUTER - 0.008, 1);
    segment(ctx, [x1, RAIL_TOP, z1], [x2, RAIL_TOP, z2]);
    ctx.strokeStyle = "rgba(255, 214, 178, 0.28)";
    ctx.lineWidth = ratio * 1.4;
    ctx.stroke();
  };
  const drawSide = (ctx, side, cushion, near) => {
    const cloth = () =>
      drawProfile(ctx, side, CUSHION_PROFILE, cushion, { sheen: 8 });
    const wood = () => {
      drawProfile(ctx, side, WOOD_PROFILE, WOOD, { sheen: 4 });
      drawGrain(ctx, side);
      for (const [x, z] of diamondPoints()) {
        const mine =
          Math.sign(x) === OUTWARD[side][0] && Math.abs(x) > L / 2
            ? true
            : Math.sign(z) === OUTWARD[side][1] && Math.abs(z) > W / 2;
        if (mine) face(ctx, disc(x, RAIL_TOP, z, 0.0092, 12), "#fff3d8", false);
      }
    };
    // Phía xa thì gỗ nằm sau cao su; phía gần thì ngược lại.
    if (near) {
      cloth();
      wood();
    } else {
      wood();
      cloth();
    }
  };
  const drawFloor = (ctx) => {
    const middle = spot(0, FLOOR, 0);
    if (!middle) return;
    const flatEye = Math.hypot(eye.x, eye.z) || 1;
    const across = spot(
      (eye.z / flatEye) * 1.4,
      FLOOR,
      (-eye.x / flatEye) * 1.4,
    );
    const away = spot(
      (-eye.x / flatEye) * 1.4,
      FLOOR,
      (-eye.z / flatEye) * 1.4,
    );
    if (!across || !away) return;
    const rx = Math.hypot(across.x - middle.x, across.y - middle.y) * 2.9,
      ry = Math.max(
        ratio * 20,
        Math.hypot(away.x - middle.x, away.y - middle.y) * 3.2,
      );
    ctx.save();
    ctx.translate(middle.x, middle.y);
    ctx.scale(rx, ry);
    const glow = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    glow.addColorStop(0, "rgba(100, 88, 67, 1)");
    glow.addColorStop(0.3, "rgba(86, 78, 60, 0.96)");
    glow.addColorStop(0.68, "rgba(56, 56, 44, 0.85)");
    glow.addColorStop(1, "rgba(8, 28, 21, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  const drawLegs = (ctx) => {
    const spots = [...LEG_SPOTS].sort(
      (a, b) =>
        Math.hypot(eye.x - b[0], eye.z - b[1]) -
        Math.hypot(eye.x - a[0], eye.z - a[1]),
    );
    for (const [x, z] of spots)
      for (const [nx, nz] of OUTWARD) {
        const top = 0.06,
          low = 0.044;
        if (nx * (eye.x - x) + nz * (eye.z - z) <= top) continue;
        const corner = (half, side, y) => [
          x + nx * half - nz * half * side,
          y,
          z + nz * half + nx * half * side,
        ];
        face(
          ctx,
          [
            corner(top, -1, -0.17),
            corner(top, 1, -0.17),
            corner(low, 1, FLOOR),
            corner(low, -1, FLOOR),
          ],
          css(lit(APRON, [nx, 0, nz])),
        );
      }
  };
  const bedPoints = (d = 0.03, y = 0) => [
    [-L / 2 - d, y, -W / 2 - d],
    [L / 2 + d, y, -W / 2 - d],
    [L / 2 + d, y, W / 2 + d],
    [-L / 2 - d, y, W / 2 + d],
  ];
  const drawBed = (ctx, cloth) => {
    const up = [0, 1, 0];
    const base = lit(cloth, up, 23);
    face(ctx, bedPoints(), css(base));
    // Vùng giữa bàn sáng hơn vì ngay dưới đèn.
    const middle = spot(0, 0, 0),
      edge = spot(0, 0, -W / 2) || spot(0, 0, W / 2);
    if (middle && edge) {
      const reach = Math.max(width, height) * 0.5;
      const glow = ctx.createRadialGradient(
        middle.x,
        middle.y,
        1,
        middle.x,
        middle.y,
        reach,
      );
      glow.addColorStop(0, "rgba(255, 255, 255, 0.045)");
      glow.addColorStop(1, "rgba(0, 14, 40, 0.05)");
      face(ctx, bedPoints(), glow, false);
    }
    // Bóng ở chân băng.
    for (const at of TABLE_SIDES)
      for (const [reach, alpha] of [
        [0.034, 0.1],
        [0.018, 0.16],
        [0.006, 0.2],
      ]) {
        const corner = (d, t) => {
          const [x, z] = at(d, t);
          return [x, 0, z];
        };
        face(
          ctx,
          [
            corner(0.03, 0),
            corner(0.03, 1),
            corner(-reach, 1),
            corner(-reach, 0),
          ],
          `rgba(0, 10, 34, ${alpha})`,
          false,
        );
      }
  };
  const drawBack = (ctx, background, cloth, cushion) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    drawFloor(ctx);
    const drop = RAIL_TOP - FLOOR;
    const shade = bedPoints(RAIL_OUTER - 0.02, FLOOR).map(([x, y, z]) => [
      x - (SUN[0] / SUN[1]) * drop,
      y,
      z - (SUN[2] / SUN[1]) * drop,
    ]);
    face(ctx, shade, "rgba(3, 9, 7, 0.55)", false);
    drawLegs(ctx);
    for (let side = 0; side < 4; side++)
      drawProfile(ctx, side, APRON_PROFILE, APRON);
    drawBed(ctx, cloth);
    for (let side = 0; side < 4; side++)
      if (!isNearSide(side, eye)) drawSide(ctx, side, cushion, false);
  };

  // ---- Vật trong lòng bàn ----
  const drawBallShadow = (x, z) => {
    const cx = x - R * 0.2,
      cz = z - R * 0.28,
      reach = R * 1.9;
    const at = spot(cx, 0, cz),
      right = spot(cx + reach, 0, cz),
      front = spot(cx, 0, cz + reach);
    if (!at || !right || !front) return;
    // Hình tròn đơn vị, kéo méo theo phối cảnh của mặt nỉ tại chỗ bi đứng.
    pen.save();
    pen.transform(
      right.x - at.x,
      right.y - at.y,
      front.x - at.x,
      front.y - at.y,
      at.x,
      at.y,
    );
    const fade = pen.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    fade.addColorStop(0, "rgba(0, 8, 26, 0.62)");
    fade.addColorStop(0.45, "rgba(0, 8, 26, 0.36)");
    fade.addColorStop(1, "rgba(0, 8, 26, 0)");
    pen.fillStyle = fade;
    pen.fillRect(-1, -1, 2, 2);
    pen.restore();
  };
  /** Vectơ trong không gian máy quay: x phải, y lên, z về phía mắt. */
  const toView = (v, camera) => {
    const m = camera.matrixWorldInverse.elements;
    return [
      m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
      m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
      m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
    ];
  };
  const drawBall = (ball, camera) => {
    point.setFromMatrixPosition(ball.matrixWorld);
    const at = spot(point.x, point.y, point.z);
    if (!at) return;
    const r = R * at.metre;
    const circle = () => {
      pen.beginPath();
      pen.arc(at.x, at.y, r, 0, Math.PI * 2);
    };
    pen.fillStyle = css(rgb(ball.userData.soft.color));
    circle();
    pen.fill();
    // Bốn chấm đỏ trên bi quay theo bi, nhờ vậy thấy được bi đang lăn.
    pen.fillStyle = "#b5202a";
    for (const dir of SPOTS) {
      other.set(...dir).transformDirection(ball.matrixWorld);
      const [vx, vy, vz] = toView([other.x, other.y, other.z], camera);
      if (vz < 0.06) continue;
      pen.beginPath();
      pen.ellipse(
        at.x + vx * r,
        at.y - vy * r,
        SPOT_SIZE * r * vz,
        SPOT_SIZE * r,
        Math.atan2(-vy, vx),
        0,
        Math.PI * 2,
      );
      pen.fill();
    }
    const [lx, ly, lz] = toView(SUN, camera);
    const shade = pen.createRadialGradient(
      at.x + lx * r * 0.45,
      at.y - ly * r * 0.45,
      r * 0.1,
      at.x,
      at.y,
      r,
    );
    shade.addColorStop(0, "rgba(255, 255, 255, 0.12)");
    shade.addColorStop(0.45, "rgba(0, 0, 0, 0.04)");
    shade.addColorStop(0.8, "rgba(10, 16, 34, 0.26)");
    shade.addColorStop(1, "rgba(6, 12, 30, 0.6)");
    pen.fillStyle = shade;
    circle();
    pen.fill();
    // Đốm đèn phản chiếu nằm giữa hướng đèn và hướng nhìn.
    const half = Math.hypot(lx, ly, lz + 1) || 1;
    const hx = at.x + (lx / half) * r,
      hy = at.y - (ly / half) * r;
    const gleam = pen.createRadialGradient(hx, hy, 0, hx, hy, r * 0.3);
    gleam.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    gleam.addColorStop(0.35, "rgba(255, 255, 255, 0.5)");
    gleam.addColorStop(1, "rgba(255, 255, 255, 0)");
    pen.fillStyle = gleam;
    circle();
    pen.fill();
  };
  /** Cắt một đốt cơ thành nhiều khúc ngắn để xếp trước sau với bi cho đúng. */
  const rodPieces = (mesh) => {
    const { top, bottom, length } = mesh.userData.soft;
    const a = point.set(0, length / 2, 0).applyMatrix4(mesh.matrixWorld);
    const start = [a.x, a.y, a.z];
    const b = point.set(0, -length / 2, 0).applyMatrix4(mesh.matrixWorld);
    const end = [b.x, b.y, b.z];
    const count = Math.max(1, Math.ceil(length / 0.08));
    const along = (t) => start.map((v, i) => v + (end[i] - v) * t);
    const color = rgb(mesh.material.color.getHex());
    return Array.from({ length: count }, (_, i) => ({
      from: along(i / count),
      to: along((i + 1) / count),
      r1: top + ((bottom - top) * i) / count,
      r2: top + ((bottom - top) * (i + 1)) / count,
      color,
    }));
  };
  const drawRod = ({ from, to, r1, r2, color }) => {
    const a = spot(...from),
      b = spot(...to);
    if (!a || !b) return;
    const size = Math.hypot(b.x - a.x, b.y - a.y);
    if (size < 0.01) return;
    const ux = (b.x - a.x) / size,
      uy = (b.y - a.y) / size;
    const w1 = Math.max(ratio * 0.8, r1 * a.metre),
      w2 = Math.max(ratio * 0.8, r2 * b.metre);
    const wide = Math.max(w1, w2);
    const round = pen.createLinearGradient(
      a.x + uy * wide,
      a.y - ux * wide,
      a.x - uy * wide,
      a.y + ux * wide,
    );
    const tone = (gain) => css(color.map((v) => Math.min(255, v * gain)));
    round.addColorStop(0, tone(0.62));
    round.addColorStop(0.35, tone(1.16));
    round.addColorStop(0.6, tone(0.95));
    round.addColorStop(1, tone(0.45));
    // Kéo dài nửa px để hai khúc liền nhau không hở.
    const ex = ux * 0.6,
      ey = uy * 0.6;
    pen.beginPath();
    pen.moveTo(a.x + uy * w1 - ex, a.y - ux * w1 - ey);
    pen.lineTo(b.x + uy * w2 + ex, b.y - ux * w2 + ey);
    pen.lineTo(b.x - uy * w2 + ex, b.y + ux * w2 + ey);
    pen.lineTo(a.x - uy * w1 - ex, a.y + ux * w1 - ey);
    pen.closePath();
    pen.fillStyle = round;
    pen.fill();
  };
  const drawRodShadow = ({ from, to }) => {
    const down = ([x, y, z]) => [
      x - (SUN[0] / SUN[1]) * y,
      0.0005,
      z - (SUN[2] / SUN[1]) * y,
    ];
    segment(pen, down(from), down(to));
  };

  // ---- Hình phẳng, đường, nhãn ----
  const opacityOf = ({ transparent, opacity }) => (transparent ? opacity : 1);
  const colorOf = (material) =>
    material.color ? rgb(material.color.getHex()) : [255, 255, 255];
  /** Tô mọi tam giác thành một khối liền, không lộ khe giữa các tam giác. */
  const drawTriangles = (mesh) => {
    const { geometry, matrixWorld } = mesh;
    const { position } = geometry.attributes,
      { index, drawRange } = geometry;
    const total = index ? index.count : position.count;
    const end = Math.min(total, drawRange.start + drawRange.count);
    const cache = new Map();
    const vertex = (i) => {
      const id = index ? index.getX(i) : i;
      let found = cache.get(id);
      if (!found) {
        point.fromBufferAttribute(position, id).applyMatrix4(matrixWorld);
        found = project(point.x, point.y, point.z);
        cache.set(id, found);
      }
      return found;
    };
    pen.beginPath();
    for (let i = drawRange.start; i + 2 < end; i += 3) {
      const shown = clipNear([vertex(i), vertex(i + 1), vertex(i + 2)]).map(
        flat,
      );
      if (shown.length < 3) continue;
      let area = 0;
      shown.forEach(([x, y], k) => {
        const [px, py] = shown[(k + shown.length - 1) % shown.length];
        area += px * y - x * py;
      });
      if (!area) continue;
      // Cùng chiều quay thì các tam giác chồng nhau không khoét lỗ lẫn nhau.
      if (area < 0) shown.reverse();
      shown.forEach((p, k) => pen[k ? "lineTo" : "moveTo"](...p));
      pen.closePath();
    }
    pen.fillStyle = css(colorOf(mesh.material), opacityOf(mesh.material));
    pen.fill();
  };
  const drawSphere = (mesh) => {
    point.setFromMatrixPosition(mesh.matrixWorld);
    const at = spot(point.x, point.y, point.z);
    if (!at) return;
    const r = mesh.geometry.parameters.radius * at.metre;
    const alpha = opacityOf(mesh.material),
      color = colorOf(mesh.material);
    pen.beginPath();
    pen.arc(at.x, at.y, r, 0, Math.PI * 2);
    pen.fillStyle = css(color, alpha);
    pen.fill();
    pen.strokeStyle = css(color, Math.min(1, alpha * 1.8));
    pen.lineWidth = ratio;
    pen.stroke();
  };
  const drawLine = (line) => {
    const { position } = line.geometry.attributes;
    const at = (i) => {
      point.fromBufferAttribute(position, i).applyMatrix4(line.matrixWorld);
      return [point.x, point.y, point.z];
    };
    pen.save();
    pen.beginPath();
    let last = at(0);
    for (let i = 1; i < position.count; i++) {
      const next = at(i);
      segment(pen, last, next);
      last = next;
    }
    if (line.material.isLineDashedMaterial)
      pen.setLineDash([ratio * 9, ratio * 6]);
    pen.strokeStyle = css(colorOf(line.material), opacityOf(line.material));
    pen.lineWidth = ratio * 1.4;
    pen.stroke();
    pen.restore();
  };
  const drawSprite = (sprite) => {
    const image = sprite.material.map?.image;
    if (!image) return;
    point.setFromMatrixPosition(sprite.matrixWorld);
    const at = spot(point.x, point.y, point.z);
    if (!at) return;
    const w = sprite.scale.x * at.metre,
      h = sprite.scale.y * at.metre;
    pen.globalAlpha = opacityOf(sprite.material);
    pen.drawImage(image, at.x - w / 2, at.y - h / 2, w, h);
    pen.globalAlpha = 1;
  };

  // ---- Một khung hình ----
  const isShown = (object) => {
    for (let o = object; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  /** Chia vật trong cảnh vào các lớp, theo thứ tự sẽ vẽ. */
  const collect = (scene) => {
    const found = {
      table: null,
      balls: [],
      rods: [],
      cloth: [],
      inside: [],
      above: [],
      sprites: [],
    };
    scene.traverse((object) => {
      const soft = object.userData.soft;
      if (soft?.kind === "table") found.table = object;
      if (!isShown(object)) return;
      for (let o = object; o; o = o.parent)
        if (o.userData.soft?.kind === "table") return;
      if (soft?.kind === "ball") found.balls.push(object);
      else if (soft?.kind === "rod") found.rods.push(object);
      else if (soft?.kind === "shadow") return;
      else if (object.isSprite) found.sprites.push(object);
      else if (object.isLine || object.isMesh) {
        if (opacityOf(object.material) < 0.01) return;
        const { geometry } = object;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const { y } = point
          .copy(geometry.boundingSphere.center)
          .applyMatrix4(object.matrixWorld);
        const ball = geometry.type === "SphereGeometry";
        found[
          ball || (y >= 0.02 && y < RAIL_TOP - 0.002)
            ? "inside"
            : y < 0.02
              ? "cloth"
              : "above"
        ].push(object);
      }
    });
    return found;
  };
  const drawPlain = (object) =>
    object.isLine ? drawLine(object) : drawTriangles(object);

  const render = (scene, camera) => {
    if (width < 2 || height < 2) return;
    scene.updateMatrixWorld();
    if (!camera.parent) camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    e = matrix.elements;
    eye.setFromMatrixPosition(camera.matrixWorld);
    focal = (camera.projectionMatrix.elements[5] * height) / 2;
    const layers = collect(scene);
    const background = scene.background
      ? `#${scene.background.getHexString()}`
      : "#081c15";
    const materials = layers.table?.userData.soft;
    const cloth = rgb(materials?.cloth.color.getHex() ?? 0x1c5fb8),
      cushion = rgb(materials?.cushion.color.getHex() ?? 0x144485).map(
        (v) => v * 1.2 + 8,
      );
    // Máy quay đứng yên thì bàn không đổi, chỉ cần dán lại ảnh đã vẽ.
    const key = [
      ...e.map((v) => v.toFixed(5)),
      width,
      height,
      background,
      cloth,
      cushion,
    ].join();
    if (key !== backKey) {
      backKey = key;
      if (back.width !== width) back.width = width;
      if (back.height !== height) back.height = height;
      drawBack(backPen, background, cloth, cushion);
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.lineJoin = pen.lineCap = "round";
    pen.drawImage(back, 0, 0);

    const pieces = layers.rods.flatMap(rodPieces);
    // Mọi thứ nằm trên nỉ, không tràn ra thành bàn.
    pen.save();
    pen.beginPath();
    if (trace(pen, bedPoints(0))) pen.clip();
    if (pieces.length) {
      pen.beginPath();
      for (const piece of pieces) drawRodShadow(piece);
      const tip = spot(...pieces[0].from);
      pen.strokeStyle = "rgba(0, 8, 26, 0.24)";
      pen.lineWidth = Math.max(ratio, 0.018 * (tip?.metre || 1));
      pen.stroke();
    }
    layers.cloth.forEach(drawPlain);
    for (const ball of layers.balls) {
      point.setFromMatrixPosition(ball.matrixWorld);
      drawBallShadow(point.x, point.z);
    }
    pen.restore();

    // Phần cơ thò ra ngoài một thành phía gần thì nằm trước thành đó.
    const outside = ({ to: [x, , z] }) =>
      (Math.abs(x) > L / 2 && isNearSide(x > 0 ? 1 : 3, eye)) ||
      (Math.abs(z) > W / 2 && isNearSide(z > 0 ? 2 : 0, eye));
    const items = [];
    const push = (x, y, z, draw) =>
      items.push({
        depth: Math.hypot(x - eye.x, y - eye.y, z - eye.z),
        draw,
      });
    for (const ball of layers.balls) {
      point.setFromMatrixPosition(ball.matrixWorld);
      push(point.x, point.y, point.z, () => drawBall(ball, camera));
    }
    for (const piece of pieces) {
      if (outside(piece)) continue;
      const middle = piece.from.map((v, i) => (v + piece.to[i]) / 2);
      push(...middle, () => drawRod(piece));
    }
    for (const object of layers.inside) {
      point.setFromMatrixPosition(object.matrixWorld);
      const { type, parameters } = object.geometry;
      if (type !== "SphereGeometry") {
        items.push({ depth: Infinity, draw: () => drawPlain(object) });
        continue;
      }
      if (parameters.thetaLength > 3) {
        push(point.x, point.y, point.z, () => drawSphere(object));
        continue;
      }
      // Chỏm cầu nhỏ là dấu trên mặt bi: khuất khi quay sang phía bên kia.
      turn.extractRotation(object.matrixWorld);
      other.set(0, 1, 0).applyMatrix4(turn);
      const facing =
        other.x * (eye.x - point.x) +
        other.y * (eye.y - point.y) +
        other.z * (eye.z - point.z);
      if (facing > 0)
        push(
          point.x + other.x * parameters.radius,
          point.y + other.y * parameters.radius,
          point.z + other.z * parameters.radius,
          () => drawTriangles(object),
        );
    }
    items.sort((a, b) => b.depth - a.depth).forEach((item) => item.draw());

    for (let side = 0; side < 4; side++)
      if (isNearSide(side, eye)) drawSide(pen, side, cushion, true);
    pieces.filter(outside).reverse().forEach(drawRod);
    layers.above.forEach(drawPlain);
    layers.sprites
      .map((sprite) => {
        point.setFromMatrixPosition(sprite.matrixWorld);
        return { sprite, depth: point.distanceTo(eye) };
      })
      .sort(
        (a, b) =>
          a.sprite.renderOrder - b.sprite.renderOrder || b.depth - a.depth,
      )
      .forEach(({ sprite }) => drawSprite(sprite));
  };

  return {
    isSoft: true,
    domElement: canvas,
    shadowMap: {},
    render,
    // Trên 1,5 lần mắt khó thấy khác mà CPU phải tô gấp đôi.
    setPixelRatio(value) {
      ratio = Math.min(value, 1.5);
    },
    setSize(w, h) {
      width = canvas.width = Math.max(1, Math.round(w * ratio));
      height = canvas.height = Math.max(1, Math.round(h * ratio));
      backKey = "";
    },
    forceContextLoss() {},
    forceContextRestore() {},
    dispose() {
      back.width = back.height = 1;
    },
  };
}

const hasContext = (options) => {
  const gl = document.createElement("canvas").getContext("webgl2", options);
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
};
/**
 * WebGL khi máy có card đồ họa chạy được, nếu không thì vẽ bằng Canvas.
 * WebGL chạy bằng CPU cũng bị bỏ qua vì chậm hơn nhiều so với bản vẽ nhẹ.
 * Thêm `?3d=gl` hoặc `?3d=nhe` vào địa chỉ để ép một bản khi cần kiểm tra.
 */
export function createRenderer(THREE, canvas, wanted) {
  const mode =
    wanted || new URLSearchParams(globalThis.location?.search || "").get("3d");
  if (
    mode === "gl" ||
    (mode !== "nhe" && hasContext({ failIfMajorPerformanceCaveat: true }))
  )
    try {
      return new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      // Canvas đã hỏi WebGL mà hỏng thì vẫn xin được ngữ cảnh 2D.
    }
  return createSoftRenderer(THREE, canvas);
}
