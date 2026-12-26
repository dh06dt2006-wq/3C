/** Hình minh họa tự vẽ cho bài ra cơ và tư thế. */
const wrap = (body, label, box = "0 0 160 110") =>
  `<svg class="tech-art" viewBox="${box}" role="img" aria-label="${label}">${body}</svg>`;
const line = (x1, y1, x2, y2, cls = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`;
const floor = line(8, 100, 152, 100, "art-quiet");

const ART = {
  feet: (ok) =>
    `${line(14, 55, 146, 55, "art-cue")}${ok ? '<ellipse cx="62" cy="84" rx="9" ry="19" transform="rotate(-18 62 84)"/><ellipse cx="106" cy="86" rx="9" ry="19" transform="rotate(16 106 86)"/>' : '<ellipse cx="80" cy="85" rx="9" ry="19"/><ellipse cx="99" cy="85" rx="9" ry="19"/>'}<text x="80" y="30">${ok ? "Rộng bằng vai" : "Hai chân khép"}</text>`,
  body: (ok) =>
    `${floor}${line(18, 62, 74, 62, "art-table")}${line(22, 58, 134, ok ? 52 : 50, "art-cue")}${line(112, 100, 108, 62)}${line(126, 100, 110, 62)}${ok ? `${line(109, 62, 78, 42)}<circle cx="70" cy="36" r="8"/>` : `${line(109, 62, 98, 26)}<circle cx="96" cy="16" r="8"/><path d="M70 40 A 34 34 0 0 1 84 18" class="art-warn"/>`}<text x="44" y="92">${ok ? "Giữ yên" : "Nhổm sớm"}</text>`,
  bridge: (ok) =>
    `${line(8, 84, 152, 84, "art-table")}<path d="${ok ? "M58 84 Q 62 62 84 60 Q 104 60 112 84 Z" : "M58 70 Q 62 48 84 46 Q 104 46 112 70 Z"}"/>${line(10, ok ? 58 : 44, 150, ok ? 58 : 44, "art-cue")}${ok ? "" : line(85, 72, 85, 82, "art-warn")}<text x="80" y="26">${ok ? "Áp chắc xuống nỉ" : "Bàn tay hở"}</text>`,
  grip: (ok) =>
    `${line(10, 58, 150, ok ? 58 : 66, "art-cue")}<rect x="${ok ? 84 : 88}" y="${ok ? 44 : 50}" width="${ok ? 40 : 30}" height="30" rx="${ok ? 14 : 5}"/>${ok ? "" : '<path d="M22 62 L22 50 M18 54 L22 49 L26 54" class="art-warn"/>'}<text x="80" y="28">${ok ? "Ôm lỏng" : "Siết chặt, đầu cơ hất"}</text>`,
  elbow: (ok) =>
    `${line(10, 78, 150, 78, "art-cue")}${ok ? `${line(68, 34, 112, 34)}${line(112, 34, 112, 76)}<path d="M112 66 L102 66 L102 76" class="art-quiet"/>` : `${line(68, 34, 108, 52)}${line(108, 52, 124, 76)}<path d="M116 34 L116 48 M112 44 L116 49 L120 44" class="art-warn"/>`}<circle cx="${ok ? 112 : 108}" cy="${ok ? 34 : 52}" r="4"/><text x="60" y="22">${ok ? "Cẳng tay vuông góc" : "Khuỷu tay hạ"}</text>`,
  eyes: (ok) =>
    `<circle cx="28" cy="66" r="9"/><circle cx="126" cy="66" r="9" class="art-target"/>${ok ? line(38, 66, 116, 66, "art-sight") : '<path d="M38 60 L62 80 L82 54 L116 70" class="art-warn"/>'}<text x="80" y="34">${ok ? "Nhìn điểm chạm" : "Mắt chạy qua lại"}</text>`,
};
export function postureArt(kind, ok) {
  const draw = ART[kind];
  return draw ? wrap(draw(ok), ok ? "Tư thế đúng" : "Tư thế sai") : "";
}
/** Độ dài đầu cơ đi tiếp, so với một lần cầu tay. */
export function followArt(follow) {
  const unit = 44,
    ball = 62;
  return wrap(
    `${line(ball - unit, 30, ball, 30, "art-quiet")}<circle cx="${ball + 7}" cy="30" r="7"/><line x1="${ball + 14}" y1="30" x2="${ball + 14 + follow * unit}" y2="30" class="art-cue"/><circle cx="${ball + 14 + follow * unit}" cy="30" r="2.5" class="art-target"/><text x="${ball - unit / 2}" y="18">1 cầu tay</text><text x="${ball + 14 + (follow * unit) / 2}" y="50">${String(follow).replace(".", ",")} cầu tay</text>`,
    `Đầu cơ đi tiếp ${String(follow).replace(".", ",")} lần cầu tay`,
    "0 0 210 60",
  );
}
/** Mặt bi chủ nhìn từ phía sau: điểm chạm theo EP và đầu bi/retro. */
export function tipArt(ep, vertical) {
  const r = 60,
    unit = r * 0.1;
  const x = 80 + ep * unit,
    y = 74 - vertical * unit;
  const ticks = [-4, -3, -2, -1, 1, 2, 3, 4]
    .map(
      (n) => `<circle cx="${80 + n * unit}" cy="74" r="1.2" class="art-dot"/>`,
    )
    .join("");
  return wrap(
    `<circle cx="80" cy="74" r="${r}" class="art-ball"/><circle cx="80" cy="74" r="${r * 0.5}" class="art-limit"/>${line(20, 74, 140, 74, "art-quiet")}${line(80, 14, 80, 134, "art-quiet")}${ticks}<circle cx="${x}" cy="${y}" r="5.5" class="art-target"/>`,
    `Điểm chạm ${Math.abs(ep)} EP ${ep < 0 ? "trái" : ep > 0 ? "phải" : "giữa"}`,
    "0 0 160 148",
  );
}
