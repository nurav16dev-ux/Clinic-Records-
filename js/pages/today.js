/* Clinic Records - Today page and the daily sheet */
"use strict";
/* ===================== TODAY + DAILY SHEET ===================== */
function dayFigures(d) {
  const tests = live(DATA.tests).filter(e => e.date === d);
  const rows = [
    { label: "Pathology (Tests)", list: tests, nos: tests.map(e => e.labNo), doctors: [] },
    ...["morning", "evening"].flatMap(s => ["opd", "treatment"].map(k => {
      const list = live(DATA[BOOKS[k].key]).filter(e => e.date === d && e.session === s);
      return { label: `${BOOKS[k].title} - ${s === "morning" ? "M" : "E"}`, list, nos: list.map(e => (patientById(e.patientId) || {}).regNo),
        doctors: [...new Set(list.map(e => doctorName(e.doctorId)).filter(Boolean))] };
    })),
  ];
  rows.forEach(r => { r.bill = sum(r.list); r.cash = sum(r.list, cashOf); r.gpay = sum(r.list, gpayOf); });
  const expenses = live(DATA.expenses).filter(e => e.date === d);
  return { rows, expenses, bill: sum(rows, r => r.bill), cash: sum(rows, r => r.cash), gpay: sum(rows, r => r.gpay), exp: sum(expenses) };
}
/* Opening balance: carried forward from the previous days (cash received minus expenses),
   unless it was typed in for a day (for example after cash went to the bank). */
function openingBalance(d) {
  const set = Object.keys(DATA.openings).filter(k => k <= d).sort().pop();
  const from = set || "", base = set ? Number(DATA.openings[set]) : 0;
  const got = [...live(DATA.opd), ...live(DATA.treatments), ...live(DATA.tests)].filter(e => e.date >= from && e.date < d);
  const exp = live(DATA.expenses).filter(e => e.date >= from && e.date < d);
  return base + sum(got, cashOf) - sum(exp);
}
/* From / To reg nos. When old patients break the running order, all reg nos are listed, like on the paper. */
function fromToCells(nos) {
  const list = [...new Set(nos.filter(Boolean).map(String))];
  const run = list.length > 1 && list.every((n, i) => /^\d+$/.test(n) && (i === 0 || Number(n) === Number(list[i - 1]) + 1));
  if (list.length <= 1 || run) return `<td>${h(list[0] || "")}</td><td>${h(list.length > 1 ? list[list.length - 1] : "")}</td>`;
  return `<td colspan="2">${h(list.join(", "))}</td>`;
}
/* Closing check: compare the sheet with the cash in the drawer and the GPay app, and point to the entry that is probably wrong. */
function closingCheck(d, f) {
  const total = f.cash + f.gpay;   // only today's collection; the overall cash on hand is checked later
  const c = (DATA.counts || {})[d] || {}, has = c.cash !== undefined && c.gpay !== undefined;
  const entries = [...live(DATA.opd).map(e => ({ ...e, link: `#/entry/opd/${e.id}`, what: "OPD" })), ...live(DATA.treatments).map(e => ({ ...e, link: `#/entry/treatment/${e.id}`, what: e.description || "Treatment" })),
    ...live(DATA.tests).map(e => ({ ...e, link: `#/test/${e.id}`, what: "Test: " + (e.test || ""), name: e.name }))].filter(e => e.date === d);
  const who = e => e.name || (patientById(e.patientId) || {}).name || "";
  const rowsOf = l => l.map(e => `<tr><td>${h(who(e))}</td><td>${h(e.what)}</td><td>${payCell(e)}</td><td class="num">${rs(e.amount)}</td><td><a class="btn small light" href="${e.link}">Edit</a></td></tr>`).join("");
  let result = "";
  if (has) {
    const dc = Number(c.cash) - f.cash, dg = Number(c.gpay) - f.gpay, diff = x => (x === 0 ? "✓ matches" : (x > 0 ? "+" : "−") + rs(Math.abs(x)));
    result = `<table style="margin:.6rem 0"><thead><tr><th></th><th class="num">As per sheet</th><th class="num">Counted / GPay app</th><th class="num">Difference</th></tr></thead>
      <tr><td>Cash collected today</td><td class="num">${rs(f.cash)}</td><td class="num">${rs(c.cash)}</td><td class="num"><strong>${diff(dc)}</strong></td></tr>
      <tr><td>GPay received</td><td class="num">${rs(f.gpay)}</td><td class="num">${rs(c.gpay)}</td><td class="num"><strong>${diff(dg)}</strong></td></tr></table>`;
    if (!dc && !dg) result += `<div class="filebar ok">✓ Cash and GPay both match. The sheet is ready to print.</div>`;
    else {
      const x = Math.abs(dc), gpayAsCash = dc < 0 && dg > 0 && x === dg, cashAsGpay = dc > 0 && dg < 0 && x === -dg;
      const suspects = gpayAsCash ? entries.filter(e => cashOf(e) === x || (e.payment !== "gpay" && e.amount === x)) : cashAsGpay ? entries.filter(e => gpayOf(e) === x || (e.payment !== "cash" && e.amount === x)) : [];
      result += `<div class="filebar bad">${gpayAsCash ? `<strong>${rs(x)} was probably paid by GPay but saved as Cash.</strong>` : cashAsGpay ? `<strong>${rs(x)} was probably paid in cash but saved as GPay.</strong>` : "<strong>The amounts don't match.</strong> Check the entries below, then count again."}</div>
        ${suspects.length ? `<p><strong>Check these entries first:</strong></p><table>${rowsOf(suspects)}</table>` : ""}
        <details style="margin-top:.5rem"><summary>All entries of the day (${entries.length})</summary><table>${rowsOf(entries)}</table></details>`;
    }
  }
  return `<div class="card no-print" style="margin-top:1rem"><h2>Closing check</h2>
    <p>Today's total collection: <strong>${rs(total)}</strong> <span class="muted">(cash + GPay)</span></p>
    <p class="muted">Count today's cash and type it. GPay fills in by itself (today's total minus cash). Check it against the GPay app and change it if it is different.</p>
    <form data-form="count" data-date="${d}" data-total="${total}" style="display:flex;flex-wrap:wrap;gap:.8rem;align-items:flex-end">
      <label>Today's cash counted (₹)<br><input type="number" name="cash" value="${c.cash ?? ""}" style="width:11rem"></label>
      <label>GPay received today (₹)<br><input type="number" name="gpay" value="${c.gpay ?? ""}" style="width:11rem"></label>
      <button class="btn">Check</button></form>${result}</div>`;
}
function dailySheet(d) {
  const f = dayFigures(d), opening = openingBalance(d), handOver = opening + f.cash - f.exp;
  return `<div style="text-align:center;margin:.5rem 0 1rem"><div style="font-size:1.35rem;font-weight:700;letter-spacing:.02em">LIONS CLUB OF AIROLI CHARITABLE TRUST</div>
    <div style="font-size:1rem;margin-top:.15rem">PATHOLOGY DIAGNOSTIC CENTER</div></div>
  <h2 style="display:flex;justify-content:space-between"><span>Daily sheet</span><span>Date: ${showDate(d)}</span></h2>
  <div class="table-wrap"><table><thead><tr><th>Description</th><th>From</th><th>To</th><th>Doctor</th><th class="num">Bill amount</th><th class="num">Cash</th><th class="num">GPay</th><th class="num">Balance yet to receive</th></tr></thead><tbody>
  ${f.rows.map(r => `<tr><td>${r.label}</td>${fromToCells(r.nos)}<td>${h(r.doctors.join(", "))}</td><td class="num">${r.list.length ? rs(r.bill) : "-"}</td>
    <td class="num">${r.list.length ? rs(r.cash) : "-"}</td><td class="num">${r.gpay ? `<span class="gpay">${rs(r.gpay)}</span>` : "-"}</td><td class="num">${sum(r.list, dueOf) ? rs(sum(r.list, dueOf)) : "-"}</td></tr>`).join("")}
  <tr class="total"><td colspan="4">Total for the day</td><td class="num">${rs(f.bill)}</td><td class="num">${rs(f.cash)}</td><td class="num">${rs(f.gpay)}</td><td class="num">${rs(sum(f.rows, r => sum(r.list, dueOf)))}</td></tr></tbody></table></div>
  <h2>Expenses</h2><div class="table-wrap"><table><thead><tr><th>Voucher no</th><th>Description</th><th class="num">Amount</th></tr></thead><tbody>
  ${f.expenses.map(e => `<tr><td>${h(e.voucherNo)}</td><td>${h(e.description)}</td><td class="num">${rs(e.amount)}</td></tr>`).join("") || `<tr><td colspan="3" class="muted">No expenses.</td></tr>`}
  <tr class="total"><td colspan="2">Total expenses for the day</td><td class="num">${rs(f.exp)}</td></tr></tbody></table></div>
  <div class="table-wrap"><table>
    <tr><td>Opening Balance For the day
      <form class="no-print" data-form="opening" data-date="${d}" style="display:inline-flex;gap:.4rem;margin-left:.5rem"><input type="number" name="opening" value="${opening}" style="width:9rem;min-height:36px"><button class="btn small light">Change</button></form></td>
      <td class="num">${rs(opening)}</td><td class="num">${rs(f.cash)}${f.exp ? ` <small class="muted">(− expenses ${rs(f.exp)})</small>` : ""}</td></tr>
    <tr><td>Cash hand over for bank deposit</td><td></td><td class="num"><strong>${rs(handOver)}</strong></td></tr>
    <tr><td>Closing Balance For the day</td><td class="num gpay">GPay ${rs(f.gpay)}</td><td></td></tr></table></div>
  ${closingCheck(d, f)}
  <p style="margin-top:2rem">Prepared by: ____________________ &nbsp;&nbsp;&nbsp; Verified by: ____________________</p>`;
}
page("/", () => {
  const t = todayISO(), s = currentSession(), duty = scheduledDoctors(t, s);
  return `<h1 class="no-print">Today: ${longDate(t)}</h1>
  <p class="muted no-print">Now: <strong>${sessionLabel(s)}</strong> · Doctor: <strong>${duty.map(d => h(d.name)).join(", ") || `not set (<a href="#/doctors">set it</a>)`}</strong></p>
  <div class="actions no-print"><a class="btn small light" href="#/day?date=${addDays(t, -1)}">« Yesterday's sheet</a><button class="btn small light" data-act="print">🖨 Print daily sheet</button></div>
  ${monthEndReminder(t)}
  ${dailySheet(t)}`;
});
/* Last day of the month and the first 5 days of the next: remind to download the month's Excel */
function monthEndReminder(t) {
  const [y, m, d] = t.split("-").map(Number), last = new Date(y, m, 0).getDate();
  const month = d === last ? t.slice(0, 7) : d <= 5 ? addMonths(t.slice(0, 7), -1) : null;
  if (!month || (DATA.excelDone || {})[month]) return "";
  return `<div class="warn no-print" style="display:flex;gap:1rem;align-items:center;flex-wrap:wrap"><span><strong>Month end:</strong> download the Dental account Excel for ${monthLabel(month)}.</span>
    <button class="btn small" data-act="excel" data-month="${month}">⬇ Download Excel for ${monthLabel(month)}</button></div>`;
}
page("/day", ({ params }) => {
  const d = params.date || todayISO();
  return `<div class="actions no-print"><a class="btn small light" href="#/day?date=${addDays(d, -1)}">« Previous day</a>
    <form data-form="goto" data-base="#/day" style="display:flex;gap:.4rem"><input type="date" name="date" value="${d}"><button class="btn small">Go</button></form>
    ${d < todayISO() ? `<a class="btn small light" href="#/day?date=${addDays(d, 1)}">Next day »</a>` : ""}<button class="btn small light" data-act="print" style="margin-left:auto">🖨 Print</button></div>
  ${dailySheet(d)}`;
});

