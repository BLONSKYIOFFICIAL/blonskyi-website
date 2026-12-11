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

  const cmsSourceSnapshots = new Map();

  const loadYaml = async (path) => {
    const response = await fetch(resolveAsset(path), { cache: "default" });
    if (!response.ok) throw new Error(`Не вдалося завантажити ${path}: ${response.status}`);
    const source = await response.text();
    cmsSourceSnapshots.set(path, source);
    if (typeof window.jsyaml === "undefined") throw new Error("YAML-бібліотеку не завантажено");
    return window.jsyaml.load(source) || {};
  };

  // Pages CMS writes directly to GitHub. GitHub Pages deploys each commit;
  // this watcher also refreshes already-open visitor tabs after deployment.
  function watchCmsUpdates() {
    const files = ["content/site.yml", "content/design.yml", "content/future.yml"];
    let checking = false;
    let reloading = false;

    window.setInterval(async () => {
      if (checking || reloading || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const latest = await Promise.all(files.map(async (path) => {
          const url = `${resolveAsset(path)}?cms_check=${Date.now()}`;
          const response = await fetch(url, { cache: "no-store" });
          if (!response.ok) throw new Error(`CMS update check failed: ${path} (${response.status})`);
          return response.text();
        }));

        const changed = files.some((path, index) =>
          cmsSourceSnapshots.has(path) && cmsSourceSnapshots.get(path) !== latest[index]
        );

        if (changed) {
          reloading = true;
          window.location.reload();
        }
      } catch (error) {
        console.warn("BLONSKYI CMS — не вдалося перевірити оновлення:", error);
      } finally {
        checking = false;
      }
    }, 20000);
  }

  // Resolve static brand assets against the active GitHub Pages/custom-domain root.
  // This avoids relative-path failures on both the custom domain and project Pages URL.
  document.querySelectorAll("[data-site-asset]").forEach((element) => {
    const assetPath = element.dataset.siteAsset;
    if (!assetPath) return;
    element.addEventListener("error", () => {
      console.error("BLONSKYI: не вдалося завантажити брендове зображення:", element.src);
      element.hidden = true;
      const fallback = element.parentElement?.querySelector(".footer-logo-fallback");
      if (fallback) fallback.hidden = false;
    }, { once: true });
    element.src = resolveAsset(assetPath) + "?v=20261209-logo-scroll-fix";
  });

  const setMeta = (selector, attribute, value) => {
    if (value) document.querySelector(selector)?.setAttribute(attribute, value);
  };

  const setText = (selector, value) => {
    if (typeof value === "string" && value.trim()) {
      const element = document.querySelector(selector);
      if (element) element.textContent = value;
    }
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
        const valid = typeof value === "string" && /^(https?:\/\/|mailto:|tel:|#)/i.test(value.trim());
        if (valid) {
          element.href = resolveAsset(value.trim());
          element.hidden = false;
          element.removeAttribute("aria-hidden");
        } else {
          element.hidden = true;
          element.setAttribute("aria-hidden", "true");
        }
      });

      const instagramFeedId = typeof data.links?.instagram_feed_id === "string"
        ? data.links.instagram_feed_id.trim()
        : "";
      if (/^[A-Za-z0-9_-]{8,64}$/.test(instagramFeedId)) {
        const widget = document.getElementById("blonskyi-instagram-feed");
        const shell = document.getElementById("instagram-feed-shell");
        const fallback = document.getElementById("instagram-feed-fallback");
        if (widget && shell) {
          widget.setAttribute("feed-id", instagramFeedId);
          shell.hidden = false;
          if (fallback) fallback.hidden = true;
          if (!document.querySelector('script[data-behold-widget]')) {
            const script = document.createElement("script");
            script.type = "module";
            script.src = "https://w.behold.so/widget.js";
            script.dataset.beholdWidget = "true";
            document.head.appendChild(script);
          }
        }
      }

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

        const imageKey = element.dataset.cmsImage;
        element.loading = imageKey === "hero" ? "eager" : "lazy";
        element.decoding = "async";
        element.fetchPriority = imageKey === "hero" ? "high" : "auto";

        const position = getPath(data, element.dataset.cmsImagePosition);
        const positionX = Number.isFinite(Number(position?.x)) ? Math.min(100, Math.max(0, Number(position.x))) : 50;
        const positionY = Number.isFinite(Number(position?.y)) ? Math.min(100, Math.max(0, Number(position.y))) : 50;
        element.style.objectPosition = `${positionX}% ${positionY}%`;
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

      // Keep the curated JSON-LD graph static. CMS social links may include
      // tracks, donations and contact URLs, which are not artist identity profiles.

      console.info("BLONSKYI: контент завантажено.");
    } catch (error) {
      console.error("BLONSKYI CMS — помилка контенту:", error);
    }
  }

  const palettes = {
    midnight: {
      background: "#101722", surface: "#25364f", text: "#f3f0eb",
      accent: "#b8c5d8", light_background: "#f3f0eb",
      light_text: "#101722", muted: "#59616c"
    },
    monochrome: {
      background: "#101010", surface: "#292929", text: "#f7f7f7",
      accent: "#c7c7c7", light_background: "#f2f2f2",
      light_text: "#171717", muted: "#666666"
    },
    warm: {
      background: "#211c19", surface: "#46382f", text: "#f4eee7",
      accent: "#d6b99a", light_background: "#f1e8dc",
      light_text: "#29211c", muted: "#78695c"
    },
    electric: {
      background: "#0b1020", surface: "#17264b", text: "#f5f7ff",
      accent: "#78d7ff", light_background: "#edf5fb",
      light_text: "#10182b", muted: "#61718a"
    },
    forest: {
      background: "#101b18", surface: "#243b32", text: "#edf3ed",
      accent: "#b6d0b4", light_background: "#e9f0e7",
      light_text: "#17231d", muted: "#637568"
    },
    lavender: {
      background: "#171522", surface: "#302a45", text: "#f2eff9",
      accent: "#c9b8f2", light_background: "#f0edf7",
      light_text: "#211c30", muted: "#716a83"
    }
  };

  const bodyFonts = [
    "DM Sans", "Inter", "Manrope", "Montserrat", "Poppins", "Roboto",
    "Open Sans", "Lato", "Nunito Sans", "Plus Jakarta Sans", "Source Sans 3", "Outfit"
  ];
  const displayFonts = [
    "Playfair Display", "Cormorant Garamond", "Lora", "Merriweather",
    "DM Serif Display", "Libre Baskerville", "Space Grotesk", "Outfit", "Oswald", "Raleway"
  ];
  const allowedSizes = ["14px", "15px", "16px", "17px", "18px", "20px"];
  const headingScales = ["compact", "balanced", "editorial", "large"];
  const sectionKeys = [
    "hero", "story", "context", "music", "youtube_video", "release_story", "journey",
    "gallery", "instagram", "press", "profiles", "next", "connect", "concerts", "tours_ukraine",
    "tours_europe", "advertising", "collaborations"
  ];
  const futureModuleKeys = [
    "concerts", "tours_ukraine", "tours_europe", "advertising", "collaborations"
  ];

  const safeColor = (value, fallback) =>
    typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;

  // Secure, temporary theme bridge for the same-origin Visual Studio iframe.
  // It changes only the preview document and never writes to the published YAML.
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    const message = event.data;
    if (!message || message.type !== "BLONSKYI_STUDIO_PREVIEW") return;
    const root = document.documentElement;
    const colors = message.colors || {};
    const map = {
      background: "--site-bg", surface: "--site-surface", text: "--site-text",
      accent: "--site-accent", light_background: "--site-light-bg",
      light_text: "--site-light-text", muted: "--site-muted"
    };
    Object.entries(map).forEach(([key, variable]) => {
      if (typeof colors[key] === "string" && /^#[0-9a-f]{6}$/i.test(colors[key])) {
        root.style.setProperty(variable, colors[key]);
      }
    });
    if (typeof message.bodyFont === "string") root.style.setProperty("--site-body-font", '"' + message.bodyFont + '", sans-serif');
    if (typeof message.displayFont === "string") root.style.setProperty("--site-display-font", '"' + message.displayFont + '", serif');
    if (typeof message.baseSize === "string" && /^(14|15|16|17|18|20)px$/.test(message.baseSize)) {
      root.style.setProperty("--site-base-size", message.baseSize);
    }
  });

  const applyPalette = (design, root) => {
    const selected = palettes[design.palette] || palettes.midnight;
    const useCustom = design.custom_colors_enabled === true || design.palette === "custom";
    const colors = useCustom ? (design.colors || {}) : selected;

    const variableNames = {
      background: "--site-bg",
      surface: "--site-surface",
      text: "--site-text",
      accent: "--site-accent",
      light_background: "--site-light-bg",
      light_text: "--site-light-text",
      muted: "--site-muted"
    };
    Object.entries(palettes.midnight).forEach(([key, fallback]) => {
      root.style.setProperty(
        variableNames[key],
        safeColor(colors[key], fallback)
      );
    });
  };

  const loadFontStylesheet = (bodyFont, displayFont) => {
    const link = document.querySelector('link[href*="fonts.googleapis.com/css2"]');
    if (!link) return;
    const family = (name) => encodeURIComponent(name).replace(/%20/g, "+");
    link.href =
      "https://fonts.googleapis.com/css2?family=" + family(bodyFont) +
      "&family=" + family(displayFont) + "&display=swap";
  };

  const setSectionVisibility = (design) => {
    const settings = design.sections || {};
    sectionKeys.filter((key) => !futureModuleKeys.includes(key)).forEach((key) => {
      const section = document.querySelector(`main > [data-section="${key}"]`);
      if (section) {
        const visible = settings[key] !== false;
        section.hidden = !visible;
        section.setAttribute("aria-hidden", String(!visible));
      }
    });

    const header = document.querySelector(".site-header");
    const footer = document.querySelector("body > footer");
    if (header) header.hidden = settings.header === false;
    if (footer) footer.hidden = settings.footer === false;
  };

  const applySectionOrder = (design) => {
    const requested = Array.isArray(design.section_order)
      ? design.section_order.filter((key, index, list) =>
          sectionKeys.includes(key) && list.indexOf(key) === index
        )
      : [];
    const order = [...requested, ...sectionKeys.filter((key) => !requested.includes(key))];
    const main = document.querySelector("main");

    if (main) {
      order.forEach((key) => {
        const section = main.querySelector(`:scope > [data-section="${key}"]`);
        if (section) main.appendChild(section);
      });
    }

    let visibleNumber = 0;
    order.forEach((key) => {
      if (key === "hero") return;
      const section = document.querySelector(`main > [data-section="${key}"]`);
      const label = document.querySelector(`[data-section-number="${key}"]`);
      if (!section || section.hidden || !label) return;
      visibleNumber += 1;
      label.textContent = label.textContent.replace(/^\d{2}/, String(visibleNumber).padStart(2, "0"));
    });
  };

  const applyMotion = (motion) => {
    const settings = motion || {};
    const root = document.documentElement;
    const enabled = settings.enabled !== false;
    const respectReduced = settings.respect_reduced_motion !== false;
    const reduced = respectReduced && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const style = ["fade", "rise", "none"].includes(settings.style) ? settings.style : "rise";
    const speed = ["slow", "normal", "fast"].includes(settings.speed) ? settings.speed : "normal";
    const duration = { slow: "1000ms", normal: "700ms", fast: "420ms" }[speed];

    root.style.setProperty("--site-motion-duration", duration);
    root.dataset.motionStyle = style;
    root.dataset.hoverEffects = settings.hover_effects === false ? "off" : "on";

    if (!enabled || reduced || style === "none") {
      root.dataset.motion = "off";
      document.querySelectorAll(".site-reveal").forEach((element) => {
        element.classList.remove("site-reveal");
        element.classList.add("is-visible");
      });
      return;
    }

    root.dataset.motion = "on";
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

  const createElement = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (typeof text === "string") element.textContent = text;
    return element;
  };

  const addExternalLink = (container, url, label) => {
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return;
    const link = createElement("a", "future-card-link", label || "Детальніше");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    container.appendChild(link);
  };

  const createFutureSection = (key, title, intro, items, itemRenderer) => {
    const section = createElement("section", "future-section section-light");
    section.id = key;
    section.dataset.section = key;
    section.hidden = true;
    section.setAttribute("aria-hidden", "true");

    const header = createElement("div", "section-label");
    header.appendChild(createElement("span", "", "BLONSKYI / NEXT CHAPTER"));
    header.appendChild(createElement("span", "", "COMING SOON"));
    section.appendChild(header);

    const heading = createElement("h2", "future-section-heading", title);
    section.appendChild(heading);
    if (intro) section.appendChild(createElement("p", "future-section-intro", intro));

    const list = createElement("div", "future-card-grid");
    if (items.length) {
      items.forEach((item) => list.appendChild(itemRenderer(item)));
    } else {
      const empty = createElement("article", "future-card future-empty-state");
      const emptyCopy = {
        concerts: "Анонси майбутніх концертів з’являться тут. Стеж за оновленнями — скоро буде що оголосити.",
        tours_ukraine: "Маршрут і міста майбутнього туру Україною з’являться тут.",
        tours_europe: "Дати та міста європейського туру з’являться тут.",
        advertising: "Інформація про партнерські формати та рекламні можливості з’явиться тут.",
        collaborations: "Нові творчі та музичні колаборації з’являться тут."
      };
      empty.appendChild(createElement("p", "eyebrow", "COMING SOON"));
      empty.appendChild(createElement("h3", "", "Готуємо наступний розділ"));
      empty.appendChild(createElement("p", "", emptyCopy[key] || "Деталі з’являться тут найближчим часом."));
      list.appendChild(empty);
    }
    section.appendChild(list);
    return section;
  };

  const renderEventCard = (item) => {
    const card = createElement("article", "future-card");
    card.appendChild(createElement("p", "eyebrow", item.date || "Дату буде оголошено"));
    card.appendChild(createElement("h3", "", item.title || "Концерт BLONSKYI"));
    const place = [item.city, item.venue].filter(Boolean).join(" · ");
    if (place) card.appendChild(createElement("p", "", place));
    if (item.description) card.appendChild(createElement("p", "", item.description));
    if (item.status === "sold_out") card.appendChild(createElement("span", "future-status", "Квитки розпродані"));
    else if (item.status === "cancelled") card.appendChild(createElement("span", "future-status", "Подію скасовано"));
    else addExternalLink(card, item.ticket_url, "Квитки ↗");
    return card;
  };

  const renderTourCard = (item, europe) => {
    const card = createElement("article", "future-card");
    const meta = [item.year, europe ? (item.countries || []).join(", ") : "Україна"].filter(Boolean).join(" · ");
    if (meta) card.appendChild(createElement("p", "eyebrow", meta));
    card.appendChild(createElement("h3", "", item.title || "Тур BLONSKYI"));
    if (item.description) card.appendChild(createElement("p", "", item.description));
    const dates = Array.isArray(item.dates) ? item.dates : [];
    if (dates.length) {
      const dateList = createElement("ul", "future-date-list");
      dates.forEach((date) => {
        const line = [date.date, date.city, date.venue].filter(Boolean).join(" · ");
        const li = createElement("li", "", line);
        if (date.ticket_url) addExternalLink(li, date.ticket_url, "Квитки ↗");
        dateList.appendChild(li);
      });
      card.appendChild(dateList);
    } else if (Array.isArray(item.cities) && item.cities.length) {
      card.appendChild(createElement("p", "", item.cities.join(" · ")));
    }
    return card;
  };

  const renderSimpleCard = (item, kind) => {
    const card = createElement("article", "future-card");
    card.appendChild(createElement("h3", "", item.title || (kind === "advertising" ? "Партнерський формат" : "Спільний проєкт")));
    if (item.format) card.appendChild(createElement("p", "eyebrow", item.format));
    if (item.description) card.appendChild(createElement("p", "", item.description));
    addExternalLink(card, item.url, "Переглянути ↗");
    return card;
  };

  const addFutureModule = (main, key, config, titleFallback, renderer, visibleItems) => {
    const items = Array.isArray(visibleItems) ? visibleItems : [];
    // Feature toggle controls section visibility. An empty enabled module still
    // renders a useful Coming Soon state instead of disappearing from the site.
    if (config.features?.[key] !== true) return;
    const sectionData = config[key] || {};
    const section = createFutureSection(
      key,
      sectionData.heading || titleFallback,
      sectionData.intro || "",
      items,
      (item) => renderer(item)
    );

    const contactEmail = sectionData.contact_email;
    if (typeof contactEmail === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      const contact = createElement("a", "future-contact-link", "Запити та співпраця ↗");
      contact.href = `mailto:${contactEmail}`;
      section.appendChild(contact);
    }
    if (key === "advertising" && sectionData.media_kit_url) {
      addExternalLink(section, sectionData.media_kit_url, "Медіакіт ↗");
    }

    section.hidden = false;
    section.setAttribute("aria-hidden", "false");
    main.appendChild(section);
  };

  async function loadFutureModules() {
    try {
      const config = await loadYaml("content/future.yml");
      const main = document.querySelector("main");
      if (!main) return;

      const published = (items, statuses) => Array.isArray(items)
        ? items.filter((item) =>
            item &&
            item.visible === true &&
            (!item.status || statuses.includes(item.status))
          )
        : [];

      addFutureModule(main, "concerts", config, "Концерти та квитки", renderEventCard,
        published(config.concerts?.items, ["announced", "sold_out", "cancelled"]));

      addFutureModule(main, "tours_ukraine", config, "Тур Україною",
        (item) => renderTourCard(item, false), published(config.tours_ukraine?.items, ["announced", "completed"]));

      addFutureModule(main, "tours_europe", config, "Тур Європою",
        (item) => renderTourCard(item, true), published(config.tours_europe?.items, ["announced", "completed"]));

      addFutureModule(main, "advertising", config, "Реклама та партнерство",
        (item) => renderSimpleCard(item, "advertising"), published(config.advertising?.offers, ["available"]));

      addFutureModule(main, "collaborations", config, "Колаборації",
        (item) => renderSimpleCard(item, "collaborations"), published(config.collaborations?.projects, ["active", "completed"]));

      document.querySelectorAll("[data-future-link]").forEach((link) => {
        const key = link.dataset.futureLink;
        const section = document.querySelector(`main > [data-section="${key}"]`);
        link.hidden = !section || section.hidden;
      });

      window.BLONSKYI_FUTURE_CONTACTS = {
        advertising: config.advertising?.contact_email || "",
        collaborations: config.collaborations?.contact_email || ""
      };
    } catch (error) {
      console.error("BLONSKYI CMS — помилка майбутніх модулів:", error);
    }
  }

  async function loadDesignSettings() {
    try {
      const design = await loadYaml("content/design.yml");
      const typography = design.typography || {};
      const root = document.documentElement;

      applyPalette(design, root);

      const bodyFont = bodyFonts.includes(typography.body_font) ? typography.body_font : "DM Sans";
      const displayFont = displayFonts.includes(typography.display_font) ? typography.display_font : "Playfair Display";
      const baseSize = allowedSizes.includes(typography.base_size) ? typography.base_size : "16px";
      const headingScale = headingScales.includes(typography.heading_scale) ? typography.heading_scale : "balanced";
      const textWidth = ["narrow", "standard", "wide"].includes(typography.text_width)
        ? typography.text_width : "standard";

      root.style.setProperty("--site-body-font", `"${bodyFont}", sans-serif`);
      root.style.setProperty("--site-display-font", `"${displayFont}", serif`);
      root.style.setProperty("--site-base-size", baseSize);
      root.dataset.headingScale = headingScale;
      root.dataset.textWidth = textWidth;
      loadFontStylesheet(bodyFont, displayFont);

      const sections = design.sections || {};
      setSectionVisibility(design);
      await loadFutureModules();
      applySectionOrder(design);
      applyMotion(design.motion || { enabled: sections.motion_enabled !== false });
      console.info("BLONSKYI: налаштування конструктора застосовано.");
    } catch (error) {
      console.error("BLONSKYI CMS — помилка налаштувань конструктора:", error);
    }
  }

  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");

  if (toggle && nav) {
    let savedScrollY = 0;
    let isMenuOpen = false;
    const navPlaceholder = document.createComment("BLONSKYI navigation position");
    nav.parentNode.insertBefore(navPlaceholder, nav);

    const syncNavigationPlacement = () => {
      const useDrawer = window.matchMedia("(max-width: 1100px)").matches;
      if (useDrawer) {
        if (nav.parentNode !== document.body) document.body.appendChild(nav);
        nav.classList.add("mobile-nav-drawer");
      } else {
        if (isMenuOpen) setMenuOpen(false);
        nav.classList.remove("mobile-nav-drawer", "open");
        if (nav.parentNode !== navPlaceholder.parentNode) {
          navPlaceholder.parentNode.insertBefore(nav, navPlaceholder);
        }
      }
    };

    const setMenuOpen = (open) => {
      if (open === isMenuOpen) return;
      isMenuOpen = open;

      if (open) {
        savedScrollY = window.scrollY || window.pageYOffset || 0;
        document.body.style.position = "fixed";
        document.body.style.top = `-${savedScrollY}px`;
        document.body.style.left = "0";
        document.body.style.right = "0";
        document.body.style.width = "100%";
      } else {
        document.body.style.position = "";
        document.body.style.top = "";
        document.body.style.left = "";
        document.body.style.right = "";
        document.body.style.width = "";
        window.scrollTo(0, savedScrollY);
      }

      nav.classList.toggle("open", open);
      document.body.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Закрити меню" : "Відкрити меню");
      toggle.textContent = open ? "×" : "☰";
      if (open) {
        nav.querySelector("a:not([hidden])")?.focus({ preventScroll: true });
      } else if (document.activeElement !== toggle) {
        toggle.focus({ preventScroll: true });
      }
    };

    syncNavigationPlacement();

    toggle.addEventListener("click", () => {
      setMenuOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setMenuOpen(false));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && isMenuOpen) {
        setMenuOpen(false);
      }
    });

    window.addEventListener("resize", syncNavigationPlacement, { passive: true });
  }

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  Promise.all([loadSiteContent(), loadDesignSettings()]).then(() => {
    watchCmsUpdates();
  });
})();