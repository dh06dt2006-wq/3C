/**
 * Khung app: thanh điều hướng, hàng trang con và ô tìm.
 *
 * Thanh điều hướng là thành bàn: màn hình rộng thì đứng ở cạnh trái như băng
 * ngắn, điện thoại thì nằm ở đáy như băng dài. Mỗi mục là một nút trên băng.
 */
export const SECTIONS = [
  { name: "Hôm nay", pages: [["home", "Hôm nay"]] },
  {
    name: "Học",
    pages: [
      ["course", "Giáo trình"],
      ["learn", "Bộ số"],
      ["technique", "Kỹ thuật"],
      ["library", "Thế bi"],
    ],
  },
  {
    name: "Bàn tập",
    pages: [
      ["ban", "Bàn 3D"],
      ["practice", "Đánh tự do"],
      ["quiz", "Luyện mắt"],
    ],
  },
  {
    name: "Cùng chơi",
    pages: [
      ["dau", "Thi đấu"],
      ["lop", "Lớp học"],
    ],
  },
  { name: "Tính số", pages: [["calc", "Máy tính bộ số"]] },
  {
    name: "Tiến độ",
    pages: [
      ["analytics", "Kỹ năng"],
      ["review", "Xem lại"],
      ["profile", "Hồ sơ"],
    ],
  },
];
/** Trang không có tab riêng thì sáng ở tab chứa đường dẫn tới nó. */
const PARENTS = { table: "practice", admin: "profile" };

export const tabOf = (page) => {
  const id = PARENTS[page] || page;
  return SECTIONS.some((s) => s.pages.some(([p]) => p === id)) ? id : "home";
};
export const sectionOf = (page) =>
  SECTIONS.find((s) => s.pages.some(([id]) => id === tabOf(page)));

/**
 * @param {string} page trang đang mở
 * @param {Map<string, string>} [visited] địa chỉ mở gần nhất của từng nhóm; bấm
 *   sang nhóm khác thì về đúng chỗ đang dở, bấm nhóm đang mở thì về đầu nhóm.
 */
export function dockHtml(page, visited = new Map()) {
  const here = sectionOf(page);
  return `<a class="dock-brand brand" href="#home" aria-label="3C Coach, về trang đầu">3C</a><ul>${SECTIONS.map(
    (section) => {
      const active = section === here;
      const href =
        (!active && visited.get(section.name)) || `#${section.pages[0][0]}`;
      return `<li><a href="${href}"${active ? ' aria-current="true"' : ""}><i aria-hidden="true"></i>${section.name}</a></li>`;
    },
  ).join("")}</ul>`;
}
/** @param {{query?:string, escape:Function, room?:{href:string,code:string}|null}} options
 *   `room`: phòng đang mở mà người dùng đang ở trang khác */
export function barHtml(page, { query = "", escape, room = null }) {
  const { pages } = sectionOf(page);
  const current = tabOf(page);
  const left =
    pages.length > 1
      ? `<nav class="subnav" aria-label="Trang trong nhóm ${sectionOf(page).name}">${pages
          .map(
            ([id, name]) =>
              `<a href="#${id}"${id === current ? ' aria-current="page"' : ""}>${name}</a>`,
          )
          .join("")}</nav>`
      : '<a class="brand" href="#home">3C Coach</a>';
  const back = room
    ? `<a class="room-pill" href="${room.href}">Phòng ${room.code}</a>`
    : "";
  return `${left}${back}<form class="find" role="search"><button type="button" class="find-open" aria-label="Tìm" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/></svg></button><input id="globalSearch" type="search" enterkeyhint="search" autocomplete="off" aria-label="Tìm thế bi, bộ số, bài học" placeholder="Tìm thế bi, bộ số, bài học" value="${escape(query)}"/></form>`;
}
/** Hàng cuộn ngang trên điện thoại: đưa mục đang chọn vào giữa tầm nhìn. */
export function centerActive(row) {
  const item = row?.querySelector(
    '[aria-current], [aria-pressed="true"], .active',
  );
  if (!item) return;
  const a = row.getBoundingClientRect(),
    b = item.getBoundingClientRect();
  row.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
}
/** Gắn ô tìm; điện thoại chỉ hiện nút, bấm vào mới mở ô nhập. */
export function bindBar(bar, { onType, onSubmit }) {
  const form = bar.querySelector(".find"),
    input = bar.querySelector("#globalSearch"),
    button = bar.querySelector(".find-open");
  const toggle = (open) => {
    bar.classList.toggle("is-finding", open);
    button.setAttribute("aria-expanded", String(open));
  };
  toggle(false);
  button.onclick = () => {
    toggle(true);
    input.focus();
  };
  input.oninput = () => onType(input.value);
  input.onkeydown = (event) => {
    if (event.key !== "Escape") return;
    toggle(false);
    button.focus();
  };
  input.onblur = () => toggle(false);
  form.onsubmit = (event) => {
    event.preventDefault();
    input.blur();
    onSubmit();
  };
  centerActive(bar.querySelector(".subnav"));
}
