const http = require("node:http")
const fs = require("node:fs")
const path = require("node:path")
const crypto = require("node:crypto")

const root = process.cwd()
const dist = path.join(root, "dist")
const stateDir = path.join(root, ".drafts")
const stateFile = path.join(stateDir, "admin-preview.json")
const PORT = Number(process.env.PORT || 4180)

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2"
}

function loadState() {
  if (fs.existsSync(stateFile)) {
    return JSON.parse(fs.readFileSync(stateFile, "utf8"))
  }
  const products = JSON.parse(fs.readFileSync(path.join(root, "data/products.json"), "utf8"))
  return { products, orders: [], sales: [], reviews: [] }
}

function saveState(state) {
  fs.mkdirSync(stateDir, { recursive: true })
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = ""
    req.on("data", chunk => { raw += chunk; if (raw.length > 2 * 1024 * 1024) reject(new Error("Payload too large")) })
    req.on("end", () => { try { resolve(raw ? JSON.parse(raw) : {}) } catch { reject(new Error("Invalid JSON")) } })
    req.on("error", reject)
  })
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" })
  res.end(JSON.stringify(data))
}

async function handleApi(req, res, url) {
  const state = loadState()
  const p = url.pathname

  // Public endpoints
  if (p === "/api/health") return sendJson(res, { ok: true, mode: "local-preview", submissionsEnabled: true, catalogEnabled: true })
  if (p === "/api/catalog" && req.method === "GET") {
    return sendJson(res, state.products.filter(x => x.status === "published"))
  }
  if (p === "/api/reviews" && req.method === "GET") {
    return sendJson(res, state.reviews.filter(x => x.status === "approved"))
  }
  if (p === "/api/requests" && req.method === "POST") {
    const body = await readJson(req)
    const ref = "LNJ-" + crypto.randomBytes(3).toString("hex").toUpperCase()
    const row = {
      id: crypto.randomUUID(),
      reference: ref,
      customer_name: String(body.customerName || "").trim(),
      whatsapp: String(body.whatsapp || "").trim(),
      items: Array.isArray(body.items) ? body.items : [],
      custom_details: String(body.customDetails || "").trim(),
      status: "new",
      created_at: new Date().toISOString()
    }
    state.orders.unshift(row)
    saveState(state)
    return sendJson(res, { id: row.id, reference: row.reference, status: row.status }, 201)
  }
  if (p === "/api/feedback" && req.method === "POST") {
    const body = await readJson(req)
    const row = {
      id: crypto.randomUUID(),
      name: String(body.name || "").trim(),
      city: String(body.city || "").trim(),
      rating: Number(body.rating) || 5,
      content: String(body.content || "").trim(),
      status: "pending",
      created_at: new Date().toISOString()
    }
    state.reviews.unshift(row)
    saveState(state)
    return sendJson(res, { id: row.id, status: row.status }, 201)
  }

  // Local Admin preview endpoints
  if (p === "/api/admin/state" && req.method === "GET") return sendJson(res, state)

  if (p === "/api/admin/products" && (req.method === "POST" || req.method === "PUT")) {
    const body = await readJson(req)
    const idx = state.products.findIndex(x => x.id === body.id)
    if (idx >= 0) state.products[idx] = { ...state.products[idx], ...body }
    else state.products.push(body)
    saveState(state)
    return sendJson(res, body, idx >= 0 ? 200 : 201)
  }
  if (p.startsWith("/api/admin/products/") && req.method === "DELETE") {
    const id = decodeURIComponent(p.slice("/api/admin/products/".length))
    state.products = state.products.filter(x => x.id !== id)
    saveState(state)
    return sendJson(res, { deleted: id })
  }

  if (p.startsWith("/api/admin/orders/") && req.method === "PATCH") {
    const id = decodeURIComponent(p.slice("/api/admin/orders/".length))
    const body = await readJson(req)
    const row = state.orders.find(x => x.id === id)
    if (!row) return sendJson(res, { error: "Not found" }, 404)
    if (body.status) row.status = body.status
    saveState(state)
    return sendJson(res, row)
  }
  if (p.startsWith("/api/admin/orders/") && req.method === "DELETE") {
    const id = decodeURIComponent(p.slice("/api/admin/orders/".length))
    state.orders = state.orders.filter(x => x.id !== id)
    saveState(state)
    return sendJson(res, { deleted: id })
  }

  if (p === "/api/admin/sales" && req.method === "POST") {
    const body = await readJson(req)
    const row = { ...body, id: crypto.randomUUID(), sale_status: "recorded" }
    state.sales.unshift(row)
    if (body.request_id) {
      const ord = state.orders.find(x => x.id === body.request_id)
      if (ord) ord.status = "completed"
    }
    saveState(state)
    return sendJson(res, row, 201)
  }
  if (p.startsWith("/api/admin/sales/") && req.method === "PATCH") {
    const id = decodeURIComponent(p.slice("/api/admin/sales/".length))
    const body = await readJson(req)
    const row = state.sales.find(x => x.id === id)
    if (!row) return sendJson(res, { error: "Not found" }, 404)
    if (body.sale_status) row.sale_status = body.sale_status
    saveState(state)
    return sendJson(res, row)
  }

  if (p.startsWith("/api/admin/reviews/") && req.method === "PATCH") {
    const id = decodeURIComponent(p.slice("/api/admin/reviews/".length))
    const body = await readJson(req)
    const row = state.reviews.find(x => x.id === id)
    if (!row) return sendJson(res, { error: "Not found" }, 404)
    if (body.status) row.status = body.status
    saveState(state)
    return sendJson(res, row)
  }
  if (p.startsWith("/api/admin/reviews/") && req.method === "DELETE") {
    const id = decodeURIComponent(p.slice("/api/admin/reviews/".length))
    state.reviews = state.reviews.filter(x => x.id !== id)
    saveState(state)
    return sendJson(res, { deleted: id })
  }

  return sendJson(res, { error: "Not found" }, 404)
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`)
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url)

    if (url.pathname.startsWith("/pieces/")) {
      const id = decodeURIComponent(url.pathname.slice("/pieces/".length))
      const mod = await import("../server/product-pages.mjs")
      const state = loadState()
      const found = state.products.find(x => x.id === id)
      if (found) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        return res.end(mod.renderProductPage(found, url.origin))
      }
    }

    let reqPath = url.pathname === "/" ? "/index.html" : url.pathname
    if (!path.extname(reqPath) && fs.existsSync(path.join(dist, reqPath + ".html"))) reqPath += ".html"
    const filePath = path.join(dist, path.normalize(reqPath))
    if (!filePath.startsWith(dist) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const nf = path.join(dist, "404.html")
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" })
      return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : "Not found")
    }
    const ext = path.extname(filePath).toLowerCase()
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" })
    fs.createReadStream(filePath).pipe(res)
  } catch (err) {
    sendJson(res, { error: err.message || "Server error" }, 500)
  }
})

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Lanah Jewels local preview running at http://127.0.0.1:${PORT}`)
  console.log(`Storefront: http://127.0.0.1:${PORT}/`)
  console.log(`Collection: http://127.0.0.1:${PORT}/products.html`)
  console.log(`Admin:      http://127.0.0.1:${PORT}/admin.html`)
})
