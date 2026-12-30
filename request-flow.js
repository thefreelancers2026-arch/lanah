// Lanah Jewels multi-piece order / bulk enquiry dialog.
(() => {
  const esc = (s) => String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  let dialog, form, itemsWrap, customWrap, statusEl, previewEl, successEl;
  let retryKey = "";
  let retryPayload = "";

  const getProducts = () => Array.isArray(window.LANAH_CATALOG?.products)
    ? window.LANAH_CATALOG.products.filter(p => p.status === "published")
    : [];

  const optionsHtml = (selectedId = "") => {
    const rows = getProducts();
    const list = [`<option value="">Help me choose</option>`]
      .concat(rows.map(p => `<option value="${esc(p.id)}"${p.id === selectedId ? " selected" : ""}>${esc(p.name)}</option>`))
      .concat([`<option value="custom"${selectedId === "custom" ? " selected" : ""}>Gift box / occasion curation</option>`]);
    return list.join("");
  };

  const syncCustomVisibility = () => {
    if (!customWrap || !itemsWrap) return;
    const anyCustom = Array.from(itemsWrap.querySelectorAll("select")).some(s => s.value === "custom");
    customWrap.hidden = !anyCustom && itemsWrap.querySelectorAll(".request-item").length < 2;
  };

  const addItemRow = (prefill = {}) => {
    if (!itemsWrap) return;
    const row = document.createElement("div");
    row.className = "request-item";
    const id = "req-item-" + Math.random().toString(36).slice(2, 7);
    const showRemove = itemsWrap.children.length > 0;
    row.innerHTML = `
      <div>
        <label for="${id}">Piece</label>
        <select id="${id}" name="productId" data-size="${esc(prefill.size || "")}" data-price="${prefill.unitPrice ?? ""}">${optionsHtml(prefill.productId || "")}</select>
      </div>
      <div>
        <label for="${id}-qty">Qty</label>
        <input id="${id}-qty" name="quantity" type="number" inputmode="numeric" min="1" max="9999" step="1" value="${prefill.quantity || 1}" required>
      </div>
      ${showRemove ? `<button type="button" class="request-remove">Remove</button>` : ""}
    `;
    row.querySelector("select").addEventListener("change", syncCustomVisibility);
    row.querySelector(".request-remove")?.addEventListener("click", () => { row.remove(); syncCustomVisibility(); });
    itemsWrap.appendChild(row);
    syncCustomVisibility();
  };

  const resetFormView = (prefill = null) => {
    if (!form) return;
    itemsWrap.innerHTML = "";
    addItemRow(prefill || {});
    statusEl.textContent = "";
    statusEl.classList.remove("is-error");
    previewEl.hidden = true;
    successEl.hidden = true;
    document.getElementById("request-fields").hidden = false;
    form.querySelector(".enquiry-submit").hidden = false;
    retryKey = "";
    retryPayload = "";
  };

  const openDialog = (prefill = null) => {
    if (!dialog) return;
    resetFormView(prefill);
    if (!dialog.open) dialog.showModal();
  };

  window.LANAH_OPEN_REQUEST = openDialog;

  const collectPayload = () => {
    const products = getProducts();
    const items = Array.from(itemsWrap.querySelectorAll(".request-item")).map((row) => {
      const select = row.querySelector("select");
      const qtyInput = row.querySelector("input[name='quantity']");
      const productId = select.value;
      const product = products.find(p => p.id === productId);
      const name = productId === "custom" ? "Gift Box / Occasion Curation" : (product?.name || "Help me choose");
      const size = productId === select.dataset.initialId ? (select.dataset.size || "") : (select.dataset.size || "");
      const unitPrice = product ? (Number(select.dataset.price) || Number(product.price) || null) : null;
      return { productId, name, size, quantity: Math.max(1, parseInt(qtyInput.value, 10) || 1), unitPrice };
    });
    return {
      customerName: document.getElementById("request-name").value.trim(),
      whatsapp: document.getElementById("request-phone").value.trim(),
      customDetails: document.getElementById("request-custom-message").value.trim(),
      website: document.getElementById("request-company").value,
      items
    };
  };

  const showFallbackPreview = (payload, notice) => {
    const lines = [
      `Hi Lanah Jewels, I'd like to enquire about:`,
      ...payload.items.map(i => `• ${i.name}${i.size ? ` (${i.size})` : ""} × ${i.quantity}`),
      payload.customDetails ? `Notes: ${payload.customDetails}` : "",
      `Name: ${payload.customerName}`,
      `WhatsApp: ${payload.whatsapp}`
    ].filter(Boolean);
    const message = lines.join("\n");
    const textarea = document.getElementById("prepared-message");
    if (textarea) textarea.value = message;
    const email = window.LANAH_CONFIG?.businessEmail || "hello@lanahjewels.in";
    const emailLink = document.getElementById("request-email");
    if (emailLink) emailLink.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Lanah Jewels Order Request")}&body=${encodeURIComponent(message)}`;
    const wa = String(window.LANAH_CONFIG?.whatsappNumber || "").replace(/\D/g, "");
    const waLink = document.getElementById("request-whatsapp");
    if (waLink) {
      if (wa.length >= 8) { waLink.href = `https://wa.me/${wa}?text=${encodeURIComponent(message)}`; waLink.hidden = false; }
      else waLink.hidden = true;
    }
    statusEl.textContent = notice;
    previewEl.hidden = false;
  };

  const init = () => {
    dialog = document.getElementById("bulk-enquiry-dialog");
    form = document.getElementById("enquiry-form");
    if (!dialog || !form) return;
    itemsWrap = document.getElementById("request-items");
    customWrap = document.getElementById("request-custom-details");
    statusEl = document.getElementById("request-status");
    previewEl = document.getElementById("enquiry-preview");
    successEl = document.getElementById("request-success");

    dialog.querySelector(".bulk-enquiry-close")?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    document.getElementById("request-add")?.addEventListener("click", () => addItemRow({}));
    document.getElementById("request-new")?.addEventListener("click", () => resetFormView({}));

    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-bulk-enquiry]")) {
        e.preventDefault();
        openDialog({ productId: "custom" });
      }
    });

    document.getElementById("copy-enquiry")?.addEventListener("click", async () => {
      const textarea = document.getElementById("prepared-message");
      const copyStatus = document.getElementById("copy-status");
      try {
        await navigator.clipboard.writeText(textarea.value);
        if (copyStatus) copyStatus.textContent = "Copied to clipboard.";
      } catch {
        textarea.select();
        if (copyStatus) copyStatus.textContent = "Selected — press Ctrl/Cmd+C to copy.";
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      statusEl.classList.remove("is-error");
      const payload = collectPayload();
      if (!payload.customerName) { statusEl.classList.add("is-error"); statusEl.textContent = "Enter your name."; return; }
      if (!/^\+?[\d\s\-()]{7,24}$/.test(payload.whatsapp)) { statusEl.classList.add("is-error"); statusEl.textContent = "Enter a valid WhatsApp number."; return; }
      if (payload.website.trim()) { document.getElementById("request-company").value = ""; statusEl.classList.add("is-error"); statusEl.textContent = "Unexpected field cleared. Please submit again."; return; }

      const endpoint = window.LANAH_CONFIG?.requestsEndpoint || "";
      if (!endpoint) {
        showFallbackPreview(payload, "Prepared below — send via WhatsApp or email.");
        return;
      }

      const serialized = JSON.stringify(payload);
      if (retryPayload !== serialized || !retryKey) {
        retryPayload = serialized;
        retryKey = (crypto?.randomUUID?.() || "00000000-0000-4000-8000-" + Date.now().toString().padStart(12, "0").slice(-12));
      }

      const submitBtn = form.querySelector(".enquiry-submit");
      submitBtn.disabled = true;
      statusEl.textContent = "Sending your request…";

      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": retryKey },
          body: serialized
        });
        if (!res.ok) {
          if (res.status === 404 || res.status === 405 || res.status === 503) {
            showFallbackPreview(payload, "Prepared below — send your request via WhatsApp or email.");
            return;
          }
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "Could not submit your request right now.");
        }
        const data = await res.json();
        document.getElementById("request-fields").hidden = true;
        submitBtn.hidden = true;
        previewEl.hidden = true;
        statusEl.textContent = "";
        document.getElementById("request-receipt").textContent = data.reference
          ? `Reference: ${data.reference}`
          : "Your enquiry is saved.";
        successEl.hidden = false;
        successEl.focus?.();
      } catch (err) {
        statusEl.classList.add("is-error");
        showFallbackPreview(payload, err?.message || "Couldn't reach the server. You can send your request below.");
      } finally {
        submitBtn.disabled = false;
      }
    });
  };

  if (document.readyState !== "loading") init();
  else document.addEventListener("DOMContentLoaded", init, { once: true });
})();
