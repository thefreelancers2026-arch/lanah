// Lanah Jewels storefront catalogue loader, filtering, search, quick-view & sharing.
(() => {
  const CATEGORY_LABELS = {
    earrings: "Earrings",
    necklaces: "Necklaces & Chokers",
    bangles: "Bracelets & Bangles",
    rings: "Rings",
    bridal: "Bridal & Sets",
    hair: "Hair & Body Pieces"
  };

  const money = (value) => "₹" + Number(value || 0).toLocaleString("en-IN");
  const esc = (s) => String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const state = {
    products: Array.isArray(window.LANAH_PRODUCTS) ? window.LANAH_PRODUCTS : [],
    category: "all",
    query: "",
    activeProduct: null,
    activeSize: null,
    lastOpener: null
  };

  let resolveReady;
  const ready = new Promise((res) => { resolveReady = res; });
  window.LANAH_CATALOG = {
    get products() { return state.products; },
    ready,
    categoryLabels: CATEGORY_LABELS,
    money
  };
  window.dispatchEvent(new Event("lanah:catalog-initialized"));

  const getMinPrice = (p) => {
    const sizes = Array.isArray(p.size_options) ? p.size_options : [];
    if (sizes.length) return Math.min(...sizes.map(o => Number(o.price) || 0));
    return Number.isFinite(Number(p.price)) && p.price !== null ? Number(p.price) : null;
  };

  const renderCard = (p) => {
    const cat = CATEGORY_LABELS[p.category] || "Jewellery";
    const sizes = Array.isArray(p.size_options) ? p.size_options : [];
    const minPrice = getMinPrice(p);
    const priceHtml = minPrice !== null
      ? `<p class="product-card-price">${sizes.length ? "From " : ""}${money(minPrice)}${p.pricing_unit ? `<small>per ${esc(p.pricing_unit)}</small>` : ""}</p>`
      : "";
    return `<article class="product-card" id="${esc(p.id)}" data-category="${esc(p.category)}">
      <button class="product-image" type="button" data-product-open="${esc(p.id)}" aria-label="View ${esc(p.name)}">
        <img src="${esc(p.thumbnail || p.image)}" data-full="${esc(p.image)}" alt="${esc(p.alt || p.name)}" width="1200" height="1200" loading="lazy" decoding="async">
      </button>
      <div class="product-meta"><span>${esc(cat)}</span><span>Anti-tarnish</span></div>
      <h3><a href="pieces/${esc(p.id)}" data-product-open="${esc(p.id)}">${esc(p.name)}</a></h3>
      ${priceHtml}
      <p class="product-description">${esc(p.description)}</p>
      <button class="product-enquire" type="button" data-enquire-id="${esc(p.id)}">Order now →</button>
    </article>`;
  };

  const applyFilters = () => {
    const grid = document.getElementById("product-grid");
    if (!grid) return;
    const q = state.query.trim().toLowerCase();
    const visible = state.products.filter((p) => {
      if (p.status !== "published") return false;
      if (state.category !== "all" && p.category !== state.category) return false;
      if (!q) return true;
      const hay = `${p.name} ${p.description} ${CATEGORY_LABELS[p.category] || ""}`.toLowerCase();
      return hay.includes(q);
    });
    grid.innerHTML = visible.map(renderCard).join("");
    const empty = document.getElementById("empty-state");
    if (empty) empty.hidden = visible.length > 0;
    const status = document.getElementById("filter-status");
    if (status) {
      status.textContent = visible.length === 0
        ? "No matching pieces."
        : `Showing ${visible.length} ${visible.length === 1 ? "piece" : "pieces"}.`;
    }
    const allCount = document.getElementById("filter-count-all");
    if (allCount) allCount.textContent = String(state.products.filter(p => p.status === "published").length);
  };

  const openProductDialog = (productId, opener) => {
    const product = state.products.find(p => p.id === productId);
    const dialog = document.getElementById("product-dialog");
    if (!product || !dialog) return;
    state.activeProduct = product;
    state.lastOpener = opener || document.activeElement;
    const sizes = Array.isArray(product.size_options) ? product.size_options : [];
    state.activeSize = sizes[0] || null;

    const img = document.getElementById("dialog-image");
    if (img) { img.src = product.image; img.alt = product.alt || product.name; }
    const cat = document.getElementById("dialog-category");
    if (cat) cat.textContent = CATEGORY_LABELS[product.category] || "Jewellery";
    const title = document.getElementById("dialog-title");
    if (title) title.textContent = product.name;
    const desc = document.getElementById("dialog-description");
    if (desc) desc.textContent = product.description;

    const priceRow = document.getElementById("dialog-price-row");
    const priceEl = document.getElementById("dialog-price");
    const sizesWrap = document.getElementById("dialog-sizes");
    const sampleNote = document.getElementById("dialog-sample-note");

    const updatePrice = () => {
      const value = state.activeSize ? Number(state.activeSize.price) : Number(product.price);
      if (priceEl && Number.isFinite(value) && value > 0) {
        priceEl.innerHTML = `${money(value)}${product.pricing_unit ? `<small>per ${esc(product.pricing_unit)}</small>` : ""}`;
        if (priceRow) priceRow.hidden = false;
      } else if (priceRow) {
        priceRow.hidden = true;
      }
      if (sizesWrap) {
        sizesWrap.querySelectorAll(".size-pill").forEach((btn) => {
          btn.setAttribute("aria-pressed", btn.dataset.sizeId === state.activeSize?.id ? "true" : "false");
        });
      }
    };

    if (sizesWrap) {
      sizesWrap.innerHTML = sizes.map(s =>
        `<button type="button" class="size-pill" data-size-id="${esc(s.id)}" aria-pressed="false">${esc(s.label)}</button>`
      ).join("");
      sizesWrap.querySelectorAll(".size-pill").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeSize = sizes.find(s => s.id === btn.dataset.sizeId) || null;
          updatePrice();
        });
      });
    }
    if (sampleNote) sampleNote.hidden = !product.price_is_sample;
    updatePrice();

    const fallback = document.getElementById("product-share-fallback");
    const shareStatus = document.getElementById("product-share-status");
    if (fallback) fallback.hidden = true;
    if (shareStatus) shareStatus.textContent = "";

    if (!dialog.open) dialog.showModal();
  };

  window.LANAH_OPEN_PRODUCT = openProductDialog;

  const shareLink = async (url, title, statusEl, fallbackEl, inputEl) => {
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        if (statusEl) statusEl.textContent = "Shared.";
        return;
      }
      await navigator.clipboard.writeText(url);
      if (statusEl) statusEl.textContent = "Link copied.";
    } catch {
      if (fallbackEl && inputEl) {
        inputEl.value = url;
        fallbackEl.hidden = false;
        inputEl.select();
      }
      if (statusEl) statusEl.textContent = "Copy the link below to share.";
    }
  };

  const bindEvents = () => {
    document.querySelectorAll(".filter-button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.category = btn.dataset.filter || "all";
        document.querySelectorAll(".filter-button").forEach((other) => {
          const active = other === btn;
          other.classList.toggle("is-active", active);
          other.setAttribute("aria-pressed", active ? "true" : "false");
        });
        applyFilters();
      });
    });

    const search = document.getElementById("product-search");
    if (search) {
      const urlQ = new URLSearchParams(location.search).get("q");
      if (urlQ) { search.value = urlQ; state.query = urlQ; }
      search.addEventListener("input", () => { state.query = search.value; applyFilters(); });
    }

    document.getElementById("clear-filters")?.addEventListener("click", () => {
      state.category = "all";
      state.query = "";
      if (search) search.value = "";
      document.querySelectorAll(".filter-button").forEach((b) => {
        const active = b.dataset.filter === "all";
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", active ? "true" : "false");
      });
      applyFilters();
    });

    document.addEventListener("click", (e) => {
      const opener = e.target.closest("[data-product-open]");
      if (opener) {
        e.preventDefault();
        openProductDialog(opener.dataset.productOpen, opener);
        return;
      }
      const enquireBtn = e.target.closest("[data-enquire-id]");
      if (enquireBtn) {
        const p = state.products.find(x => x.id === enquireBtn.dataset.enquireId);
        if (p && window.LANAH_OPEN_REQUEST) {
          window.LANAH_OPEN_REQUEST({ productId: p.id, name: p.name });
        }
        return;
      }
      const customBtn = e.target.closest("[data-enquire]");
      if (customBtn && window.LANAH_OPEN_REQUEST) {
        window.LANAH_OPEN_REQUEST({ productId: "custom", name: customBtn.dataset.enquire });
      }
    });

    const dialog = document.getElementById("product-dialog");
    if (dialog) {
      document.getElementById("close-product")?.addEventListener("click", () => dialog.close());
      dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
      dialog.addEventListener("close", () => { state.lastOpener?.focus?.(); });
      document.getElementById("dialog-enquire")?.addEventListener("click", () => {
        const p = state.activeProduct;
        const size = state.activeSize;
        dialog.close();
        if (p && window.LANAH_OPEN_REQUEST) {
          window.LANAH_OPEN_REQUEST({
            productId: p.id,
            name: p.name,
            size: size?.label || "",
            unitPrice: size ? size.price : p.price
          });
        }
      });
    }

    document.getElementById("share-collection")?.addEventListener("click", () => {
      shareLink(
        location.origin + "/products",
        "Lanah Jewels — Anti-Tarnish Jewellery",
        document.getElementById("collection-share-status"),
        document.getElementById("collection-share-fallback"),
        document.getElementById("collection-share-url")
      );
    });
    document.getElementById("share-product")?.addEventListener("click", () => {
      if (!state.activeProduct) return;
      shareLink(
        `${location.origin}/pieces/${state.activeProduct.id}`,
        `${state.activeProduct.name} | Lanah Jewels`,
        document.getElementById("product-share-status"),
        document.getElementById("product-share-fallback"),
        document.getElementById("product-share-url")
      );
    });
  };

  const loadRemote = async () => {
    const endpoint = window.LANAH_CONFIG?.catalogEndpoint;
    if (!endpoint) return;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
      clearTimeout(timer);
      if (!res.ok) return;
      const data = await res.json();
      const rows = Array.isArray(data) ? data : (Array.isArray(data?.products) ? data.products : []);
      if (rows.length > 0) {
        state.products = rows;
        window.LANAH_PRODUCTS = rows;
        applyFilters();
        window.dispatchEvent(new Event("lanah:catalog-updated"));
      }
    } catch {
      // Keep local seed catalog silently.
    }
  };

  const init = async () => {
    bindEvents();
    applyFilters();
    await loadRemote();
    resolveReady();
    // Open deep-linked piece hash if present (e.g. products.html#product-molten-hoops)
    const hashId = location.hash.replace(/^#/, "");
    if (hashId.startsWith("product-") && state.products.some(p => p.id === hashId)) {
      setTimeout(() => openProductDialog(hashId), 80);
    }
  };

  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init, { once: true });
})();
