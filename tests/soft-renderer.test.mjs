import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import * as THREE from "three";
import { TABLE_WORLD } from "../ui/replay-model.mjs";
import {
  clipNear,
  createRenderer,
  createSoftRenderer,
  isNearSide,
} from "../ui/soft-renderer.mjs";
import {
  BALL_COLORS,
  buildBall,
  buildCue,
  buildEnvironment,
  buildTable,
} from "../ui/table-mesh.mjs";

const original = globalThis.document;
/** Canvas giả: ghi lại mọi lệnh vẽ để soi thứ tự. */
const fakeCanvas = ({ gl = false, flat = true } = {}) => {
  const log = [];
  const pen = new Proxy(
    {},
    {
      get(target, key) {
        if (key in target) return target[key];
        return (...args) => {
          log.push([key, args, target.fillStyle]);
          if (/Gradient$/.test(key)) return { addColorStop() {} };
          if (key === "createImageData" || key === "getImageData")
            return {
              data: new Uint8ClampedArray(args.at(-1) * args.at(-2) * 4),
            };
          if (key === "measureText") return { width: 10 };
          return undefined;
        };
      },
      set(target, key, value) {
        target[key] = value;
        return true;
      },
    },
  );
  return {
    width: 300,
    height: 150,
    log,
    getContext: (kind) =>
      kind === "2d" ? (flat ? pen : null) : gl ? { getExtension() {} } : null,
    addEventListener() {},
    removeEventListener() {},
  };
};
let made = [];
let support = {};
before(() => {
  globalThis.document = {
    createElement() {
      const canvas = fakeCanvas(support);
      made.push(canvas);
      return canvas;
    },
  };
});
after(() => {
  globalThis.document = original;
});

const setup = () => {
  const canvas = fakeCanvas();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x081c15);
  const table = buildTable(THREE);
  scene.add(table.group);
  made = [];
  const renderer = createSoftRenderer(THREE, canvas);
  const back = made[0];
  const camera = new THREE.PerspectiveCamera(36, 1.5, 0.1, 40);
  camera.position.set(0, 2.6, 3.4);
  camera.lookAt(0, 0, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(900, 600);
  const draw = () => {
    canvas.log.length = back.log.length = 0;
    renderer.render(scene, camera);
    return { front: canvas.log, back: back.log };
  };
  return { canvas, scene, camera, renderer, table, draw };
};
const addBall = (scene, color, x, z) => {
  const ball = buildBall(THREE, color);
  ball.position.set(x, TABLE_WORLD.radius, z);
  scene.add(ball);
  return ball;
};
/** Bán kính bi trên màn hình khác hẳn mọi hình tròn khác nên dùng để nhận ra bi. */
const circles = (log) => log.filter(([name]) => name === "arc");

test("cắt đa giác ở trước máy quay, không để điểm sau lưng lật ngược", () => {
  const shown = [
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 2],
  ];
  assert.deepEqual(clipNear(shown).length, 3);
  assert.deepEqual(clipNear(shown.map(([x, y]) => [x, y, -1])), []);
  const cut = clipNear([
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, -1],
  ]);
  assert.equal(cut.length, 4);
  assert.ok(cut.every(([, , w]) => w >= 0.03 - 1e-9));
});

test("thành bàn phía máy quay được vẽ sau bi, thành phía xa vẽ trước", () => {
  const front = { x: 0, z: 3 };
  assert.deepEqual(
    [0, 1, 2, 3].map((s) => isNearSide(s, front)),
    [false, false, true, false],
  );
  const corner = { x: -3, z: -3 };
  assert.deepEqual(
    [0, 1, 2, 3].map((s) => isNearSide(s, corner)),
    [true, false, false, true],
  );
  // Nhìn thẳng từ trên xuống thì không thành nào che bi.
  assert.ok([0, 1, 2, 3].every((s) => !isNearSide(s, { x: 0, z: 0 })));
});

test("bi nằm đúng chỗ máy quay của Three.js chiếu tới, bi gần che bi xa", () => {
  const { scene, camera, draw } = setup();
  const far = addBall(scene, BALL_COLORS.two, 0.3, -0.4);
  const near = addBall(scene, BALL_COLORS.cue, 0.1, 0.5);
  const { front } = draw();
  const drawn = circles(front);
  const place = (ball) => {
    const p = ball.position.clone().project(camera);
    return [((p.x + 1) / 2) * 900, ((1 - p.y) / 2) * 600];
  };
  const find = ([x, y]) =>
    drawn.findIndex(([, [cx, cy]]) => Math.hypot(cx - x, cy - y) < 0.01);
  const farAt = find(place(far)),
    nearAt = find(place(near));
  assert.ok(farAt >= 0 && nearAt >= 0);
  assert.ok(farAt < nearAt, "bi xa phải vẽ trước");
  near.visible = false;
  assert.equal(circles(draw().front).length, drawn.length / 2);
});

test("máy quay đứng yên thì không vẽ lại bàn; đổi góc hay màu nỉ thì vẽ lại", () => {
  const { scene, camera, table, renderer, draw } = setup();
  const ball = addBall(scene, BALL_COLORS.cue, 0, 0);
  assert.ok(draw().back.length > 100);
  ball.position.x = 0.4;
  const still = draw();
  assert.equal(still.back.length, 0);
  assert.equal(still.front.filter(([name]) => name === "drawImage").length, 1);
  camera.position.x = 0.6;
  camera.lookAt(0, 0, 0);
  assert.ok(draw().back.length > 100);
  table.setCloth(0x1f7a4d);
  assert.ok(draw().back.length > 100);
  renderer.setSize(600, 400);
  assert.ok(draw().back.length > 100);
});

test("vẽ được cơ, vòng, đường nét đứt và nhãn; bỏ qua vật ẩn hoặc trong suốt", () => {
  const { scene, draw } = setup();
  addBall(scene, BALL_COLORS.cue, 0, 0);
  const plain = draw().front.length;
  const cue = buildCue(THREE);
  cue.position.set(0, 0.05, 0.05);
  cue.rotation.x = -1.45;
  scene.add(cue);
  const withCue = draw().front.length;
  assert.ok(withCue > plain);
  cue.visible = false;
  assert.equal(draw().front.length, plain);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.03, 0.04, 16),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }),
  );
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);
  assert.equal(draw().front.length, plain);
  ring.material.opacity = 0.5;
  assert.ok(draw().front.length > plain);
  scene.remove(ring);

  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1, 0.006, 0),
      new THREE.Vector3(1, 0.006, 0.3),
    ]),
    new THREE.LineDashedMaterial({ color: 0xffffff }),
  );
  scene.add(line);
  assert.ok(draw().front.some(([name]) => name === "setLineDash"));

  const label = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(fakeCanvas()) }),
  );
  label.position.set(0, 0.1, 0.8);
  scene.add(label);
  const log = draw().front;
  // Nhãn là hình cuối cùng, luôn đọc được.
  assert.equal(
    log.findLast(([name]) => /drawImage|fill$/.test(name))[0],
    "drawImage",
  );
});

test("chọn bản vẽ: có card đồ họa thì WebGL, không thì bản nhẹ, hỏng cả hai thì null", () => {
  class Renderer {
    constructor({ canvas }) {
      if (canvas.broken) throw new Error("không tạo được");
    }
  }
  const three = { ...THREE, WebGLRenderer: Renderer };
  support = { gl: false };
  assert.equal(createRenderer(three, fakeCanvas()).isSoft, true);
  assert.equal(createRenderer(three, fakeCanvas({ flat: false })), null);
  support = { gl: true };
  assert.ok(createRenderer(three, fakeCanvas()) instanceof Renderer);
  assert.equal(createRenderer(three, fakeCanvas(), "nhe").isSoft, true);
  const broken = Object.assign(fakeCanvas(), { broken: true });
  assert.equal(createRenderer(three, broken).isSoft, true);
  support = {};
  // Bản nhẹ tự tô sáng nên không dựng ảnh phản chiếu, vốn cần WebGL.
  assert.equal(buildEnvironment(THREE, { isSoft: true }).texture, null);
});
