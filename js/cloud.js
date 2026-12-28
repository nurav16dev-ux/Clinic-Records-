/* Clinic Records - Cloud saving (Supabase)
   Every record (patient, OPD entry, treatment, test, expense, glasses order...) is one row in the cloud.
   Each save sends only what changed. Every 20 seconds, and when the window is opened again,
   changes made on other computers are fetched. Without internet, changes wait on this computer
   and are sent by themselves when the internet is back.
   What each login can read or change is checked by the cloud database itself (see cloud/supabase-setup.sql). */
"use strict";
const CLOUD_CFG = window.CLOUD_CONFIG || {};
const CLOUD_ON = !!(CLOUD_CFG.url && CLOUD_CFG.key && window.supabase);
/* Logins are user names; the cloud needs an email-like name. No email is ever sent to it.
   If the cloud refuses the first form, the second is used (login tries both). */
const LOGIN_DOMAINS = ["clinic-records.local", `staff.${(CLOUD_CFG.url || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "")}`];
const loginEmail = (u, i = 0) => `${String(u || "").trim().toLowerCase()}@${LOGIN_DOMAINS[i]}`;
const CLOUD = {
  sb: null, profile: null, profiles: [], hasAdmin: true,
  server: {},    // key -> { key, side, data, deleted, updated_at } as last seen in the cloud
  sent: {},      // key -> JSON text of what the cloud has (or will have once "pending" is sent)
  pending: {},   // key -> row waiting to be sent
  lastPull: null, ok: true, error: "", busy: false, pulling: false,
};
const DENTAL_LISTS = ["patients", "opd", "treatments", "tests", "expenses", "doctors"];
const DENTAL_MAPS = ["morning", "evening", "deposits", "openings", "counts"];
const VISION_LISTS = ["opd", "glasses", "expenses"];
const PAGE_ROWS = 1000;
/* Same text for the same record, whatever order its parts are in (the cloud may reorder them). */
const stable = v => v === undefined ? "null" : JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);

/* A unique number id, so two computers never give the same id to different records. */
let lastCloudId = 0;
function cloudId() { lastCloudId = Math.max(lastCloudId + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000)); return lastCloudId; }

function cloudClient(temp) {
  return supabase.createClient(CLOUD_CFG.url, CLOUD_CFG.key, temp
    ? { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "clinic-temp" } }
    : { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "clinic-cloud-login" } });
}
const cloudErr = e => (e && (e.message || e.error_description || String(e))) || "Unknown problem";
const offline = e => /fetch|network|Failed to|Load failed/i.test(cloudErr(e));

/* ---------- records <-> rows ---------- */
function toRows(d, role) {
  const rows = {}, put = (key, side, data) => (rows[key] = { key, side, data });
  if (role === "admin" || role === "dental") {
    DENTAL_LISTS.forEach(k => (d[k] || []).forEach(x => {
      let v = x;
      if (k === "doctors") { v = { ...x }; delete v.percent; }   // doctor shares are kept in an admin-only row
      put(`${k}:${x.id}`, "dental", v);
    }));
    DENTAL_MAPS.forEach(k => Object.entries(d[k] || {}).forEach(([n, v]) => put(`${k}:${n}`, "dental", v)));
    put("dental-extra", "dental", { excelDone: d.excelDone || {}, lastBackupAt: d.lastBackupAt || null });
  }
  if (role === "admin") {
    const shares = {}; (d.doctors || []).forEach(x => { if (x.percent !== undefined) shares[x.id] = x.percent; });
    put("shares", "admin", shares);
  }
  if (role === "admin" || role === "vision") VISION_LISTS.forEach(k => ((d.vision || {})[k] || []).forEach(x => put(`vision.${k}:${x.id}`, "vision", x)));
  const settings = { ...d.settings }; delete settings.users;
  put("settings", "shared", settings);
  return rows;
}
const byAge = (a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || a.id - b.id;
function fromRows(rows) {
  const d = emptyData(); d.morningFrom15 = true;
  let shares = {};
  for (const r of rows) {
    if (r.deleted || r.data == null) continue;
    const i = r.key.indexOf(":"), coll = i < 0 ? r.key : r.key.slice(0, i), name = i < 0 ? "" : r.key.slice(i + 1);
    if (r.key === "settings") Object.assign(d.settings, r.data);
    else if (r.key === "shares") shares = r.data || {};
    else if (r.key === "dental-extra") { d.excelDone = r.data.excelDone || {}; d.lastBackupAt = r.data.lastBackupAt || null; }
    else if (coll.startsWith("vision.") && VISION_LISTS.includes(coll.slice(7))) d.vision[coll.slice(7)].push(r.data);
    else if (DENTAL_LISTS.includes(coll)) d[coll].push(r.data);
    else if (DENTAL_MAPS.includes(coll)) d[coll][name] = r.data;
  }
  DENTAL_LISTS.forEach(k => d[k].sort(byAge)); VISION_LISTS.forEach(k => d.vision[k].sort(byAge));
  d.doctors.forEach(x => { if (shares[x.id] !== undefined) x.percent = shares[x.id]; });
  d.settings.users = [];
  return upgrade(d);
}
/* What this computer should show: the cloud rows, with changes not yet sent on top. */
const cloudRows = () => Object.values({ ...CLOUD.server, ...CLOUD.pending });

/* ---------- this computer's copy (so the app opens fast and works without internet) ---------- */
const cacheKey = () => `cloud:${CLOUD.profile.id}`;
async function cloudSaveCache() {
  if (!CLOUD.profile) return;
  await idbSet(cacheKey(), { server: CLOUD.server, pending: CLOUD.pending, lastPull: CLOUD.lastPull });
}
async function cloudLoadCache() {
  const c = (await idbGet(cacheKey())) || {};
  CLOUD.server = c.server || {}; CLOUD.pending = c.pending || {}; CLOUD.lastPull = c.lastPull || null;
  CLOUD.sent = {};
  for (const r of cloudRows()) CLOUD.sent[r.key] = r.deleted ? null : stable(r.data);
  DATA = fromRows(cloudRows());
}

/* ---------- send changes ---------- */
async function cloudSave() {
  if (!CLOUD.profile) return;
  const now = toRows(DATA, CLOUD.profile.role);
  for (const k in now) {
    const s = stable(now[k].data);
    if (CLOUD.sent[k] !== s) { CLOUD.pending[k] = { ...now[k], deleted: false }; CLOUD.sent[k] = s; }
  }
  for (const k in CLOUD.sent) if (!now[k] && CLOUD.sent[k] !== null) {   // removed from the list: marked deleted, never erased
    const side = (CLOUD.server[k] || CLOUD.pending[k] || {}).side; if (!side) continue;
    CLOUD.pending[k] = { key: k, side, data: null, deleted: true }; CLOUD.sent[k] = null;
  }
  await cloudSaveCache();
  await cloudFlush();
}
async function cloudFlush() {
  if (CLOUD.busy || !CLOUD.profile) return;
  const keys = Object.keys(CLOUD.pending); if (!keys.length) return cloudStatus(true);
  CLOUD.busy = true;
  try {
    for (let i = 0; i < keys.length; i += 500) {
      const batch = keys.slice(i, i + 500).map(k => CLOUD.pending[k]).filter(Boolean);
      const { data, error } = await CLOUD.sb.from("records").upsert(batch.map(({ key, side, data, deleted }) => ({ key, side, data, deleted })), { onConflict: "key" }).select("key,side,data,deleted,updated_at");
      if (error) throw error;
      for (const r of data) CLOUD.server[r.key] = r;
      batch.forEach(row => { if (CLOUD.pending[row.key] === row) delete CLOUD.pending[row.key]; });   // a newer change made meanwhile stays waiting
    }
    await cloudSaveCache(); cloudStatus(true);
  } catch (e) { cloudStatus(false, e); }
  finally { CLOUD.busy = false; }
}

/* ---------- fetch changes made on other computers ---------- */
async function cloudPull({ quiet } = {}) {
  if (!CLOUD.profile || CLOUD.pulling) return false;
  CLOUD.pulling = true;
  let changed = false;
  try {
    // 2 minutes overlap, in case a save on another computer finished late
    const since = CLOUD.lastPull ? new Date(new Date(CLOUD.lastPull).getTime() - 120000).toISOString() : null;
    let newest = CLOUD.lastPull, from = 0;
    for (;;) {
      let q = CLOUD.sb.from("records").select("key,side,data,deleted,updated_at").order("updated_at").order("key").range(from, from + PAGE_ROWS - 1);
      if (since) q = q.gte("updated_at", since);
      const { data, error } = await q; if (error) throw error;
      for (const r of data) {
        if (!newest || r.updated_at > newest) newest = r.updated_at;
        const had = CLOUD.server[r.key];
        if (had && had.updated_at === r.updated_at) continue;
        CLOUD.server[r.key] = r;
        if (CLOUD.pending[r.key]) continue;   // this computer's change is not sent yet: it wins
        const s = r.deleted ? null : stable(r.data);
        if (CLOUD.sent[r.key] !== s) { CLOUD.sent[r.key] = s; changed = true; }
      }
      if (data.length < PAGE_ROWS) break;
      from += PAGE_ROWS;
    }
    CLOUD.lastPull = newest;
    if (changed) DATA = fromRows(cloudRows());
    await cloudSaveCache();
    cloudStatus(true);
  } catch (e) { cloudStatus(false, e); }
  finally { CLOUD.pulling = false; }
  if (changed && !quiet) cloudRefreshScreen();
  return changed;
}
/* Show the new records, unless someone is in the middle of typing in a form. */
function typing() {
  if (document.querySelector("#modal-root .modal")) return true;
  return [...document.querySelectorAll("#app form input, #app form textarea, #app form select")].some(i =>
    i.type !== "hidden" && (i.type === "checkbox" || i.type === "radio" ? i.checked !== i.defaultChecked : i.value !== i.defaultValue));
}
let refreshLater = false;
function cloudRefreshScreen() { if (!UNLOCKED) return; if (typing()) { refreshLater = true; return; } refreshLater = false; render({ keepScroll: true }); }

function cloudStatus(ok, e) {
  CLOUD.ok = ok; CLOUD.error = ok ? "" : (offline(e) ? "No internet" : cloudErr(e));
  if (!ok) console.warn("Cloud:", e);
  renderFileBar();
}
function cloudBar() {
  const waiting = Object.keys(CLOUD.pending).length;
  if (CLOUD.ok && !waiting) return `<div class="filebar ok">☁ Saved in the cloud. The same records open on every computer.</div>`;
  if (CLOUD.ok) return `<div class="filebar warn">☁ Sending ${waiting} change${waiting > 1 ? "s" : ""} to the cloud…</div>`;
  return `<div class="filebar bad"><strong>Not connected to the cloud</strong> (${h(CLOUD.error)}). ${waiting ? `${waiting} change${waiting > 1 ? "s are" : " is"} kept on this computer and will be sent by itself when the internet is back.` : "Entries made now are kept on this computer and sent when the internet is back."} Do not close the browser until this bar turns green.</div>`;
}

/* ---------- logins ---------- */
async function cloudProfile() {
  const { data: { user } } = await CLOUD.sb.auth.getUser();
  if (!user) return null;
  const { data, error } = await CLOUD.sb.from("profiles").select("id,username,role").eq("id", user.id).maybeSingle();
  if (error) throw error;
  return data;
}
async function cloudLoadProfiles() {
  if (CLOUD.profile?.role !== "admin") { CLOUD.profiles = CLOUD.profile ? [CLOUD.profile] : []; return; }
  const { data, error } = await CLOUD.sb.from("profiles").select("id,username,role,created_at").order("created_at");
  if (error) throw error;
  CLOUD.profiles = data;
}
/* After a login (or when the page opens and the login is remembered) */
async function cloudOpen() {
  const p = await cloudProfile();
  if (!p) return { error: "User name or password is wrong." };
  if (p.role === "none") { await CLOUD.sb.auth.signOut(); return { error: "This login has no access. Please ask admin." }; }
  CLOUD.profile = p; CURRENT = p.username; await idbSet("cloud:profile", p);
  await cloudLoadCache();
  await cloudPull({ quiet: true });
  await cloudLoadProfiles().catch(() => {});
  if (p.role !== "vision" && addStartingDoctors()) await save();
  cloudFlush();
  return { user: { user: p.username, role: p.role } };
}
async function cloudSignIn(name, password, client = CLOUD.sb) {
  let r;
  for (let i = 0; i < LOGIN_DOMAINS.length; i++) {
    r = await client.auth.signInWithPassword({ email: loginEmail(name, i), password });
    if (!r.error || offline(r.error) || /confirm/i.test(r.error.message)) return r;
  }
  return r;
}
async function cloudLogin(name, password) {
  const { error } = await cloudSignIn(name, password);
  if (error) return { error: offline(error) ? "No internet. Please check the connection and try again." : /confirm/i.test(error.message) ? "This login is not confirmed. In Supabase, turn off 'Confirm email' (see the setup steps)." : "User name or password is wrong." };
  return cloudOpen();
}
/* "Confirm email" must be off in Supabase, otherwise Supabase would try to send emails to these made-up names. */
async function confirmEmailOff() {
  const r = await fetch(`${CLOUD_CFG.url}/auth/v1/settings`, { headers: { apikey: CLOUD_CFG.key } });
  return !!(await r.json()).mailer_autoconfirm;
}
async function cloudCreateLogin(name, password, client = CLOUD.sb) {
  try { if (!(await confirmEmailOff())) return { error: "First turn off 'Confirm email' in Supabase: Authentication → Sign In / Providers → Email (see the setup steps). Nothing was created." }; }
  catch (e) { return { error: "No internet. Please check the connection and try again." }; }
  let data, error;
  for (let i = 0; i < LOGIN_DOMAINS.length; i++) {
    ({ data, error } = await client.auth.signUp({ email: loginEmail(name, i), password, options: { data: { username: name } } }));
    if (!error || !/invalid/i.test(error.message) || /password/i.test(error.message)) break;
  }
  if (error) return { error: /registered|exists/i.test(error.message) ? "This user name is already used." : cloudErr(error) };
  if (!data.session) return { error: "Supabase is asking for email confirmation. Turn off 'Confirm email' in Supabase (see the setup steps), then try again." };
  return { id: data.user.id };
}
async function cloudSetupAdmin(name, password) {
  const r = await cloudCreateLogin(name, password); if (r.error) return r;
  CLOUD.hasAdmin = true;
  return cloudOpen();
}
async function cloudAddLogin(name, password, role) {
  const r = await cloudCreateLogin(name, password, cloudClient(true)); if (r.error) return r;
  const { error } = await CLOUD.sb.from("profiles").update({ role }).eq("id", r.id);
  if (error) return { error: cloudErr(error) };
  await cloudLoadProfiles(); return {};
}
async function cloudSetRole(id, role) {
  const { error } = await CLOUD.sb.from("profiles").update({ role }).eq("id", id);
  if (error) throw error; await cloudLoadProfiles();
}
async function cloudSetPassword(id, password) {
  const { error } = await CLOUD.sb.rpc("admin_set_password", { target: id, new_password: password }); if (error) throw error;
}
async function cloudChangeOwnPassword(old, password) {
  const { error: e1 } = await cloudSignIn(CURRENT, old);
  if (e1) return { old: "Current password is wrong." };
  const { error } = await CLOUD.sb.auth.updateUser({ password }); if (error) return { password: cloudErr(error) };
  return {};
}
async function cloudLogout() {
  try { await cloudSaveCache(); } catch {}
  CLOUD.profile = null; CLOUD.profiles = []; DATA = upgrade(emptyData());
  try { await CLOUD.sb.auth.signOut({ scope: "local" }); } catch {}
}
async function cloudSpaceUsed() {
  const { data, error } = await CLOUD.sb.rpc("space_used"); if (error) throw error; return data;
}

/* ---------- moving this computer's old records into the cloud (admin, once) ---------- */
async function localRecords() {
  let d = await idbGet("data");
  if (SERVER_MODE) { try { const f = await serverRead(); if (f && (!d || (f.savedAt || "") > (d.savedAt || ""))) d = f; } catch {} }
  return d && hasRecords(d) ? upgrade(d) : null;
}
const cloudHasRecords = () => hasRecords(DATA) || ["opd", "glasses"].some(k => DATA.vision[k].length);
const recordCounts = d => ({ patients: d.patients.filter(x => !x.demo).length, opd: d.opd.filter(x => !x.demo).length, treatments: d.treatments.filter(x => !x.demo).length, tests: d.tests.filter(x => !x.demo).length, expenses: d.expenses.filter(x => !x.demo).length, visionOpd: d.vision.opd.filter(x => !x.demo).length, glasses: d.vision.glasses.filter(x => !x.demo).length });
async function moveToCloud() {
  const local = await localRecords(); if (!local) return tell("Nothing to move", "No records were found on this computer.");
  const c = recordCounts(local);
  if (!(await ask("Move this computer's records to the cloud?", `${c.patients} patients, ${c.opd} OPD, ${c.treatments} treatments, ${c.tests} tests, ${c.expenses} expenses, ${c.visionOpd} Vision OPD and ${c.glasses} glasses orders, plus doctors and settings. Practice ("Demo") records are left out. The copy on this computer stays as it is.`, "Yes, move"))) return;
  DATA = local; removeDemo("all");
  DATA.settings = { ...DATA.settings, users: [] };
  if (!local.doctors.length) DATA.doctors = fromRows(cloudRows()).doctors;
  await save();
  await cloudFlush();
  if (Object.keys(CLOUD.pending).length) return tell("Not finished", "Some records could not be sent yet (no internet?). They are kept on this computer and will be sent by themselves. Check again in a few minutes.");
  CLOUD.lastPull = null; CLOUD.server = {}; CLOUD.sent = {};
  await cloudPull({ quiet: true });
  const n = recordCounts(DATA), same = Object.keys(c).every(k => c[k] === n[k]);
  tell(same ? "All records are in the cloud ✓" : "Please check", `${same ? "The cloud now has exactly the same records as this computer:" : "The cloud has different numbers from this computer:"} ${n.patients} patients, ${n.opd} OPD, ${n.treatments} treatments, ${n.tests} tests, ${n.expenses} expenses, ${n.visionOpd} Vision OPD, ${n.glasses} glasses orders.`);
  render();
}

/* ---------- start ---------- */
async function cloudStart() {
  CLOUD.sb = cloudClient(false);
  if (SERVER_MODE) { FILE.server = true; FILE.ok = true; }   // the clinic PC still keeps a daily file copy (admin only)
  const { data: { session } } = await CLOUD.sb.auth.getSession();
  if (session) {
    try {
      const r = await cloudOpen();
      if (r.user) unlock(r.user); else flash(r.error, "error");
    } catch (e) {   // no internet: open from this computer's copy
      const id = session.user.id, c = await idbGet(`cloud:${id}`), p = c && (await idbGet("cloud:profile"));
      if (p && p.id === id) { CLOUD.profile = p; CURRENT = p.username; await cloudLoadCache(); unlock({ user: p.username, role: p.role }); cloudStatus(false, e); }
    }
  }
  if (!UNLOCKED) {
    try { const { data, error } = await CLOUD.sb.rpc("has_admin"); if (error) throw error; CLOUD.hasAdmin = !!data; }
    catch (e) { CLOUD.hasAdmin = true; cloudStatus(false, e); }
  }
  setInterval(() => { if (CLOUD.profile) { cloudFlush(); cloudPull(); } }, 20000);
  window.addEventListener("focus", () => CLOUD.profile && cloudPull());
  window.addEventListener("online", () => CLOUD.profile && (cloudFlush(), cloudPull()));
  document.addEventListener("focusout", () => setTimeout(() => { if (refreshLater && !typing()) cloudRefreshScreen(); }, 300));
}
