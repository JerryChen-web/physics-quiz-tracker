import { createReadStream, stat } from "node:fs";
import http from "node:http";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
  args.set(process.argv[index], process.argv[index + 1]);
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, "..", "dist");
const host = args.get("--host") ?? "127.0.0.1";
const port = Number(args.get("--port") ?? 4180);
const base = normalizeBase(args.get("--base") ?? "/physics-quiz-tracker/");

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function normalizeBase(value) {
  const withLeadingSlash = value.startsWith("/") ? value : `/${value}`;
  return withLeadingSlash.endsWith("/") ? withLeadingSlash : `${withLeadingSlash}/`;
}

function send(res, statusCode, body) {
  res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(body);
}

function resolvePublicPath(pathname) {
  if (pathname === base.slice(0, -1)) {
    return { redirect: base };
  }

  if (!pathname.startsWith(base)) {
    return { redirect: base };
  }

  const relativePath = pathname.slice(base.length).replace(/^\/+/, "");
  const candidate = relativePath && extname(relativePath)
    ? resolve(root, relativePath)
    : resolve(root, "index.html");

  if (!(candidate === root || candidate.startsWith(root + sep))) {
    return { forbidden: true };
  }

  return { file: candidate };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${host}:${port}`);
  const resolved = resolvePublicPath(decodeURIComponent(url.pathname));

  if (resolved.redirect) {
    res.writeHead(302, { Location: resolved.redirect });
    res.end();
    return;
  }

  if (resolved.forbidden) {
    send(res, 403, "Forbidden");
    return;
  }

  stat(resolved.file, (error, fileStat) => {
    if (error || !fileStat.isFile()) {
      send(res, 404, "Not found");
      return;
    }

    res.writeHead(200, {
      "Content-Type": contentTypes[extname(resolved.file)] ?? "application/octet-stream",
    });
    createReadStream(resolved.file).pipe(res);
  });
});

server.listen(port, host, () => {
  console.log(`Serving ${root}`);
  console.log(`Local: http://${host}:${port}${base}`);
});
