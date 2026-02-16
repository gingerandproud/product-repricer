(() => {
  const $ = (id) => document.getElementById(id);

  document.addEventListener("DOMContentLoaded", () => {
    const activeSelect = $("activeCompanySelect");
    const exportBtn = $("exportCompaniesBtn");
    const importFile = $("importCompaniesFile");

    const form = $("companyForm");
    const idEl = $("companyId");
    const nameEl = $("companyName");
    const vatEl = $("vatRate");
    const buyEl = $("buyDiscountPct");
    const sellEl = $("sellDiscountPct");

    const statusEl = $("companyStatus");
    const newBtn = $("newCompanyBtn");
    const delBtn = $("deleteCompanyBtn");
    const tbody = $("companiesTbody");

    if (!activeSelect || !exportBtn || !importFile || !form || !tbody) return;

    let companies = [];

    function setStatus(msg, kind) {
      statusEl.classList.remove("status--ok", "status--bad");
      if (kind === "ok") statusEl.classList.add("status--ok");
      if (kind === "bad") statusEl.classList.add("status--bad");
      statusEl.textContent = msg;
    }

    function num(v) {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }

    function uid(prefix = "co") {
      return `${prefix}_${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;
    }

    function downloadJson(filename, obj) {
      const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    function resetForm() {
      idEl.value = "";
      nameEl.value = "";
      vatEl.value = "20";
      buyEl.value = "";
      sellEl.value = "";
      setStatus("", "");
    }

    function loadIntoForm(company) {
      idEl.value = company.id;
      nameEl.value = company.name ?? "";
      vatEl.value = company.vatRatePct ?? 20;
      buyEl.value = company.buyingDiscountPct ?? "";
      sellEl.value = company.sellingDiscountPct ?? "";
    }

    function ensureActiveCompany() {
      const activeId = API.getActiveCompanyId();
      if (!companies.length) {
        API.setActiveCompanyId("");
        return;
      }
      if (!companies.some(c => c.id === activeId)) {
        API.setActiveCompanyId(companies[0].id);
      }
    }

    function renderActiveDropdown() {
      const activeId = API.getActiveCompanyId();

      activeSelect.innerHTML = "";
      const opt0 = document.createElement("option");
      opt0.value = "";
      opt0.textContent = companies.length ? "Select..." : "No companies yet";
      activeSelect.appendChild(opt0);

      for (const c of companies) {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = c.name;
        if (c.id === activeId) opt.selected = true;
        activeSelect.appendChild(opt);
      }
    }

    function renderTable() {
      tbody.innerHTML = "";

      for (const c of companies) {
        const tr = document.createElement("tr");

        const tdName = document.createElement("td");
        tdName.textContent = c.name ?? "";
        tr.appendChild(tdName);

        const tdVat = document.createElement("td");
        tdVat.textContent = Number(c.vatRatePct ?? 20).toFixed(2);
        tr.appendChild(tdVat);

        const tdBuy = document.createElement("td");
        tdBuy.textContent = Number(c.buyingDiscountPct ?? 0).toFixed(2);
        tr.appendChild(tdBuy);

        const tdSell = document.createElement("td");
        tdSell.textContent = Number(c.sellingDiscountPct ?? 0).toFixed(2);
        tr.appendChild(tdSell);

        const tdAct = document.createElement("td");
        const editBtn = document.createElement("button");
        editBtn.className = "btn btn--ghost";
        editBtn.type = "button";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => loadIntoForm(c));
        tdAct.appendChild(editBtn);
        tr.appendChild(tdAct);

        tbody.appendChild(tr);
      }
    }

    async function saveCompanies() {
      setStatus("Saving…", "");
      try {
        await API.saveCompanies(companies);
        setStatus("Saved.", "ok");
      } catch {
        setStatus("Save failed.", "bad");
      }
    }

    activeSelect.addEventListener("change", () => {
      API.setActiveCompanyId(activeSelect.value);
      setStatus("Active company updated.", "ok");
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const name = nameEl.value.trim();
      const vatRatePct = num(vatEl.value);
      const buyingDiscountPct = num(buyEl.value);
      const sellingDiscountPct = num(sellEl.value);

      if (!name) return setStatus("Company name is required.", "bad");
      if (vatRatePct === null || vatRatePct < 0 || vatRatePct > 100) return setStatus("VAT must be 0–100.", "bad");
      if (buyingDiscountPct === null || buyingDiscountPct < 0 || buyingDiscountPct > 100) return setStatus("Buying discount must be 0–100.", "bad");
      if (sellingDiscountPct === null || sellingDiscountPct < 0 || sellingDiscountPct > 100) return setStatus("Selling discount must be 0–100.", "bad");

      const id = idEl.value || uid("co");
      const record = {
        id,
        name,
        vatRatePct,
        buyingDiscountPct,
        sellingDiscountPct,
        updatedAt: new Date().toISOString()
      };

      const idx = companies.findIndex(c => c.id === id);
      if (idx === -1) companies.unshift(record);
      else companies[idx] = record;

      ensureActiveCompany();
      renderActiveDropdown();
      renderTable();
      await saveCompanies();
    });

    newBtn.addEventListener("click", () => resetForm());

    delBtn.addEventListener("click", async () => {
      const id = idEl.value;
      if (!id) return setStatus("Select a company to delete (Edit).", "bad");

      companies = companies.filter(c => c.id !== id);

      if (API.getActiveCompanyId() === id) API.setActiveCompanyId("");
      ensureActiveCompany();

      renderActiveDropdown();
      renderTable();
      resetForm();
      await saveCompanies();
    });

    exportBtn.addEventListener("click", () => {
      downloadJson("companies.json", { version: 1, exportedAt: new Date().toISOString(), companies });
      setStatus("Exported.", "ok");
    });

    importFile.addEventListener("change", async () => {
      const file = importFile.files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const incoming = Array.isArray(parsed?.companies) ? parsed.companies : (Array.isArray(parsed) ? parsed : null);
        if (!incoming) throw new Error("Invalid");

        const map = new Map(companies.map(c => [c.id, c]));
        for (const c of incoming) {
          const id = (c && c.id) ? String(c.id) : uid("co");
          const name = String(c?.name ?? "").trim();
          if (!name) continue;

          map.set(id, {
            id,
            name,
            vatRatePct: Number(c?.vatRatePct ?? 20),
            buyingDiscountPct: Number(c?.buyingDiscountPct ?? 0),
            sellingDiscountPct: Number(c?.sellingDiscountPct ?? 0),
            updatedAt: new Date().toISOString()
          });
        }

        companies = Array.from(map.values());
        ensureActiveCompany();
        renderActiveDropdown();
        renderTable();
        await saveCompanies();
        setStatus("Imported.", "ok");
      } catch {
        setStatus("Import failed (invalid JSON).", "bad");
      } finally {
        importFile.value = "";
      }
    });

    async function init() {
      try {
        const data = await API.getCompanies();
        companies = Array.isArray(data?.companies) ? data.companies : [];
      } catch {
        companies = [];
        setStatus("Unable to load companies.", "bad");
      }
      ensureActiveCompany();
      renderActiveDropdown();
      renderTable();
      resetForm();
    }

    init();
  });
})();
