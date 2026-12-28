/* Clinic Records - Expenses book */
"use strict";
/* ===================== EXPENSES ===================== */
page("/expenses", ({ params }) => {
  const month = params.month || todayISO().slice(0, 7);
  const list = live(DATA.expenses).filter(e => e.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const days = [...new Set(list.map(e => e.date))];
  return `<h1>Expenses · ${monthLabel(month)}</h1><div class="actions no-print"><a class="btn" href="#/expense/new">+ Add expense</a></div>${monthBar("#/expenses", month)}
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Voucher no</th><th class="num">Amount</th><th class="no-print"></th></tr></thead><tbody>
  ${days.map(d => { const l = list.filter(e => e.date === d); return l.map(e => `<tr><td>${showDate(e.date)}</td><td>${h(e.description)}</td><td>${h(e.voucherNo)}</td><td class="num">${rs(e.amount)}</td>
    <td class="no-print"><a class="btn small light" href="#/expense/${e.id}">Edit</a></td></tr>`).join("") + (l.length > 1 ? `<tr><td colspan="3" class="muted" style="text-align:right">Day total</td><td class="num"><strong>${rs(sum(l))}</strong></td><td class="no-print"></td></tr>` : ""); }).join("")
    || `<tr><td colspan="5" class="muted">No expenses this month.</td></tr>`}
  <tr class="total"><td colspan="3">Month total</td><td class="num">${rs(sum(list))}</td><td class="no-print"></td></tr></tbody></table></div>`;
});
page("/expense/:id", ({ id, state }) => {
  const x = id === "new" ? null : DATA.expenses.find(e => e.id === Number(id));
  if (id !== "new" && !x) return "<h1>Expense not found</h1>";
  const v = state.values || x || { date: todayISO(), voucherNo: nextNo(DATA.expenses, e => e.voucherNo) }, e = state.errors || {};
  return `<h1>${x ? "Edit expense" : "Add expense"}</h1>
  <form class="card" data-form="expense" data-id="${x ? x.id : ""}" style="max-width:700px">${e._ ? `<div class="error">${h(e._)}</div>` : ""}
    <div class="form-grid">${field("date", "Date", v.date, { type: "date", required: true, errors: e })}${field("voucherNo", "Voucher no", v.voucherNo, { errors: e })}</div>
    ${field("description", "Description", v.description, { required: true, errors: e, attrs: "autofocus", help: "e.g. Tea bill (October), Drinking water 2 jars, Salary" })}
    ${field("amount", "Amount (₹)", v.amount, { type: "number", required: true, errors: e })}
    <div class="actions"><button class="btn big" type="submit">Save</button><a href="#/expenses">Cancel</a>
      ${x ? `<button type="button" class="btn light" style="margin-left:auto" data-act="remove" data-kind="expense" data-id="${x.id}">Remove expense</button>` : ""}</div></form>`;
});
async function saveExpense(form) {
  const id = Number(form.dataset.id) || null, x = id ? DATA.expenses.find(e => e.id === id) : null, v = formData(form), e = {};
  checkDate(v, e); checkAmount(v, e);
  if (!v.description) e.description = "Enter what the money was spent on.";
  if (Object.keys(e).length) { e._ = "Please fix the items in red."; return render({ values: v, errors: e }); }
  const rec = { date: v.date, voucherNo: v.voucherNo, description: v.description, amount: Number(v.amount) };
  if (x) stamp(Object.assign(x, rec)); else DATA.expenses.push(stamp({ id: newId(), ...rec }));
  await save(); flash(`Saved: ${rec.description}, ${rs(rec.amount)}.`); go(x ? `#/expenses?month=${rec.date.slice(0, 7)}` : "#/expense/new");
}

