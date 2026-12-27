import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { spinText } from "../ui/game3d.mjs";
import { exampleTable } from "../ui/pages/shared.mjs";
import { homeHtml, layoutOfDay } from "../ui/pages/progress.mjs";
import * as learn from "../ui/pages/learn.mjs";
import { emptyProfile } from "../ui/profile-model.mjs";
import { SECTIONS, barHtml, dockHtml, sectionOf, tabOf } from "../ui/shell.mjs";
import { createAttempt } from "../ui/skill-model.mjs";

const root = new URL("../", import.meta.url);
const text = (name) => readFile(new URL(name, root), "utf8");
const boso = JSON.parse(await text("data/boso.json"));
const escape = (value) => String(value).replace(/[&<>'"]/g, "_");
const context = (patch = {}) => ({
  escape,
  systems: () => boso.systems,
  selectedSystem: () => boso.systems[0],
  state: {
    ...emptyProfile(),
    content: { ...boso, videos: [], technique: [], quiz: [] },
    formulaValues: {},
    ...patch,
  },
});
const count = (html, pattern) => [...html.matchAll(pattern)].length;

test("mọi trang của app đều có chỗ trên thanh điều hướng", async () => {
  const source = await text("app.js");
  const pages = [
    ...source
      .match(/const PAGES = \{([\s\S]*?)\n\};/)[1]
      .matchAll(/^ {2}(\w+)[,:]/gm),
  ].map((m) => m[1]);
  assert.ok(pages.length >= 14);
  for (const page of pages)
    assert.ok(page === "home" || tabOf(page) !== "home", page);
  for (const { pages: list } of SECTIONS)
    for (const [id] of list) assert.ok(pages.includes(id), id);
  assert.equal(sectionOf("admin"), sectionOf("profile"));
  assert.equal(sectionOf("table"), sectionOf("practice"));
  assert.equal(tabOf("khong-co"), "home");
});

test("thanh điều hướng sáng đúng một mục và nhớ chỗ đang dở của nhóm khác", () => {
  const visited = new Map([
    ["Học", "#course/bang-ghi-diem"],
    ["Bàn tập", "#ban/bo-50"],
  ]);
  const html = dockHtml("ban", visited);
  assert.equal(count(html, /<li>/g), 5);
  assert.equal(count(html, /aria-current/g), 1);
  assert.match(html, /href="#ban" aria-current="true"/);
  assert.match(html, /href="#course\/bang-ghi-diem"/);
  assert.doesNotMatch(html, /#ban\/bo-50/);
});

test("hàng trang con sáng đúng trang, ô tìm giữ chữ đã gõ và không chèn được HTML", () => {
  const bar = barHtml("learn", { query: '"><img>', escape });
  assert.equal(count(bar, /aria-current="page"/g), 1);
  assert.match(bar, /href="#learn" aria-current="page"/);
  assert.doesNotMatch(bar, /<img>/);
  // Nhóm chỉ có một trang thì không cần tab.
  assert.doesNotMatch(barHtml("calc", { escape }), /subnav/);
});

test("thế bi hôm nay đổi theo ngày, chỉ lấy bộ có nguồn và không lộ đáp án", () => {
  const first = layoutOfDay(boso.systems, "2026-12-28");
  assert.deepEqual(layoutOfDay(boso.systems, "2026-12-28"), first);
  const next = layoutOfDay(boso.systems, "2026-12-29");
  assert.notEqual(next.example.id, first.example.id);
  assert.ok(first.system.sources.length);
  assert.equal(layoutOfDay([{ id: "x" }], "2026-12-28"), null);

  const html = homeHtml(context());
  assert.match(html, /href="#ban\/[\w-]+"/);
  assert.equal(count(html, /class="tv-moc tv-arrival"/g), 1);
  assert.doesNotMatch(html, /tv-moc tv-aim|tv-moc tv-start|tv-tia/);
  // Chưa tải được bộ số thì trang vẫn dựng được.
  const empty = context();
  empty.state.content = { ...empty.state.content, systems: [], courses: [] };
  assert.doesNotMatch(homeHtml(empty), /undefined|NaN|tv-moc/);
});

test("kỹ năng chưa đủ kết quả thì đếm chấm, đủ rồi mới cho điểm", () => {
  const attempts = (length) =>
    Array.from({ length }, () =>
      createAttempt({ kind: "quiz", skill: "read", score: 80 }),
    );
  const few = homeHtml(context({ attempts: attempts(3) }));
  assert.equal(count(few, /class="is-on"/g), 3);
  assert.match(few, /Có 3\/5 kết quả/);
  assert.doesNotMatch(few, /skill-score/);
  const enough = homeHtml(context({ attempts: attempts(5) }));
  assert.match(enough, /<span class="skill-score">80<\/span>/);
});

test("trang Bộ số vẫn có đủ mọi thế mẫu, phần sau nằm trong mục mở thêm", () => {
  const html = learn.render(context());
  const { examples } = boso.systems[0];
  for (const { id } of examples)
    assert.ok(html.includes(`data-example="${id}"`), id);
  const shown = html.slice(0, html.indexOf('class="more-examples"'));
  assert.equal(count(shown, /data-example=/g), 4);
  assert.match(html, new RegExp(`Xem thêm ${examples.length - 4} thế`));
});

test("bàn 2D cắt sát mép gỗ khi không ghi số", () => {
  const [system] = boso.systems;
  const box = (svg) => svg.match(/viewBox="([^"]+)"/)[1];
  assert.equal(
    box(exampleTable(system, system.examples[0])),
    "-24 -24 332 190",
  );
  const bare = exampleTable(
    { ...system, scales: { start: [], aim: [], arrival: [] } },
    system.examples[0],
    { reveal: false },
  );
  assert.equal(box(bare), "-15 -15 314 172");
});

test("chỗ chọc bi chủ nói bằng lời", () => {
  assert.equal(spinText({}), "Giữa bi");
  assert.equal(spinText({ english: 2.5 }), "2,5 EP phải");
  assert.equal(spinText({ english: -1, vertical: -3 }), "1 EP trái, retro 3");
  assert.equal(spinText({ vertical: 2 }), "đầu bi 2");
});

test("font và mọi file index.html, CSS trỏ tới đều có trong app", async () => {
  const html = await text("index.html");
  const css = [...html.matchAll(/rel="stylesheet" href="([^"]+)"/g)];
  assert.equal(css.length, 4);
  const files = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]);
  for (const [, name] of css)
    for (const [, url] of (await text(name)).matchAll(/url\("([^"]+)"\)/g))
      files.push(url);
  assert.equal(new Set(files.filter((f) => f.endsWith(".woff2"))).size, 6);
  for (const file of files)
    assert.ok((await stat(new URL(file, root))).isFile(), file);
});
