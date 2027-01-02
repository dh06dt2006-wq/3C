import { createServer } from "node:http";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { validateBosoSystem } from "./ui/boso-model.mjs";
import { emptyProfile, validateProfile } from "./ui/profile-model.mjs";
import { attachRooms } from "./rooms.mjs";

const root = process.cwd();
const dataDirectory = join(root, "data");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
};
// Chỉ phục vụ đúng những gì app cần; mọi đường dẫn khác trả 404.
const PUBLIC_FILES = new Set([
  "index.html",
  "app.js",
  "style.css",
  "manifest.json",
  "data/boso.json",
  "data/videos.json",
  "data/technique.json",
  "data/quiz.json",
  "data/online.json",
  "relay/room.mjs",
]);
const PUBLIC_FOLDERS = ["ui", "physics", join("node_modules", "three", "build")];
const user = { id: "demo-duyen", name: "Duyen Le", role: "coach" };
const defaultProfile = { user, ...emptyProfile() };

/** Đường dẫn file được phép phục vụ, hoặc null. */
export function publicPath(pathname, base = root) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const relative = normalize(decoded === "/" ? "index.html" : decoded.slice(1));
  const allowed =
    PUBLIC_FILES.has(relative.split(sep).join("/")) ||
    PUBLIC_FOLDERS.some((folder) => relative.startsWith(folder + sep));
  return allowed ? join(base, relative) : null;
}
export const validateSystem = validateBosoSystem;

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}
async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2) + "\n");
}
async function body(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return null;
  }
}
function reply(res, status, value) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(value));
}

export function createAppServer({ storageDirectory = dataDirectory } = {}) {
  const profileFile = join(storageDirectory, "profile.json");
  const systemsFile = join(storageDirectory, "systems.json");
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/health")
      return reply(res, 200, { status: "ok" });
    if (url.pathname === "/api/profile") {
      if (req.method === "GET")
        return reply(res, 200, await readJson(profileFile, defaultProfile));
      if (req.method === "PUT") {
        const payload = await body(req);
        const errors = validateProfile(payload);
        if (errors.length)
          return reply(res, 400, { error: errors.join(". "), errors });
        const profile = { ...defaultProfile, ...payload, user };
        // Client cũ không gửi phiên bản: giữ là bản 1 để app nâng cấp khi mở.
        profile.profileVersion = payload.profileVersion ?? 1;
        await writeJson(profileFile, profile);
        return reply(res, 200, profile);
      }
    }
    if (url.pathname === "/api/systems") {
      if (req.method === "GET")
        return reply(res, 200, await readJson(systemsFile, []));
      if (req.method === "POST") {
        const system = await body(req);
        const errors = validateBosoSystem(system);
        if (errors.length) return reply(res, 422, { errors });
        const systems = await readJson(systemsFile, []);
        if (systems.some((item) => item.id === system.id))
          return reply(res, 409, { errors: ["id hệ thống đã tồn tại"] });
        systems.push(system);
        await writeJson(systemsFile, systems);
        return reply(res, 201, system);
      }
    }
    if (url.pathname.startsWith("/api/"))
      return reply(res, 404, { error: "Không tìm thấy API" });
    const file = publicPath(url.pathname);
    try {
      if (!file || !(await stat(file)).isFile()) throw new Error("404");
      const content = await readFile(file);
      res.writeHead(200, {
        "Content-Type": types[extname(file)] || "text/plain",
      });
      res.end(content);
    } catch {
      res.writeHead(404).end("Không tìm thấy trang");
    }
  });
  attachRooms(server);
  return server;
}
if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT) || 4173;
  // Mặc định chỉ máy này mở được; HOST=0.0.0.0 để thử trên điện thoại cùng mạng.
  const host = process.env.HOST || "127.0.0.1";
  createAppServer().listen(port, host, () => {
    console.log(`3C Coach running at http://localhost:${port}`);
    if (host !== "127.0.0.1" && host !== "localhost")
      console.warn(
        "Cảnh báo: mọi máy trong mạng này mở được app và hồ sơ tập của bạn.",
      );
  });
}
