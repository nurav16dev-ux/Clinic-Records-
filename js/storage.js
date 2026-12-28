/* Clinic Records - Saving records inside this browser, backups, starting doctors */
"use strict";
/* ===================== SAVING (inside this browser) ===================== */
const DB_NAME = "dentalClinicRecords", STORE = "kv";
let DATA = null;
function idb() {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
}
async function idbGet(key) {
  const db = await idb();
  return new Promise((ok, fail) => { const r = db.transaction(STORE).objectStore(STORE).get(key); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
async function idbSet(key, value) {
  const db = await idb();
  return new Promise((ok, fail) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(value, key); tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error); });
}
function emptyData() {
  return {
    format: "dental-clinic-records", version: 2, nextId: 1,
    settings: { clinicName: "Dental Clinic", eveningStartsAtHour: 15, opdFee: 80, openingBalance: 0, visionName: "Vision Center", visionOpdFee: 100 },
    patients: [], doctors: [], morning: {}, evening: {},
    opd: [], treatments: [], tests: [], expenses: [], deposits: {}, openings: {}, counts: {}, lastBackupAt: null,
    vision: { opd: [], glasses: [], expenses: [] },
  };
}
function upgrade(d) {   // makes older backup files work
  const base = emptyData();
  for (const k of Object.keys(base)) if (d[k] === undefined) d[k] = base[k];
  d.settings = { ...base.settings, ...d.settings };
  d.patients.forEach(p => { if (!p.session) p.session = "morning"; });
  ["opd", "treatments"].forEach(k => d[k].forEach(e => { if (e.archived && e.removed === undefined) e.removed = true; }));
  if (!d.morningFrom15) {   // morning doctor now changes on the 15th: keep the same doctor for the 1st-14th
    Object.entries({ ...d.morning }).forEach(([k, v]) => { const prev = addMonths(k, -1); if (!d.morning[prev]) d.morning[prev] = v; });
    d.morningFrom15 = true;
  }
  d.doctors.forEach(doc => { const n = doctorTitle(doc.name); if (n && n !== doc.name) doc.name = n; });   // every doctor shown as "Dr. Name"
  d.vision = { opd: [], glasses: [], expenses: [], ...d.vision };
  upgradeLogins(d);
  d.version = 2;
  return d;
}
async function save() {
  DATA.savedAt = nowISO();
  if (CLOUD_ON) { await cloudSave(); if (isAdmin()) await writeDataFile(); return; }   // cloud: only admin (who sees everything) writes the PC's daily file copy
  await idbSet("data", DATA); await writeDataFile();
}
/* Starting doctors (change them on the Doctors page). */
const STARTING_DOCTORS = { morning: "Dr. Sharma", evening: ["Dr. Swati", "Dr. Jignesh", "Dr. Hitesh", "Dr. Shivani"] };
const OLD_SAMPLE_EVENING = ["Dr. Patil", "Dr. Khan", "Dr. Mehta"];
function addStartingDoctors() {
  if (DATA.doctors.length) return false;
  const add = (name, session = "evening") => { const d = stamp({ id: newId(), name, session, active: true }); DATA.doctors.push(d); return d; };
  const m = add(STARTING_DOCTORS.morning, "morning"), ev = STARTING_DOCTORS.evening.map(n => add(n));
  DATA.morning[dutyKey(todayISO())] = m.id;
  for (let day = 0; day < 7; day++) DATA.evening[day] = ev.map(d => d.id);
  return true;
}
/* Replace the earlier sample evening doctors with the clinic's real evening doctors. */
function updateEveningDoctors() {
  const names = DATA.doctors.map(d => d.name);
  if (!OLD_SAMPLE_EVENING.every(n => names.includes(n)) || STARTING_DOCTORS.evening.some(n => names.includes(n))) return false;
  const old = DATA.doctors.filter(d => OLD_SAMPLE_EVENING.includes(d.name));
  STARTING_DOCTORS.evening.forEach((name, i) => {
    if (old[i]) stamp(Object.assign(old[i], { name, active: true }));
    else DATA.doctors.push(stamp({ id: newId(), name, active: true }));
  });
  const ids = DATA.doctors.filter(d => STARTING_DOCTORS.evening.includes(d.name)).map(d => d.id);
  for (let day = 0; day < 7; day++) DATA.evening[day] = [...ids];
  return true;
}

