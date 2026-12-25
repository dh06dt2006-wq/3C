import { readFile, stat } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import assert from "node:assert/strict";
const root = resolve("dist");
const checked = new Set();
async function verify(path) {
  if (checked.has(path)) return;
  checked.add(path);
  assert.ok(path.startsWith(root + "/"), "Module escaped build root");
  assert.ok((await stat(path)).isFile(), `Missing build asset: ${path}`);
  const source = await readFile(path, "utf8");
  const imports = [
    ...source.matchAll(/(?:from\s*|import\s*\(\s*)['"]([^'"]+)['"]/g),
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
for (const path of ["index.html", "style.css", "ui/game3d.css"])
  assert.ok((await stat(resolve(root, path))).size > 0);
console.log(`Production module graph verified: ${checked.size} modules`);
