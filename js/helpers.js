/* Clinic Records - Small helpers, pop-up boxes and form pieces */
"use strict";
/* ===================== HELPERS ===================== */
const $ = s => document.querySelector(s);
const h = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoDate(new Date());
const parseISO = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return isoDate(d); };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const showDate = s => { if (!s) return ""; const [y, m, d] = s.split("-"); return `${d}/${m}/${y.slice(2)}`; };
const longDate = s => { const d = parseISO(s); return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
/* Morning doctor period runs from the 15th of one month to the 14th of the next; key = month of the 15th. */
const dutyKey = date => { const k = date.slice(0, 7); return Number(date.slice(8, 10)) >= 15 ? k : addMonths(k, -1); };
const dutyLabel = k => { const [y, m] = k.split("-"), [y2, m2] = addMonths(k, 1).split("-"); return `15 ${MONTHS[Number(m) - 1].slice(0, 3)} ${y} to 14 ${MONTHS[Number(m2) - 1].slice(0, 3)} ${y2}`; };
const monthLabel = k => { const [y, m] = k.split("-"); return `${MONTHS[Number(m) - 1]} ${y}`; };
const addMonths = (k, n) => { const [y, m] = k.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const showDT = iso => { if (!iso) return ""; const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function rs(v) {
  v = Math.round((Number(v) || 0) * 100) / 100;
  const neg = v < 0; v = Math.abs(v);
  const w = Math.floor(v), p = Math.round((v - w) * 100);
  let s = String(w);
  if (s.length > 3) s = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + s.slice(-3);
  return (neg ? "-" : "") + "₹" + s + (p ? "." + pad(p) : "");
}
const sessionLabel = s => (s === "evening" ? "Evening" : "Morning");
/* Payment: "cash", "gpay" or "both" (part cash + part GPay, stored in cashPart / gpayPart). */
const cashOf = e => (e.payment === "cash" ? Number(e.amount) : e.payment === "both" ? Number(e.cashPart || 0) : 0);
const gpayOf = e => (e.payment === "gpay" ? Number(e.amount) : e.payment === "both" ? Number(e.gpayPart || 0) : 0);
const payCell = e => (e.payment === "gpay" ? `<span class="gpay">GPay</span>` : e.payment === "both" ? `Cash ${rs(e.cashPart)} + <span class="gpay">GPay ${rs(e.gpayPart)}</span>` : "Cash");
const payText = e => (e.payment === "gpay" ? "GPay" : e.payment === "both" ? `(Cash ${rs(e.cashPart)} + GPay ${rs(e.gpayPart)})` : "Cash");
const currentSession = () => (new Date().getHours() >= DATA.settings.eveningStartsAtHour ? "evening" : "morning");
const newId = () => (CLOUD_ON ? cloudId() : DATA.nextId++);
const nowISO = () => new Date().toISOString();
const qs = o => Object.entries(o).filter(([, v]) => v !== "" && v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
const digits = s => String(s || "").replace(/\D/g, "");
const sum = (list, f = e => e.amount) => list.reduce((a, e) => a + Number(f(e) || 0), 0);
/* Balance due: a treatment can have a full charge bigger than the amount paid that day. */
const dueOf = e => (e.charge != null && Number(e.charge) > Number(e.amount) ? Number(e.charge) - Number(e.amount) : 0);
const patientDue = pid => { const l = live(DATA.treatments).filter(x => x.patientId === Number(pid)); return Math.max(0, sum(l, dueOf) - sum(l.filter(x => x.balancePay))); };
const live = list => list.filter(e => !e.removed);
function stamp(r) { const n = nowISO(); if (!r.createdAt) r.createdAt = n; r.updatedAt = n; return r; }
/* "savita", "dr sojal", "DR.HITESH" -> "Dr. Savita", "Dr. Sojal", "Dr. Hitesh" */
const doctorTitle = s => { const n = titleCase((s || "").replace(/^\s*dr\.?\s*/i, "")); return n ? "Dr. " + n : ""; };
const titleCase = s => s.trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|[\s.'-])\S/g, c => c.toUpperCase());

let FLASH = null;
const flash = (msg, kind = "") => (FLASH = { msg, kind });

const patientById = id => DATA.patients.find(p => p.id === Number(id));
const doctorById = id => DATA.doctors.find(d => d.id === Number(id));
const doctorName = id => (doctorById(id) || {}).name || "";
const BOOKS = {
  opd: { key: "opd", title: "OPD" },
  treatment: { key: "treatments", title: "Treatment" },
};

function scheduledDoctors(date, session) {
  const m = DATA.morning[dutyKey(date)];
  const ids = session === "morning" ? (m ? [m] : []) : (DATA.evening[String(parseISO(date).getDay())] || []);
  return ids.map(doctorById).filter(d => d && d.active);
}
function nextRegNo(session) {
  let max = 0;
  DATA.patients.filter(p => p.session === session).forEach(p => { if (/^\d+$/.test(p.regNo)) max = Math.max(max, Number(p.regNo)); });
  return String(max + 1);
}
function searchPatients(q, limit = 8) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const d = digits(q);
  return DATA.patients.filter(p => p.regNo.toLowerCase() === q || p.name.toLowerCase().includes(q) || (d.length >= 4 && digits(p.phone).includes(d)))
    .sort((a, b) => (b.regNo.toLowerCase() === q) - (a.regNo.toLowerCase() === q) || a.name.localeCompare(b.name)).slice(0, limit);
}
function sameAs(name, phone) {
  const n = name.trim().toLowerCase(), ph = digits(phone).slice(-10);
  return DATA.patients.filter(p => p.name.toLowerCase() === n || (ph.length >= 6 && digits(p.phone).endsWith(ph)));
}
const ageSex = p => [p.age, p.gender].filter(Boolean).join("/");
const pLabel = p => `${p.name} · Reg no ${p.regNo} (${sessionLabel(p.session)})${p.phone ? " · " + p.phone : ""}`;

/* ===================== POP-UP BOXES ===================== */
function modal(html) {
  return new Promise(done => {
    const root = $("#modal-root");
    root.innerHTML = `<div class="modal-bg"><form class="modal">${html}</form></div>`;
    const f = root.querySelector("form"); (f.querySelector("[data-focus]") || f.querySelector("button")).focus();
    f.addEventListener("submit", e => { e.preventDefault(); window.__lastModalValue = f.querySelector("input")?.value || ""; root.innerHTML = ""; done(true); });
    f.querySelector("[data-cancel]")?.addEventListener("click", () => { root.innerHTML = ""; done(false); });
  });
}
const ask = (title, text, yes = "Yes") => modal(`<h2>${h(title)}</h2><p>${text}</p><div class="actions"><button class="btn" type="submit">${h(yes)}</button><button class="btn light" type="button" data-cancel>No</button></div>`);
/* Check the money before saving: shows the amount and Cash / GPay in big letters. */
function confirmPayment(name, v) {
  const big = (label, amt, cls = "") => `<div style="display:flex;justify-content:space-between;font-size:1.5rem;font-weight:700;padding:.35rem 0" class="${cls}"><span>${label}</span><span>${rs(amt)}</span></div>`;
  const parts = v.payment === "both" ? big("Cash", v.cashPart) + big("GPay", v.gpayPart, "gpay") : v.payment === "gpay" ? big("GPay", v.amount, "gpay") : big("Cash", v.amount);
  const due = v.charge && Number(v.charge) > Number(v.amount) ? `<p class="gpay"><strong>Balance due after this: ${rs(Number(v.charge) - Number(v.amount))}</strong></p>` : "";
  return modal(`<h2>Please check the payment</h2><p>${h(name || "")}</p><div style="border:2px solid #ccc;border-radius:8px;padding:.5rem 1rem;margin:.5rem 0">${parts}</div>${due}
    <div class="actions"><button class="btn big" type="submit">Yes, correct. Save</button><button class="btn light" type="button" data-cancel data-focus>Go back and change</button></div>`);
}
const tell = (title, text) => modal(`<h2>${h(title)}</h2><p>${h(text)}</p><div class="actions"><button class="btn" type="submit">OK</button></div>`);

/* ===================== FORM PIECES ===================== */
function field(name, label, value, o = {}) {
  const { type = "text", required = false, help = "", errors = {}, options = null, attrs = "" } = o;
  let input;
  if (type === "select") input = `<select name="${name}" id="f-${name}" ${attrs}>${options.map(([v, l]) => `<option value="${h(v)}" ${String(v) === String(value ?? "") ? "selected" : ""}>${h(l)}</option>`).join("")}</select>`;
  else if (type === "radio") input = `<div class="choices">${options.map(([v, l]) => `<label><input type="radio" name="${name}" value="${h(v)}" ${String(v) === String(value ?? "") ? "checked" : ""}> ${h(l)}</label>`).join("")}</div>`;
  else input = `<input type="${type}" name="${name}" id="f-${name}" value="${h(value)}" ${attrs}>`;
  return `<div class="field${required ? " required" : ""}${errors[name] ? " has-error" : ""}"><label for="f-${name}">${h(label)}</label>${input}
    <small class="help">${h(help)}</small>${errors[name] ? `<div class="error">${h(errors[name])}</div>` : ""}</div>`;
}
function formData(f) { const o = {}; new FormData(f).forEach((v, k) => (o[k] = typeof v === "string" ? v.trim() : v)); return o; }
const PAY = [["cash", "Cash"], ["gpay", "GPay"], ["both", "Cash + GPay"]];
function payFields(v, e) {
  return `${field("payment", "Paid by", v.payment, { type: "radio", required: true, errors: e, options: PAY })}
    <div class="form-grid split-pay" ${v.payment === "both" ? "" : 'style="display:none"'}>
      ${field("cashPart", "Cash part (₹)", v.cashPart, { type: "number", errors: e, attrs: 'min="0"' })}
      ${field("gpayPart", "GPay part (₹)", v.gpayPart, { type: "number", errors: e, attrs: 'min="0"', help: "Filled in automatically" })}</div>`;
}
function checkPayment(v, e) {
  if (!["cash", "gpay", "both"].includes(v.payment)) { e.payment = "Choose Cash, GPay or Cash + GPay."; return; }
  if (v.payment !== "both" || e.amount) return;
  const ok = x => /^\d+(\.\d{1,2})?$/.test(x || "");
  if (!ok(v.cashPart)) e.cashPart = "Enter the cash part.";
  if (!ok(v.gpayPart)) e.gpayPart = "Enter the GPay part.";
  if (!e.cashPart && !e.gpayPart && Math.abs(Number(v.cashPart) + Number(v.gpayPart) - Number(v.amount)) > 0.001)
    e.gpayPart = `Cash part + GPay part must equal the amount (${rs(v.amount)}).`;
}
const payRecord = v => (v.payment === "both" ? { payment: "both", cashPart: Number(v.cashPart), gpayPart: Number(v.gpayPart) } : { payment: v.payment, cashPart: 0, gpayPart: 0 });
const SESS = [["morning", "Morning"], ["evening", "Evening"]];
const SEX = [["", "-"], ["F", "F"], ["M", "M"]];
/* Doctor list for an entry: only the doctors on duty in that session (all working doctors if none are set). */
const sessionOf = d => d.session || (Object.values(DATA.evening).some(ids => ids.includes(d.id)) ? "evening" : "morning");
const sessionDoctors = session => DATA.doctors.filter(d => d.active && sessionOf(d) === session);
const dutyOptions = (date, session, keep) => {
  let list = scheduledDoctors(date || todayISO(), session || "morning");
  if (!list.length) list = sessionDoctors(session || "morning");
  const k = doctorById(Number(keep)); if (k && !list.includes(k)) list = [...list, k];
  return [["", "-- doctor --"], ...list.map(d => [d.id, d.name])];
};
const morningOptions = keep => { const list = sessionDoctors("morning"), k = doctorById(keep); if (k && !list.includes(k)) list.push(k); return [["", "-- doctor --"], ...list.map(d => [d.id, d.name])]; };
const doctorOptions = keep => [["", "-- doctor --"], ...DATA.doctors.filter(d => d.active || d.id === Number(keep)).map(d => [d.id, d.name])];
function checkAmount(v, e) {
  if (v.amount === "" || v.amount == null) e.amount = "Enter the amount (0 if free).";
  else if (!/^\d+(\.\d{1,2})?$/.test(v.amount)) e.amount = "Enter a valid amount, for example 80 or 600.";
  else if (Number(v.amount) > 1000000) e.amount = "Amount looks too large. Please check.";
}
function checkDate(v, e) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || "")) e.date = "Enter the date.";
  else if (v.date > todayISO()) e.date = "Date cannot be in the future.";
}
function monthBar(base, month, extra = {}) {
  const now = todayISO().slice(0, 7), months = [];
  for (let k = 0; k < 24; k++) months.push(addMonths(now, -k));
  if (!months.includes(month)) months.unshift(month);
  return `<div class="actions no-print"><label style="font-weight:600">Month:
    <select data-month-nav="${base}?${qs(extra)}" style="width:auto;margin-left:.4rem">${months.map(m => `<option value="${m}" ${m === month ? "selected" : ""}>${monthLabel(m)}</option>`).join("")}</select></label>
    <button class="btn small light" data-act="print" style="margin-left:auto">🖨 Print</button></div>`;
}
const nextNo = (list, f) => String(list.reduce((m, x) => Math.max(m, /^\d+$/.test(f(x) || "") ? Number(f(x)) : 0), 0) + 1);

