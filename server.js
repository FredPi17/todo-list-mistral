const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "tasks.json");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

function readTasks() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeTasks(tasks) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2));
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => resolve(body));
  });
}

const server = http.createServer(async (req, res) => {
  const url = req.url.split("?")[0];

  if (req.method === "OPTIONS") return sendJson(res, 204, {});

  if (url === "/api/tasks" && req.method === "GET") {
    return sendJson(res, 200, readTasks());
  }

  if (url === "/api/tasks" && (req.method === "PUT" || req.method === "POST")) {
    try {
      const tasks = JSON.parse(await readBody(req));
      if (!Array.isArray(tasks)) return sendJson(res, 400, { error: "Tableau attendu" });
      writeTasks(tasks);
      return sendJson(res, 200, { ok: true });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }

  if (url === "/api/notion" && req.method === "POST") {
    try {
      const { token, method = "GET", path: notionPath, payload } = JSON.parse(await readBody(req));
      if (!token || !notionPath || !notionPath.startsWith("/")) {
        return sendJson(res, 400, { error: "token et path requis" });
      }
      const data = JSON.stringify(payload || {});
      const upstream = http.request(
        {
          hostname: "api.notion.com",
          path: "/v1" + notionPath,
          method,
          headers: {
            Authorization: "Bearer " + token,
            "Notion-Version": "2022-06-28",
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(data),
          },
        },
        (r) => {
          let out = "";
          r.on("data", (chunk) => (out += chunk));
          r.on("end", () => {
            try {
              sendJson(res, r.statusCode, JSON.parse(out || "{}"));
            } catch {
              sendJson(res, r.statusCode, { raw: out });
            }
          });
        }
      );
      upstream.on("error", (e) => sendJson(res, 502, { error: e.message }));
      upstream.write(data);
      upstream.end();
    } catch (e) {
      sendJson(res, 400, { error: e.message });
    }
    return;
  }

  const file = path.join(__dirname, url === "/" ? "index.html" : url);
  if (!file.startsWith(__dirname)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(file, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not found");
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`✅ Todo app disponible sur http://localhost:${PORT}`);
  console.log(`   API tâches   : http://localhost:${PORT}/api/tasks`);
  console.log(`   Proxy Notion : http://localhost:${PORT}/api/notion`);
});
