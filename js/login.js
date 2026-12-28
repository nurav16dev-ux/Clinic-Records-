/* Clinic Records - Logins. Each login has a role:
   admin  = sees Dental and Vision (switch with the two buttons at the top)
   dental = sees only the Dental clinic pages
   vision = sees only the Vision Center pages
   Passwords are never stored, only a scrambled check value. */
"use strict";
const LOCK_AFTER_MIN = 30;   // log out by itself after 30 minutes with no use
const ROLES = [["dental", "Dental only"], ["vision", "Vision only"], ["admin", "Admin (Dental + Vision)"]];
const roleLabel = r => (ROLES.find(x => x[0] === r) || [, r])[1];
let CURRENT = sessionStorage.getItem("clinicUser") || "";
let UNLOCKED = false;   // set after the data is loaded (see refreshLogin)
let lastUse = Date.now();

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 150000 }, key, 256));
}
/* With the cloud on, logins are kept in the cloud (Supabase); otherwise on this computer. */
const users = () => CLOUD_ON ? CLOUD.profiles.filter(p => p.role !== "none").map(p => ({ user: p.username, role: p.role, id: p.id })) : DATA.settings.users || [];
const userByName = n => users().find(u => u.user === String(n || "").trim().toLowerCase());
const me = () => (!UNLOCKED ? null : CLOUD_ON ? (CLOUD.profile ? { user: CLOUD.profile.username, role: CLOUD.profile.role } : null) : userByName(CURRENT));
const isAdmin = () => me()?.role === "admin";
/* Which side is showing: "dental" or "vision". Admin can switch; others are fixed to their role. */
function mode() {
  const u = me(); if (!u) return "dental";
  if (u.role !== "admin") return u.role;
  return sessionStorage.getItem("clinicMode") === "vision" ? "vision" : "dental";
}
function setMode(m) { sessionStorage.setItem("clinicMode", m); }

/* Older data had one login: it becomes the admin login. */
function upgradeLogins(d = DATA) {
  const s = d.settings;
  if (!s.users) s.users = s.login ? [{ ...s.login, role: "admin" }] : [];
  delete s.login;
}
async function makeUser(user, password, role) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { user: user.trim().toLowerCase(), role, salt, hash: await passwordHash(password, salt) };
}
async function checkLogin(user, password) {
  const u = userByName(user);
  return !!u && (await passwordHash(password, u.salt)) === u.hash ? u : null;
}
function unlock(user) {
  CURRENT = user ? user.user : ""; UNLOCKED = !!user; lastUse = Date.now();
  if (user) sessionStorage.setItem("clinicUser", CURRENT); else { sessionStorage.removeItem("clinicUser"); sessionStorage.removeItem("clinicMode"); }
  document.body.classList.toggle("locked", !user);
  if (!user && CLOUD_ON && CLOUD.profile) cloudLogout();
}
/* After loading data: stay logged in on refresh only if that login still exists. */
function refreshLogin() { if (CLOUD_ON) return; UNLOCKED = !!userByName(CURRENT); if (!UNLOCKED) CURRENT = ""; }

/* The login page (or "create admin login" the first time) */
function loginPage(state = {}) {
  const e = state.errors || {}, v = state.values || {}, first = CLOUD_ON ? !CLOUD.hasAdmin : !users().length;
  return `<div class="card login-card"><img src="images/logo.png" alt="" class="login-logo">
    <h1>${h(DATA.settings.clinicName)}</h1>
    ${first ? `<p>Create the <strong>admin</strong> login. Admin can see Dental and Vision and add logins for staff. Write the password down and keep it safe: it cannot be recovered.</p>` : `<p>Please log in to see the records.</p>`}
    <form data-form="${first ? "login-setup" : "login"}">
      ${field("user", "User name", v.user, { required: true, errors: e, attrs: 'autocomplete="username" autofocus' })}
      ${field("password", "Password", "", { type: "password", required: true, errors: e, help: first ? "At least 6 letters or numbers" : "", attrs: `autocomplete="${first ? "new-password" : "current-password"}"` })}
      ${first ? field("password2", "Type the password again", "", { type: "password", required: true, errors: e, attrs: 'autocomplete="new-password"' }) : ""}
      <button class="btn big" type="submit" style="width:100%">${first ? "Create admin login" : "Log in"}</button></form></div>`;
}

/* Change own password (Backup page and Vision settings) */
function changeLoginCard(state = {}) {
  const e = state.errors || {};
  return `<form class="card" data-form="login-change"><h2>Change my password</h2><p class="muted">Logged in as <strong>${h(CURRENT)}</strong> (${h(roleLabel(me()?.role))})</p>
    <div class="form-grid">${field("old", "Current password", "", { type: "password", required: true, errors: e, attrs: 'autocomplete="current-password"' })}
    ${field("password", "New password", "", { type: "password", required: true, errors: e, help: "At least 6 letters or numbers", attrs: 'autocomplete="new-password"' })}
    ${field("password2", "Type the new password again", "", { type: "password", required: true, errors: e, attrs: 'autocomplete="new-password"' })}</div>
    <button class="btn light" type="submit">Save new password</button></form>`;
}

function checkNewPassword(v, e) {
  if ((v.password || "").length < 6) e.password = "Use at least 6 letters or numbers.";
  else if (v.password !== v.password2) e.password2 = "The two passwords are not the same.";
}
async function loginForm(kind, f) {
  const v = formData(f), e = {};
  if (CLOUD_ON) return cloudLoginForm(kind, f, v, e);
  if (kind === "login") {
    const u = await checkLogin(v.user || "", v.password || "");
    if (u) { unlock(u); flash(`Welcome, ${u.user}.`); return go(mode() === "vision" ? "#/v" : "#/"); }
    return render({ errors: { password: "User name or password is wrong." }, values: { user: v.user } });
  }
  if (kind === "login-setup") {
    if (users().length) return render();
    if (!(v.user || "").trim()) e.user = "Type a user name.";
    checkNewPassword(v, e);
    if (Object.keys(e).length) return render({ errors: e, values: { user: v.user } });
    const u = await makeUser(v.user, v.password, "admin"); DATA.settings.users = [u]; await save();
    unlock(u); flash("Admin login created. Add staff logins on the Logins page."); return go("#/");
  }
  if (kind === "login-change") {
    const u = me();
    if (!(await checkLogin(CURRENT, v.old || ""))) e.old = "Current password is wrong.";
    checkNewPassword(v, e);
    if (Object.keys(e).length) return render({ errors: e });
    Object.assign(u, await makeUser(u.user, v.password, u.role)); await save(); flash("Password changed."); render();
  }
}

async function cloudLoginForm(kind, f, v, e) {
  const name = (v.user || "").trim().toLowerCase();
  if (kind === "login" || kind === "login-setup") {
    if (kind === "login-setup") {
      if (!name) e.user = "Type a user name."; else if (!/^[a-z0-9._-]{3,30}$/.test(name)) e.user = "Use 3 to 30 letters or numbers, no spaces.";
      checkNewPassword(v, e);
      if (Object.keys(e).length) return render({ errors: e, values: { user: v.user } });
    }
    const btn = f.querySelector("button[type=submit]"); if (btn) { btn.disabled = true; btn.textContent = "Please wait…"; }
    const r = kind === "login" ? await cloudLogin(name, v.password || "") : await cloudSetupAdmin(name, v.password);
    if (r.error) return render({ errors: { [kind === "login" ? "password" : "user"]: r.error }, values: { user: v.user } });
    unlock(r.user);
    flash(kind === "login" ? `Welcome, ${r.user.user}.` : "Admin login created. Add staff logins on the Logins page.");
    return go(mode() === "vision" ? "#/v" : "#/");
  }
  if (kind === "login-change") {
    checkNewPassword(v, e);
    if (!Object.keys(e).length) Object.assign(e, await cloudChangeOwnPassword(v.old || "", v.password));
    if (Object.keys(e).length) return render({ errors: e });
    flash("Password changed."); render();
  }
}

/* ===================== LOGINS PAGE (admin only) ===================== */
page("/users", ({ state }) => {
  const e = state.errors || {}, v = state.values || { role: "dental" };
  return `<h1>Logins</h1>
  <p>Each person gets their own login. <strong>Dental</strong> logins see only the dental clinic, <strong>Vision</strong> logins see only the Vision Center, and <strong>Admin</strong> sees both.</p>
  <div class="table-wrap"><table><thead><tr><th>User name</th><th>Can see</th><th class="no-print"></th></tr></thead><tbody>
  ${users().map(u => `<tr><td><strong>${h(u.user)}</strong>${u.user === CURRENT ? ' <span class="muted">(you)</span>' : ""}</td><td>${h(roleLabel(u.role))}</td>
    <td class="no-print">${u.user === CURRENT ? "" : `<button class="btn small light" data-act="user-reset" data-user="${h(u.user)}">New password</button> <button class="btn small light" data-act="user-remove" data-user="${h(u.user)}">Remove</button>`}</td></tr>`).join("")}
  </tbody></table></div>
  <form class="card" data-form="user-add" style="max-width:760px"><h2>Add a login</h2>
    <div class="form-grid">${field("user", "User name", v.user, { required: true, errors: e, help: "e.g. vision1, reception" })}
    ${field("role", "Can see", v.role, { type: "select", options: ROLES, errors: e })}
    ${field("password", "Password", "", { type: "password", required: true, errors: e, help: "At least 6 letters or numbers", attrs: 'autocomplete="new-password"' })}
    ${field("password2", "Type the password again", "", { type: "password", required: true, errors: e, attrs: 'autocomplete="new-password"' })}</div>
    <button class="btn" type="submit">Add login</button></form>
  ${changeLoginCard(state)}`;
});
async function addUserForm(f) {
  const v = formData(f), e = {};
  const name = (v.user || "").trim().toLowerCase();
  if (!name) e.user = "Type a user name.";
  else if (!/^[a-z0-9._-]{3,30}$/.test(name)) e.user = "Use 3 to 30 letters or numbers, no spaces.";
  else if (userByName(name)) e.user = "This user name is already used.";
  if (!ROLES.some(r => r[0] === v.role)) e.role = "Choose what this login can see.";
  checkNewPassword(v, e);
  if (Object.keys(e).length) return render({ errors: e, values: { user: v.user, role: v.role } });
  if (CLOUD_ON) { const r = await cloudAddLogin(name, v.password, v.role); if (r.error) return render({ errors: { user: r.error }, values: { user: v.user, role: v.role } }); }
  else { DATA.settings.users.push(await makeUser(name, v.password, v.role)); await save(); }
  flash(`Login "${name}" added (${roleLabel(v.role)}).`); render();
}
async function resetUserPassword(name) {
  const u = userByName(name); if (!u) return;
  const ok = await modal(`<h2>New password for ${h(u.user)}</h2>
    <div class="field"><label for="f-np">New password</label><input type="password" id="f-np" data-focus autocomplete="new-password"><small class="help">At least 6 letters or numbers</small></div>
    <div class="actions"><button class="btn" type="submit">Save</button><button class="btn light" type="button" data-cancel>Cancel</button></div>`);
  if (!ok) return;
  const p = window.__lastModalValue || "";
  if (p.length < 6) return tell("Password too short", "Use at least 6 letters or numbers. Nothing was changed.");
  if (CLOUD_ON) await cloudSetPassword(u.id, p); else { Object.assign(u, await makeUser(u.user, p, u.role)); await save(); }
  flash(`Password changed for ${u.user}.`); render();
}
async function removeUser(name) {
  const u = userByName(name); if (!u || u.user === CURRENT) return;
  if (!(await ask(`Remove login "${u.user}"?`, "This person will not be able to log in any more. No records are deleted.", "Yes, remove"))) return;
  if (CLOUD_ON) await cloudSetRole(u.id, "none"); else { DATA.settings.users = users().filter(x => x !== u); await save(); }
  flash(`Login "${u.user}" removed.`); render();
}

page("/password", ({ state }) => `<h1>Settings</h1>${practiceCard("dental")}${changeLoginCard(state)}`);

/* Lock again after some time with nobody using it */
["click", "keydown", "mousemove"].forEach(t => document.addEventListener(t, () => (lastUse = Date.now()), { passive: true }));
setInterval(() => { if (UNLOCKED && Date.now() - lastUse > LOCK_AFTER_MIN * 60000) { unlock(null); render(); } }, 30000);
