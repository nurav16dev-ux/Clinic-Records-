/* Clinic Records - Rate list page: admin changes treatment names and rates */
"use strict";
/* ===================== RATE LIST PAGE (admin only) ===================== */
page("/rates", ({ state }) => {
  const e = state.errors || {}, custom = Array.isArray(DATA.settings.rates);
  const row = (gi, ri, [label, amount, text] = ["", null, ""]) => `<tr>
    <td><input name="g${gi}_r${ri}_label" value="${h(label)}" aria-label="Treatment" placeholder="${label ? "" : "+ add treatment"}"><input type="hidden" name="g${gi}_r${ri}_old" value="${h(label)}"><input type="hidden" name="g${gi}_r${ri}_text" value="${h(text || "")}"></td>
    <td><input name="g${gi}_r${ri}_amount" value="${amount == null ? "" : amount}" inputmode="decimal" aria-label="Rate" style="max-width:9rem"></td>
    <td>${label ? `<label><input type="checkbox" name="g${gi}_r${ri}_remove"> Remove</label>` : ""}</td></tr>`;
  const groups = [...rateGroups(), ["", []]];
  return `<h1>Rate list</h1>
  <p>These rates appear in <strong>Pick from rate list</strong> on the treatment form. Leave the rate empty if it has no fixed amount. Old entries are not changed when a rate changes.</p>
  ${e._ ? `<div class="flash error">${h(e._)}</div>` : ""}
  <form data-form="rates">
  ${groups.map(([g, items], gi) => `<div class="card"><div class="field"><label>${g ? "Section" : "New section (optional)"}</label><input name="g${gi}_name" value="${h(g)}" placeholder="e.g. L. Implants"></div>
    <div class="table-wrap"><table><thead><tr><th>Treatment</th><th>Rate (₹)</th><th></th></tr></thead><tbody>
    ${items.map((it, ri) => row(gi, ri, it)).join("")}${row(gi, items.length)}${row(gi, items.length + 1)}</tbody></table></div></div>`).join("")}
  <input type="hidden" name="groups" value="${groups.length}">
  <button class="btn big" type="submit">Save rate list</button></form>
  ${custom ? `<div class="card"><h2>Go back to the board rates</h2><p>Replaces this list with the rates from the clinic board.</p><button class="btn light" data-act="rates-reset">Use board rates</button></div>` : ""}`;
});
async function saveRates(f) {
  const v = formData(f), out = [], n = Number(v.groups) || 0;
  for (let gi = 0; gi < n; gi++) {
    const g = (v[`g${gi}_name`] || "").trim(), items = [];
    for (let ri = 0; v[`g${gi}_r${ri}_old`] !== undefined; ri++) {
      const label = (v[`g${gi}_r${ri}_label`] || "").trim(), a = (v[`g${gi}_r${ri}_amount`] || "").replace(/[₹,\s]/g, "");
      if (!label || v[`g${gi}_r${ri}_remove`]) continue;
      if (a !== "" && !/^\d+(\.\d{1,2})?$/.test(a)) return render({ errors: { _: `Rate for "${label}" must be a number.` } });
      const old = v[`g${gi}_r${ri}_old`], text = label === old ? v[`g${gi}_r${ri}_text`] || "" : "";
      items.push(text && text !== label ? [label, a === "" ? null : Number(a), text] : [label, a === "" ? null : Number(a)]);
    }
    if (!items.length) continue;
    if (!g) return render({ errors: { _: "Please type a name for the new section." } });
    out.push([g, items]);
  }
  if (!out.length) return render({ errors: { _: "The rate list cannot be empty." } });
  DATA.settings.rates = out; await save(); flash("Rate list saved."); render();
}
