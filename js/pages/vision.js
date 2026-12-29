/* Clinic Records - Vision Center (separate from the dental clinic).
   Built from the Vision Center's daily report: Total OPD (Refractive / Congestion / Routine), OPD collection, Coupon, Glasses orders. */
"use strict";
const VTYPES = ["Refractive", "Congestion", "Routine", "Other"];
const V = () => DATA.vision;
const vOrders = () => live(V().glasses).filter(g => !g.balanceFor);
const vBalances = id => live(V().glasses).filter(g => g.balanceFor === id);
const glassDue = g => Math.max(0, Number(g.charge || 0) - Number(g.amount || 0) - sum(vBalances(g.id)));
const vPayCell = e => (e.coupon ? `<span class="muted">Coupon</span>` : payCell(e));
const nextVReg = () => nextNo(V().opd, x => x.regNo);

/* Everything for one day, used by the Today page, the WhatsApp text and the monthly summary */
/* Vision expenses are paid in cash from the Vision Center's own collection. */
const vExpTotal = d => sum(d.expenses);
function visionDay(date) {
  const opd = live(V().opd).filter(e => e.date === date), money = live(V().glasses).filter(g => g.date === date);
  const orders = money.filter(g => !g.balanceFor), all = [...opd, ...money];
  return { opd, orders, money, types: Object.fromEntries(VTYPES.map(t => [t, opd.filter(e => e.visitType === t).length])),
    coupons: opd.filter(e => e.coupon).length, opdMoney: sum(opd), glassMoney: sum(money),
    cash: sum(all, cashOf), gpay: sum(all, gpayOf), total: sum(all),
    expenses: live(V().expenses).filter(x => x.date === date) };
}
function visionReportText(date) {
  const d = visionDay(date), [y, m, dd] = date.split("-");
  return [DATA.settings.visionName, `${dd}/${m}/${y}`, `Total OPD:-${d.opd.length}`,
    ...VTYPES.filter(t => t !== "Other" || d.types.Other).map(t => `${t}:-${d.types[t]}`),
    `Total OPD collection:-${d.opdMoney}`, `Coupon:-${d.coupons}`,
    `Glasses order:-${d.orders.length}${d.orders.length ? `(${d.orders.map(g => g.charge).join("/")})` : ""}`,
    `Glasses collection:-${d.glassMoney}`, `Cash:-${d.cash}`, `GPay:-${d.gpay}`, `Total collection:-${d.total}`,
    `Expenses:-${vExpTotal(d)}${d.expenses.length ? ` (${d.expenses.map(x => `${x.description} ${x.amount}`).join(", ")})` : ""}`, `Cash in hand:-${d.cash - vExpTotal(d)}`].join("\n");
}

/* ===================== TODAY ===================== */
page("/v", ({ params }) => {
  const date = params.date || todayISO(), d = visionDay(date);
  const pending = vOrders().filter(g => !g.delivered || glassDue(g) > 0);
  const row = (label, val, strong) => `<tr${strong ? ' class="total"' : ""}><td>${label}</td><td class="num">${val}</td></tr>`;
  return `<h1>${h(DATA.settings.visionName)} · ${longDate(date)}</h1>
  <div class="actions no-print"><a class="btn big" href="#/v/opd/new">+ OPD patient</a><a class="btn big light" href="#/v/glass/new">+ Glasses order</a><a class="btn big light" href="#/v/expense/new">+ Expense</a>
    <form data-form="goto" data-base="#/v" style="margin-left:auto;display:flex;gap:.4rem;align-items:center"><input type="date" name="date" value="${date}" style="width:auto"><button class="btn small light">Show</button></form></div>
  <h2>Daily report</h2>
  <div class="vtiles">
    <div class="vtile"><span>Total OPD</span><strong>${d.opd.length}</strong><small>${d.coupons} coupon</small></div>
    <div class="vtile"><span>Glasses orders</span><strong>${d.orders.length}</strong><small>${d.orders.length ? d.orders.map(g => rs(g.charge)).join(" / ") : "none today"}</small></div>
    <div class="vtile"><span>Expenses</span><strong>${rs(vExpTotal(d))}</strong><small>${d.expenses.length} item${d.expenses.length === 1 ? "" : "s"}</small></div>
    <div class="vtile main"><span>Total collection</span><strong>${rs(d.total)}</strong><small>Cash ${rs(d.cash)} · <span class="gpay">GPay ${rs(d.gpay)}</span></small></div>
  </div>
  <div class="vgrid">
    <div class="card"><h3>👁 OPD patients</h3><table><tbody>
      ${VTYPES.map(t => t !== "Other" || d.types.Other ? row(t, d.types[t]) : "").join("")}${row("Coupon (free)", d.coupons)}${row("Total OPD", d.opd.length, true)}</tbody></table></div>
    <div class="card"><h3>₹ Collection</h3><table><tbody>
      ${row("OPD collection", rs(d.opdMoney))}${row("Glasses (advance + balance)", rs(d.glassMoney))}${row("Total", rs(d.total), true)}</tbody></table></div>
    <div class="card"><h3>💳 Payment</h3><table><tbody>
      ${row("Cash", rs(d.cash))}${row('<span class="gpay">GPay</span>', `<span class="gpay">${rs(d.gpay)}</span>`)}${row("Total", rs(d.total), true)}</tbody></table></div>
    <div class="card"><h3>🧾 Expenses</h3><table><tbody>
      ${d.expenses.map(x => row(`<a href="#/v/expense/${x.id}">${h(x.description)}</a>`, rs(x.amount))).join("") || row('<span class="muted">No expenses today</span>', "")}
      ${row("Total expenses", rs(vExpTotal(d)), true)}${row("<strong>Cash in hand</strong> <small class=\"muted\">(cash − expenses)</small>", `<strong>${rs(d.cash - vExpTotal(d))}</strong>`)}</tbody></table></div>
  </div>
  <div class="actions no-print"><button class="btn light" data-act="vcopy" data-date="${date}">📋 Copy for WhatsApp</button><button class="btn light" data-act="print">🖨 Print</button></div>
  <div class="no-print vlists"><p class="muted">Full lists: <a href="#/v/opd">OPD patients</a> · <a href="#/v/glasses">Glasses orders</a> · <a href="#/v/expenses">Expenses</a></p>
  <details><summary>Show today's OPD patients (${d.opd.length})</summary>${vOpdTable(d.opd)}</details>
  <details><summary>Show today's glasses orders and payments (${d.money.length})</summary>${vGlassTable(d.money)}</details>
  ${pending.length ? `<details><summary>Glasses not delivered or balance pending (${pending.length})</summary>${vGlassTable(pending, true)}</details>` : ""}</div>`;
});

function vOpdTable(list) {
  return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Reg no</th><th>Name</th><th>Age/Sex</th><th>Phone</th><th>Type</th><th>Payment</th><th class="num">Amount</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map(e => `<tr><td>${showDate(e.date)}</td><td>${h(e.regNo)}</td><td>${h(e.name)}</td><td>${h(ageSex(e))}</td><td>${h(e.phone)}</td><td>${h(e.visitType)}</td><td>${vPayCell(e)}</td><td class="num">${rs(e.amount)}</td>
    <td class="no-print"><a class="btn small light" href="#/v/opd/${e.id}">Edit</a> <a class="btn small light" href="#/v/glass/new?from=${e.id}">Glasses</a></td></tr>`).join("")
    || `<tr><td colspan="9" class="muted">None.</td></tr>`}
  ${list.length ? `<tr class="total"><td colspan="7">Total (${list.length}) · Cash ${rs(sum(list, cashOf))} · <span class="gpay">GPay ${rs(sum(list, gpayOf))}</span></td><td class="num">${rs(sum(list))}</td><td class="no-print"></td></tr>` : ""}</tbody></table></div>`;
}
function vGlassTable(list, pendingView) {
  return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Order no</th><th>Name</th><th>Phone</th><th>Details</th><th class="num">Total</th><th>Payment</th><th class="num">Paid</th><th class="num">Balance</th><th>Delivery</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map(g => { const o = g.balanceFor ? V().glasses.find(x => x.id === g.balanceFor) || {} : g;
    return g.balanceFor
      ? `<tr><td>${showDate(g.date)}</td><td>${h(o.orderNo)}</td><td>${h(o.name)}</td><td>${h(o.phone)}</td><td class="muted">Balance received</td><td></td><td>${payCell(g)}</td><td class="num">${rs(g.amount)}</td><td></td><td></td>
        <td class="no-print"><button class="btn small light" data-act="vremove" data-kind="glass" data-id="${g.id}">Remove</button></td></tr>`
      : `<tr><td>${showDate(g.date)}</td><td>${h(g.orderNo)}</td><td>${h(g.name)}</td><td>${h(g.phone)}</td><td>${h(g.details)}</td><td class="num">${rs(g.charge)}</td><td>${g.amount > 0 ? payCell(g) : "-"}</td><td class="num">${rs(g.amount)}</td>
        <td class="num">${glassDue(g) ? `<strong class="gpay">${rs(glassDue(g))}</strong>` : "-"}</td><td>${g.delivered ? `Delivered ${showDate(g.deliveredOn)}` : `Due ${showDate(g.deliveryDate) || "-"}`}</td>
        <td class="no-print"><a class="btn small light" href="#/v/glass/${g.id}">Edit</a>${glassDue(g) ? ` <a class="btn small" href="#/v/pay/${g.id}">Receive balance</a>` : ""}
          <button class="btn small light" data-act="vdeliver" data-id="${g.id}">${g.delivered ? "Not delivered" : "Mark delivered"}</button></td></tr>`; }).join("")
    || `<tr><td colspan="11" class="muted">None.</td></tr>`}
  ${list.length && !pendingView ? `<tr class="total"><td colspan="7">Cash ${rs(sum(list, cashOf))} · <span class="gpay">GPay ${rs(sum(list, gpayOf))}</span></td><td class="num">${rs(sum(list))}</td><td colspan="3"></td></tr>` : ""}</tbody></table></div>`;
}

/* ===================== OPD ===================== */
page("/v/opd", ({ params }) => {
  const month = params.month || todayISO().slice(0, 7);
  const list = live(V().opd).filter(e => e.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  return `<h1>Vision OPD · ${monthLabel(month)}</h1><div class="actions no-print"><a class="btn" href="#/v/opd/new">+ OPD patient</a></div>${monthBar("#/v/opd", month)}${vOpdTable(list)}`;
});
page("/v/opd/:id", ({ id, state }) => {
  const x = id === "new" ? null : V().opd.find(e => e.id === Number(id));
  if (id !== "new" && !x) return "<h1>Entry not found</h1>";
  const v = state.values || (x ? { ...x, coupon: x.coupon ? "1" : "" } : { date: todayISO(), regNo: nextVReg(), amount: DATA.settings.visionOpdFee, payment: "" }), e = state.errors || {};
  return `<h1>${x ? "Edit OPD entry" : "OPD patient"}</h1>
  <form class="card" data-form="vopd" data-id="${x ? x.id : ""}">${e._ ? `<div class="error">${h(e._)}</div>` : ""}
    ${x ? "" : `<div class="field"><label for="vsearch">Old patient? Search name, phone or reg no</label><input id="vsearch" autocomplete="off"><div id="vresults" class="results"></div></div>`}
    <div class="form-grid">${field("date", "Date", v.date, { type: "date", required: true, errors: e })}${field("regNo", "Reg no", v.regNo, { required: true, errors: e })}
      ${field("name", "Name", v.name, { required: true, errors: e, attrs: x ? "" : "autofocus" })}${field("age", "Age", v.age, { type: "number", errors: e })}
      ${field("gender", "Sex", v.gender, { type: "select", options: SEX })}${field("phone", "Phone", v.phone, { type: "tel", errors: e })}</div>
    ${field("visitType", "Type of case", v.visitType, { type: "radio", required: true, errors: e, options: VTYPES.map(t => [t, t]) })}
    <div class="field"><label><input type="checkbox" name="coupon" value="1" ${v.coupon ? "checked" : ""}> Coupon (free OPD, no payment)</label></div>
    <div class="vpaid" ${v.coupon ? 'style="display:none"' : ""}>${field("amount", "OPD fee (₹)", v.amount, { type: "number", required: true, errors: e })}${payFields(v, e)}</div>
    ${field("note", "Note", v.note, { help: "Optional, e.g. eye power, advice" })}
    <div class="actions"><button class="btn big" type="submit">Save</button><a href="#/v">Cancel</a>
      ${x ? `<button type="button" class="btn light" style="margin-left:auto" data-act="vremove" data-kind="opd" data-id="${x.id}">Remove entry</button>` : ""}</div></form>`;
});
async function saveVisionOpd(form) {
  const id = Number(form.dataset.id) || null, x = id ? V().opd.find(e => e.id === id) : null, v = formData(form), e = {};
  checkDate(v, e);
  v.name = titleCase(v.name || "");
  if (!v.name) e.name = "Enter the name.";
  if (!v.regNo) e.regNo = "Enter the reg no.";
  if (!VTYPES.includes(v.visitType)) e.visitType = "Choose the type of case.";
  if (v.phone && !/^[0-9+\-\s]{6,15}$/.test(v.phone)) e.phone = "Enter a valid phone number.";
  const coupon = v.coupon === "1";
  if (!coupon) { checkAmount(v, e); checkPayment(v, e); }
  if (Object.keys(e).length) { e._ = "Please fix the items in red."; return render({ values: v, errors: e }); }
  if (!coupon && Number(v.amount) > 0 && !(await confirmPayment(`${v.name} (Reg no ${v.regNo})`, v))) return;
  const pay = coupon ? { payment: "", cashPart: 0, gpayPart: 0, amount: 0 } : { amount: Number(v.amount), ...payRecord(v) };
  const rec = { date: v.date, regNo: v.regNo, name: v.name, age: v.age, gender: v.gender, phone: v.phone, visitType: v.visitType, coupon, note: v.note || "", ...pay };
  if (x) stamp(Object.assign(x, rec)); else V().opd.push(stamp({ id: newId(), ...rec }));
  await save(); flash(`Saved: ${rec.name}, ${rec.visitType}${coupon ? ", coupon" : ", " + rs(rec.amount)}.`); go(x ? `#/v/opd?month=${rec.date.slice(0, 7)}` : "#/v/opd/new");
}

/* ===================== GLASSES ORDERS ===================== */
page("/v/glasses", ({ params }) => {
  const month = params.month || todayISO().slice(0, 7);
  const list = live(V().glasses).filter(g => g.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  return `<h1>Glasses orders · ${monthLabel(month)}</h1><div class="actions no-print"><a class="btn" href="#/v/glass/new">+ Glasses order</a></div>${monthBar("#/v/glasses", month)}${vGlassTable(list)}`;
});
page("/v/glass/:id", ({ id, params, state }) => {
  const x = id === "new" ? null : vOrders().find(g => g.id === Number(id));
  if (id !== "new" && !x) return "<h1>Order not found</h1>";
  const from = params.from ? V().opd.find(o => o.id === Number(params.from)) : null;
  const v = state.values || x || { date: todayISO(), orderNo: nextNo(vOrders(), g => g.orderNo), name: from?.name || "", phone: from?.phone || "", payment: "" }, e = state.errors || {};
  return `<h1>${x ? "Edit glasses order" : "Glasses order"}</h1>
  <form class="card" data-form="vglass" data-id="${x ? x.id : ""}">${e._ ? `<div class="error">${h(e._)}</div>` : ""}
    <div class="form-grid">${field("date", "Date", v.date, { type: "date", required: true, errors: e })}${field("orderNo", "Order no", v.orderNo, { required: true, errors: e })}
      ${field("name", "Name", v.name, { required: true, errors: e, attrs: v.name ? "" : "autofocus" })}${field("phone", "Phone", v.phone, { type: "tel", errors: e })}
      ${field("deliveryDate", "Delivery date", v.deliveryDate, { type: "date", errors: e })}</div>
    ${field("details", "Frame and lens", v.details, { help: "e.g. Metal frame, single vision lens, R -1.25 L -1.00" })}
    <div class="form-grid">${field("charge", "Total amount (₹)", v.charge, { type: "number", required: true, errors: e, attrs: v.name ? "autofocus" : "" })}
      ${field("amount", "Paid now (advance) (₹)", v.amount, { type: "number", required: true, errors: e, help: "Full amount if paid fully" })}</div>
    <p id="dueNote" class="gpay" style="font-weight:700"></p>${payFields(v, e)}
    <div class="actions"><button class="btn big" type="submit">Save</button><a href="#/v/glasses">Cancel</a>
      ${x ? `<button type="button" class="btn light" style="margin-left:auto" data-act="vremove" data-kind="glass" data-id="${x.id}">Remove order</button>` : ""}</div></form>`;
});
async function saveGlasses(form) {
  const id = Number(form.dataset.id) || null, x = id ? vOrders().find(g => g.id === id) : null, v = formData(form), e = {};
  checkDate(v, e); checkAmount(v, e);
  v.name = titleCase(v.name || "");
  if (!v.name) e.name = "Enter the name.";
  if (!v.orderNo) e.orderNo = "Enter the order no.";
  if (!/^\d+(\.\d{1,2})?$/.test(v.charge || "") || Number(v.charge) <= 0) e.charge = "Enter the total amount of the glasses.";
  else if (!e.amount && Number(v.amount) > Number(v.charge)) e.amount = "Paid now cannot be more than the total.";
  if (Number(v.amount) > 0) checkPayment(v, e);
  if (Object.keys(e).length) { e._ = "Please fix the items in red."; return render({ values: v, errors: e }); }
  if (Number(v.amount) > 0 && !(await confirmPayment(`${v.name} (Order no ${v.orderNo})`, v))) return;
  const pay = Number(v.amount) > 0 ? payRecord(v) : { payment: "", cashPart: 0, gpayPart: 0 };
  const rec = { date: v.date, orderNo: v.orderNo, name: v.name, phone: v.phone, details: v.details || "", deliveryDate: v.deliveryDate || "", charge: Number(v.charge), amount: Number(v.amount), ...pay };
  if (x) stamp(Object.assign(x, rec)); else V().glasses.push(stamp({ id: newId(), delivered: false, ...rec }));
  await save(); flash(`Saved: glasses for ${rec.name}, ${rs(rec.charge)}.`); go(x ? `#/v/glasses?month=${rec.date.slice(0, 7)}` : "#/v");
}
page("/v/pay/:id", ({ id, state }) => {
  const g = vOrders().find(o => o.id === Number(id)); if (!g) return "<h1>Order not found</h1>";
  const due = glassDue(g), v = state.values || { date: todayISO(), amount: due, payment: "" }, e = state.errors || {};
  return `<h1>Receive balance</h1><div class="card" style="max-width:700px"><p><strong>${h(g.name)}</strong> · Order no ${h(g.orderNo)} · ${h(g.details)}<br>
    Total ${rs(g.charge)} · Paid ${rs(g.charge - due)} · <strong class="gpay">Balance ${rs(due)}</strong></p>
  <form data-form="vpay" data-id="${g.id}">${e._ ? `<div class="error">${h(e._)}</div>` : ""}
    <div class="form-grid">${field("date", "Date", v.date, { type: "date", required: true, errors: e })}${field("amount", "Amount received (₹)", v.amount, { type: "number", required: true, errors: e, attrs: "autofocus" })}</div>
    ${payFields(v, e)}<div class="actions"><button class="btn big" type="submit">Save</button><a href="#/v">Cancel</a></div></form></div>`;
});
async function saveGlassesBalance(form) {
  const g = vOrders().find(o => o.id === Number(form.dataset.id)), v = formData(form), e = {};
  checkDate(v, e); checkAmount(v, e); checkPayment(v, e);
  if (!e.amount && Number(v.amount) <= 0) e.amount = "Enter the amount received.";
  else if (!e.amount && Number(v.amount) > glassDue(g)) e.amount = `Balance is only ${rs(glassDue(g))}.`;
  if (Object.keys(e).length) { e._ = "Please fix the items in red."; return render({ values: v, errors: e }); }
  if (!(await confirmPayment(`${g.name} (Order no ${g.orderNo}) balance`, v))) return;
  V().glasses.push(stamp({ id: newId(), balanceFor: g.id, date: v.date, amount: Number(v.amount), ...payRecord(v) }));
  await save(); flash(`Balance received from ${g.name}: ${rs(v.amount)}.`); go("#/v");
}
async function toggleDelivered(id) {
  const g = vOrders().find(o => o.id === id); if (!g) return;
  g.delivered = !g.delivered; g.deliveredOn = g.delivered ? todayISO() : ""; stamp(g);
  await save(); flash(g.delivered ? `Glasses delivered to ${g.name}.` : `Marked as not delivered.`); render({ keepScroll: true });
}
async function removeVision(kind, id) {
  const list = kind === "opd" ? V().opd : kind === "expense" ? V().expenses : V().glasses, rec = list.find(x => x.id === id); if (!rec) return;
  if (!(await ask("Remove this entry?", "It will not be counted in totals. Nothing is deleted: it stays in the backup file.", "Yes, remove"))) return;
  rec.removed = true; stamp(rec); await save(); flash("Entry removed."); go(kind === "opd" ? "#/v/opd" : kind === "expense" ? "#/v/expenses" : "#/v/glasses");
}

/* ===================== EXPENSES ===================== */
page("/v/expenses", ({ params }) => {
  const month = params.month || todayISO().slice(0, 7);
  const list = live(V().expenses).filter(x => x.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt)));
  return `<h1>${h(DATA.settings.visionName)} · Expenses · ${monthLabel(month)}</h1><div class="actions no-print"><a class="btn" href="#/v/expense/new">+ Add expense</a></div>${monthBar("#/v/expenses", month)}
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Voucher no</th><th class="num">Amount</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map(x => `<tr><td>${showDate(x.date)}</td><td>${h(x.description)}</td><td>${h(x.voucherNo)}</td><td class="num">${rs(x.amount)}</td><td class="no-print"><a class="btn small light" href="#/v/expense/${x.id}">Edit</a></td></tr>`).join("")
    || `<tr><td colspan="5" class="muted">No expenses this month.</td></tr>`}
  <tr class="total"><td colspan="3">Month total</td><td class="num">${rs(sum(list))}</td><td class="no-print"></td></tr></tbody></table></div>`;
});
page("/v/expense/:id", ({ id, state }) => {
  const x = id === "new" ? null : V().expenses.find(e => e.id === Number(id));
  if (id !== "new" && !x) return "<h1>Expense not found</h1>";
  const v = state.values || x || { date: todayISO(), voucherNo: nextNo(V().expenses, e => e.voucherNo) }, e = state.errors || {};
  return `<h1>${x ? "Edit expense" : "Add expense"} · ${h(DATA.settings.visionName)}</h1>
  <form class="card" data-form="vexpense" data-id="${x ? x.id : ""}" style="max-width:700px">${e._ ? `<div class="error">${h(e._)}</div>` : ""}
    <div class="form-grid">${field("date", "Date", v.date, { type: "date", required: true, errors: e })}${field("voucherNo", "Voucher no", v.voucherNo, { errors: e })}</div>
    ${field("description", "Description", v.description, { required: true, errors: e, attrs: "autofocus", help: "e.g. Lens cleaning solution, Courier, Tea" })}
    ${field("amount", "Amount (₹)", v.amount, { type: "number", required: true, errors: e, help: "Paid in cash from today's collection" })}
    <div class="actions"><button class="btn big" type="submit">Save</button><a href="#/v">Cancel</a>
      ${x ? `<button type="button" class="btn light" style="margin-left:auto" data-act="vremove" data-kind="expense" data-id="${x.id}">Remove expense</button>` : ""}</div></form>`;
});
async function saveVisionExpense(form) {
  const id = Number(form.dataset.id) || null, x = id ? V().expenses.find(e => e.id === id) : null, v = formData(form), e = {};
  checkDate(v, e); checkAmount(v, e);
  if (!v.description) e.description = "Enter what the money was spent on.";
  if (Object.keys(e).length) { e._ = "Please fix the items in red."; return render({ values: v, errors: e }); }
  const rec = { date: v.date, voucherNo: v.voucherNo, description: v.description, amount: Number(v.amount) };
  if (x) stamp(Object.assign(x, rec)); else V().expenses.push(stamp({ id: newId(), ...rec }));
  await save(); flash(`Saved: ${rec.description}, ${rs(rec.amount)}.`); go("#/v");
}

/* ===================== MONTHLY SUMMARY ===================== */
page("/v/month", ({ params }) => {
  const month = params.month || todayISO().slice(0, 7);
  const dates = [...new Set([...live(V().opd), ...live(V().glasses), ...live(V().expenses)].map(e => e.date).filter(d => d.startsWith(month)))].sort();
  const days = dates.map(d => [d, visionDay(d)]), tot = f => days.reduce((a, [, d]) => a + f(d), 0);
  const cells = f => `<td class="num">${f}</td>`;
  return `<h1>${h(DATA.settings.visionName)} · Monthly summary · ${monthLabel(month)}</h1>${monthBar("#/v/month", month)}
  <div class="table-wrap"><table><thead><tr><th>Date</th><th class="num">Total OPD</th>${VTYPES.map(t => `<th class="num">${t}</th>`).join("")}<th class="num">Coupon</th><th class="num">OPD collection</th>
    <th class="num">Glasses orders</th><th class="num">Glasses collection</th><th class="num">Cash</th><th class="num">GPay</th><th class="num">Total</th><th class="num">Expenses</th><th class="num">Cash in hand</th></tr></thead><tbody>
  ${days.map(([date, d]) => `<tr><td><a href="#/v?date=${date}">${showDate(date)}</a></td>${cells(d.opd.length)}${VTYPES.map(t => cells(d.types[t])).join("")}${cells(d.coupons)}${cells(rs(d.opdMoney))}
    ${cells(d.orders.length)}${cells(rs(d.glassMoney))}${cells(rs(d.cash))}${cells(rs(d.gpay))}${cells(rs(d.total))}${cells(rs(vExpTotal(d)))}${cells(rs(d.cash - vExpTotal(d)))}</tr>`).join("") || `<tr><td colspan="15" class="muted">No entries this month.</td></tr>`}
  <tr class="total"><td>Total</td>${cells(tot(d => d.opd.length))}${VTYPES.map(t => cells(tot(d => d.types[t]))).join("")}${cells(tot(d => d.coupons))}${cells(rs(tot(d => d.opdMoney)))}
    ${cells(tot(d => d.orders.length))}${cells(rs(tot(d => d.glassMoney)))}${cells(rs(tot(d => d.cash)))}${cells(rs(tot(d => d.gpay)))}${cells(rs(tot(d => d.total)))}${cells(rs(tot(vExpTotal)))}${cells(rs(tot(d => d.cash - vExpTotal(d))))}</tr></tbody></table></div>`;
});

/* ===================== SETTINGS ===================== */
page("/v/settings", ({ state }) => {
  const s = DATA.settings, e = state.errors || {};
  return `<h1>Vision Center settings</h1>
  <form class="card" data-form="vsettings" style="max-width:700px"><div class="form-grid">${field("visionName", "Name", s.visionName, { required: true, errors: e })}
    ${field("visionOpdFee", "OPD fee (₹)", s.visionOpdFee, { type: "number", required: true, errors: e })}</div><button class="btn light" type="submit">Save</button></form>
  ${practiceCard("vision")}
  ${changeLoginCard(state)}`;
});

/* Live parts of the vision forms: old-patient search and the coupon tick box */
function visionInput(ev) {
  const t = ev.target, f = t.closest("form[data-form=vopd]"); if (!f) return;
  if (t.name === "coupon") f.querySelector(".vpaid").style.display = t.checked ? "none" : "";
  if (t.id !== "vsearch") return;
  const q = t.value.trim().toLowerCase(), d = digits(q), seen = new Set();
  const found = q ? live(V().opd).slice().reverse().filter(o => (o.regNo.toLowerCase() === q || o.name.toLowerCase().includes(q) || (d.length >= 4 && digits(o.phone).includes(d))) && !seen.has(o.regNo) && seen.add(o.regNo)).slice(0, 8) : [];
  $("#vresults").innerHTML = found.map(o => `<button type="button" data-vpick="${o.id}">${h(o.name)} · Reg no ${h(o.regNo)}${o.phone ? " · " + h(o.phone) : ""}</button>`).join("")
    || (q.length > 1 ? `<p class="muted">Not found. Fill the new patient details below.</p>` : "");
}
document.addEventListener("click", ev => {
  const b = ev.target.closest("[data-vpick]"); if (!b) return;
  const o = V().opd.find(x => x.id === Number(b.dataset.vpick)), f = b.closest("form");
  ["regNo", "name", "age", "phone"].forEach(k => (f.querySelector(`[name=${k}]`).value = o[k] || ""));
  f.querySelector("[name=gender]").value = o.gender || "";
  $("#vresults").innerHTML = `<p class="muted">Old patient: ${h(o.name)}, reg no ${h(o.regNo)}.</p>`; $("#vsearch").value = "";
});

/* Practice data for the Vision Center (names start with "Demo") */
function loadVisionDemo() {
  const T = todayISO(), add = (list, rec) => { const r = stamp({ id: newId(), demo: true, ...rec }); list.push(r); return r; };
  const types = ["Refractive", "Refractive", "Congestion", "Routine", "Refractive", "Congestion", "Refractive", "Routine", "Other", "Refractive"];
  types.forEach((visitType, i) => { const coupon = i === 3 || i === 8;
    add(V().opd, { date: T, regNo: nextVReg(), name: `Demo Vision Patient ${i + 1}`, age: String(25 + i * 4), gender: i % 2 ? "F" : "M", phone: "", visitType, coupon,
      amount: coupon ? 0 : DATA.settings.visionOpdFee, payment: coupon ? "" : i % 3 ? "cash" : "gpay", cashPart: 0, gpayPart: 0, note: "" }); });
  [[1200, 1200], [1300, 500], [900, 900]].forEach(([charge, amount], i) =>
    add(V().glasses, { date: T, orderNo: nextNo(vOrders(), g => g.orderNo), name: `Demo Vision Patient ${i + 1}`, phone: "", details: "Demo frame, single vision lens", deliveryDate: addDays(T, 5), charge, amount, payment: i ? "cash" : "gpay", cashPart: 0, gpayPart: 0, delivered: false }));
  [["Demo lens cleaning solution", 150], ["Demo tea", 60]].forEach(([description, amount], i) => add(V().expenses, { date: T, voucherNo: String(i + 1), description, amount }));
}
function removeVisionDemo() { V().opd = V().opd.filter(x => !x.demo); V().glasses = V().glasses.filter(x => !x.demo); V().expenses = V().expenses.filter(x => !x.demo); }
