/* Clinic Records - Every save is also written to a data file (clinic-data.json) in the clinic folder */
"use strict";
/* The browser keeps a copy too. When both have records, the newer one is used. */
const FILE = { handle: null, ok: false, error: "", server: false };
/* Opened through "Start Clinic": the small local program saves everything by itself, no file picking needed */
const SERVER_MODE = location.protocol.startsWith("http") && ["localhost", "127.0.0.1"].includes(location.hostname);
const SERVER_DOWN = "The Start Clinic window was closed, so entries are not being saved to the file.";

async function serverRead() {
  const r = await fetch("/api/data", { headers: { "X-Clinic": "1" }, cache: "no-store" });
  if (r.status === 204) return null;
  if (!r.ok) throw new Error(SERVER_DOWN);
  return JSON.parse(await r.text() || "null");
}
async function useServer() {
  FILE.server = true;
  try {
    const fromFile = await serverRead();
    if (hasRecords(fromFile) && (!hasRecords(DATA) || (fromFile.savedAt || "") > (DATA.savedAt || ""))) { DATA = upgrade(fromFile); await idbSet("data", DATA); }
    FILE.ok = true; FILE.error = "";
    await writeDataFile();
  } catch (err) { FILE.ok = false; FILE.error = err instanceof TypeError ? SERVER_DOWN : err.message; renderFileBar(); }
}
const hasRecords = d => !!d && ["patients", "opd", "treatments", "tests", "expenses"].some(k => (d[k] || []).length);

async function fileAllowed(ask) {
  if (!FILE.handle) return false;
  const opts = { mode: "readwrite" };
  let p = await FILE.handle.queryPermission(opts);
  if (p !== "granted" && ask) p = await FILE.handle.requestPermission(opts);
  return p === "granted";
}
async function readDataFile() {
  const text = await (await FILE.handle.getFile()).text();
  if (!text.trim()) return null;
  const d = JSON.parse(text);
  if (d.format !== "dental-clinic-records") throw new Error("This file is not a clinic records file.");
  return d;
}
async function writeDataFile() {
  if (FILE.server) {
    try {
      const r = await fetch("/api/data", { method: "PUT", headers: { "X-Clinic": "1", "Content-Type": "application/json" }, body: JSON.stringify(DATA) });
      if (!r.ok) throw new Error(await r.text());
      FILE.ok = true; FILE.error = "";
    } catch (err) { FILE.ok = false; FILE.error = err instanceof TypeError ? SERVER_DOWN : err.message; }
    return renderFileBar();
  }
  if (!FILE.handle || !FILE.ok) return;
  try {
    const w = await FILE.handle.createWritable();
    await w.write(JSON.stringify(DATA)); await w.close(); FILE.error = "";
  } catch (err) { FILE.ok = false; FILE.error = err.message; }
  renderFileBar();
}
/* Connect a data file. ask = true only after a click (Chrome shows "Allow"). */
async function useDataFile(handle, ask) {
  FILE.handle = handle; FILE.error = "";
  try {
    if (!(await fileAllowed(ask))) { FILE.ok = false; return false; }
    const fromFile = await readDataFile();
    if (hasRecords(fromFile) && (!hasRecords(DATA) || (fromFile.savedAt || "") > (DATA.savedAt || ""))) {
      DATA = upgrade(fromFile); await idbSet("data", DATA);
    }
    FILE.ok = true; await idbSet("fileHandle", handle);
    await writeDataFile();
    return true;
  } catch (err) { FILE.ok = false; FILE.error = err.message; return false; }
  finally { renderFileBar(); }
}
const FILE_TYPES = [{ description: "Clinic data", accept: { "application/json": [".json"] } }];
async function fileAction(act) {
  try {
    if (act === "file-new") await useDataFile(await showSaveFilePicker({ suggestedName: "clinic-data.json", types: FILE_TYPES }), true);
    if (act === "file-open") await useDataFile((await showOpenFilePicker({ types: FILE_TYPES }))[0], true);
    if (act === "file-connect") await useDataFile(FILE.handle, true);
  } catch (err) { if (err.name !== "AbortError") { FILE.error = err.message; renderFileBar(); } }
  render({ keepScroll: true });
}
function renderFileBar() {
  const bar = $("#filebar"); if (!bar) return;
  if (CLOUD_ON) { bar.innerHTML = UNLOCKED ? cloudBar() : ""; return; }
  const name = FILE.handle ? h(FILE.handle.name) : "clinic-data.json";
  const err = FILE.error ? ` <span class="gpay">(${h(FILE.error)})</span>` : "";
  if (FILE.server) {
    bar.innerHTML = FILE.ok ? `<div class="filebar ok">✓ Every entry is saved automatically in <strong>clinic-data.json</strong> in the Clinic Recods folder.</div>`
      : `<div class="filebar bad"><strong>Not saving!</strong> ${h(FILE.error || SERVER_DOWN)} Double-click <strong>Start Clinic</strong> in the Clinic Recods folder, then press F5 here.</div>`;
    return;
  }
  if (FILE.ok) bar.innerHTML = `<div class="filebar ok">✓ Every entry is saved in the file <strong>${name}</strong>${err}</div>`;
  else if (FILE.handle) bar.innerHTML = `<div class="filebar warn">Click to keep saving your entries in <strong>${name}</strong>
    <button class="btn small" data-file="file-connect">Connect data file</button>${err}</div>`;
  else bar.innerHTML = `<div class="filebar bad">Entries are saved only inside this browser. To save them automatically, close this page and open the app by double-clicking <strong>Start Clinic</strong> in the Clinic Recods folder.</div>`;
}
document.addEventListener("click", ev => { const b = ev.target.closest("[data-file]"); if (b) fileAction(b.dataset.file); });
