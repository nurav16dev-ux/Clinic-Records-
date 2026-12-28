/* Clinic Records - small local program that opens the app and saves every entry in clinic-data.json.
   Start it by double-clicking "Start Clinic.bat" (or: npm start). Only this computer can reach it. */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), { exec } = require("child_process");

const PORT = 5050, ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "clinic-data.json"), BACKUP_DIR = path.join(ROOT, "backups");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json", ".md": "text/plain" };
const ALLOWED_HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const today = () => new Date().toLocaleDateString("en-CA");   // YYYY-MM-DD

function send(res, code, body, type = "text/plain") {
  res.writeHead(code, { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}
function saveData(text) {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, DATA_FILE);   // the old file is replaced only after the new one is fully written
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.writeFileSync(path.join(BACKUP_DIR, `clinic-data-${today()}.json`), text);   // one copy per day
}

const server = http.createServer((req, res) => {
  if (!ALLOWED_HOSTS.includes(req.headers.host)) return send(res, 403, "Not allowed");
  const url = decodeURIComponent(req.url.split("?")[0]);

  if (url === "/api/data") {
    if (req.headers["x-clinic"] !== "1") return send(res, 403, "Not allowed");   // blocks other websites
    if (req.method === "GET") return fs.existsSync(DATA_FILE) ? send(res, 200, fs.readFileSync(DATA_FILE, "utf8"), "application/json") : send(res, 204, "");
    if (req.method === "PUT") {
      const parts = []; let size = 0;
      req.on("data", c => { size += c.length; if (size > 200e6) req.destroy(); else parts.push(c); });
      req.on("end", () => {
        const text = Buffer.concat(parts).toString("utf8");
        try { if (JSON.parse(text).format !== "dental-clinic-records") throw new Error("wrong file"); }
        catch { return send(res, 400, "Not clinic records"); }
        try { saveData(text); send(res, 200, "saved"); } catch (err) { send(res, 500, err.message); }
      });
      return;
    }
    return send(res, 405, "");
  }

  // app files
  const file = path.normalize(path.join(ROOT, url === "/" ? "ClinicRecords.html" : url));
  const rel = path.relative(ROOT, file);
  if (rel.startsWith("..") || path.isAbsolute(rel) || /^(clinic-data|backups|server\.js|node_modules)/i.test(rel)) return send(res, 404, "Not found");
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, "Not found");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(buf);
  });
});

server.on("error", err => {
  if (err.code === "EADDRINUSE") { console.log("Clinic Records is already running. Opening it in the browser..."); openBrowser(); setTimeout(() => process.exit(0), 1500); }
  else { console.error(err); }
});
function openBrowser() {
  const url = `http://localhost:${PORT}/`;
  if (process.argv.includes("--no-open")) return;
  exec(process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`);
}
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Clinic Records is running at http://localhost:${PORT}/`);
  console.log("Entries are saved in clinic-data.json, with a copy for each day in the backups folder.");
  console.log("Keep this window open while you work. Close it at the end of the day.");
  openBrowser();
});
