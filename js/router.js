/* Clinic Records - Pages and the top menu */
"use strict";
/* ===================== PAGES & MENU ===================== */
const PAGES = [];
const page = (pattern, fn) => PAGES.push({ parts: pattern.split("/").filter(Boolean), fn });
function route() {
  const [path, query = ""] = (location.hash.slice(1) || "/").split("?");
  return { parts: path.split("/").filter(Boolean), params: Object.fromEntries(new URLSearchParams(query)) };
}
function render(state = {}) {
  const { parts, params } = route();
  renderMenu();
  if (!UNLOCKED) {   // nothing is shown until the user logs in
    $("#app").innerHTML = (FLASH ? `<div class="flash ${FLASH.kind}">${h(FLASH.msg)}</div>` : "") + loginPage(state); FLASH = null;
    $("#app").querySelectorAll("form").forEach(f => (f.noValidate = true));
    return $("#app").querySelector("[autofocus]")?.focus();
  }
  /* Each login sees only its own side: vision pages start with /v, Logins and Backup are for admin. */
  const visionPage = parts[0] === "v", adminPage = ["users", "backup", "rates"].includes(parts[0]), role = me().role;
  if ((role === "dental" && (visionPage || adminPage)) || (role === "vision" && !visionPage)) return go(role === "vision" ? "#/v" : "#/");
  if (role === "admin" && (visionPage ? "vision" : adminPage ? mode() : "dental") !== mode()) { setMode(visionPage ? "vision" : "dental"); renderMenu(); }
  document.body.classList.toggle("vision", mode() === "vision");
  for (const p of PAGES) {
    if (p.parts.length !== parts.length) continue;
    const args = {}; let ok = true;
    p.parts.forEach((seg, i) => { if (seg.startsWith(":")) args[seg.slice(1)] = decodeURIComponent(parts[i]); else if (seg !== parts[i]) ok = false; });
    if (!ok) continue;
    let html = p.fn({ ...args, params, state });
    if (FLASH) { html = `<div class="flash ${FLASH.kind}">${h(FLASH.msg)}</div>` + html; FLASH = null; }
    $("#app").innerHTML = html;
    $("#app").querySelectorAll("form").forEach(f => (f.noValidate = true));
    $("#app").querySelectorAll("form[data-form=entry]").forEach(showDue);
    $("#app").querySelector("[autofocus]")?.focus();
    if (!state.keepScroll) window.scrollTo(0, 0);
    return;
  }
  $("#app").innerHTML = `<h1>Page not found</h1><p><a href="#/">Go to Today</a></p>`;
}
const go = hash => (location.hash === hash ? render() : (location.hash = hash));
window.addEventListener("hashchange", () => render());
function renderMenu() {
  document.body.classList.toggle("locked", !UNLOCKED);
  const vision = UNLOCKED && mode() === "vision", name = vision ? DATA.settings.visionName : DATA.settings.clinicName;
  document.title = name + " Records";
  $("#clinic-name").innerHTML = `<img src="images/${vision ? "vision-logo.png" : "logo.png"}" alt="" class="logo"> ${h(name)}`;
  const icon = document.querySelector("link[rel=icon]"); if (icon) icon.href = vision ? "images/vision-icon.png" : "images/icon.png";
  $("#clinic-name").href = vision ? "#/v" : "#/";
  $("#switch").innerHTML = UNLOCKED && isAdmin() ? `<a href="#/" class="${vision ? "" : "on"}">🦷 Dental</a><a href="#/v" class="${vision ? "on" : ""}">👁 Vision</a>` : "";
  $("#who").textContent = UNLOCKED ? CURRENT : "";
  const p = "/" + route().parts.join("/"), admin = isAdmin() ? [["#/rates", "Rate list", p === "/rates"], ["#/users", "Logins", p === "/users"], ["#/backup", "Backup", p === "/backup"]] : [];
  const links = vision ? [["#/v", "Today", p === "/v"], ["#/v/opd", "OPD", p.startsWith("/v/opd")], ["#/v/glasses", "Glasses orders", p.startsWith("/v/glass")], ["#/v/expenses", "Expenses", p.startsWith("/v/expense")],
      ["#/v/month", "Monthly summary", p === "/v/month"], ["#/v/settings", "Settings", p === "/v/settings"], ...admin.filter(a => a[1] === "Logins")]
    : [["#/", "Today", p === "/" || p === "/day"], ["#/book/opd", "OPD", p.includes("opd")], ["#/book/treatment", "Treatment", p.includes("treatment")],
    ["#/tests", "Tests", p.startsWith("/test")], ["#/expenses", "Expenses", p.startsWith("/expense")], ["#/patients", "Patients", p.startsWith("/patient")],
    ["#/month", "Monthly summary", p === "/month"], ["#/doctors", "Doctors", p.startsWith("/doctor")], ...admin, ...(UNLOCKED && !isAdmin() ? [["#/password", "Settings", p === "/password"]] : [])];
  $("#nav").innerHTML = links.map(([href, l, on]) => `<a href="${href}" class="${on ? "on" : ""}">${l}</a>`).join("");
}
