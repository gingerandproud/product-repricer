(() => {
  function stripBom(text) {
    if (!text) return text;
    return text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
  }

  function normalizeHeader(s) {
    return String(s ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[^a-z0-9 ]/g, "");
  }

  function parseCsv(text) {
    const out = [];
    const rows = [];
    text = stripBom(text);

    let row = [];
    let cur = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') { cur += '"'; i++; continue; }
        if (ch === '"') { inQuotes = false; continue; }
        cur += ch;
        continue;
      }

      if (ch === '"') { inQuotes = true; continue; }
      if (ch === ",") { row.push(cur); cur = ""; continue; }
      if (ch === "\r") { continue; }
      if (ch === "\n") {
        row.push(cur);
        rows.push(row);
        row = [];
        cur = "";
        continue;
      }

      cur += ch;
    }

    row.push(cur);
    rows.push(row);

    while (rows.length && rows[rows.length - 1].every(c => String(c).trim() === "")) rows.pop();
    for (const r of rows) out.push(r);
    return out;
  }

  function toCsvRow(cells) {
    return cells.map(v => {
      const s = v === null || v === undefined ? "" : String(v);
      const needs = /[",\n\r]/.test(s);
      const esc = s.replace(/"/g, '""');
      return needs ? `"${esc}"` : esc;
    }).join(",");
  }

  function exportCsv(headers, rows) {
    const lines = [];
    lines.push(toCsvRow(headers));
    for (const r of rows) lines.push(toCsvRow(r));
    return lines.join("\n");
  }

  function downloadText(filename, content) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function mapHeaders(headerRow) {
    const norm = headerRow.map(normalizeHeader);

    const findIndex = (candidates) => {
      for (let i = 0; i < norm.length; i++) {
        const h = norm[i];
        for (const c of candidates) {
          if (h === c) return i;
          if (h.includes(c)) return i;
        }
      }
      return -1;
    };

    return {
      rrp: findIndex(["price", "rrp", "list price"]),
      code: findIndex(["code", "sku", "product code", "item code"]),
      name: findIndex(["product name", "name", "title", "product"])
    };
  }

  window.CSV = { parseCsv, exportCsv, downloadText, mapHeaders };
})();
