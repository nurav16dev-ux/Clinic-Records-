/* Clinic Records - Buttons, forms and starting the app */
"use strict";
/* ===================== BUTTONS AND FORMS ===================== */
document.addEventListener("submit", async ev => {
  const f = ev.target; if (!f.dataset.form) return;
  ev.preventDefault();
  try {
    switch (f.dataset.form) {
      case "login": case "login-setup": case "login-change": await loginForm(f.dataset.form, f); break;
      case "user-add": await addUserForm(f); break;
      case "rates": await saveRates(f); break;
      case "vopd": await saveVisionOpd(f); break;
      case "vglass": await saveGlasses(f); break;
      case "vpay": await saveGlassesBalance(f); break;
      case "vexpense": await saveVisionExpense(f); break;
      case "vsettings": {
        const v = formData(f), e = {};
        if (!v.visionName) e.visionName = "Enter the name.";
        if (!/^\d+(\.\d+)?$/.test(v.visionOpdFee || "")) e.visionOpdFee = "Enter the fee.";
        if (Object.keys(e).length) return render({ errors: e });
        Object.assign(DATA.settings, { visionName: v.visionName, visionOpdFee: Number(v.visionOpdFee) });
        await save(); flash("Saved."); render(); break;
      }
      case "goto": go(`${f.dataset.base}?${qs(formData(f))}`); break;
      case "entry": await saveEntry(f, ev.submitter); break;
      case "test": await saveTest(f); break;
      case "expense": await saveExpense(f); break;
      case "patient": await savePatient(f); break;
      case "doctor": {
        const v = formData(f), name = doctorTitle(v.name), phone = (v.phone || "").trim(), err = {};
        if (!name) err.name = "Type the doctor's name.";
        else if (DATA.doctors.some(d => d.name.toLowerCase() === name.toLowerCase())) err.name = "This doctor is already in the list.";
        if (phone && !/^[0-9+\-\s]{6,15}$/.test(phone)) err.phone = "Enter a valid phone number.";
        if (!v.session) err.session = "Choose Morning or Evening.";
        if (Object.keys(err).length) return render({ errors: err, values: v });
        const d = stamp({ id: newId(), name, phone, session: v.session, active: true }); DATA.doctors.push(d);
        if (v.session === "evening") for (let day = 0; day < 7; day++) DATA.evening[day] = [...(DATA.evening[day] || []), d.id];
        await save(); flash(`${name} added.`); render(); break;
      }
      case "morning": {
        Object.entries(formData(f)).forEach(([k, v]) => { const m = k.slice(2); if (v) DATA.morning[m] = Number(v); else delete DATA.morning[m]; });
        await save(); flash("Morning doctor saved."); render(); break;
      }
      case "percent": {
        if (!isAdmin()) return tell("Admin only", "Only the admin login can change share %.");
        const v = formData(f), bad = [];
        DATA.doctors.forEach(d => { const k = "pct:" + d.id; if (!(k in v)) return; const x = (v[k] || "").trim();
          if (x !== "" && !(/^\d+(\.\d+)?$/.test(x) && Number(x) <= 100)) return bad.push(d.name);
          d.percent = x === "" ? "" : Number(x); stamp(d); });
        if (bad.length) return tell("Check the share %", "Type a number from 0 to 100 for: " + bad.join(", "));
        await save(); flash("Share % saved."); render({ keepScroll: true }); break;
      }
      case "evening": {
        const activeIds = new Set(DATA.doctors.filter(d => d.active).map(d => d.id));
        for (let day = 0; day < 7; day++) {
          const keep = (DATA.evening[day] || []).filter(id => !activeIds.has(id));
          DATA.evening[day] = [...keep, ...[...f.querySelectorAll(`input[name^="day:${day}:"]`)].filter(c => c.checked).map(c => Number(c.name.split(":")[2]))];
        }
        await save(); flash("Evening doctors saved."); render(); break;
      }
      case "count": {
        const v = formData(f), ok = x => /^\d+(\.\d{1,2})?$/.test(x || "");
        if (!ok(v.cash) || !ok(v.gpay)) return tell("Check the amounts", "Type the cash you counted and the GPay total from the GPay app (0 if none).");
        DATA.counts = DATA.counts || {}; DATA.counts[f.dataset.date] = { cash: Number(v.cash), gpay: Number(v.gpay) };
        await save(); render({ keepScroll: true }); break;
      }
      case "opening": {
        const v = formData(f).opening;
        if (!/^-?\d+(\.\d+)?$/.test(v || "")) return tell("Check the amount", "Enter the opening balance in rupees.");
        DATA.openings[f.dataset.date] = Number(v); await save(); flash("Opening balance saved."); render(); break;
      }
      case "settings": {
        const v = formData(f), e = {};
        if (!v.clinicName) e.clinicName = "Enter the clinic name.";
        if (!/^\d+(\.\d+)?$/.test(v.opdFee || "")) e.opdFee = "Enter the fee.";
        if (Object.keys(e).length) return render({ errors: e });
        Object.assign(DATA.settings, { clinicName: v.clinicName, opdFee: Number(v.opdFee) });
        await save(); flash("Saved."); render(); break;
      }
    }
  } catch (err) { console.error(err); tell("Something went wrong", "Not saved: " + err.message); }
});

document.addEventListener("click", async ev => {
  const el = ev.target.closest("[data-act]"); if (!el || el.type === "file") return;
  ev.preventDefault();
  const act = el.dataset.act;
  try {
    if (act === "print") window.print();
    if (act === "logout") { unlock(null); flash("Logged out."); go("#/"); }
    if (act === "user-reset") await resetUserPassword(el.dataset.user);
    if (act === "user-remove") await removeUser(el.dataset.user);
    if (act === "vremove") await removeVision(el.dataset.kind, Number(el.dataset.id));
    if (act === "vdeliver") await toggleDelivered(Number(el.dataset.id));
    if (act === "vcopy") { await navigator.clipboard.writeText(visionReportText(el.dataset.date)); flash("Report copied. Paste it in WhatsApp."); render({ keepScroll: true }); }
    if (act === "pick" || act === "unpick") {
      const f = el.closest("form"), v = formData(f);
      v.patientId = act === "pick" ? el.dataset.id : "";
      if (act === "unpick") Object.assign(v, { regNo: nextRegNo(v.session || "morning"), name: "", phone: "", age: "", gender: "" });
      render({ values: v, keepScroll: true });
    }
    if (act === "remove") {
      const k = el.dataset.kind, list = k === "test" ? DATA.tests : k === "expense" ? DATA.expenses : DATA[BOOKS[k].key];
      const rec = list.find(x => x.id === Number(el.dataset.id)), back = !!rec.removed;
      if (!(await ask(back ? "Restore this entry?" : "Remove this entry?", back ? "It will be counted again." : "It will not be counted in totals. Nothing is deleted: it stays in the backup file."))) return;
      rec.removed = !back; stamp(rec); await save(); flash(back ? "Entry restored." : "Entry removed.");
      go(k === "test" ? "#/tests" : k === "expense" ? "#/expenses" : `#/book/${k}?${qs({ month: rec.date.slice(0, 7), session: rec.session })}`);
    }
    if (act === "excel") {
      const n = downloadMonthExcel(el.dataset.month);
      DATA.excelDone = { ...(DATA.excelDone || {}), [el.dataset.month]: nowISO() }; await save();
      flash(n ? `Excel file saved in Downloads (${n} rows).` : "No treatments this month. The Excel file has only the headings.");
    }
    if (act === "rates-reset") {
      if (!(await ask("Use the board rates?", "The rate list goes back to the rates from the clinic board. Old entries are not changed.", "Yes, use board rates"))) return;
      delete DATA.settings.rates; await save(); flash("Board rates are used again."); render();
    }
    if (act === "cloud-move") await moveToCloud();
    if (act === "doctor-active") { const d = doctorById(el.dataset.id); d.active = !d.active; stamp(d); await save(); render(); }
    if (act === "backup") {
      DATA.lastBackupAt = nowISO(); await save();
      download(`clinic-backup-${fileStamp()}.json`, JSON.stringify(DATA), "application/json");
      flash("Backup file saved in Downloads. Copy it to a pen drive or Google Drive."); render();
    }
    if (act === "demo") {
      const side = isAdmin() ? el.dataset.side || "all" : mode(), where = side === "all" ? "Dental and Vision" : side === "vision" ? "Vision" : "Dental";
      if (!(await ask("Load practice data?", `Adds made-up records to ${where}, dated today. Old practice records are replaced. Your real records are not touched.`, "Yes, add"))) return;
      loadDemo(side); await save(); flash(`Practice data loaded for ${where}.`); go(side === "vision" ? "#/v" : "#/");
    }
    if (act === "demo-remove") {
      if (!(await ask("Remove practice data?", "Only the made-up \"Demo\" records are removed. Your real records and doctors stay.", "Yes, remove"))) return;
      removeDemo(isAdmin() ? el.dataset.side || "all" : mode()); await save(); flash("Practice data removed."); render();
    }
    if (act === "wipe") {
      if (!(await ask("Erase all records?", "Every patient, entry, test and expense is removed. Doctors are kept. A backup file is downloaded first.", "Yes, erase"))) return;
      download(`clinic-before-erase-${fileStamp()}.json`, JSON.stringify(DATA), "application/json");
      const keep = { settings: DATA.settings, doctors: DATA.doctors, morning: DATA.morning, evening: DATA.evening, nextId: DATA.nextId, vision: DATA.vision };
      DATA = Object.assign(emptyData(), keep); await save(); flash("All records erased."); go("#/");
    }
  } catch (err) { console.error(err); tell("Something went wrong", err.message); }
});

document.addEventListener("change", async ev => {
  const el = ev.target;
  if (el.dataset.monthNav !== undefined) { const base = el.dataset.monthNav; return go(`${base}${base.endsWith("?") ? "" : "&"}month=${el.value}`); }
  if (el.dataset.act === "restore" && el.files.length) {
    const file = el.files[0]; el.value = "";
    let obj; try { obj = JSON.parse(await file.text()); } catch { return tell("Not a backup file", "This file could not be read. Nothing was changed."); }
    if (!obj || obj.format !== "dental-clinic-records" || !Array.isArray(obj.patients)) return tell("Not a backup file", "This is not a clinic backup file. Nothing was changed.");
    if (!(await ask("Replace all records?", `All records in this browser will be replaced with <strong>${h(file.name)}</strong> (${obj.patients.length} patients). A copy of the current records is downloaded first.`, "Yes, restore"))) return;
    if (DATA.patients.length) download(`clinic-before-restore-${fileStamp()}.json`, JSON.stringify(DATA), "application/json");
    const keepUsers = DATA.settings.users; DATA = upgrade(obj); DATA.settings.users = keepUsers;   // logins stay as they are on this computer
    await save(); flash(`Restored from ${file.name}.`); go("#/");
  }
  const pf = el.closest("form[data-form=entry], form[data-form=test], form[data-form=vopd], form[data-form=vglass], form[data-form=vpay]");
  if (pf && el.name === "payment") updateSplit(pf, "payment");
  // Entry form: when date or session changes, pick the scheduled doctor and the next reg no.
  const f = el.closest("form[data-form=entry]");
  if (f && (el.name === "date" || el.name === "session")) {
    const date = f.querySelector("[name=date]").value, s = f.querySelector("[name=session]:checked")?.value;
    if (!date || !s) return;
    const duty = scheduledDoctors(date, s), sel = f.querySelector("[name=doctorId]");
    const was = sel.value;
    sel.innerHTML = dutyOptions(date, s).map(([id, name]) => `<option value="${id}">${h(name)}</option>`).join(""); sel.value = was;
    if (sel.options.length === 2) sel.value = sel.options[1].value; else if (duty.length && !duty.some(d => String(d.id) === sel.value)) sel.value = "";
    sel.parentElement.querySelector(".help").textContent = duty.length ? "On duty: " + duty.map(d => d.name).join(", ") : "";
    const reg = f.querySelector("[name=regNo]"); if (reg && el.name === "session") reg.value = nextRegNo(s);
  }
});
function updateSplit(f, changed) {
  const box = f.querySelector(".split-pay"); if (!box) return;
  const both = f.querySelector("[name=payment]:checked")?.value === "both";
  box.style.display = both ? "" : "none";
  if (!both) return;
  const amt = Number(f.querySelector("[name=amount]").value || 0), cash = f.querySelector("[name=cashPart]"), gp = f.querySelector("[name=gpayPart]");
  if (changed === "gpayPart") { if (gp.value !== "") cash.value = Math.max(0, amt - Number(gp.value)); }
  else if (cash.value !== "") gp.value = Math.max(0, amt - Number(cash.value));
}
function showDue(f) {
  const note = f.querySelector("#dueNote"), c = f.querySelector("[name=charge]"), a = f.querySelector("[name=amount]"); if (!note || !c) return;
  const due = Number(c.value || 0) - Number(a.value || 0);
  note.textContent = c.value !== "" && due > 0 ? `Balance due: ${rs(due)}` : "";
}
document.addEventListener("input", ev => {
  const cf = ev.target.closest("form[data-form=count]");   // closing check: GPay = today's total - cash
  if (cf && ev.target.name === "cash") cf.querySelector("[name=gpay]").value = ev.target.value === "" ? "" : Number(cf.dataset.total) - Number(ev.target.value);
  const pf = ev.target.closest("form[data-form=entry], form[data-form=test], form[data-form=vopd], form[data-form=vglass], form[data-form=vpay]");
  visionInput(ev);
  if (pf && ["amount", "cashPart", "gpayPart"].includes(ev.target.name)) updateSplit(pf, ev.target.name);
  if (pf && ev.target.name === "rateItem") {   // picked from the rate list: fill treatment and amount
    const rate = rateOf(ev.target.value), amt = pf.querySelector("[name=amount]");
    if (rate) pf.querySelector("[name=description]").value = rate.text;
    if (rate && rate.amount != null && amt) { amt.value = rate.amount; const c = pf.querySelector("[name=charge]"); if (c) c.value = rate.amount; updateSplit(pf, "amount"); }
  }
  if (pf) showDue(pf);
  if (ev.target.id !== "psearch") return;
  const found = searchPatients(ev.target.value);
  $("#presults").innerHTML = found.map(p => `<button type="button" data-act="pick" data-id="${p.id}">${h(pLabel(p))}${patientDue(p.id) ? ` <strong class="gpay">· Due ${rs(patientDue(p.id))}</strong>` : ""}</button>`).join("")
    || (ev.target.value.trim().length > 1 ? `<p class="muted">Not found. Fill the new patient details below.</p>` : "");
});

/* Only one tab at a time, so two tabs cannot overwrite each other. */
const channel = "BroadcastChannel" in window ? new BroadcastChannel("dental-clinic-records") : null;
if (channel) channel.onmessage = m => { if (m.data === "opened") document.body.innerHTML = `<main><div class="card" style="max-width:560px;margin:3rem auto"><h1>Open in another tab</h1><p>The clinic records are open in another tab. Please use that one and close this tab.</p></div></main>`; };

(async function start() {
  try {
    if (!window.indexedDB) throw new Error("Please open this file in Google Chrome or Microsoft Edge.");
    if (CLOUD_ON) { DATA = upgrade(emptyData()); await cloudStart(); channel && channel.postMessage("opened"); return render(); }
    DATA = upgrade((await idbGet("data")) || emptyData());
    if (addStartingDoctors() | updateEveningDoctors()) await save();
    refreshLogin();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    const handle = await idbGet("fileHandle");
    if (SERVER_MODE) await useServer(); else if (handle) await useDataFile(handle, false); else renderFileBar();
    channel && channel.postMessage("opened");
    render();
  } catch (err) { $("#app").innerHTML = `<div class="flash error">Could not open the records: ${h(err.message)}</div>`; }
})();
