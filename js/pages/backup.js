/* Clinic Records - Backup, restore and settings */
"use strict";
/* ===================== BACKUP ===================== */
page("/backup", ({ state }) => {
  const s = DATA.settings, e = state.errors || {};
  if (CLOUD_ON) setTimeout(showSpaceUsed, 0);
  return `<h1>Backup</h1>
  ${CLOUD_ON ? cloudCard() : FILE.ok ? `<div class="filebar ok">Your records are saved automatically in <strong>clinic-data.json</strong> in the Clinic Recods folder${FILE.server ? ", with one copy per day in the backups folder" : ""}. Still, once a week, save a backup file and copy it to a pen drive or Google Drive, in case this computer breaks.</div>`
    : `<div class="warn"><strong>Important:</strong> records are saved only inside this browser on this computer. Save a backup file every evening and copy it to a pen drive or Google Drive.</div>`}
  <div class="card"><h2>Save backup file</h2><p>Last backup: <strong>${DATA.lastBackupAt ? showDT(DATA.lastBackupAt) : "never"}</strong></p>
    <button class="btn big" data-act="backup">⬇ Save backup file</button> <small class="muted">The file goes to your Downloads folder.</small></div>
  <div class="card"><h2>Restore from backup file</h2><p>Replaces all records in this browser with the backup file. Use it on a new computer or after a problem.</p>
    <label class="btn light">Choose backup file… <input type="file" accept=".json,application/json" data-act="restore" hidden></label></div>
  <form class="card" data-form="settings"><h2>Clinic details</h2>
    <div class="form-grid">${field("clinicName", "Clinic name", s.clinicName, { required: true, errors: e })}${field("opdFee", "OPD fee (₹)", s.opdFee, { type: "number", errors: e })}</div>
    <button class="btn light" type="submit">Save</button></form>
  <div class="card"><h2>Practice data</h2>
    <p>Adds 10 made-up records to each section (patients, OPD, treatment, tests and expenses), plus 10 Vision OPD patients and 3 glasses orders, all dated today. All names start with "Demo".</p>
    <button class="btn light" data-act="demo">Load practice data</button>
    ${hasDemo("all") ? `<button class="btn light" data-act="demo-remove">Remove practice data only</button>` : ""}
    ${DATA.patients.length ? `<p class="muted" style="margin-top:1rem">To start fresh after practice (doctors are kept):</p><button class="btn danger" data-act="wipe">Erase all records</button>` : ""}</div>`;
});
function cloudCard() {
  return `<div class="card"><h2>☁ Cloud</h2>${cloudBar()}
    <p>Records are kept in the cloud (Supabase, Mumbai). Dental logins can only open dental records, Vision logins only vision records, and doctor shares only admin. Nothing is ever erased in the cloud: removed records are only marked as removed.</p>
    <p>Space used: <strong id="space-used">checking…</strong> of 500 MB (free plan)</p>
    ${SERVER_MODE ? `<p class="muted">This computer also keeps a daily copy in clinic-data.json and the backups folder.</p>` : ""}
    <h3>Old records on this computer</h3><p>Use this once, to copy the records that were saved on this computer before the cloud was connected.</p>
    <button class="btn light" data-act="cloud-move">Move this computer's records to the cloud</button></div>`;
}
async function showSpaceUsed() {
  const el = $("#space-used"); if (!el) return;
  try { const b = await cloudSpaceUsed(); el.textContent = b == null ? "?" : `${(b / 1048576).toFixed(1)} MB`; } catch { el.textContent = "could not check (no internet?)"; }
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type })), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const fileStamp = () => { const d = new Date(); return `${isoDate(d)}_${pad(d.getHours())}${pad(d.getMinutes())}`; };

/* Practice data: 10 made-up records in each section. Every record is marked demo:true so it can be removed again. */
/* side: "dental", "vision" or "all". Old practice records of that side are replaced, so all practice data is dated today. */
function loadDemo(side = "all") {
  removeDemo(side);
  if (side !== "dental") loadVisionDemo();
  if (side === "vision") return;
  addStartingDoctors();
  const T = todayISO(), docs = s => { const d = DATA.doctors.filter(x => x.active && sessionOf(x) === s); return d.length ? d : DATA.doctors.filter(x => x.active); };
  const add = (list, rec) => { const r = stamp({ id: newId(), demo: true, ...rec }); list.push(r); return r; };
  const names = ["Asha", "Ravi", "Meena", "Arjun", "Kavya", "Sunil", "Pooja", "Imran", "Neha", "Vikram"];
  const pats = names.map((n, i) => { const session = i % 2 ? "evening" : "morning";
    return add(DATA.patients, { regNo: nextRegNo(session), session, name: `Demo ${n} Testpatient`, phone: "900000" + pad(i) + "00", age: String(20 + i * 4), gender: i % 3 ? "F" : "M", createdAt: new Date(T + "T10:00:00").toISOString() }); });
  const pay = i => (i % 4 === 3 ? { payment: "both", cashPart: 40, gpayPart: 40 } : { payment: i % 3 ? "cash" : "gpay" });
  pats.forEach((p, i) => { const doc = docs(p.session)[i % docs(p.session).length];   // 10 OPD visits
    add(DATA.opd, { date: T, session: p.session, patientId: p.id, doctorId: doc.id, amount: DATA.settings.opdFee || 80, ...pay(i), description: i % 3 ? "" : "Tooth pain, advised scaling" }); });
  const work = [["Scaling and polishing", 600, 600], ["Filling - GIC", 500, 500], ["RCT (anterior / posterior) - sitting 1", 1800, 1000], ["Extraction - normal firm tooth", 300, 300], ["Dressing", 200, 200],
    ["Filling - composite (posterior)", 600, 600], ["Crown - PFM", 2000, 1000], ["Child - fluoride application", 400, 400], ["Root pieces", 500, 500], ["Scaling and polishing", 500, 500]];
  work.forEach(([description, charge, amount], i) => { const p = pats[i], doc = docs(p.session)[i % docs(p.session).length];   // 10 treatments, 2 with balance due
    const split = i % 4 === 3 ? { payment: "both", cashPart: amount / 2, gpayPart: amount / 2 } : { payment: i % 3 ? "cash" : "gpay" };
    add(DATA.treatments, { date: T, session: p.session, patientId: p.id, doctorId: doc.id, amount, charge, ...split, description }); });
  const tests = [["Sugar (F)", "98", 80], ["Sugar (PP)", "132", 80], ["CBC", "Normal", 250], ["HbA1c", "6.1", 400], ["Lipid profile", "Normal", 500], ["Thyroid (TSH)", "2.4", 350], ["Urine routine", "Normal", 100], ["Hb", "12.8", 80], ["Creatinine", "0.9", 150], ["Vitamin D", "24", 900]];
  tests.forEach(([test, result, amount], i) => add(DATA.tests, { date: T, labNo: nextNo(DATA.tests, x => x.labNo), sid: "S" + (2400 + i), name: `Demo Lab Patient ${i + 1}`, age: String(30 + i * 3), gender: i % 2 ? "F" : "M", phone: "", refBy: "Dr. Self", test, result, amount, payment: i % 3 ? "cash" : "gpay" }));
  const exp = [["Drinking water - 2 jars", 120], ["Tea bill", 90], ["Stationery", 250], ["Cotton rolls and gauze", 450], ["Gloves - 1 box", 380], ["Courier charges", 150], ["Cleaning material", 220], ["Printer paper", 300], ["Electricity bill share", 900], ["Tea bill", 110]];
  exp.forEach(([description, amount], i) => add(DATA.expenses, { date: T, voucherNo: nextNo(DATA.expenses, x => x.voucherNo), description: description + " (demo)", amount }));
}
function removeDemo(side = "all") {
  if (side !== "vision") for (const k of ["patients", "opd", "treatments", "tests", "expenses"]) DATA[k] = DATA[k].filter(x => !x.demo);
  if (side !== "dental") removeVisionDemo();
}
const hasDemo = side => (side !== "vision" && ["patients", "opd", "treatments", "tests", "expenses"].some(k => DATA[k].some(x => x.demo))) || (side !== "dental" && [...DATA.vision.opd, ...DATA.vision.glasses].some(x => x.demo));
/* Practice data card for staff logins: only their own side */
function practiceCard(side) {
  const what = side === "vision" ? "10 Vision OPD patients and 3 glasses orders" : "10 each of patients, OPD, treatments, tests and expenses";
  return `<div class="card"><h2>Practice data</h2><p>Adds ${what}, all dated today. All names start with \"Demo\". Your real records are not touched.</p>
    <button class="btn light" data-act="demo" data-side="${side}">Load practice data</button>
    ${hasDemo(side) ? `<button class="btn light" data-act="demo-remove" data-side="${side}">Remove practice data only</button>` : ""}</div>`;
}

