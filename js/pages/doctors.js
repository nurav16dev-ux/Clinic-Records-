/* Clinic Records - Doctors, duty and per-doctor page */
"use strict";
/* ===================== DOCTORS ===================== */
page("/doctors", ({ state, params }) => {
  const now = dutyKey(todayISO()), order = [1, 2, 3, 4, 5, 6, 0], active = sessionDoctors("evening"), e = state.errors || {}, nv = state.values || {}, left = DATA.doctors.filter(d => !d.active);
  const row = d => `<tr><td><a href="#/doctor/${d.id}"><strong>${h(d.name)}</strong></a></td><td>${h(d.phone || "")}</td><td>${d.active ? sessionLabel(sessionOf(d)) : '<span class="muted">Left</span>'}</td>
      <td><button class="btn small light" data-act="doctor-active" data-id="${d.id}">${d.active ? "Mark as left" : "Mark as working"}</button></td></tr>`;
  const day = params.date || todayISO(), work = doctorWork().filter(x => x.date === day);
  const docs = [...new Set(work.map(x => x.doctorId))].map(doctorById).filter(Boolean);
  return `<h1>Doctors</h1>
  <div class="card"><h2>Collection by doctor · ${showDate(day)}</h2>
    <form data-form="goto" data-base="#/doctors" class="no-print" style="display:flex;gap:.4rem;margin-bottom:.6rem"><input type="date" name="date" value="${day}" max="${todayISO()}" style="width:auto"><button class="btn small">Show</button></form>
    <div class="table-wrap"><table><thead><tr><th>Doctor</th><th>Session</th>${COLLECTION_HEAD}</tr></thead><tbody>
    ${docs.map(d => { const l = work.filter(x => x.doctorId === d.id); return `<tr><td><a href="#/doctor/${d.id}?month=${day.slice(0, 7)}"><strong>${h(d.name)}</strong></a></td><td>${[...new Set(l.map(x => sessionLabel(x.session)))].join(", ")}</td>${collectionCells(l)}</tr>`; }).join("")
      || `<tr><td colspan="8" class="muted">No patients on this day.</td></tr>`}
    ${docs.length ? `<tr class="total"><td colspan="2">Total</td>${collectionCells(work)}</tr>` : ""}</tbody></table></div></div>
  <div class="card"><h2>Doctor list</h2><p class="muted no-print">Click a doctor's name to see their patients and daily collection${isAdmin() ? ", share and month-end payment" : ""}.</p>
    <div class="table-wrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Session</th><th></th></tr></thead>
      ${["morning", "evening"].flatMap(sessionDoctors).map(row).join("") || `<tr><td colspan="4" class="muted">No doctors yet. Add one below.</td></tr>`}</table></div>
    ${left.length ? `<details class="no-print"><summary>Doctors who left (${left.length})</summary><table>${left.map(row).join("")}</table></details>` : ""}
    <h2 style="margin-top:1rem">Add a doctor</h2>
    <form data-form="doctor"><div class="form-grid">${field("name", "Doctor name", nv.name, { required: true, errors: e, attrs: 'placeholder="e.g. Dr. Sojal"' })}
      ${field("phone", "Phone", nv.phone, { errors: e, attrs: 'inputmode="tel"' })}
      ${field("session", "Session", nv.session, { type: "radio", required: true, errors: e, options: SESS })}</div>
      <button class="btn">+ Add doctor</button></form></div>
  <div class="card"><h2>Morning doctor (changes on the 15th of every month)</h2>
    <form data-form="morning"><div class="form-grid">${[0, 1].map(i => { const k = addMonths(now, i); return field("m-" + k, dutyLabel(k), DATA.morning[k] || "", { type: "select", options: morningOptions(DATA.morning[k]) }); }).join("")}</div>
    <button class="btn" type="submit">Save morning doctor</button></form></div>
  <div class="card"><h2>Evening doctors (by day)</h2>
    <form data-form="evening"><table>${order.map(day => `<tr><th style="width:8rem">${DAYS[day]}</th><td><div class="choices">
      ${active.map(d => `<label><input type="checkbox" name="day:${day}:${d.id}" ${(DATA.evening[day] || []).includes(d.id) ? "checked" : ""}> ${h(d.name)}</label>`).join("") || '<span class="muted">Add doctors first</span>'}</div></td></tr>`).join("")}</table>
    <p><button class="btn" type="submit">Save evening doctors</button></p></form></div>`;
});


