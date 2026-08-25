/* ================================================================
   main.js
   Global UI behavior plus dynamic showroom rendering from /api/cars.
   ================================================================ */
(() => {
  "use strict";

  const root = document.documentElement;
  const body = document.body;
  const menuToggle = document.querySelector("#menuToggle");
  const mainNav = document.querySelector("#mainNav");
  const dropdown = document.querySelector("#showroomDropdown");
  const dropdownToggle = document.querySelector("#showroomToggle");
  const themeToggle = document.querySelector("#themeToggle");
  const toast = document.querySelector("#toast");
  let revealObserver;
  let toastTimer;

  /** Escape database text before inserting it into an HTML template. */
  const escapeHTML = (value = "") => String(value).replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
  }[character]));

  /** Resolve inconsistent legacy column casing into one predictable object. */
  const normalizeCar = (raw) => ({
    id: raw.ID ?? raw.id,
    name: raw.Name ?? raw.name ?? "سيارة",
    model: raw.Model ?? raw.model ?? "",
    category: raw.Category ?? raw.category ?? "Other",
    engine: raw["Engine CC"] ?? raw.EngineCC ?? raw.engineCC ?? raw.engine ?? "—",
    gearbox: raw.Gearbox ?? raw.gearbox ?? "—",
    price: Number(raw.Price ?? raw.price ?? 0),
    image: raw.img ?? raw.ImagePath ?? raw.image ?? "../images/porsche-pic.jpg"
  });

  /** Display unobtrusive status feedback. */
  function showToast(message) {
    if (!toast) return;
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }

  /** Keep ARIA state, icons, and persisted theme synchronized. */
  function applyTheme(theme) {
    const isDark = theme === "dark";
    root.dataset.theme = theme;
    if (themeToggle) {
      themeToggle.setAttribute("aria-pressed", String(isDark));
      themeToggle.setAttribute("aria-label", isDark ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن");
      themeToggle.innerHTML = `<i class="fa-${isDark ? "regular fa-sun" : "regular fa-moon"}" aria-hidden="true"></i>`;
    }
  }

  /** Close the mobile menu and return its accessible state to false. */
  function closeMobileMenu() {
    if (!mainNav || !menuToggle) return;
    mainNav.classList.remove("is-open");
    menuToggle.classList.remove("is-active");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "فتح القائمة");
    body.classList.remove("nav-open");
  }

  /** Toggle the showroom submenu for touch and keyboard interaction. */
  function setDropdown(open) {
    if (!dropdown || !dropdownToggle) return;
    dropdown.classList.toggle("is-open", open);
    dropdownToggle.setAttribute("aria-expanded", String(open));
  }

  /** Replace the login link with a role-aware account menu. */
  async function initAccountMenu() {
    const authButton = document.querySelector("#authButton");
    if (!authButton) return;
    try {
      const response = await fetch("/api/me", { headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const { user } = await response.json();
      const isAdmin = user.role?.toLowerCase() === "admin";
      const wrapper = document.createElement("div");
      wrapper.className = "user-menu";

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = `icon-button user-menu-toggle${isAdmin ? " is-admin" : ""}`;
      toggle.setAttribute("aria-label", isAdmin ? "قائمة حساب المدير" : "قائمة حساب المستخدم");
      toggle.setAttribute("aria-haspopup", "menu");
      toggle.setAttribute("aria-expanded", "false");
      toggle.innerHTML = `<i class="fa-solid fa-${isAdmin ? "shield-halved" : "user"}" aria-hidden="true"></i>`;

      const menu = document.createElement("div");
      menu.className = "user-dropdown";
      menu.setAttribute("role", "menu");
      const heading = document.createElement("div");
      heading.className = "user-dropdown-heading";
      const name = document.createElement("strong");
      name.textContent = user.user_name;
      const role = document.createElement("small");
      role.textContent = isAdmin ? "مدير النظام" : "مستخدم";
      heading.append(name, role);

      const destination = document.createElement("a");
      destination.href = isAdmin ? "/Admin_panel.html" : "/profile";
      destination.setAttribute("role", "menuitem");
      destination.innerHTML = `<i class="fa-solid fa-${isAdmin ? "gauge-high" : "address-card"}" aria-hidden="true"></i><span>${isAdmin ? "صفحة الإدارة" : "تفاصيل الحساب"}</span>`;

      const logout = document.createElement("button");
      logout.type = "button";
      logout.setAttribute("role", "menuitem");
      logout.innerHTML = '<i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i><span>تسجيل الخروج</span>';
      logout.addEventListener("click", () => {
        const form = document.createElement("form");
        form.method = "POST"; form.action = "/logout";
        document.body.append(form); form.submit();
      });

      const setOpen = (open) => { wrapper.classList.toggle("is-open", open); toggle.setAttribute("aria-expanded", String(open)); };
      toggle.addEventListener("click", () => setOpen(!wrapper.classList.contains("is-open")));
      wrapper.addEventListener("keydown", (event) => { if (event.key === "Escape") { setOpen(false); toggle.focus(); } });
      document.addEventListener("click", (event) => { if (!wrapper.contains(event.target)) setOpen(false); });
      menu.append(heading, destination, logout); wrapper.append(toggle, menu); authButton.replaceWith(wrapper);
    } catch (_) {}
  }

  /** Register reveal elements and assign a 100ms card stagger. */
  function registerRevealElements(scope = document) {
    const elements = scope.querySelectorAll(".scroll-reveal");
    elements.forEach((element) => {
      if (revealObserver) revealObserver.observe(element);
      else element.classList.add("is-visible");
    });
  }

  /** Create a large image card whose details only appear in its overlay. */
  function createCarCard(rawCar) {
    const car = normalizeCar(rawCar);
    const article = document.createElement("article");
    article.className = "car-card";
    article.innerHTML = `
      <img src="${escapeHTML(car.image)}" alt="${escapeHTML(`${car.name} ${car.model}`)}" loading="lazy" onerror="this.onerror=null;this.src='../images/porsche-pic.jpg'">
      <div class="car-card-overlay">
        <span class="card-category">${escapeHTML(car.category.toUpperCase())}</span>
        <h3>${escapeHTML(car.name)}</h3>
        <p class="car-model">${escapeHTML(car.model)}</p>
        <div class="card-specs"><span><i class="fa-solid fa-gauge-high"></i> ${escapeHTML(car.engine)} CC</span><span><i class="fa-solid fa-gears"></i> ${escapeHTML(car.gearbox)}</span></div>
        <div class="card-bottom"><strong class="card-price">${car.price.toLocaleString("ar-SA")} ر.س</strong><a class="details-link" href="car-details.html?id=${encodeURIComponent(car.id)}" aria-label="عرض تفاصيل ${escapeHTML(car.name)}">عرض التفاصيل ←</a></div>
      </div>`;
    return article;
  }

  /** Fetch once, then distribute cars across matching category sections. */
  async function loadShowroomCars() {
    const sections = [...document.querySelectorAll("[data-category]")];
    if (!sections.length) return;
    try {
      const response = await fetch("../cars.json", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const cars = (await response.json()).map(normalizeCar);
      sections.forEach((section) => {
        const category = section.dataset.category.toLowerCase();
        const grid = section.querySelector("[data-car-grid]");
        const matchingCars = cars.filter((car) => car.category.toLowerCase() === category);
        if (!matchingCars.length) {
          grid.innerHTML = '<p class="empty-state">لا توجد سيارات متاحة في هذه الفئة حالياً.</p>';
          return;
        }

        let expanded = false;
        const renderCars = () => {
          grid.replaceChildren();
          const visibleCars = expanded ? matchingCars : matchingCars.slice(0, 3);
          visibleCars.forEach((car, index) => {
            const card = createCarCard(car);
            card.style.setProperty("--reveal-delay", `${(index % 3) * 100}ms`);
            grid.append(card);
          });
        };

        section.querySelector(".cars-more-button")?.remove();
        if (matchingCars.length > 3) {
          const moreButton = document.createElement("button");
          moreButton.type = "button";
          moreButton.className = "button cars-more-button";
          moreButton.setAttribute("aria-expanded", "false");
          moreButton.addEventListener("click", () => {
            expanded = !expanded;
            renderCars();
            moreButton.textContent = expanded ? "عرض أقل" : `عرض المزيد (${matchingCars.length - 3})`;
            moreButton.setAttribute("aria-expanded", String(expanded));
            if (!expanded) section.scrollIntoView({ behavior: "smooth", block: "start" });
          });
          moreButton.textContent = `عرض المزيد (${matchingCars.length - 3})`;
          grid.insertAdjacentElement("afterend", moreButton);
        }
        renderCars();
      });
    } catch (error) {
      console.error("Could not load showroom cars:", error);
      sections.forEach((section) => {
        section.querySelector("[data-car-grid]").innerHTML = '<p class="empty-state">تعذر تحميل السيارات. تأكد من تشغيل الخادم وقاعدة البيانات ثم أعد المحاولة.</p>';
      });
    }
  }

  /** Initialize global interactions after the DOM has been parsed. */
  function init() {
    const storedTheme = localStorage.getItem("2fe-theme");
    const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    applyTheme(storedTheme || preferredTheme);
    initAccountMenu();

    if ("IntersectionObserver" in window) {
      revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -30px" });
    }
    registerRevealElements();

    themeToggle?.addEventListener("click", () => {
      const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
      localStorage.setItem("2fe-theme", nextTheme);
      applyTheme(nextTheme);
    });

    menuToggle?.addEventListener("click", () => {
      const open = !mainNav.classList.contains("is-open");
      mainNav.classList.toggle("is-open", open);
      menuToggle.classList.toggle("is-active", open);
      menuToggle.setAttribute("aria-expanded", String(open));
      menuToggle.setAttribute("aria-label", open ? "إغلاق القائمة" : "فتح القائمة");
      body.classList.toggle("nav-open", open);
    });

    dropdownToggle?.addEventListener("click", () => setDropdown(!dropdown.classList.contains("is-open")));
    dropdown?.addEventListener("keydown", (event) => {
      const links = [...dropdown.querySelectorAll("[role='menuitem']")];
      if (event.key === "Escape") { setDropdown(false); dropdownToggle.focus(); }
      if (event.key === "ArrowDown") { event.preventDefault(); setDropdown(true); (links[0] || dropdownToggle).focus(); }
      if (event.key === "ArrowUp") { event.preventDefault(); setDropdown(true); (links.at(-1) || dropdownToggle).focus(); }
    });

    document.addEventListener("click", (event) => {
      if (dropdown && !dropdown.contains(event.target)) setDropdown(false);
    });

    document.querySelectorAll('a[href^="#"]').forEach((link) => link.addEventListener("click", (event) => {
      const target = document.querySelector(link.getAttribute("href"));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      closeMobileMenu();
      setDropdown(false);
    }));

    document.querySelector("#contactForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector("button[type='submit']");
      button.disabled = true;
      try {
        const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "تعذر إرسال الرسالة.");
        form.reset();
        showToast(payload.message);
      } catch (error) { showToast(error.message); }
      finally { button.disabled = false; }
    });

    window.addEventListener("resize", () => { if (window.innerWidth > 1050) closeMobileMenu(); });

    /* Back-to-top button. */
    const backToTop = document.getElementById("backToTop");
    if (backToTop) {
      window.addEventListener("scroll", () => {
        backToTop.classList.toggle("is-visible", window.scrollY > 400);
      }, { passive: true });
      backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    }

    loadShowroomCars();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
