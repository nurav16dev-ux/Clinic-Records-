/* Clinic Records - Patients list and patient page */
"use strict";
/* ===================== PATIENTS ===================== */
page("/patients", ({ params }) => {
  const q = params.q || "";
  const list = q ? searchPatients(q, 100) : [...DATA.patients].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
  const owing = DATA.patients.map(p => ({ p, due: patientDue(p.id) })).filter(x => x.due > 0);
  return `<h1>Patients</h1>
  ${owing.length ? `<div class="card"><h2>Balance due (${owing.length})</h2><table>${owing.map(({ p, due }) => `<tr><td><strong>${h(p.regNo)}</strong></td><td><a href="#/patient/${p.id}">${h(p.name)}</a></td><td>${h(p.phone)}</td><td class="num gpay"><strong>${rs(due)}</strong></td><td class="no-print"><a class="btn small" href="#/entry/treatment?patient=${p.id}&balance=1">Receive balance</a></td></tr>`).join("")}</table></div>` : ""}
  <form class="card" data-form="goto" data-base="#/patients" style="display:flex;gap:.5rem"><input type="search" name="q" value="${h(q)}" placeholder="Reg no, name or phone" autofocus><button class="btn">Search</button></form>
  ${q ? "" : `<p class="muted">Newest patients:</p>`}
  <div class="table-wrap"><table><thead><tr><th>Reg no</th><th>Session</th><th>Name</th><th>Phone</th><th>Age/Sex</th></tr></thead><tbody>
  ${list.map(p => `<tr><td><strong>${h(p.regNo)}</strong></td><td>${sessionLabel(p.session)}</td><td><a href="#/patient/${p.id}">${h(p.name)}</a></td><td>${h(p.phone)}</td><td>${h(ageSex(p))}</td></tr>`).join("")
    || `<tr><td colspan="5">${q ? "No patient found." : "No patients yet."}</td></tr>`}</tbody></table></div>`;
});
/* A doctor's OPD and treatment entries, and a collection row (patients, OPD, treatment, cash, GPay, total). */
const doctorWork = () => [...live(DATA.opd).map(x => ({ ...x, kind: "opd", what: x.description ? "OPD - " + x.description : "OPD" })), ...live(DATA.treatments).map(x => ({ ...x, kind: "treatment", what: x.description }))];
const collectionCells = l => `<td class="num">${new Set(l.map(x => x.patientId)).size}</td><td class="num">${rs(sum(l.filter(x => x.kind === "opd")))}</td><td class="num">${rs(sum(l.filter(x => x.kind === "treatment")))}</td>
  <td class="num">${rs(sum(l, cashOf))}</td><td class="num gpay">${rs(sum(l, gpayOf))}</td><td class="num"><strong>${rs(sum(l))}</strong></td>`;
/* Doctor's share: their % of the collection, then 10% TDS is cut from the share */
const TDS_RATE = 10;
const SHARE_START = { hitesh: 60, shivani: 55, swati: 55, jignesh: 50 };   // starting share % from the clinic's list
const shareOf = d => { if (!d) return ""; if (d.percent !== undefined) return d.percent; const k = Object.keys(SHARE_START).find(n => d.name.toLowerCase().includes(n)); return k ? SHARE_START[k] : ""; };
const sharePct = d => { const v = shareOf(d); return v !== "" && v != null ? Number(v) : null; };
const payout = (total, pct) => { const share = pct == null ? 0 : Math.round(total * pct / 100), tds = Math.round(share * TDS_RATE / 100); return { share, tds, net: share - tds }; };
const treatTotal = l => sum(l.filter(x => x.kind === "treatment"));   // doctors get a share of treatment only, not OPD fees
/* Morning doctors are paid by Bharati Vidyapeeth, so the clinic shows no share for them. */
const isPractice = d => !!d && sessionOf(d) === "morning";
/* Shares and payments are shown only to the admin login. */
const hideShare = d => isPractice(d) || !isAdmin();
const pctCell = d => (sharePct(d) == null ? `<span class="muted">not set</span>` : sharePct(d) + "%");
const COLLECTION_HEAD = `<th class="num">Patients</th><th class="num">OPD <small>(no share)</small></th><th class="num">Treatment</th><th class="num">Cash</th><th class="num">GPay</th><th class="num">Total</th>`;
function payoutCard(d, total, month) {
  if (isPractice(d)) return `<div class="card"><h2>Month-end payment · ${monthLabel(month)}</h2><p>Morning doctors are paid by <strong>Bharati Vidyapeeth</strong>, not by the clinic.</p></div>`;
  const pct = sharePct(d), p = payout(total, pct);
  if (pct == null) return `<div class="warn">Type ${h(d.name)}'s share % in the box below to see the month-end payment.</div>`;
  return `<div class="card"><h2>Month-end payment · ${monthLabel(month)}</h2><table style="max-width:520px">
    <tr><td>Treatment collection <small class="muted">(OPD fees not included)</small></td><td class="num">${rs(total)}</td></tr>
    <tr><td>Doctor's share (${pct}%)</td><td class="num">${rs(p.share)}</td></tr>
    <tr><td>Less TDS (${TDS_RATE}% of share)</td><td class="num">− ${rs(p.tds)}</td></tr>
    <tr class="total"><td>Amount to pay the doctor</td><td class="num"><strong>${rs(p.net)}</strong></td></tr></table></div>`;
}
page("/doctor/:id", ({ id, params }) => {
  const d = doctorById(Number(id)); if (!d) return "<h1>Doctor not found</h1>";
  const month = params.month || todayISO().slice(0, 7);
  const list = doctorWork()
    .filter(x => x.doctorId === d.id && x.date.startsWith(month))
    .sort((a, c) => a.date.localeCompare(c.date) || a.createdAt.localeCompare(c.createdAt));
  let last = "";
  return `<h1>${h(d.name)} · patients attended · ${monthLabel(month)}</h1>
  <p class="no-print"><a href="#/doctors">« Back to Doctors</a></p>
  ${monthBar(`#/doctor/${d.id}`, month)}
  <h2>Collection per day</h2>
  <div class="table-wrap"><table><thead><tr><th>Date</th>${COLLECTION_HEAD}${hideShare(d) ? "" : `<th class="num">Doctor's share (${pctCell(d)} of treatment)</th>`}</tr></thead><tbody>
  ${[...new Set(list.map(x => x.date))].map(day => { const l = list.filter(x => x.date === day); return `<tr><td><strong>${showDate(day)}</strong></td>${collectionCells(l)}${hideShare(d) ? "" : `<td class="num">${rs(payout(treatTotal(l), sharePct(d)).share)}</td>`}</tr>`; }).join("") || `<tr><td colspan="8" class="muted">No collection this month.</td></tr>`}
  <tr class="total"><td>Month total</td>${collectionCells(list)}${hideShare(d) ? "" : `<td class="num">${rs(payout(treatTotal(list), sharePct(d)).share)}</td>`}</tr></tbody></table></div>
  ${isAdmin() ? payoutCard(d, treatTotal(list), month) : ""}
  ${hideShare(d) ? "" : `<form class="card no-print" data-form="percent" style="display:flex;gap:.6rem;align-items:flex-end;flex-wrap:wrap"><label>${h(d.name)}'s share of treatment (%) <small class="muted">· OPD fees are never counted</small><br>
    <input type="number" name="pct:${d.id}" value="${h(shareOf(d) ?? "")}" min="0" max="100" step="0.5" style="width:8rem"></label><button class="btn light">Save share %</button></form>`}
  <h2>Patients attended</h2>
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Session</th><th>Reg no</th><th>Name</th><th>OPD / treatment</th><th>Payment</th><th class="num">Amount</th></tr></thead><tbody>
  ${list.map(x => { const p = patientById(x.patientId) || {}, day = x.date !== last ? showDate(x.date) : ""; last = x.date;
    return `<tr><td><strong>${day}</strong></td><td>${sessionLabel(x.session)}</td><td>${h(p.regNo)}</td><td><a href="#/patient/${p.id}">${h(p.name)}</a></td><td>${h(x.what)}</td><td>${payCell(x)}</td><td class="num">${rs(x.amount)}</td></tr>`; }).join("")
    || `<tr><td colspan="7" class="muted">No patients this month.</td></tr>`}
  <tr class="total"><td colspan="6">Total (${list.length} entries) · Cash ${rs(sum(list, cashOf))} · <span class="gpay">GPay ${rs(sum(list, gpayOf))}</span></td><td class="num">${rs(sum(list))}</td></tr></tbody></table></div>`;
});
page("/patient/:id", ({ id, state }) => {
  const p = patientById(id); if (!p) return "<h1>Patient not found</h1>";
  const v = state.values || p, e = state.errors || {};
  const hist = [...live(DATA.opd).filter(x => x.patientId === p.id).map(x => ({ ...x, kind: "opd", what: x.description ? "OPD - " + x.description : "OPD" })),
    ...live(DATA.treatments).filter(x => x.patientId === p.id).map(x => ({ ...x, kind: "treatment", what: x.description }))].sort((a, b) => b.date.localeCompare(a.date));
  const due = patientDue(p.id);
  return `<h1>${h(p.name)} · Reg no ${h(p.regNo)}</h1>
  ${due ? `<div class="card" style="border-left:4px solid #c62828"><strong class="gpay" style="font-size:1.15rem">Balance due: ${rs(due)}</strong>
    <a class="btn" style="margin-left:1rem" href="#/entry/treatment?patient=${p.id}&balance=1">Receive balance</a></div>` : ""}
  <div class="actions"><a class="btn" href="#/entry/opd?patient=${p.id}">+ OPD</a><a class="btn" href="#/entry/treatment?patient=${p.id}">+ Treatment</a></div>
  <h2>Visits and treatments (${hist.length}) · Total paid ${rs(sum(hist))}</h2>
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Session</th><th>Doctor</th><th>OPD / Treatment</th><th>Payment</th><th class="num">Amount</th><th></th></tr></thead><tbody>
  ${hist.map(x => `<tr><td>${showDate(x.date)}</td><td>${sessionLabel(x.session)}</td><td>${h(doctorName(x.doctorId))}</td><td>${h(x.what)}</td><td>${payCell(x)}</td><td class="num">${rs(x.amount)}${dueOf(x) ? `<br><small class="gpay">of ${rs(x.charge)}</small>` : ""}</td>
    <td><a class="btn small light" href="#/entry/${x.kind}/${x.id}">Edit</a></td></tr>`).join("") || `<tr><td colspan="7" class="muted">No visits yet.</td></tr>`}</tbody></table></div>
  <h2>Patient details</h2>
  <form class="card" data-form="patient" data-id="${p.id}">${e._ ? `<div class="error">${h(e._)}</div>` : ""}
    <div class="form-grid">${field("regNo", "Reg no", v.regNo, { required: true, errors: e })}${field("name", "Name", v.name, { required: true, errors: e })}
      ${field("phone", "Phone", v.phone, { type: "tel", errors: e })}${field("age", "Age", v.age, { type: "number", errors: e })}
      ${field("gender", "Sex", v.gender, { type: "select", options: SEX })}</div>
    <button class="btn" type="submit">Save details</button> <small class="muted">Registered ${showDT(p.createdAt)} · Last changed ${showDT(p.updatedAt)}</small></form>`;
});
async function savePatient(form) {
  const p = patientById(form.dataset.id), v = formData(form), e = {};
  v.name = titleCase(v.name || "");
  if (!v.name) e.name = "Enter the name.";
  if (!v.regNo) e.regNo = "Enter the reg no.";
  else if (DATA.patients.some(x => x.id !== p.id && x.regNo === v.regNo && x.session === p.session)) e.regNo = "This reg no is already used by another patient.";
  if (v.phone && !/^[0-9+\- ]{6,15}$/.test(v.phone)) e.phone = "Check the phone number.";
  if (Object.keys(e).length) { e._ = "Please fix the items in red."; return render({ values: v, errors: e }); }
  stamp(Object.assign(p, { regNo: v.regNo, name: v.name, phone: v.phone, age: v.age, gender: v.gender }));
  await save(); flash("Patient details saved."); render();
}

