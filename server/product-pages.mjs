import { PUBLIC_SITE, escapeHtml, absoluteUrl } from "./public-site.mjs"

const CATEGORY_LABELS = {
  earrings: "Earrings",
  necklaces: "Necklaces & Chokers",
  bangles: "Bracelets & Bangles",
  rings: "Rings",
  bridal: "Bridal & Sets",
  hair: "Hair & Body Pieces"
}

export function renderProductPage(product, origin = PUBLIC_SITE.origin) {
  const title = `${product.name} | ${PUBLIC_SITE.name}`
  const category = CATEGORY_LABELS[product.category] || "Jewellery"
  const canonical = absoluteUrl(`/pieces/${encodeURIComponent(product.id)}`, origin)
  const imageUrl = absoluteUrl(product.image, origin)
  const sizes = Array.isArray(product.size_options) ? product.size_options : []
  const minPrice = sizes.length
    ? Math.min(...sizes.map(s => Number(s.price) || 0))
    : Number(product.price) || null
  const priceText = minPrice !== null
    ? `${sizes.length ? "From " : ""}₹${minPrice.toLocaleString("en-IN")}${product.pricing_unit ? ` per ${product.pricing_unit}` : ""}`
    : "Price on request"

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: [imageUrl],
    category,
    brand: { "@type": "Brand", name: PUBLIC_SITE.name },
    ...(minPrice !== null ? { offers: { "@type": "Offer", priceCurrency: "INR", price: minPrice, url: canonical, availability: "https://schema.org/InStock" } } : {})
  }).replaceAll("<", "\\u003c")

  const sizeMarkup = sizes.length
    ? `<div class="piece-sizes">${sizes
        .map(
          s =>
            `<span class="piece-size-pill">${escapeHtml(s.label)} · ₹${Number(s.price).toLocaleString("en-IN")}</span>`
        )
        .join("")}</div>`
    : ""

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#FDF8F2">
  <link rel="icon" type="image/svg+xml" href="/images/optimized/lanah-mark.svg">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(product.description)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="${escapeHtml(PUBLIC_SITE.name)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(product.description)}">
  <meta property="og:image" content="${escapeHtml(imageUrl)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/hero.css">
  <link rel="stylesheet" href="/piece-page.css">
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body class="catalog-page">
  <header class="site-header is-scrolled">
    <div class="header-inner wrap">
      <a class="hero-brand" href="/" aria-label="Lanah Jewels home">
        <img class="hero-logo" src="/images/optimized/lanah-mark.svg" alt="" width="40" height="40" aria-hidden="true">
        <span>Lanah<span>JEWELS · ANTI-TARNISH</span></span>
      </a>
      <nav class="desktop-nav" aria-label="Main navigation">
        <a href="/#home">Home</a>
        <a href="/products" class="is-active">Collection</a>
        <a href="/#about">Our Story</a>
        <a href="/#reviews">Reviews</a>
      </nav>
      <a class="button button-small header-contact" href="/products#${escapeHtml(product.id)}">Order piece</a>
    </div>
  </header>
  <main class="piece-shell wrap">
    <a class="piece-back" href="/products">← Back to collection</a>
    <article class="piece-layout">
      <div class="piece-media">
        <img src="/${escapeHtml(String(product.image).replace(/^\/+/, ""))}" alt="${escapeHtml(product.alt || product.name)}" width="1200" height="1200">
      </div>
      <div class="piece-info">
        <p class="piece-cat">${escapeHtml(category)}</p>
        <h1>${escapeHtml(product.name)}</h1>
        <p class="piece-price">${escapeHtml(priceText)}</p>
        ${sizeMarkup}
        <p class="piece-desc">${escapeHtml(product.description)}</p>
        ${product.price_is_sample ? `<p class="piece-note">Guide price — confirm final availability and pricing on WhatsApp.</p>` : ""}
        <div class="piece-actions">
          <a class="button" href="/products#${escapeHtml(product.id)}">Enquire &amp; order</a>
          <a class="button button-outline" href="/products">Browse all pieces</a>
        </div>
      </div>
    </article>
  </main>
  <footer class="catalog-footer wrap">
    <a class="text-link" href="/legal">Privacy &amp; customer information</a>
    <span>© ${new Date().getFullYear()} ${escapeHtml(PUBLIC_SITE.name)}</span>
    <a class="text-link" href="/">Back home</a>
  </footer>
</body>
</html>`
}
