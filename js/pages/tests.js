/* Clinic Records - Tests (pathology) register */
"use strict";
/* ===================== TESTS (PATHOLOGY) ===================== */
page("/tests", ({ params }) => {
  const month = params.month || todayISO().slice(0, 7);
  const list = live(DATA.tests).filter(e => e.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  return `<h1>Test register · ${monthLabel(month)}</h1>
  <div class="actions no-print"><a class="btn" href="#/test/new">+ Add test</a></div>${monthBar("#/tests", month)}
  <div class="table-wrap"><table><thead><tr><th>Sr</th><th>Lab no</th><th>SID No</th><th>Date</th><th>Age/Sex</th><th>Name</th><th>Ref. by</th><th>Phone</th><th>Test</th><th>Payment</th><th class="num">Amount</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map((t, i) => `<tr><td>${i + 1}</td><td>${h(t.labNo)}</td><td>${h(t.sid || "")}</td><td>${showDate(t.date)}</td><td>${h(ageSex(t))}</td><td>${h(t.name)}</td><td>${h(t.refBy)}</td><td>${h(t.phone)}</td>
    <td>${h(t.test)}</td><td>${payCell(t)}</td><td class="num">${rs(t.amount)}</td><td class="no-print"><a class="btn small light" href="#/test/${t.id}">Edit</a></td></tr>`).join("")
    || `<tr><td colspan="12" class="muted">No tests this month.</td></tr>`}
  <tr class="total"><td colspan="10">Total (${list.length}) · Cash ${rs(sum(list, cashOf))} · <span class="gpay">GPay ${rs(sum(list, gpayOf))}</span></td><td class="num">${rs(sum(list))}</td><td class="no-print"></td></tr></tbody></table></div>`;
});
page("/test/:id", ({ id, state }) => {
  const t = id === "new" ? null : DATA.tests.find(x => x.id === Number(id));
  if (id !== "new" && !t) return "<h1>Test not found</h1>";
  const v = state.values || t || { date: todayISO(), labNo: nextNo(DATA.tests, x => x.labNo), refBy: "Dr. Self", payment: "" }, e = state.errors || {};
  return `<h1>${t ? "Edit test" : "Add test"}</h1>
  <form class="card" data-form="test" data-id="${t ? t.id : ""}">${e._ ? `<div class="error">${h(e._)}</div>` : ""}
    <div class="form-grid">${field("date", "Date", v.date, { type: "date", required: true, errors: e })}${field("labNo", "Lab no", v.labNo, { required: true, errors: e })}${field("sid", "SID No", v.sid, { errors: e, help: "Sample ID from the lab" })}
      ${field("name", "Name", v.name, { required: true, errors: e, attrs: "autofocus" })}${field("age", "Age", v.age, { type: "number", errors: e })}
      ${field("gender", "Sex", v.gender, { type: "select", options: SEX })}${field("phone", "Phone", v.phone, { type: "tel", errors: e })}
      ${field("refBy", "Ref. by", v.refBy)}${field("test", "Test", v.test, { required: true, errors: e, help: "e.g. Sugar (F), Sugar (PP), CBC" })}
      ${field("amount", "Amount (₹)", v.amount, { type: "number", required: true, errors: e })}</div>${payFields(v, e)}
    <div class="actions"><button class="btn big" type="submit">Save</button><a href="#/tests">Cancel</a>
      ${t ? `<button type="button" class="btn light" style="margin-left:auto" data-act="remove" data-kind="test" data-id="${t.id}">Remove test</button>` : ""}</div></form>`;
});
async function saveTest(form) {
  const id = Number(form.dataset.id) || null, t = id ? DATA.tests.find(x => x.id === id) : null, v = formData(form), e = {};
  checkDate(v, e); checkAmount(v, e);
  v.name = titleCase(v.name || "");
  if (!v.name) e.name = "Enter the name.";
  if (!v.labNo) e.labNo = "Enter the lab no.";
  if (!v.test) e.test = "Enter the test.";
  checkPayment(v, e);
  if (Object.keys(e).length) { e._ = "Please fix the items in red."; return render({ values: v, errors: e }); }
  if (!(await confirmPayment(`${v.name} (Lab no ${v.labNo})`, v))) return;
  const rec = { date: v.date, labNo: v.labNo, sid: (v.sid || "").trim(), name: v.name, age: v.age, gender: v.gender, phone: v.phone, refBy: v.refBy, test: v.test, amount: Number(v.amount), ...payRecord(v) };
  if (t) stamp(Object.assign(t, rec)); else DATA.tests.push(stamp({ id: newId(), ...rec }));
  await save(); flash(`Saved: test for ${rec.name}.`); go(t ? `#/tests?month=${rec.date.slice(0, 7)}` : "#/test/new");
}

