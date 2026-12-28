/* Clinic Records - Rate list. Admin can change it on the Rate list page (saved with the records, in the cloud too). */
"use strict";
/* The rates from the clinic board: used until admin changes the list (amount null = no fixed rate). */
const BOARD_RATES = [
  ["A. Consultation", [["Consultation", 80], ["Consultation (specialist)", 150]]],
  ["B. Extraction", [["Normal mobile tooth", 150, "Extraction - normal mobile tooth"], ["Normal firm tooth", 300, "Extraction - normal firm tooth"],
    ["Third molar (non surgical)", 1000], ["Third molar (consultant)", 2000], ["Third molar (surgical)", 3000],
    ["Disimpaction & flap surgery", 4000], ["Root pieces", 500, "Extraction - root pieces"]]],
  ["C. Fillings", [["Temporary zinc oxide eugenol", 100, "Filling - temporary ZOE"], ["GIC", 500, "Filling - GIC"],
    ["Composite light cure (posterior)", 600, "Filling - composite (posterior)"], ["Composite light cure (anterior)", 900, "Filling - composite (anterior)"]]],
  ["D. Orthodontic (braces)", [["Metallic", 25000, "Braces - metallic"], ["Ceramic", 32000, "Braces - ceramic"]]],
  ["E. Scaling and polishing", [["Scaling and polishing (400 - 600 per sitting)", null, "Scaling and polishing"]]],
  ["F. Root canals", [["RCT (anterior / posterior)", 1800], ["RCT (consultant)", 2200], ["Post & core", 1000], ["Onlay / Inlay", 1500]]],
  ["G. Complete denture", [["Acrylic", 10000, "Complete denture - acrylic"], ["Fibre glass", 15000, "Complete denture - fibre glass"], ["Lucitone", 20000, "Complete denture - lucitone"]]],
  ["H. Removable partial denture", [["Base + 1 tooth", 1500, "Partial denture - base + 1 tooth"],
    ["Additional tooth acrylic (per tooth)", 200, "Partial denture - additional tooth (acrylic)"], ["Additional tooth lucitone (per tooth)", 400, "Partial denture - additional tooth (lucitone)"]]],
  ["I. Fixed partial denture", [["PFM", 2000, "Crown - PFM"], ["PFM (5 years warranty)", 3000, "Crown - PFM 5 years warranty"], ["PFM (7 years warranty)", 4000, "Crown - PFM 7 years warranty"],
    ["Metal", 1200, "Crown - metal"], ["Ceramic facing", 2000, "Crown - ceramic facing"], ["Zirconia", 4500, "Crown - zirconia"],
    ["Cast partial denture (per arch)", 8000, "Cast partial denture"]]],
  ["J. Miscellaneous", [["Night guard (per arch)", 2000, "Night guard"], ["Bleaching (per arch)", 4000, "Bleaching"]]],
  ["K. Pedodontics (children)", [["Deciduous tooth extraction (per tooth)", 500, "Child - deciduous tooth extraction"], ["Oral prophylaxis", 500, "Child - oral prophylaxis"],
    ["Temporary filling", 300, "Child - temporary filling"], ["Fluoride application (per sitting)", 400, "Child - fluoride application"], ["GIC filling", 500, "Child - GIC filling"],
    ["RCT", 2200, "Child - RCT"], ["Pulpectomy", 2500, "Child - pulpectomy"], ["Stainless steel crown", 1500, "Child - stainless steel crown"], ["Space maintainer", 2500, "Child - space maintainer"]]],
];
const rateGroups = () => (DATA && Array.isArray(DATA.settings.rates) ? DATA.settings.rates : BOARD_RATES);
const allRates = () => rateGroups().flatMap(([g, items]) => items.map(([label, amount, text]) => ({ key: g + "|" + label, label, amount, text: text || label })));
const rateOf = key => allRates().find(r => r.key === key);
const rateSelect = () => `<div class="field"><label for="f-rateItem">Pick from rate list</label><select name="rateItem" id="f-rateItem"><option value="">-- choose treatment --</option>
  ${rateGroups().map(([g, items]) => `<optgroup label="${h(g)}">${items.map(([label, a]) => `<option value="${h(g + "|" + label)}">${h(label)}${a == null ? "" : " - " + rs(a)}</option>`).join("")}</optgroup>`).join("")}
  </select><small class="help">Fills in the treatment and amount</small></div>`;

