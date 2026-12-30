import fs from "node:fs"
import path from "node:path"

const root = process.cwd()
const products = JSON.parse(fs.readFileSync(path.join(root, "data/products.json"), "utf8"))

const CATEGORY_LABELS = {
  earrings: "Earrings",
  necklaces: "Necklaces & Chokers",
  bangles: "Bracelets & Bangles",
  rings: "Rings",
  bridal: "Bridal & Sets",
  hair: "Hair & Body Pieces"
}

const esc = s => String(s ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;")

const money = n => "₹" + Number(n || 0).toLocaleString("en-IN")

// 1. Write catalog-data.js
const dataJs = `// Generated from data/products.json — do not edit manually.\nwindow.LANAH_PRODUCTS = ${JSON.stringify(products, null, 2)};\n`
fs.writeFileSync(path.join(root, "catalog-data.js"), dataJs)

// 2. Inject SEO/no-JS fallback cards into products.html
const published = products.filter(p => p.status === "published")
const cardsHtml = published.map(p => {
  const cat = CATEGORY_LABELS[p.category] || "Jewellery"
  const sizes = Array.isArray(p.size_options) ? p.size_options : []
  const minPrice = sizes.length ? Math.min(...sizes.map(s => Number(s.price) || 0)) : p.price
  const priceHtml = minPrice ? `<p class="product-card-price">${sizes.length ? "From " : ""}${money(minPrice)}${p.pricing_unit ? `<small>per ${esc(p.pricing_unit)}</small>` : ""}</p>` : ""
  return `<article class="product-card" id="${esc(p.id)}" data-category="${esc(p.category)}"><button class="product-image" type="button" data-product-open="${esc(p.id)}" aria-label="View ${esc(p.name)}"><img src="${esc(p.thumbnail || p.image)}" alt="${esc(p.alt || p.name)}" width="1200" height="1200" loading="lazy" decoding="async"></button><div class="product-meta"><span>${esc(cat)}</span><span>Anti-tarnish</span></div><h3><a href="pieces/${esc(p.id)}" data-product-open="${esc(p.id)}">${esc(p.name)}</a></h3>${priceHtml}<p class="product-description">${esc(p.description)}</p><button class="product-enquire" type="button" data-enquire-id="${esc(p.id)}">Order now →</button></article>`
}).join("\n")

const productsHtmlPath = path.join(root, "products.html")
let html = fs.readFileSync(productsHtmlPath, "utf8")
html = html.replace(/<!-- CATALOG:START -->[\s\S]*?<!-- CATALOG:END -->/, `<!-- CATALOG:START -->\n${cardsHtml}\n<!-- CATALOG:END -->`)
html = html.replace(/id="filter-count-all">\d+</, `id="filter-count-all">${published.length}<`)
html = html.replace(/id="filter-status">Showing all \d+ pieces\.</, `id="filter-status">Showing all ${published.length} pieces.<`)
fs.writeFileSync(productsHtmlPath, html)

// 3. Write insert-only Supabase seed
const sqlStr = s => "'" + String(s ?? "").replaceAll("'", "''") + "'"
const seedLines = [
  "-- Generated from data/products.json (insert-only, safe to re-run).",
  ...products.map(p =>
    `insert into public.products (id, category, name, description, alt, image, thumbnail, price, price_is_sample, pricing_unit, size_options, status, sort_order, featured_order) values (${[
      sqlStr(p.id), sqlStr(p.category), sqlStr(p.name), sqlStr(p.description), sqlStr(p.alt),
      sqlStr(p.image), sqlStr(p.thumbnail), p.price ?? "null", Boolean(p.price_is_sample),
      sqlStr(p.pricing_unit || "piece"), `${sqlStr(JSON.stringify(p.size_options || []))}::jsonb`,
      sqlStr(p.status), Number(p.sort_order) || 100, p.featured_order ?? "null"
    ].join(", ")}) on conflict (id) do nothing;`
  )
]
fs.writeFileSync(path.join(root, "supabase/seed.sql"), seedLines.join("\n") + "\n")
console.log(`Generated catalog (${published.length} published pieces) and supabase/seed.sql.`)
