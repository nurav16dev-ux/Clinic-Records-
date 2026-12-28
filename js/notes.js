/* Clinic Records - Tap buttons and tooth chart for the doctor's notes (no typing needed), and the printable tick slip */
"use strict";
/* Edit these lists to match the words your doctors use. The printed slip uses the same lists. */
const NOTE_GROUPS = [
  ["Problem", ["Tooth pain", "Cavity", "Sensitivity", "Swelling", "Bleeding gums", "Broken tooth", "Loose tooth", "Bad breath", "Check-up"]],
  ["Treatment done", ["Scaling", "Filling", "RCT sitting 1", "RCT sitting 2", "RCT sitting 3", "Extraction", "Crown", "Dressing"]],
  ["Advice", ["Advised RCT", "Advised extraction", "Advised crown", "Medicines given", "Review after 1 week", "Review after 1 month"]],
];
/* Tooth numbers as dentists use them: upper right 18-11, upper left 21-28, lower right 48-41, lower left 31-38 */
const TEETH = [[18, 17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37, 38]];
const TOOTH_PREFIX = /^Tooth [\d, ]+:\s*/;
const teethIn = text => { const m = (text || "").match(/^Tooth ([\d, ]+):/); return m ? m[1].split(",").map(s => Number(s.trim())).filter(Boolean) : []; };

function toothChart(chosen, clickable) {
  const btn = n => clickable ? `<button type="button" class="tooth ${chosen.includes(n) ? "on" : ""}" data-tooth="${n}">${n}</button>` : `<span class="tooth">${n}</span>`;
  const row = (a, b) => `<div class="teeth-row"><div class="teeth-half right">${a.map(btn).join("")}</div><div class="teeth-half">${b.map(btn).join("")}</div></div>`;
  return `<div class="teeth"><div class="teeth-label"><span>Right</span><span>Upper</span><span>Left</span></div>${row(TEETH[0], TEETH[1])}${row(TEETH[2], TEETH[3])}<div class="teeth-label"><span></span><span>Lower</span><span></span></div></div>`;
}
/* Shown under the description box on the OPD and Treatment forms */
function noteHelper(text) {
  return `<div class="note-helper no-print" style="grid-column:1/-1">
    <details ${text ? "" : "open"}><summary><strong>Tap to write the doctor's note</strong> <span class="muted">(no typing needed)</span></summary>
    <div class="note-box"><div class="note-title">Tooth <span class="muted">(tap one or more)</span></div>${toothChart(teethIn(text), true)}
    ${NOTE_GROUPS.map(([g, items]) => `<div class="note-title">${g}</div><div class="chips">${items.map(t => `<button type="button" class="chip" data-note="${h(t)}">${h(t)}</button>`).join("")}</div>`).join("")}
    <div><button type="button" class="btn small light" data-note-clear>Clear note</button></div></div></details></div>`;
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-tooth], [data-note], [data-note-clear]"); if (!t) return;
  const box = t.closest("form").querySelector("[name=description]"); if (!box) return;
  let text = box.value.trim();
  if (t.dataset.noteClear !== undefined) { text = ""; t.closest(".note-helper").querySelectorAll(".tooth.on").forEach(b => b.classList.remove("on")); }
  else if (t.dataset.tooth) {   // tooth numbers go at the start: "Tooth 36, 37: ..."
    t.classList.toggle("on");
    const teeth = [...t.closest(".teeth").querySelectorAll(".tooth.on")].map(b => b.dataset.tooth);
    text = (teeth.length ? `Tooth ${teeth.join(", ")}: ` : "") + text.replace(TOOTH_PREFIX, "");
  } else {
    const word = t.dataset.note, rest = text.replace(TOOTH_PREFIX, ""), pre = text.slice(0, text.length - rest.length);
    const parts = rest.split(",").map(s => s.trim()).filter(Boolean);
    const i = parts.findIndex(p => p.toLowerCase() === word.toLowerCase());
    if (i >= 0) parts.splice(i, 1); else parts.push(word);   // tap again to take it off
    text = (pre ? pre.trim() + " " : "") + parts.join(", ");
  }
  box.value = text.trim();
  box.dispatchEvent(new Event("input", { bubbles: true }));
});

/* Printable tick slip for doctors who prefer paper: two slips on one A4 page */
page("/slip", () => {
  const slip = `<div class="slip"><div class="slip-head"><strong>LIONS CLUB OF AIROLI CHARITABLE TRUST</strong> · Dental Clinic · Doctor's slip</div>
    <div class="slip-lines"><span>Date: ____________</span><span>Reg no: ________</span><span>Doctor: ________________</span></div>
    <div class="slip-lines"><span style="flex:1">Patient name: ______________________________________</span></div>
    <div class="note-title">Tooth (circle)</div>${toothChart([], false)}
    <div class="slip-cols">${NOTE_GROUPS.map(([g, items]) => `<div><div class="note-title">${g}</div>${items.map(t => `<div class="tick">☐ ${h(t)}</div>`).join("")}</div>`).join("")}</div>
    <div class="slip-lines"><span style="flex:1">Other: ____________________________________________________________</span><span>Amount ₹ ________</span></div></div>`;
  return `<h1 class="no-print">Doctor's tick slip</h1>
  <p class="no-print">Print this and keep copies with the doctor. The doctor ticks the boxes and circles the tooth, then the receptionist taps the same buttons in the portal. There are two slips on each page.
    <button class="btn small" data-act="print">🖨 Print slips</button></p>${slip}${slip}`;
});
