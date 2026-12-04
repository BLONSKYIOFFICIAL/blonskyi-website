
(() => {
  const repoName = "blonskyi-website";
  const firstPathPart = location.pathname.split("/").filter(Boolean)[0];
  const basePath = firstPathPart === repoName ? `/${repoName}/` : "/";

  const getPath = (obj, path) =>
    path.split(".").reduce((value, key) => value?.[key], obj);

  const resolveAsset = (path) => {
    if (/^(https?:|data:)/i.test(path)) return path;
    return basePath + path.replace(/^\/+/, "");
  };

  async function loadSiteContent() {
    try {
      const response = await fetch(
        resolveAsset("content/site.yml"),
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Не вдалося завантажити content/site.yml");
      }

      if (typeof jsyaml === "undefined") {
        throw new Error("YAML-бібліотеку не завантажено");
      }

      const data = jsyaml.load(await response.text()) || {};

      document.querySelectorAll("[data-cms]").forEach((el) => {
        const value = getPath(data, el.dataset.cms);
        if (value != null) el.textContent = value;
      });

      document.querySelectorAll("[data-cms-html]").forEach((el) => {
        const value = getPath(data, el.dataset.cmsHtml);
        if (value != null) el.innerHTML = value;
      });

      document.querySelectorAll("[data-cms-href]").forEach((el) => {
        const value = getPath(data, el.dataset.cmsHref);
        if (value) el.href = value;
      });

      document.querySelectorAll("[data-cms-image]").forEach((el) => {
        const value = getPath(data, el.dataset.cmsImage);
        if (!value) return;

        el.onload = () => {
          el.style.display = "block";
          const placeholder = el.parentElement?.querySelector(
            ".image-placeholder, .cover-inner"
          );
          if (placeholder) placeholder.style.display = "none";
        };

        el.onerror = () => {
          console.error("Не вдалося завантажити зображення:", el.src);
        };

        el.src = resolveAsset(value);
      });

      if (data.site?.title) {
        document.title = data.site.title;
      }

      if (data.site?.description) {
        document.querySelector('meta[name="description"]')
          ?.setAttribute("content", data.site.description);
      }

    } catch (error) {
      console.error("BLONSKYI CMS:", error);
    }
  }

  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");

  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const isOpen = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(isOpen));
      toggle.textContent = isOpen ? "✕" : "☰";
    });

    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.textContent = "☰";
      });
    });
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  loadSiteContent();
})();
