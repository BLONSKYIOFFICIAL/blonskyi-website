(() => {
  const setPath = (obj, path, value) => {
    const keys = path.split(".");
    let node = obj;
    for (let i = 0; i < keys.length - 1; i++) node = node?.[keys[i]];
    if (node) node[keys[keys.length - 1]] = value;
  };
  const getPath = (obj, path) => path.split(".").reduce((v, k) => v?.[k], obj);
  async function loadSiteContent() {
    try {
      const response = await fetch("content/site.yml", { cache: "no-store" });
      if (!response.ok) throw new Error("Не вдалося завантажити content/site.yml");
      const data = jsyaml.load(await response.text()) || {};
      document.querySelectorAll("[data-cms]").forEach(el => {
        const value = getPath(data, el.dataset.cms);
        if (value !== undefined && value !== null) el.textContent = value;
      });
      document.querySelectorAll("[data-cms-html]").forEach(el => {
        const value = getPath(data, el.dataset.cmsHtml);
        if (value !== undefined && value !== null) el.innerHTML = value;
      });
      document.querySelectorAll("[data-cms-href]").forEach(el => {
        const value = getPath(data, el.dataset.cmsHref);
        if (value) el.href = value;
      });
      document.querySelectorAll("[data-cms-image]").forEach(el => {
        const value = getPath(data, el.dataset.cmsImage);
        if (value) {
          el.src = value;
          el.style.display = "block";
          const placeholder = el.parentElement.querySelector(".image-placeholder, .cover-inner");
          if (placeholder) placeholder.style.display = "none";
        }
      });
      if (data.site?.title) document.title = data.site.title;
      if (data.site?.description) document.querySelector('meta[name="description"]')?.setAttribute("content", data.site.description);
    } catch (error) {
      console.error("BLONSKYI CMS:", error);
    }
  }
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "✕" : "☰";
    });
    nav.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
      nav.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); toggle.textContent = "☰";
    }));
  }
  document.getElementById("year").textContent = new Date().getFullYear();
  loadSiteContent();
})();