import assert from "node:assert/strict"
import worker, { validateOrderRequest, validateFeedback } from "../server/worker.mjs"

// Validation tests
assert.ok(validateOrderRequest({
  customerName: "Meera",
  whatsapp: "+91 98765 43210",
  items: [{ name: "Molten Gold Hoops", quantity: 2 }]
}).data)
assert.ok(validateOrderRequest({ customerName: "", whatsapp: "123", items: [] }).error)
assert.ok(validateOrderRequest({ customerName: "Bot", whatsapp: "9876543210", website: "http://spam", items: [{ name: "Ring", quantity: 1 }] }).error)

assert.ok(validateFeedback({
  name: "Kavya", city: "Chennai", rating: 5, content: "Gorgeous finish!", consentToPublish: true
}).data)
assert.ok(validateFeedback({ name: "Kavya", city: "", rating: 5, content: "Nice", consentToPublish: true }).error)

// Route tests
const healthRes = await worker.fetch(new Request("https://lanahjewels.in/api/health"), {})
assert.equal(healthRes.status, 200)
const health = await healthRes.json()
assert.equal(health.ok, true)

const cfgRes = await worker.fetch(new Request("https://lanahjewels.in/site-config.js"), { BUSINESS_EMAIL: "hello@lanahjewels.in" })
assert.equal(cfgRes.status, 200)
const cfgText = await cfgRes.text()
assert.ok(cfgText.includes("LANAH_CONFIG"))
assert.ok(!cfgText.includes("SUPABASE_SERVER_KEY"))

const sitemapRes = await worker.fetch(new Request("https://lanahjewels.in/sitemap.xml"), {})
assert.equal(sitemapRes.status, 200)
const xml = await sitemapRes.text()
assert.ok(xml.includes("<urlset"))
assert.ok(xml.includes("/products"))

const unconfiguredReq = await worker.fetch(new Request("https://lanahjewels.in/api/requests", { method: "POST" }), {})
assert.equal(unconfiguredReq.status, 503)

console.log("Worker validation & route verification passed!")
