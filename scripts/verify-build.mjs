import { readFile, stat } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import assert from "node:assert/strict";
import { validateBosoDoc } from "../ui/boso-model.mjs";
import {
  validateQuizDoc,
  validateTechniqueDoc,
  validateVideoDoc,
} from "../ui/content-model.mjs";
const root = resolve("dist");
const checked = new Set();
async function verify(path) {
  if (checked.has(path)) return;
  checked.add(path);
  assert.ok(path.startsWith(root + "/"), "Module escaped build root");
  assert.ok((await stat(path)).isFile(), `Missing build asset: ${path}`);
  const source = await readFile(path, "utf8");
  const imports = [
    ...source.matchAll(
      /^\s*(?:import|export)\s[^'"`;]*?from\s*["']([^"']+)["']/gm,
    ),
    ...source.matchAll(/^\s*import\s*["']([^"']+)["']/gm),
    ...source.matchAll(/\bimport\s*\(\s*["']([^"']+)["']/g),
  ].map((match) => match[1]);
  for (const specifier of imports) {
    assert.ok(
      specifier.startsWith("."),
      `Unresolved bare import: ${specifier}`,
    );
    await verify(resolve(dirname(path), specifier));
  }
}
await verify(resolve(root, "app.js"));
await verify(resolve(root, "ui/coach-worker.mjs"));
for (const path of [
  "index.html",
  "style.css",
  "ui/game3d.css",
  "ui/learning.css",
  "ui/online.css",
])
  assert.ok((await stat(resolve(root, path))).size > 0);
// Nội dung học: sai định dạng, thiếu nguồn hoặc video giả thì không cho build.
const readContent = async (name) => {
  const text = await readFile(resolve(root, "data", name), "utf8");
  assert.ok(
    !/youtube\.com\/results/.test(text),
    `${name} chứa link tìm kiếm YouTube`,
  );
  return JSON.parse(text);
};
for (const [name, validate] of [
  ["boso.json", validateBosoDoc],
  ["videos.json", validateVideoDoc],
  ["technique.json", validateTechniqueDoc],
  ["quiz.json", validateQuizDoc],
])
  assert.deepEqual(validate(await readContent(name)), [], `data/${name}`);
for (const secret of ["data/profile.json", "data/systems.json"])
  await assert.rejects(
    stat(resolve(root, secret)),
    `${secret} là dữ liệu cá nhân, không được nằm trong bản build`,
  );
console.log(`Production module graph verified: ${checked.size} modules`);
