(() => {
  "use strict";

  const repoName = "blonskyi-website";
  const pathParts = window.location.pathname.split("/").filter(Boolean);
  const basePath = pathParts[0] === repoName ? `/${repoName}/` : "/";

  const getPath = (object, path) => {
    if (!path) return undefined;
    return path.split(".").reduce((value, key) => value?.[key], object);
  };

  const resolveAsset = (path) => {
    if (!path) return "";
    if (/^(https?:|data:|mailto:|tel:|#)/i.test(path)) return path;
    return basePath + path.replace(/^\/+/, "");
  };

  const loadYaml = async (path) => {
    const response = await fetch(resolveAsset(path), { cache: "no-store" });
    if (!response.ok) throw new Error(`Не вдалося завантажити ${path}: ${response.status}`);
    if (typeof window.jsyaml === "undefined") throw new Error("YAML-бібліотеку не завантажено");
    return window.jsyaml.load(await response.text()) || {};
  };

  const setMeta = (selector, attribute, value) => {
    if (value) document.querySelector(selector)?.setAttribute(attribute, value);
  };

  async function loadSiteContent() {
    try {
      const data = await loadYaml("content/site.yml");

      document.querySelectorAll("[data-cms]").forEach((element) => {
        const value = getPath(data, element.dataset.cms);
        if (value != null) element.textContent = value;
      });

      document.querySelectorAll("[data-cms-html]").forEach((element) => {
        const value = getPath(data, element.dataset.cmsHtml);
        if (value != null) element.innerHTML = value;
      });

      document.querySelectorAll("[data-cms-href]").forEach((element) => {
        const value = getPath(data, element.dataset.cmsHref);
        if (value) element.href = resolveAsset(value);
      });

      document.querySelectorAll("[data-cms-image]").forEach((element) => {
        const value = getPath(data, element.dataset.cmsImage);
        if (!value) return;

        element.onload = () => {
          element.style.display = "block";
          const placeholder = element.parentElement?.querySelector(
            ".image-placeholder, .cover-inner"
          );
          if (placeholder) placeholder.style.display = "none";
        };

        element.onerror = () => {
          element.style.display = "none";
          console.error("Не вдалося завантажити зображення:", element.src);
        };

        element.src = resolveAsset(value);
      });

      if (data.site?.title) document.title = data.site.title;
      setMeta('meta[name="description"]', "content", data.site?.description);
      setMeta('meta[property="og:title"]', "content", data.site?.title);
      setMeta('meta[property="og:description"]', "content", data.site?.description);
      setMeta('meta[name="twitter:title"]', "content", data.site?.title);
      setMeta('meta[name="twitter:description"]', "content", data.site?.description);

      const canonicalUrl = window.location.origin + basePath;
      setMeta('meta[property="og:url"]', "content", canonicalUrl);
      const canonicalLink = document.querySelector('link[rel="canonical"]');
      if (canonicalLink) canonicalLink.href = canonicalUrl;

      const socialPreview = data.images?.social_preview || data.images?.cover || data.images?.hero;
      if (socialPreview) {
        const previewUrl = resolveAsset(socialPreview);
        setMeta('meta[property="og:image"]', "content", previewUrl);
        setMeta('meta[name="twitter:image"]', "content", previewUrl);
        setMeta('meta[name="twitter:card"]', "content", "summary_large_image");
      } else {
        setMeta('meta[name="twitter:card"]', "content", "summary");
      }

      const structuredDataElement = document.getElementById("artist-structured-data");
      if (structuredDataElement) {
        try {
          const structuredData = JSON.parse(structuredDataElement.textContent);
          structuredData.name = "BLONSKYI";
          structuredData.url = canonicalUrl;
          structuredData.sameAs = Object.values(data.links || {}).filter(
            (value) => typeof value === "string" && (value.startsWith("https://") || value.startsWith("http://"))
          );
          structuredDataElement.textContent = JSON.stringify(structuredData);
        } catch (schemaError) {
          console.error("BLONSKYI: не вдалося оновити структуровані дані.", schemaError);
        }
      }

      console.info("BLONSKYI: контент завантажено.");
    } catch (error) {
      console.error("BLONSKYI CMS — помилка контенту:", error);
    }
  }

  const allowedBodyFonts = [
    "DM Sans", "Inter", "Manrope", "Montserrat", "Roboto", "Lato"
  ];
  const allowedDisplayFonts = [
    "Playfair Display", "Cormorant Garamond", "Lora", "Merriweather"
  ];
  const allowedSizes = ["15px", "16px", "17px", "18px"];
  const headingScales = { compact: "0.9", normal: "1", large: "1.1" };
  const allowedSections = [
    "hero", "story", "context", "music", "release_story",
    "journey", "gallery", "press", "next", "connect"
  ];

  const safeColor = (value, fallback) =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;

  const loadFontStylesheet = (bodyFont, displayFont) => {
    const link = document.querySelector('link[href*="fonts.googleapis.com/css2"]');
    if (!link) return;
    const family = (name) => encodeURIComponent(name).replace(/%20/g, "+");
    link.href =
      "https://fonts.googleapis.com/css2?family=" +
      family(bodyFont) +
      ":wght@400;500;600;700&family=" +
      family(displayFont) +
      ":wght@400;500;600;700&display=swap";
  };

  const applySections = (design) => {
    const sectionSettings = design.sections || {};
    const enabled = {};

    allowedSections.forEach((key) => {
      enabled[key] = sectionSettings[key] !== false;
      const section = document.querySelector(`main > [data-section="${key}"]`);
      if (section) {
        section.hidden = !enabled[key];
        section.setAttribute("aria-hidden", String(!enabled[key]));
      }
    });

    document.querySelectorAll("[data-section-link]").forEach((link) => {
      const key = link.dataset.sectionLink;
      if (Object.prototype.hasOwnProperty.call(enabled, key)) {
        link.hidden = !enabled[key];
      }
    });

    const requestedOrder = Array.isArray(design.section_order)
      ? design.section_order.filter((key, index, list) =>
          allowedSections.includes(key) && list.indexOf(key) === index
        )
      : [];
    const order = [
      ...requestedOrder,
      ...allowedSections.filter((key) => !requestedOrder.includes(key))
    ];
    const main = document.querySelector("main");

    if (main) {
      order.forEach((key) => {
        const section = main.querySelector(`:scope > [data-section="${key}"]`);
        if (section) main.appendChild(section);
      });
    }

    let visibleNumber = 0;
    order.forEach((key) => {
      if (key === "hero" || !enabled[key]) return;
      visibleNumber += 1;
      const label = document.querySelector(`[data-section-number="${key}"]`);
      if (label) {
        label.textContent = label.textContent.replace(/^\\d{2}/, String(visibleNumber).padStart(2, "0"));
      }
    });
  };

  const applyMotion = (enabled) => {
    const root = document.documentElement;
    if (!enabled || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.setAttribute("data-motion", "off");
      return;
    }

    root.removeAttribute("data-motion");
    if (!("IntersectionObserver" in window)) return;

    const sections = document.querySelectorAll("main > [data-section]:not([hidden])");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

    sections.forEach((section) => {
      section.classList.add("site-reveal");
      observer.observe(section);
    });
  };

  async function loadDesignSettings() {
    try {
      const design = await loadYaml("content/design.yml");
      const colors = design.colors || {};
      const typography = design.typography || {};
      const root = document.documentElement;

      root.style.setProperty("--site-bg", safeColor(colors.background, "#101722"));
      root.style.setProperty("--site-surface", safeColor(colors.surface, "#25364f"));
      root.style.setProperty("--site-text", safeColor(colors.text, "#f3f0eb"));
      root.style.setProperty("--site-accent", safeColor(colors.accent, "#b8c5d8"));
      root.style.setProperty("--site-light-bg", safeColor(colors.light_background, "#f3f0eb"));
      root.style.setProperty("--site-light-text", safeColor(colors.light_text, "#101722"));
      root.style.setProperty("--site-muted", safeColor(colors.muted, "#59616c"));

      const bodyFont = allowedBodyFonts.includes(typography.body_font)
        ? typography.body_font : "DM Sans";
      const displayFont = allowedDisplayFonts.includes(typography.display_font)
        ? typography.display_font : "Playfair Display";
      const baseSize = allowedSizes.includes(typography.base_size)
        ? typography.base_size : "16px";
      const headingScale = headingScales[typography.heading_scale] || "1";

      root.style.setProperty("--site-body-font", `"${bodyFont}", sans-serif`);
      root.style.setProperty("--site-display-font", `"${displayFont}", serif`);
      root.style.setProperty("--site-base-size", baseSize);
      root.setAttribute("data-heading-scale", typography.heading_scale || "normal");
      loadFontStylesheet(bodyFont, displayFont);

      setMeta('meta[name="theme-color"]', "content", safeColor(colors.background, "#101722"));
      applySections(design);
      applyMotion(design.sections?.motion_enabled !== false);
      console.info("BLONSKYI: налаштування оформлення застосовано.");
    } catch (error) {
      console.error("BLONSKYI CMS — помилка налаштувань оформлення:", error);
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
  loadDesignSettings();
})();
