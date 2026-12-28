/* Clinic Records - OPD and Treatment books and entry forms */
"use strict";
/* ===================== OPD / TREATMENT BOOKS ===================== */
page("/book/:kind", ({ kind, params }) => {
  const b = BOOKS[kind]; if (!b) return "<h1>Page not found</h1>";
  const month = params.month || todayISO().slice(0, 7), s = params.session || currentSession(), showRemoved = params.removed === "1";
  const list = DATA[b.key].filter(e => e.date.startsWith(month) && e.session === s && (showRemoved || !e.removed))
    .sort((a, c) => a.date.localeCompare(c.date) || a.createdAt.localeCompare(c.createdAt));
  const ok = live(list), cols = s === "evening" ? 7 : 6; let sr = 0;
  return `<h1>${b.title} book · ${sessionLabel(s)} · ${monthLabel(month)}</h1>
  <div class="tabs no-print">${SESS.map(([v, l]) => `<a href="#/book/${kind}?${qs({ month, session: v })}" class="tab ${v === s ? "on" : ""}">${l}</a>`).join("")}
    <a class="btn light" href="#/slip" style="margin-left:auto">🖨 Doctor's tick slip</a><a class="btn" href="#/entry/${kind}">+ Add ${b.title}</a></div>
  ${monthBar(`#/book/${kind}`, month, { session: s })}
  <div class="table-wrap"><table><thead><tr><th>Sr</th><th>Date</th><th>Reg no</th><th>Name</th>${kind === "opd" ? "<th>Phone</th>" : "<th>Problem / treatment</th>"}
    ${s === "evening" ? "<th>Doctor</th>" : ""}<th>Payment</th><th class="num">Amount</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map(e => { const p = patientById(e.patientId) || {}; return `<tr class="${e.removed ? "removed" : ""}"><td>${e.removed ? "" : ++sr}</td><td>${showDate(e.date)}</td><td>${h(p.regNo)}</td>
    <td><a href="#/patient/${p.id}">${h(p.name)}</a></td><td>${h(kind === "opd" ? p.phone : e.description)}</td>${s === "evening" ? `<td>${h(doctorName(e.doctorId))}</td>` : ""}
    <td>${payCell(e)}</td><td class="num">${rs(e.amount)}${dueOf(e) ? `<br><small class="gpay">due ${rs(dueOf(e))}</small>` : ""}</td><td class="no-print"><a class="btn small light" href="#/entry/${kind}/${e.id}">Edit</a></td></tr>`; }).join("")
    || `<tr><td colspan="9" class="muted">No entries this month.</td></tr>`}
  <tr class="total"><td colspan="${cols}">Total (${ok.length}) · Cash ${rs(sum(ok, cashOf))} · <span class="gpay">GPay ${rs(sum(ok, gpayOf))}</span></td>
    <td class="num">${rs(sum(ok))}</td><td class="no-print"></td></tr></tbody></table></div>
  <p class="no-print">${showRemoved ? `<a href="#/book/${kind}?${qs({ month, session: s })}">Hide removed entries</a>` : `<a href="#/book/${kind}?${qs({ month, session: s, removed: 1 })}">Show removed entries</a>`}</p>`;
});

function patientPicker(v, e) {
  const p = v.patientId ? patientById(v.patientId) : null;
  if (p) return `<div class="picked"><input type="hidden" name="patientId" value="${p.id}"><div><strong>${h(p.name)}</strong> · Reg no <strong>${h(p.regNo)}</strong>${p.phone ? " · " + h(p.phone) : ""}${ageSex(p) ? " · " + h(ageSex(p)) : ""}</div>
    <button type="button" class="btn small light" data-act="unpick">Change patient</button></div>
    ${patientDue(p.id) ? `<div class="warn" style="border-color:#c62828"><strong class="gpay" style="font-size:1.1rem">⚠ Balance due: ${rs(patientDue(p.id))}</strong> from an earlier treatment.
      <a class="btn small" style="margin-left:.6rem" href="#/entry/treatment?patient=${p.id}&balance=1">Receive balance</a></div>` : ""}`;
  const dups = e._dup ? sameAs(v.name || "", v.phone || "") : [];
  return `<div class="field"><label for="psearch">Old patient? Search by reg no, name or phone</label>
    <input type="search" id="psearch" placeholder="Type here..." autocomplete="off" ${v.name ? "" : "autofocus"}><div class="results" id="presults"></div></div>
  <p style="margin:.2rem 0 .6rem"><strong>New patient?</strong> Fill these:</p>
  <div class="form-grid">${field("regNo", "Reg no", v.regNo, { required: true, errors: e, help: "Next number is filled in automatically" })}
    ${field("name", "Name", v.name, { required: true, errors: e })}${field("phone", "Phone", v.phone, { type: "tel", errors: e })}
    ${field("age", "Age", v.age, { type: "number", errors: e, attrs: 'min="0" max="120"' })}${field("gender", "Sex", v.gender, { type: "select", options: SEX })}</div>
  ${dups.length ? `<div class="warn"><strong>This patient may already be registered:</strong>
    ${dups.map(d => `<div style="margin:.4rem 0">${h(pLabel(d))} <button type="button" class="btn small" data-act="pick" data-id="${d.id}">Use this patient</button></div>`).join("")}
    <label class="choices"><input type="checkbox" name="confirmNew"> No, this is a new patient</label></div>` : ""}`;
}
page("/entry/:kind", entryForm);
page("/entry/:kind/:id", entryForm);
function entryForm({ kind, id, params, state }) {
  const b = BOOKS[kind]; if (!b) return "<h1>Page not found</h1>";
  const entry = id ? DATA[b.key].find(e => e.id === Number(id)) : null;
  if (id && !entry) return "<h1>Entry not found</h1>";
  let v = state.values;
  if (!v) {
    if (entry) v = { ...entry };
    else {
      const t = todayISO(), s = currentSession(), duty = scheduledDoctors(t, s);
      const only = dutyOptions(t, s).slice(1);
      v = { date: t, session: s, doctorId: only.length === 1 ? only[0][0] : "", payment: "", amount: kind === "opd" ? DATA.settings.opdFee : "", patientId: params.patient || "", regNo: nextRegNo(s) };
      if (kind === "treatment" && v.patientId && params.balance) Object.assign(v, { balancePay: "1", description: "Balance payment", amount: patientDue(v.patientId) || "" });
      if (kind === "treatment" && v.patientId) {
        const last = live(DATA.opd).filter(e => e.patientId === Number(v.patientId) && e.date === t).pop();
        if (last) Object.assign(v, { session: last.session, doctorId: last.doctorId });
      }
    }
  }
  const e = state.errors || {}, duty = scheduledDoctors(v.date || todayISO(), v.session || "morning");
  return `<h1>${entry ? `Edit ${b.title} entry` : `Add ${b.title}`}</h1>
  <form class="card" data-form="entry" data-kind="${kind}" data-id="${entry ? entry.id : ""}">
    ${e._ ? `<div class="error" style="margin-bottom:.6rem">${h(e._)}</div>` : ""}
    <div class="form-grid">${field("date", "Date", v.date, { type: "date", required: true, errors: e, attrs: `max="${todayISO()}"` })}
      ${field("session", "Session", v.session, { type: "radio", required: true, errors: e, options: SESS })}
      ${field("doctorId", "Doctor", v.doctorId, { type: "select", required: true, errors: e, options: dutyOptions(v.date, v.session, v.doctorId), help: duty.length ? "On duty: " + duty.map(d => d.name).join(", ") : "" })}</div>
    <h2>Patient</h2>${patientPicker(v, e)}
    <h2>${b.title}</h2>
    <div class="form-grid">${kind === "treatment" ? rateSelect() + field("description", "Problem / treatment (written by doctor)", v.description, { required: true, errors: e, help: "Tap the buttons below, or type your own" })
      : field("description", "Problem / notes by doctor (optional)", v.description, { help: "Tap the buttons below, or type your own" })}
      ${noteHelper(v.description)}
      ${kind === "treatment" && !v.balancePay ? field("charge", "Full charge (₹)", v.charge ?? "", { type: "number", errors: e, attrs: 'min="0" inputmode="decimal"', help: "Leave empty if the patient pays the full amount now" }) : ""}
      ${field("amount", kind === "treatment" ? "Paid now (₹)" : "Amount (₹)", v.amount, { type: "number", required: true, errors: e, attrs: 'min="0" inputmode="decimal"' })}
      ${kind === "treatment" ? `<div class="field"><label>&nbsp;</label><strong id="dueNote" class="gpay"></strong></div>` : ""}
      ${v.balancePay ? `<input type="hidden" name="balancePay" value="1"><p class="muted">Balance payment. ${h((patientById(v.patientId) || {}).name || "")} owes ${rs(patientDue(v.patientId))} before this.</p>` : ""}
    </div>${payFields(v, e)}
    <div class="actions"><button class="btn big" type="submit" value="">Save</button>
      ${!entry && kind === "opd" ? `<button class="btn big light" type="submit" value="treatment">Save + add treatment</button>` : ""}
      <a href="#/book/${kind}?session=${v.session}">Cancel</a>
      ${entry ? `<button type="button" class="btn light" style="margin-left:auto" data-act="remove" data-kind="${kind}" data-id="${entry.id}">${entry.removed ? "Restore entry" : "Remove entry"}</button>` : ""}</div>
    ${entry ? `<p class="muted"><small>Added ${showDT(entry.createdAt)} · Last changed ${showDT(entry.updatedAt)}</small></p>` : ""}
  </form>`;
}
async function saveEntry(form, submitter) {
  const kind = form.dataset.kind, b = BOOKS[kind], id = Number(form.dataset.id) || null;
  const entry = id ? DATA[b.key].find(x => x.id === id) : null, v = formData(form), e = {};
  checkDate(v, e); checkAmount(v, e); checkPayment(v, e);
  if (!["morning", "evening"].includes(v.session)) e.session = "Choose the session.";
  if (!doctorById(v.doctorId)) e.doctorId = "Choose the doctor.";
  if (kind === "treatment" && !v.description) e.description = "Enter the problem or treatment.";
  if (kind === "treatment" && v.charge && (!/^\d+(\.\d{1,2})?$/.test(v.charge) || Number(v.charge) < Number(v.amount || 0))) e.charge = "Full charge must be a number, not less than the amount paid now.";
  let patient = v.patientId ? patientById(v.patientId) : null;
  if (!patient) {
    v.name = titleCase(v.name || ""); v.regNo = (v.regNo || "").trim();
    if (!v.name) e.name = "Enter the name, or search for an old patient above.";
    if (!v.regNo) e.regNo = "Enter the reg no.";
    else if (DATA.patients.some(p => p.regNo === v.regNo && p.session === v.session)) e.regNo = `Reg no ${v.regNo} is already used. Search for the patient above.`;
    if (v.phone && !/^[0-9+\- ]{6,15}$/.test(v.phone)) e.phone = "Check the phone number.";
    if (v.age && (!/^\d+$/.test(v.age) || Number(v.age) > 120)) e.age = "Check the age.";
    if (v.name && !v.confirmNew && sameAs(v.name, v.phone || "").length) e._dup = true;
  }
  if (Object.keys(e).length) {
    e._ = e._dup && Object.keys(e).length === 1 ? "Please check: this patient may already be registered (see below)." : "Please fix the items in red.";
    return render({ values: v, errors: e });
  }
  if (!(await confirmPayment(patient ? `${patient.name} (Reg no ${patient.regNo})` : titleCase(v.name || ""), v))) return;
  if (!patient) {
    patient = stamp({ id: newId(), regNo: v.regNo, session: v.session, name: v.name, phone: v.phone || "", age: v.age || "", gender: v.gender || "" });
    DATA.patients.push(patient);
  }
  const rec = { date: v.date, session: v.session, patientId: patient.id, doctorId: Number(v.doctorId), amount: Number(v.amount), ...payRecord(v) };
  rec.description = v.description || "";
  if (kind === "treatment") { rec.charge = v.charge !== "" && v.charge != null && Number(v.charge) > rec.amount ? Number(v.charge) : null; rec.balancePay = !!v.balancePay; }
  if (entry) stamp(Object.assign(entry, rec)); else DATA[b.key].push(stamp({ id: newId(), ...rec }));
  await save();
  flash(`Saved: ${b.title} for ${patient.name} (Reg no ${patient.regNo}), ${rs(rec.amount)} ${payText(rec)}.`);
  if (submitter && submitter.value === "treatment") return go(`#/entry/treatment?patient=${patient.id}`);
  if (entry) return go(`#/book/${kind}?${qs({ month: rec.date.slice(0, 7), session: rec.session })}`);
  go(`#/entry/${kind}`);   // empty form for the next patient
}

