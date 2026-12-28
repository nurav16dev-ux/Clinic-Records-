/* Clinic Records - Monthly summary */
"use strict";
/* ===================== MONTHLY SUMMARY ===================== */
page("/month", ({ params }) => {
  const month = params.month || todayISO().slice(0, 7);
  const [y, m] = month.split("-").map(Number), last = new Date(y, m, 0).getDate(), rows = [];
  for (let i = 1; i <= last; i++) {
    const d = `${month}-${pad(i)}`, f = dayFigures(d);
    if (f.rows.some(r => r.list.length) || f.expenses.length) rows.push({ d, f });
  }
  const heads = ["Tests", "OPD-M", "Treat-M", "OPD-E", "Treat-E"];
  const cell = l => (l.length ? `${l.length} / ${rs(sum(l))}` : "-");
  const newPatients = DATA.patients.filter(p => p.createdAt && isoDate(new Date(p.createdAt)).startsWith(month)).length;
  return `<h1>Monthly summary · ${monthLabel(month)}</h1>${monthBar("#/month", month)}
  <p class="no-print"><button type="button" class="btn" data-act="excel" data-month="${month}">Download Excel for ${monthLabel(month)}</button>
  <small class="muted">Same layout as the clinic's "Dental account" sheet: one row per treatment.</small></p>
  <p>New patients registered: <strong>${newPatients}</strong>. Each box shows <em>number of patients / amount</em>.</p>
  <div class="table-wrap"><table><thead><tr><th>Date</th>${heads.map(x => `<th class="num">${x}</th>`).join("")}<th class="num">Total</th><th class="num">Cash</th><th class="num">GPay</th><th class="num">Expenses</th></tr></thead><tbody>
  ${rows.map(({ d, f }) => `<tr><td><a href="#/day?date=${d}">${showDate(d)}</a></td>${f.rows.map(r => `<td class="num">${cell(r.list)}</td>`).join("")}
    <td class="num"><strong>${rs(f.bill)}</strong></td><td class="num">${rs(f.cash)}</td><td class="num gpay">${rs(f.gpay)}</td><td class="num">${rs(f.exp)}</td></tr>`).join("") || `<tr><td colspan="10" class="muted">Nothing this month.</td></tr>`}
  <tr class="total"><td>Month total</td>${heads.map((_, i) => `<td class="num">${cell(rows.flatMap(r => r.f.rows[i].list))}</td>`).join("")}<td class="num">${rs(sum(rows, r => r.f.bill))}</td>
    <td class="num">${rs(sum(rows, r => r.f.cash))}</td><td class="num">${rs(sum(rows, r => r.f.gpay))}</td><td class="num">${rs(sum(rows, r => r.f.exp))}</td></tr></tbody></table></div>`;
});

