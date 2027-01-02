/**
 * Máy đánh 3 băng. Máy tìm cú ghi điểm bằng chính engine, rồi tay máy run theo
 * mức khó: lệch hướng, lực và chỗ chọc bi. Không biết trước kết quả cú đã run.
 */
import { shotCandidates, stability } from "./coach.mjs";
import { cueRoute, runShot } from "./route.mjs";
import { angleTo, firstAimOf, tidyAim } from "../ui/aim-model.mjs";
import { aimGeometry, TABLE_WORLD } from "../ui/replay-model.mjs";

/**
 * `tries`: số cú máy nhẩm thử. `keep`: tìm đủ ngần này cú có điểm thì thôi, rồi
 * lấy cú chịu sai số tốt nhất. `aim` độ, `force` và `spin` là độ run của tay.
 */
export const LEVELS = {
  de: { name: "Dễ", tries: 260, keep: 1, aim: 1.8, force: 14, spin: 1.2 },
  vua: { name: "Vừa", tries: 700, keep: 5, aim: 0.45, force: 5, spin: 0.45 },
  kho: { name: "Khó", tries: 1700, keep: 10, aim: 0.14, force: 2, spin: 0.2 },
};
const percent = (p) => ({
  x: (p.x / TABLE_WORLD.length + 0.5) * 100,
  y: (p.z / TABLE_WORLD.width + 0.5) * 100,
});
/** Cú tìm bằng độ dày hoặc điểm chạm băng, đổi sang hướng cơ. */
export function aimOfConfig(balls, config) {
  const to =
    config.aimPoint ||
    percent(
      aimGeometry(balls.cue, balls[config.targetBall], config.cutAngle).ghost,
    );
  return tidyAim({ ...config, angle: angleTo(balls.cue, to) });
}
/** Số ngẫu nhiên phân bố chuẩn, trung bình 0, độ lệch 1. */
const bell = (random) =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const shuffle = (list, random) => {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

/**
 * @param {{balls:Object, level?:string, opening?:boolean, random?:()=>number,
 *   tableProfile?:string}} options `opening`: cú mở màn, phải chạm bi đỏ trước
 * @returns {{aim:Object, planned:boolean}} `planned` là máy có tìm ra cú ghi điểm
 */
export function chooseShot({
  balls,
  level = "vua",
  opening = false,
  random = Math.random,
  tableProfile = "tournament",
}) {
  const skill = LEVELS[level] || LEVELS.vua;
  const found = [];
  const candidates = shuffle(
    shotCandidates().filter(
      (c) => !opening || (!c.aimPoint && c.targetBall === "two"),
    ),
    random,
  ).slice(0, skill.tries);
  for (const config of candidates) {
    const route = cueRoute(runShot(balls, config, tableProfile));
    if (!route.scored || route.kiss) continue;
    found.push(config);
    if (found.length >= skill.keep) break;
  }
  const best = found
    .map((config) => ({
      config,
      robust: found.length > 1 ? stability(balls, config, tableProfile) : 0,
    }))
    .sort((a, b) => b.robust - a.robust)[0];
  const wanted = best
    ? aimOfConfig(balls, best.config)
    : // Bí đường thì đánh bi gần nhất, đủ mạnh để bi chạy nhiều băng.
      {
        ...(opening
          ? tidyAim({ angle: angleTo(balls.cue, balls.two) })
          : firstAimOf(balls)),
        force: 70,
      };
  const shake = (spread) => bell(random) * spread;
  return {
    planned: Boolean(best),
    aim: tidyAim({
      angle: wanted.angle + shake(skill.aim),
      force: wanted.force + shake(skill.force),
      english: wanted.english + shake(skill.spin),
      vertical: wanted.vertical + shake(skill.spin),
    }),
  };
}
