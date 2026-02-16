(() => {
  async function getJson(url) {
    const res = await fetch(url, { method: "GET", headers: { "Accept": "application/json" } });
    if (!res.ok) throw new Error(`GET ${url} failed`);
    return await res.json();
  }

  async function postJson(url, payload) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`POST ${url} failed`);
    return await res.json();
  }

  // Active company selection is per-browser (UI convenience)
  const KEY_ACTIVE = "ppt_active_company_v2";
  function getActiveCompanyId() { return localStorage.getItem(KEY_ACTIVE) || ""; }
  function setActiveCompanyId(id) { localStorage.setItem(KEY_ACTIVE, id); }

  window.API = {
    getCompanies: () => getJson("api/companies.php"),
    saveCompanies: (companies) => postJson("api/companies.php", { companies }),
    getProducts: () => getJson("api/products.php"),
    saveProducts: (products) => postJson("api/products.php", { products }),
    getActiveCompanyId,
    setActiveCompanyId
  };
})();
