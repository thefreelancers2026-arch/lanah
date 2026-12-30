import { PUBLIC_SITE } from "./public-site.mjs"
import { renderProductPage } from "./product-pages.mjs"
import { buildSitemapXml } from "./sitemap.mjs"

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" }
const MAX_BODY_BYTES = 16 * 1024
const PHONE_RE = /^\+?[\d\s\-()]{7,24}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } })
}

async function readJsonLimited(request, maxBytes = MAX_BODY_BYTES) {
  const length = Number(request.headers.get("content-length") || 0)
  if (length > maxBytes) throw Object.assign(new Error("Request body too large."), { status: 413 })
  const reader = request.body?.getReader()
  if (!reader) return {}
  let total = 0
  const chunks = []
  const deadline = Date.now() + 10000
  while (true) {
    if (Date.now() > deadline) throw Object.assign(new Error("Request timed out."), { status: 408 })
    const { value, done } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) throw Object.assign(new Error("Request body too large."), { status: 413 })
    chunks.push(value)
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength }
  const text = new TextDecoder().decode(merged)
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    throw Object.assign(new Error("Invalid JSON body."), { status: 400 })
  }
}

async function hashRequester(request, secret) {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("x-forwarded-for") || "local"
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret || "lanah-dev-key"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip))
  return Array.from(new Uint8Array(sig)).slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("")
}

async function checkEdgeRateLimit(request, env, scope) {
  if (env.ENABLE_EDGE_RATE_LIMIT !== "true") return true
  if (!env.SUBMISSION_RATE_LIMITER) return false
  const id = `${scope}:${await hashRequester(request, env.RATE_LIMIT_SECRET)}`
  const outcome = await env.SUBMISSION_RATE_LIMITER.limit({ key: id })
  return Boolean(outcome?.success)
}

function supabaseHeaders(env, useServerKey = false) {
  const key = useServerKey ? env.SUPABASE_SERVER_KEY : env.SUPABASE_PUBLISHABLE_KEY
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json"
  }
}

async function fetchPublishedProducts(env) {
  if (env.ENABLE_CATALOG !== "true" || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    return null
  }
  const url = `${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/products?status=eq.published&select=id,category,name,description,alt,image,thumbnail,price,price_is_sample,pricing_unit,size_options,status,sort_order,featured_order&order=sort_order.asc,name.asc`
  const res = await fetch(url, { headers: supabaseHeaders(env, false) })
  if (!res.ok) throw new Error(`Catalog fetch failed (${res.status})`)
  return res.json()
}

async function fetchApprovedReviews(env) {
  if (env.ENABLE_CATALOG !== "true" || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    return null
  }
  const url = `${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/customer_reviews?status=eq.approved&select=id,name,city,rating,content,created_at&order=created_at.desc&limit=50`
  const res = await fetch(url, { headers: supabaseHeaders(env, false) })
  if (!res.ok) throw new Error(`Reviews fetch failed (${res.status})`)
  return res.json()
}

export function validateOrderRequest(body) {
  if (!body || typeof body !== "object") return { error: "Invalid request payload." }
  if (typeof body.website === "string" && body.website.trim()) return { error: "Unexpected field filled." }
  const customerName = String(body.customerName || "").trim()
  const whatsapp = String(body.whatsapp || "").trim()
  const customDetails = String(body.customDetails || "").trim()
  const items = Array.isArray(body.items) ? body.items : []
  if (customerName.length < 1 || customerName.length > 80) return { error: "Enter your name (1–80 characters)." }
  if (!PHONE_RE.test(whatsapp)) return { error: "Enter a valid WhatsApp number." }
  if (customDetails.length > 1500) return { error: "Custom details must be under 1,500 characters." }
  if (items.length < 1 || items.length > 25) return { error: "Add at least one piece to your request." }
  const cleanItems = []
  for (const item of items) {
    const name = String(item?.name || "").trim()
    const qty = Number(item?.quantity)
    const size = item?.size ? String(item.size).trim().slice(0, 40) : ""
    const unitPrice = Number.isFinite(Number(item?.unitPrice)) ? Number(item.unitPrice) : null
    if (!name || name.length > 140) return { error: "Each item needs a valid piece name." }
    if (!Number.isInteger(qty) || qty < 1 || qty > 9999) return { error: "Quantity must be between 1 and 9999." }
    cleanItems.push({
      productId: item?.productId ? String(item.productId).slice(0, 100) : "",
      name,
      size,
      quantity: qty,
      unitPrice
    })
  }
  return { data: { customerName, whatsapp, customDetails, items: cleanItems } }
}

export function validateFeedback(body) {
  if (!body || typeof body !== "object") return { error: "Invalid feedback payload." }
  if (typeof body.website === "string" && body.website.trim()) return { error: "Unexpected field filled." }
  const name = String(body.name || "").trim()
  const city = String(body.city || "").trim()
  const content = String(body.content || "").trim()
  const rating = Number(body.rating)
  if (name.length < 1 || name.length > 80) return { error: "Enter your name (1–80 characters)." }
  if (city.length < 1 || city.length > 80) return { error: "Enter your city (1–80 characters)." }
  if (content.length < 1 || content.length > 1200) return { error: "Share your review (1–1,200 characters)." }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose a rating from 1 to 5 stars." }
  if (body.consentToPublish !== true) return { error: "Please agree to publish your review after approval." }
  return { data: { name, city, content, rating, consentToPublish: true } }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const { pathname } = url

    // Public runtime config override
    if (pathname === "/site-config.js") {
      const cfg = {
        brandName: PUBLIC_SITE.name,
        whatsappNumber: env.WHATSAPP_NUMBER || "",
        businessEmail: env.BUSINESS_EMAIL || PUBLIC_SITE.email,
        supabaseUrl: env.SUPABASE_URL || "",
        supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY || "",
        catalogSource: env.ENABLE_CATALOG === "true" && env.SUPABASE_URL ? "supabase" : "local",
        catalogEndpoint: "/api/catalog",
        requestsEndpoint: env.ENABLE_SUBMISSIONS === "true" ? "/api/requests" : "",
        reviewsEndpoint: env.ENABLE_CATALOG === "true" ? "/api/reviews" : "",
        feedbackEndpoint: env.ENABLE_SUBMISSIONS === "true" ? "/api/feedback" : ""
      }
      return new Response(`window.LANAH_CONFIG = Object.freeze(${JSON.stringify(cfg)});\n`, {
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "public, max-age=30",
          "X-Content-Type-Options": "nosniff"
        }
      })
    }

    if (pathname === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        catalogEnabled: env.ENABLE_CATALOG === "true" && Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY),
        submissionsEnabled: env.ENABLE_SUBMISSIONS === "true" && Boolean(env.SUPABASE_URL && env.SUPABASE_SERVER_KEY),
        notificationsConfigured: env.ENABLE_NOTIFICATIONS === "true" && Boolean(env.RESEND_API_KEY && env.RESEND_FROM)
      }, 200, { "Cache-Control": "no-store" })
    }

    if (pathname === "/api/catalog" && request.method === "GET") {
      try {
        const products = await fetchPublishedProducts(env)
        if (products === null) return json({ source: "local", products: [] }, 200, { "Cache-Control": "public, max-age=15" })
        return json(products, 200, { "Cache-Control": "public, max-age=15" })
      } catch {
        return json({ error: "Catalogue unavailable." }, 502)
      }
    }

    if (pathname === "/api/reviews" && request.method === "GET") {
      try {
        const reviews = await fetchApprovedReviews(env)
        if (reviews === null) return json([], 200, { "Cache-Control": "public, max-age=30" })
        return json(reviews, 200, { "Cache-Control": "public, max-age=30" })
      } catch {
        return json({ error: "Reviews unavailable." }, 502)
      }
    }

    if (pathname === "/api/requests" && request.method === "POST") {
      if (env.ENABLE_SUBMISSIONS !== "true" || !env.SUPABASE_URL || !env.SUPABASE_SERVER_KEY) {
        return json({ error: "Online submissions are not configured yet." }, 503)
      }
      if (!(await checkEdgeRateLimit(request, env, "request"))) {
        return json({ error: "Too many attempts. Please wait a moment." }, 429)
      }
      const idempKey = request.headers.get("Idempotency-Key") || ""
      if (!UUID_RE.test(idempKey)) return json({ error: "Missing valid Idempotency-Key." }, 400)
      let body
      try { body = await readJsonLimited(request) } catch (err) { return json({ error: err.message }, err.status || 400) }
      const checked = validateOrderRequest(body)
      if (checked.error) return json({ error: checked.error }, 422)
      const requesterHash = await hashRequester(request, env.RATE_LIMIT_SECRET)
      const base = env.SUPABASE_URL.replace(/\/+$/, "")
      const existingRes = await fetch(`${base}/rest/v1/order_requests?idempotency_key=eq.${encodeURIComponent(idempKey)}&select=id,reference,status`, {
        headers: supabaseHeaders(env, true)
      })
      if (existingRes.ok) {
        const rows = await existingRes.json()
        if (Array.isArray(rows) && rows[0]) return json(rows[0], 200)
      }
      const insertRes = await fetch(`${base}/rest/v1/order_requests`, {
        method: "POST",
        headers: { ...supabaseHeaders(env, true), Prefer: "return=representation" },
        body: JSON.stringify({
          idempotency_key: idempKey,
          customer_name: checked.data.customerName,
          whatsapp: checked.data.whatsapp,
          items: checked.data.items,
          custom_details: checked.data.customDetails,
          requester_hash: requesterHash,
          status: "new"
        })
      })
      if (!insertRes.ok) return json({ error: "Could not save your request." }, 502)
      const [created] = await insertRes.json()
      return json({ id: created.id, reference: created.reference, status: created.status }, 201)
    }

    if (pathname === "/api/feedback" && request.method === "POST") {
      if (env.ENABLE_SUBMISSIONS !== "true" || !env.SUPABASE_URL || !env.SUPABASE_SERVER_KEY) {
        return json({ error: "Review submissions are not configured yet." }, 503)
      }
      if (!(await checkEdgeRateLimit(request, env, "feedback"))) {
        return json({ error: "Too many attempts. Please wait a moment." }, 429)
      }
      const idempKey = request.headers.get("Idempotency-Key") || ""
      if (!UUID_RE.test(idempKey)) return json({ error: "Missing valid Idempotency-Key." }, 400)
      let body
      try { body = await readJsonLimited(request) } catch (err) { return json({ error: err.message }, err.status || 400) }
      const checked = validateFeedback(body)
      if (checked.error) return json({ error: checked.error }, 422)
      const requesterHash = await hashRequester(request, env.RATE_LIMIT_SECRET)
      const base = env.SUPABASE_URL.replace(/\/+$/, "")
      const insertRes = await fetch(`${base}/rest/v1/customer_reviews`, {
        method: "POST",
        headers: { ...supabaseHeaders(env, true), Prefer: "return=representation" },
        body: JSON.stringify({
          idempotency_key: idempKey,
          name: checked.data.name,
          city: checked.data.city,
          rating: checked.data.rating,
          content: checked.data.content,
          consent_to_publish: true,
          requester_hash: requesterHash,
          status: "pending"
        })
      })
      if (!insertRes.ok) return json({ error: "Could not save your review." }, 502)
      const [created] = await insertRes.json()
      return json({ id: created.id, status: created.status }, 201)
    }

    if (pathname === "/sitemap.xml" && request.method === "GET") {
      let products = []
      try { products = (await fetchPublishedProducts(env)) || [] } catch { products = [] }
      return new Response(buildSitemapXml(products, url.origin), {
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }
      })
    }

    if (pathname.startsWith("/pieces/") && request.method === "GET") {
      const id = decodeURIComponent(pathname.slice("/pieces/".length)).replace(/\/+$/, "")
      if (id) {
        try {
          const products = (await fetchPublishedProducts(env)) || []
          const found = products.find(p => p.id === id)
          if (found) {
            return new Response(renderProductPage(found, url.origin), {
              headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" }
            })
          }
        } catch {
          // Fall through to static asset handler.
        }
      }
    }

    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 })
  }
}
