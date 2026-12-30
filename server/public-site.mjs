export const PUBLIC_SITE = Object.freeze({
  origin: "https://lanahjewels.in",
  name: "Lanah Jewels",
  tagline: "Anti-Tarnish Jewellery",
  email: "hello@lanahjewels.in",
  instagram: "https://www.instagram.com/lanah.jewels/",
  city: "Calicut, Kerala"
})

export function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function absoluteUrl(path = "/", origin = PUBLIC_SITE.origin) {
  if (!path) return origin + "/"
  if (/^https?:\/\//i.test(path)) return path
  return origin.replace(/\/+$/, "") + "/" + String(path).replace(/^\/+/, "")
}
