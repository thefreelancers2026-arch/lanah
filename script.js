// Lanah Jewels shared UI chrome: sticky header, mobile drawer, scroll spy, toast & year.
(() => {
  const header = document.getElementById("navbar");
  const isCatalog = document.body.classList.contains("catalog-page");
  const updateHeader = () => {
    if (!header) return;
    document.documentElement.style.setProperty("--header-offset", header.offsetHeight + "px");
    if (!isCatalog) header.classList.toggle("is-scrolled", window.scrollY > 40);
  };
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });
  window.addEventListener("resize", updateHeader, { passive: true });

  // Mobile drawer dialog
  const menu = document.getElementById("mobile-menu");
  const toggle = document.getElementById("hamburger");
  if (menu && toggle) {
    toggle.addEventListener("click", () => {
      if (!menu.open) { menu.showModal(); toggle.setAttribute("aria-expanded", "true"); }
    });
    menu.querySelector("[data-close-menu]")?.addEventListener("click", () => menu.close());
    menu.addEventListener("click", (e) => { if (e.target === menu) menu.close(); });
    menu.addEventListener("close", () => toggle.setAttribute("aria-expanded", "false"));
    menu.querySelectorAll("nav a").forEach((a) => a.addEventListener("click", () => menu.close()));
  }

  // Smooth scroll-spy for homepage nav
  if (!isCatalog) {
    const sections = ["home", "products", "contact", "about", "reviews"]
      .map(id => document.getElementById(id))
      .filter(Boolean);
    const navLinks = Array.from(document.querySelectorAll(".desktop-nav a"));
    if (sections.length && "IntersectionObserver" in window) {
      const spy = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const href = "#" + entry.target.id;
            navLinks.forEach((a) => {
              const active = a.getAttribute("href") === href;
              a.classList.toggle("is-active", active);
              if (active) a.setAttribute("aria-current", "location");
              else a.removeAttribute("aria-current");
            });
          }
        }
      }, { rootMargin: "-35% 0px -55% 0px" });
      sections.forEach(s => spy.observe(s));
    }
  }

  // Toast helper
  let toastTimer = 0;
  window.LANAH_TOAST = (msg) => {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 3000);
  };

  // Current year
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
