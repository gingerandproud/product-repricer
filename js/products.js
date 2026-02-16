(() => {
  const $ = (id) => document.getElementById(id);

  document.addEventListener("DOMContentLoaded", () => {
    const companySelect = $("companySelect");
    const companyInfo = $("companyInfo");

    const inputRrpVatModeEl = $("inputRrpVatMode");     // manual input mode
    const displayVatModeEl = $("displayVatMode");       // display mode for outputs + RRP column
    const importRrpVatModeEl = $("importRrpVatMode");   // CSV import mode

    const form = $("productForm");
    const codeEl = $("pCode");
    const nameEl = $("pName");
    const rrpEl = $("pRrp");
    const previewBuyEl = $("previewBuy");
    const previewSellEl = $("previewSell");
    const productStatus = $("productStatus");

    const fileEl = $("csvFile");
    const importBtn = $("importBtn");
    const clearAllBtn = $("clearAllBtn");
    const importStatus = $("importStatus");

    const tbody = $("productsTbody");
    const countLabel = $("countLabel");

    const exportBtn = $("exportBtn");
    const exportFilteredBtn = $("exportFilteredBtn");
    const searchInput = $("searchInput");

    let companies = [];
    let products = [];
    let filterText = "";
    let saveTimer = null;

    function setStatus(el, msg, kind) {
      el.classList.remove("status--ok", "status--bad");
      if (kind === "ok") el.classList.add("status--ok");
      if (kind === "bad") el.classList.add("status--bad");
      el.textContent = msg;
    }

    function numOrNull(v) {
      if (v === "" || v === null || v === undefined) return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }

    function money(n) {
      const x = Number(n);
      if (!Number.isFinite(x)) return "—";
      return x.toFixed(2);
    }

    function uid(prefix = "p") {
      return `${prefix}_${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;
    }

    function getSelectedCompanyId() {
      return companySelect.value || API.getActiveCompanyId() || "";
    }

    function getCompany() {
      const id = getSelectedCompanyId();
      return companies.find(c => c.id === id) || null;
    }

    function vatMult(company) {
      const r = Number(company?.vatRatePct ?? 20);
      return 1 + (r / 100);
    }

    function rrpToExVat(rrpInput, mode, company) {
      const r = Number(rrpInput);
      if (!Number.isFinite(r)) return null;
      return mode === "inc" ? r / vatMult(company) : r;
    }

    function exToInc(ex, company) {
      const x = Number(ex);
      if (!Number.isFinite(x)) return null;
      return x * vatMult(company);
    }

    // Excel equivalent:
    // =ROUND((ROUND(((RRP*discount)*VAT),0)-0.01)/VAT,2)
    function discountedSellExVatExcel(rrpEx, sellingDiscountPct, company) {
      const r = Number(rrpEx);
      const d = Number(sellingDiscountPct);
      if (!Number.isFinite(r) || !Number.isFinite(d)) return null;

      const vat = vatMult(company);
      const sellEx = r * (1 - d / 100);
      const sellInc = sellEx * vat;
      const whole = Math.round(sellInc);   // ROUND(x,0) for positive numbers
      const inc99 = whole - 0.01;
      const ex = inc99 / vat;
      return Number(ex.toFixed(2));
    }

    function derived(rrpEx, company) {
      const r = Number(rrpEx);
      if (!Number.isFinite(r)) return { buyEx: null, sellEx: null, sellInc: null };

      const buyDisc = Number(company?.buyingDiscountPct);
      const sellDisc = Number(company?.sellingDiscountPct);
      if (!Number.isFinite(buyDisc) || !Number.isFinite(sellDisc)) {
        return { buyEx: null, sellEx: null, sellInc: null };
      }

      const buyEx = r * (1 - buyDisc / 100);

      const sellEx = discountedSellExVatExcel(r, sellDisc, company);
      const sellInc = sellEx === null ? null : exToInc(sellEx, company);

      return { buyEx, sellEx, sellInc };
    }

    function matchesFilter(p) {
      if (!filterText) return true;
      const t = filterText.toLowerCase();
      return (p.code ?? "").toLowerCase().includes(t) || (p.name ?? "").toLowerCase().includes(t);
    }

    function getFiltered() {
      return products.filter(matchesFilter);
    }

    function renderCompanyDropdown() {
      const activeId = API.getActiveCompanyId();
      const selected = getSelectedCompanyId() || activeId;

      companySelect.innerHTML = "";
      const opt0 = document.createElement("option");
      opt0.value = "";
      opt0.textContent = companies.length ? "Select..." : "No companies available";
      companySelect.appendChild(opt0);

      for (const c of companies) {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = c.name;
        if (c.id === selected) opt.selected = true;
        companySelect.appendChild(opt);
      }
    }

    function renderCompanyInfo() {
      const c = getCompany();
      if (!c) {
        companyInfo.textContent = "Select a company to enable pricing.";
        return;
      }
      companyInfo.textContent = `VAT ${Number(c.vatRatePct).toFixed(2)}% • Buying -${Number(c.buyingDiscountPct).toFixed(2)}% • Selling -${Number(c.sellingDiscountPct).toFixed(2)}%`;
    }

    function renderPreview() {
      const c = getCompany();
      const rrpInput = numOrNull(rrpEl.value);
      if (!c || rrpInput === null) {
        previewBuyEl.textContent = "—";
        previewSellEl.textContent = "—";
        return;
      }

      const manualMode = inputRrpVatModeEl.value;
      const rrpEx = rrpToExVat(rrpInput, manualMode, c);
      if (rrpEx === null) return;

      const d = derived(rrpEx, c);
      const displayMode = displayVatModeEl.value;

      const buyOut = displayMode === "inc" ? exToInc(d.buyEx, c) : d.buyEx;
      const sellOut = displayMode === "inc" ? d.sellInc : d.sellEx;

      previewBuyEl.textContent = buyOut === null ? "—" : `£${money(buyOut)}`;
      previewSellEl.textContent = sellOut === null ? "—" : `£${money(sellOut)}`;
    }

    function scheduleSave() {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        setStatus(importStatus, "Saving…", "");
        try {
          await API.saveProducts(products);
          setStatus(importStatus, "Saved.", "ok");
        } catch {
          setStatus(importStatus, "Save failed.", "bad");
        }
      }, 350);
    }

    function cellText(id, key, value) {
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.className = "cellInput";
      input.type = "text";
      input.value = value;

      input.addEventListener("input", () => {
        const idx = products.findIndex(p => p.id === id);
        if (idx === -1) return;
        products[idx][key] = input.value;
        products[idx].updatedAt = new Date().toISOString();
        scheduleSave();
      });

      td.appendChild(input);
      return td;
    }

    function renderTable() {
      renderCompanyInfo();
      renderPreview();

      const rows = getFiltered();
      countLabel.textContent = `${rows.length} item${rows.length === 1 ? "" : "s"}`;

      const c = getCompany();
      const displayMode = displayVatModeEl.value;

      tbody.innerHTML = "";

      for (const p of rows) {
        const tr = document.createElement("tr");

        tr.appendChild(cellText(p.id, "code", p.code ?? ""));
        tr.appendChild(cellText(p.id, "name", p.name ?? ""));

        // RRP column follows DISPLAY mode
        const tdRrp = document.createElement("td");
        const rrpInput = document.createElement("input");
        rrpInput.className = "cellInput";
        rrpInput.type = "number";
        rrpInput.step = "0.01";
        rrpInput.min = "0";
        rrpInput.inputMode = "decimal";

        if (!c) {
          rrpInput.value = "";
          rrpInput.disabled = true;
        } else {
          const shown = displayMode === "inc" ? exToInc(p.rrpExVat, c) : p.rrpExVat;
          rrpInput.value = shown === null ? "" : Number(shown).toFixed(2);
          rrpInput.disabled = false;
        }

        // Edit interprets based on DISPLAY mode
        rrpInput.addEventListener("input", () => {
          const company = getCompany();
          if (!company) return;

          const next = numOrNull(rrpInput.value);
          if (next === null) return;

          const mode = displayVatModeEl.value;
          const nextEx = rrpToExVat(next, mode, company);

          const idx = products.findIndex(x => x.id === p.id);
          if (idx === -1) return;

          products[idx].rrpExVat = nextEx;
          products[idx].updatedAt = new Date().toISOString();
          scheduleSave();
          renderTable();
        });

        tdRrp.appendChild(rrpInput);
        tr.appendChild(tdRrp);

        // Derived
        const tdBuy = document.createElement("td");
        const tdSell = document.createElement("td");

        if (!c) {
          tdBuy.textContent = "—";
          tdSell.textContent = "—";
        } else {
          const d = derived(p.rrpExVat, c);
          const buyOut = displayMode === "inc" ? exToInc(d.buyEx, c) : d.buyEx;
          const sellOut = displayMode === "inc" ? d.sellInc : d.sellEx;

          tdBuy.textContent = buyOut === null ? "—" : `£${money(buyOut)}`;
          tdSell.textContent = sellOut === null ? "—" : `£${money(sellOut)}`;
        }

        tr.appendChild(tdBuy);
        tr.appendChild(tdSell);

        const tdActions = document.createElement("td");
        const del = document.createElement("button");
        del.className = "dangerBtn";
        del.type = "button";
        del.textContent = "Delete";
        del.addEventListener("click", () => {
          products = products.filter(x => x.id !== p.id);
          scheduleSave();
          renderTable();
        });
        tdActions.appendChild(del);
        tr.appendChild(tdActions);

        tbody.appendChild(tr);
      }
    }

    companySelect.addEventListener("change", () => {
      API.setActiveCompanyId(companySelect.value);
      renderTable();
    });

    inputRrpVatModeEl.addEventListener("change", () => renderPreview());
    displayVatModeEl.addEventListener("change", () => renderTable());
    rrpEl.addEventListener("input", renderPreview);

    searchInput.addEventListener("input", () => {
      filterText = searchInput.value.trim();
      renderTable();
    });

    // Manual add
    form.addEventListener("submit", (e) => {
      e.preventDefault();

      const c = getCompany();
      if (!c) return setStatus(productStatus, "Select a company first.", "bad");

      const code = codeEl.value.trim();
      const name = nameEl.value.trim();
      const rrpInput = numOrNull(rrpEl.value);

      if (!code || !name) return setStatus(productStatus, "Code and product name are required.", "bad");
      if (rrpInput === null || rrpInput < 0) return setStatus(productStatus, "RRP must be a valid number.", "bad");

      const manualMode = inputRrpVatModeEl.value;
      const rrpEx = rrpToExVat(rrpInput, manualMode, c);
      if (rrpEx === null) return setStatus(productStatus, "RRP must be a valid number.", "bad");

      products.unshift({
        id: uid("p"),
        code,
        name,
        rrpExVat: rrpEx,
        updatedAt: new Date().toISOString()
      });

      scheduleSave();
      renderTable();

      codeEl.value = "";
      nameEl.value = "";
      rrpEl.value = "";
      renderPreview();

      setStatus(productStatus, "Added.", "ok");
    });

    // CSV import uses IMPORT mode
    importBtn.addEventListener("click", async () => {
      const c = getCompany();
      if (!c) return setStatus(importStatus, "Select a company first.", "bad");

      const file = fileEl.files?.[0];
      if (!file) return setStatus(importStatus, "Choose a CSV file first.", "bad");

      const text = await file.text();
      const rows = CSV.parseCsv(text);

      if (rows.length < 2) return setStatus(importStatus, "CSV needs a header row and at least one data row.", "bad");

      const idx = CSV.mapHeaders(rows[0]);
      const missing = [];
      if (idx.rrp === -1) missing.push("price (RRP)");
      if (idx.code === -1) missing.push("code");
      if (idx.name === -1) missing.push("product name");
      if (missing.length) return setStatus(importStatus, `Missing required headers: ${missing.join(", ")}.`, "bad");

      const importMode = importRrpVatModeEl?.value || "ex";

      let addedOrUpdated = 0;
      let skipped = 0;

      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        const code = String(row[idx.code] ?? "").trim();
        const name = String(row[idx.name] ?? "").trim();
        const rrpInput = numOrNull(String(row[idx.rrp] ?? "").trim());

        if (!code && !name) { skipped++; continue; }
        if (rrpInput === null) { skipped++; continue; }

        const rrpEx = rrpToExVat(rrpInput, importMode, c);
        if (rrpEx === null) { skipped++; continue; }

        const existingIndex = products.findIndex(p =>
          (p.code ?? "").trim().toLowerCase() === code.toLowerCase() && code
        );

        if (existingIndex !== -1) {
          products[existingIndex].name = name || products[existingIndex].name;
          products[existingIndex].rrpExVat = rrpEx;
          products[existingIndex].updatedAt = new Date().toISOString();
          addedOrUpdated++;
        } else {
          products.unshift({
            id: uid("p"),
            code,
            name,
            rrpExVat: rrpEx,
            updatedAt: new Date().toISOString()
          });
          addedOrUpdated++;
        }
      }

      scheduleSave();
      renderTable();
      setStatus(importStatus, `Imported. Added/updated: ${addedOrUpdated}. Skipped: ${skipped}.`, "ok");
      fileEl.value = "";
    });

    clearAllBtn.addEventListener("click", () => {
      products = [];
      scheduleSave();
      renderTable();
      setStatus(importStatus, "All products cleared.", "ok");
    });

    function doExport(onlyFiltered) {
      const c = getCompany();
      if (!c) return setStatus(importStatus, "Select a company first.", "bad");

      const data = onlyFiltered ? getFiltered() : products;
      const displayMode = displayVatModeEl.value;

      const headers = [
        "code",
        "product name",
        displayMode === "inc" ? "buying price inc vat" : "buying price ex vat",
        displayMode === "inc" ? "discounted sell price inc vat" : "discounted sell price ex vat"
      ];

      const rows = data.map(p => {
        const d = derived(p.rrpExVat, c);
        const buyOut = displayMode === "inc" ? exToInc(d.buyEx, c) : d.buyEx;
        const sellOut = displayMode === "inc" ? d.sellInc : d.sellEx;

        return [
          p.code ?? "",
          p.name ?? "",
          buyOut === null ? "" : Number(buyOut).toFixed(2),
          sellOut === null ? "" : Number(sellOut).toFixed(2)
        ];
      });

      const csv = CSV.exportCsv(headers, rows);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      CSV.downloadText(`products-${onlyFiltered ? "filtered-" : ""}${stamp}.csv`, csv);
    }

    exportBtn.addEventListener("click", () => doExport(false));
    exportFilteredBtn.addEventListener("click", () => doExport(true));

    async function init() {
      try {
        const cdata = await API.getCompanies();
        companies = Array.isArray(cdata?.companies) ? cdata.companies : [];
      } catch {
        companies = [];
        setStatus(importStatus, "Unable to load companies.", "bad");
      }

      if (companies.length) {
        const activeId = API.getActiveCompanyId();
        if (!companies.some(c => c.id === activeId)) API.setActiveCompanyId(companies[0].id);
      }

      renderCompanyDropdown();

      try {
        const pdata = await API.getProducts();
        products = Array.isArray(pdata?.products) ? pdata.products : [];
      } catch {
        products = [];
        setStatus(importStatus, "Unable to load products.", "bad");
      }

      renderTable();
    }

    init();
  });
})();
