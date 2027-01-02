/**
 * Chọn bộ số cho một thế bi: tìm các cú ghi điểm bằng engine, đọc thứ tự băng
 * và ép phê, rồi đối chiếu với điều kiện và công thức của từng bộ số.
 * Luật cố định, không dùng mô hình ngôn ngữ; mọi kết quả là mô phỏng.
 */
import { assertPlayableLayout, shotCandidates, stability } from "./coach.mjs";
import { cueRoute, describeRails, measureRoute, runShot } from "./route.mjs";
import {
  atEp,
  isPlayable,
  roundNumbers,
  tableLevels,
} from "../ui/boso-model.mjs";
import {
  CURRENT_SHOT,
  MAX_CUT_ANGLE,
  cushionAimPoint,
} from "../ui/replay-model.mjs";

const ORDER = { fit: 0, near: 1, none: 2 };
const text = (value) => String(value).replace(".", ",");
const round = (value, system) => {
  const digits = system.decimals ?? 0;
  return Math.round(value * 10 ** digits) / 10 ** digits;
};

/**
 * Quét riêng cho bộ số: đúng mức ép phê của từng bộ, góc cắt và điểm băng dày
 * hơn trợ lý chung.
 */
export function systemCandidates(systems) {
  const force = systems[0]?.conditions?.force || 60;
  const base = { ...CURRENT_SHOT, vertical: 0, delivery: "Vừa" };
  const list = [];
  const levels = [...new Set(systems.flatMap(tableLevels))].sort(
    (a, b) => b - a,
  );
  for (const ep of levels) {
    const users = systems.filter((system) => tableLevels(system).includes(ep));
    const sides = ep ? [-1, 1] : [1];
    for (const side of users.every((system) => system.railOnly) ? [] : sides)
      for (const targetBall of ["one", "two"])
        for (let cut = -70; cut <= 70; cut += 2.5)
          list.push({
            ...base,
            targetBall,
            cutAngle: Math.max(-MAX_CUT_ANGLE, Math.min(MAX_CUT_ANGLE, cut)),
            // Chạm bi trước mất bớt lực nên cần mạnh hơn đánh băng trước.
            force: Math.min(100, force + 15),
            english: side * ep || 0,
            aimPoint: null,
          });
    // Đánh băng trước: chỉ thử loại băng mà bộ dùng mức ép phê này nhắm vào,
    // với độ cao đầu cơ và lực của bộ đó.
    const styles = (kind) => {
      const found = new Map();
      for (const { scales, conditions = {} } of users) {
        if (!scales.aim.some(({ rail }) => rail.startsWith(kind))) continue;
        const height = conditions.vertical || 0;
        const own = Math.max(conditions.force || 0, found.get(height) || force);
        found.set(height, own);
      }
      return found;
    };
    for (const side of sides)
      for (const edge of ["left", "right", "top", "bottom"]) {
        const long = edge === "top" || edge === "bottom";
        for (const [vertical, own] of styles(long ? "long" : "short"))
          for (let spot = 6; spot <= 94; spot += long ? 2 : 4)
            list.push({
              ...base,
              targetBall: "one",
              cutAngle: 0,
              force: own,
              english: side * ep || 0,
              vertical,
              aimPoint: cushionAimPoint({
                x: edge === "left" ? 0 : edge === "right" ? 100 : spot,
                y: edge === "top" ? 0 : edge === "bottom" ? 100 : spot,
              }),
            });
      }
  }
  return list;
}

/**
 * Bộ số khớp nhất với một đường bi, kèm mức phù hợp. Khi không khớp, `why` nói
 * điều kiện nào hỏng để người học hiểu vì sao không dùng được bộ số.
 */
export function classifyShot(route, systems) {
  let best = null,
    reverse = null,
    otherEp = null,
    outside = null;
  for (const system of systems) {
    const [low, high] = system.conditions?.ep || [0, 9];
    const ownEp = route.ep >= low && route.ep <= high;
    const numbers = measureRoute(system, route);
    if (!numbers) continue;
    // Bộ ghi rõ mức ép phê đã kiểm thì không đem so với cú ở mức khác.
    if (system.tableEp && !ownEp) {
      otherEp ??= system;
      continue;
    }
    if (!numbers.spinOk) {
      reverse ??= system;
      continue;
    }
    if (numbers.residual === null) {
      outside ??= system;
      continue;
    }
    const gap = Math.abs(numbers.residual);
    const { fit, near } = system.tolerance;
    const verdict = gap <= fit ? "fit" : gap <= near ? "near" : "none";
    // Cùng khớp thì ưu tiên bộ dùng đúng mức ép phê của cú này.
    const rank = gap / near + (ownEp ? 0 : 1);
    if (!best || rank < best.rank)
      best = { system, numbers, verdict, rank, gap };
  }
  if (!best)
    return {
      verdict: "none",
      why: outside
        ? `Đường băng giống ${outside.name} nhưng điểm đầu hoặc điểm trúng nằm ngoài thang số`
        : reverse
          ? `Đường băng giống ${reverse.name} nhưng bi không có ép phê thuận`
          : otherEp
            ? `Đường băng giống ${otherEp.name} nhưng bộ đó không tính cho cú ${route.ep ? `${text(route.ep)} EP` : "không ép phê"}`
            : "Thứ tự băng không thuộc bộ số nào đang có",
    };
  const residual = round(best.gap, best.system);
  if (best.verdict === "none")
    return {
      verdict: "none",
      why: `Đường băng giống ${best.system.name} nhưng điểm trúng lệch ${text(residual)} so với công thức`,
    };
  return {
    verdict: best.verdict,
    systemId: best.system.id,
    systemName: best.system.name,
    orientation: best.numbers.orientation,
    residual,
    // Điểm trúng lấy theo công thức để phép tính luôn đúng; phần bi lệch khỏi
    // công thức nằm ở `residual`.
    numbers: roundNumbers(
      atEp(best.system, route.ep),
      best.numbers,
      10 ** -(best.system.decimals ?? 0),
    ),
  };
}

/** Mức ép phê có nằm trong khoảng EP của bộ số đã khớp không. */
function epFits({ match, config }, systems) {
  const range = systems.find((s) => s.id === match.systemId)?.conditions?.ep;
  const level = Math.abs(config.english);
  return !range || (level >= range[0] && level <= range[1]);
}

function reasonsFor({ route, match, config }, systems) {
  const rails = route.leg?.rails.slice(0, 3) || [];
  const spin = rails[0]?.running;
  const reasons = [
    route.leg?.ballFirst
      ? `Chạm bi ${route.leg.ballFirst === 2 ? "đỏ" : "vàng"} trước, rồi ${describeRails(rails)}`
      : `Đánh băng trước: ${describeRails(rails)}`,
    spin === 1
      ? config.english
        ? `Ép phê thuận ${Math.abs(config.english)} EP`
        : "Không ép phê, bi tự có xoáy thuận sau khi chạm bi"
      : spin === -1
        ? "Ép phê ngược chiều đường bi"
        : "Gần như không ép phê khi tới băng đầu",
  ];
  if (match.verdict === "none")
    return [...reasons, `${match.why}; nên đánh theo cảm giác`];
  const { fit } = systems.find((s) => s.id === match.systemId).tolerance;
  reasons.push(
    match.residual <= fit
      ? `Điểm trúng khớp công thức ${match.systemName}${match.residual ? `, chỉ lệch ${text(match.residual)}` : ""}`
      : `Lệch ${text(match.residual)} so với công thức ${match.systemName}, cần bù khi ngắm`,
  );
  if (!epFits({ match, config }, systems))
    reasons.push("Ép phê khác mức bộ số quy định, đường bi có thể lệch thêm");
  return reasons;
}

const sameFamily = (a, b) =>
  a.match.verdict !== "none" &&
  a.match.systemId === b.match.systemId &&
  a.match.orientation === b.match.orientation &&
  a.config.targetBall === b.config.targetBall &&
  a.config.english === b.config.english &&
  Boolean(a.config.aimPoint) === Boolean(b.config.aimPoint) &&
  !(a.route.scored && b.route.scored);

function between(a, b) {
  const mix = (from, to, ratio) => from + (to - from) * ratio;
  return [0.2, 0.4, 0.6, 0.8].map((ratio) => ({
    ...a,
    cutAngle: mix(a.cutAngle, b.cutAngle, ratio),
    aimPoint: a.aimPoint && {
      x: mix(a.aimPoint.x, b.aimPoint.x, ratio),
      y: mix(a.aimPoint.y, b.aimPoint.y, ratio),
    },
  }));
}

/**
 * Trả tối đa `limit` cách đánh, ưu tiên hợp bộ số, rồi không đá bi, rồi độ ổn
 * định 0–4. `candidates` thay cho toàn bộ danh sách thử (dùng trong test).
 */
export function advisePosition({
  balls,
  systems,
  tableProfile = "tournament",
  onProgress = () => {},
  limit = 3,
  candidates,
}) {
  assertPlayableLayout(balls);
  const usable = systems.filter(isPlayable);
  const sweep = candidates ? [] : systemCandidates(usable);
  // Bỏ các cú vừa ép phê vừa retro/đầu bi: trợ lý chiến thuật đã phủ phần đó.
  const general =
    candidates ||
    shotCandidates().filter((c) => c.vertical === 0 || c.english === 0);
  const total = sweep.length + general.length;
  const scoring = [];
  let checked = 0;
  const attempt = (config) => {
    const shot = runShot(balls, config, tableProfile);
    if (++checked % 64 === 0)
      onProgress({ checked: Math.min(checked, total), total });
    if (!shot.settled) return null;
    const route = cueRoute(shot);
    const item = { config, route, match: classifyShot(route, usable) };
    // Đúng số nhưng ép phê ngoài mức của bộ thì chỉ là gần đúng.
    if (item.match.verdict === "fit" && !epFits(item, usable))
      item.match.verdict = "near";
    if (route.scored) scoring.push(item);
    return item;
  };
  // Giữa hai góc liền nhau cùng đi theo một bộ số, thử thêm các góc xen kẽ để
  // không bỏ sót cú vừa khít bi thứ hai.
  let previous = null;
  for (const config of sweep) {
    const item = attempt(config);
    if (item && previous && sameFamily(previous, item))
      for (const middle of between(previous.config, config)) attempt(middle);
    previous = item;
  }
  for (const config of general) attempt(config);

  const compare = (a, b) =>
    ORDER[a.match.verdict] - ORDER[b.match.verdict] ||
    Number(a.route.kiss) - Number(b.route.kiss) ||
    Number(epFits(b, usable)) - Number(epFits(a, usable)) ||
    (b.robust ?? 0) - (a.robust ?? 0) ||
    a.config.force - b.config.force;
  // Mỗi cách đi (bộ số + bi chạm trước + chuỗi băng) chỉ giữ một đại diện.
  const groups = new Map();
  for (const item of scoring.sort(compare)) {
    const rails = item.route.leg.rails.slice(0, 3).map((step) => step.rail);
    const key = [item.match.systemId, item.route.leg.ballFirst, ...rails].join(
      "|",
    );
    if (!groups.has(key)) groups.set(key, []);
    if (groups.get(key).length < 3) groups.get(key).push(item);
  }
  const options = [...groups.values()]
    .map((group) =>
      group
        .map((item) => ({
          ...item,
          robust: stability(balls, item.config, tableProfile),
        }))
        .sort(compare)
        .at(0),
    )
    .sort(compare)
    .slice(0, limit)
    .map((item) => ({
      ...item.match,
      ballFirst: item.route.leg.ballFirst,
      rails: item.route.leg.rails.slice(0, 3).map((step) => step.rail),
      kissRisk: item.route.kiss,
      robust: item.robust,
      reasons: reasonsFor(item, usable),
      shot: item.config,
    }));
  onProgress({ checked: total, total });
  return {
    checked,
    scoringCount: scoring.length,
    systemCount: scoring.filter((item) => item.match.verdict !== "none").length,
    options,
  };
}
