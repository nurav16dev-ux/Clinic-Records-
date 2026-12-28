/* Clinic Records - Month-end Excel file (same layout as the clinic's "Dental account" sheet) */
"use strict";

/* Short treatment name for the Excel sheet, worked out from what the doctor wrote */
const NATURE_RULES = [
  [/rct|root canal|pulpectomy/i, "RCT"], [/obturation/i, "OBTURATION"],
  [/scaling|prophylaxis|cleaning/i, "SCALING"], [/composite/i, "COMPOSITE"], [/gic/i, "GIC"],
  [/cementation/i, "CEMENTATION"], [/crown|pfm|zirconia|\bcap\b/i, "CROWN"],
  [/extraction|third molar|disimpaction|root pieces/i, "EXTRACTION"], [/braces|ortho/i, "ORTH"],
  [/fluoride/i, "TOPICAL FLUORIDE"], [/denture/i, "DENTURE"], [/surgical|surgery/i, "SURGICAL"],
];
const natureOf = text => {
  for (const [re, name] of NATURE_RULES) if (re.test(text || "")) return name;
  return (text || "").trim().toUpperCase().slice(0, 30);
};
/* A balance payment is listed under the treatment it was for */
const entryNature = e => {
  if (!e.balancePay) return natureOf(e.description);
  const before = DATA.treatments.filter(t => t.patientId === e.patientId && !t.balancePay && !t.removed && t.date <= e.date).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return before ? natureOf(before.description) : "BALANCE";
};

/* Rows for one month: every treatment entry, by date */
function monthAccountRows(month) {
  return live(DATA.treatments).filter(e => e.date.startsWith(month)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id))
    .map(e => {
      const p = patientById(e.patientId) || {};
      const reg = String(p.regNo || "");
      return [e.date, /^\d+$/.test(reg) ? Number(reg) : reg, doctorName(e.doctorId).replace(/^dr\.?\s*/i, "").toUpperCase(), (p.name || "").toUpperCase(), 1, entryNature(e), Number(e.amount) || 0];
    });
}

function downloadMonthExcel(month) {
  const [y, m] = month.split("-");
  const head = ["Date", "REGISTERATION NO.", "DOCTORS NAME", "PATIENTS NAME", "PATIENT COUNT", "NATURE OF TREATMENT", "AMOUNT"];
  const rows = monthAccountRows(month);
  const name = `Dental account - ${MONTHS[Number(m) - 1].slice(0, 3)}-${y.slice(2)}.xlsx`;
  download(name, makeXlsx(head, rows, [10.4, 19.1, 15.6, 23.4, 8.4, 22.7, 9.4]), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  return rows.length;
}

/* ---------- Minimal .xlsx writer (no library needed) ---------- */
function makeXlsx(head, rows, widths) {
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const col = i => String.fromCharCode(65 + i);
  const serial = iso => { const [a, b, c] = iso.split("-").map(Number); return Math.round((Date.UTC(a, b - 1, c) - Date.UTC(1899, 11, 30)) / 864e5); };
  const cell = (v, r, i, style) => {
    const ref = col(i) + r, s = style ? ` s="${style}"` : "";
    if (typeof v === "number") return `<c r="${ref}"${s}><v>${v}</v></c>`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `<c r="${ref}" s="2"><v>${serial(v)}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
  };
  const sheetRows = [`<row r="1">${head.map((v, i) => cell(v, 1, i, 1)).join("")}</row>`]
    .concat(rows.map((row, n) => `<row r="${n + 2}">${row.map((v, i) => cell(v, n + 2, i)).join("")}</row>`));
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const files = {
    "[Content_Types].xml": xml + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": xml + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": xml + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": xml + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": xml + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd-mm-yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": xml + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${sheetRows.join("")}</sheetData></worksheet>`,
  };
  return zipStore(files);
}

/* Zip with no compression (Excel reads it fine) */
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = bytes => { let c = 0xffffffff; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const u16 = n => [n & 255, (n >>> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nm.length), ...u16(0)];
    const local = new Uint8Array([...u32(0x04034b50), ...common]);
    parts.push(local, nm, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), nm);
    offset += local.length + nm.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0), count = Object.keys(files).length;
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(count), ...u16(count), ...u32(size), ...u32(offset), ...u16(0)]);
  return new Blob([...parts, ...central, end]);
}
