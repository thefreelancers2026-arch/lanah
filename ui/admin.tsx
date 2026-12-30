import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { createRoot } from "react-dom/client"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import {
  Package, ShoppingBag, TrendingUp, MessageSquare, Plus, Trash2, Edit3,
  Download, Upload, X, LogOut, ExternalLink, Check, Ban, RotateCcw
} from "lucide-react"
import { compressProductImage, blobToDataUrl } from "@/lib/compress-product-image"
import { CATEGORY_LABELS, type Product, type SizeOption } from "@/ui/products"

type Tab = "products" | "orders" | "sales" | "reviews"

type OrderRequest = {
  id: string
  reference: string
  customer_name: string
  whatsapp: string
  items: { productId?: string; name: string; size?: string; quantity: number; unitPrice?: number | null }[]
  custom_details?: string
  status: "new" | "contacted" | "confirmed" | "completed" | "cancelled"
  admin_note?: string
  created_at: string
}

type SaleItem = { productId?: string; name: string; size?: string; quantity: number; unitPrice: number }
type SaleRecord = {
  id: string
  request_id?: string | null
  customer_name: string
  customer_phone?: string
  items: SaleItem[]
  subtotal_inr: number
  adjustment_inr: number
  total_inr: number
  payment_method: "UPI" | "Bank Transfer" | "Cash" | "COD" | "Card"
  payment_status: "paid" | "pending" | "partial" | "refunded"
  sale_status: "recorded" | "void"
  notes?: string
  sold_at: string
}

type ReviewRow = {
  id: string
  name: string
  city?: string
  rating: number
  content: string
  status: "pending" | "approved" | "rejected"
  created_at: string
}

const inr = (n: number) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN")
const slugify = (s: string) =>
  "product-" + s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)

const getConfig = () => (window as unknown as { LANAH_CONFIG?: Record<string, string> }).LANAH_CONFIG || {}

function createSupabase(): SupabaseClient | null {
  const cfg = getConfig()
  if (cfg.supabaseUrl && cfg.supabasePublishableKey) {
    return createClient(cfg.supabaseUrl, cfg.supabasePublishableKey)
  }
  return null
}

function csvEscape(val: unknown) {
  const str = String(val ?? "")
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
}

function lastSixMonths() {
  const out: { key: string; label: string }[] = []
  const now = new Date()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    out.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-IN", { month: "short" })
    })
  }
  return out
}

function AdminApp() {
  const supabase = useMemo(() => createSupabase(), [])
  const isRemote = Boolean(supabase)
  const [authReady, setAuthReady] = useState(!isRemote)
  const [authedEmail, setAuthedEmail] = useState<string | null>(isRemote ? null : "local-preview")
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [authError, setAuthError] = useState("")
  const [authBusy, setAuthBusy] = useState(false)

  const [tab, setTab] = useState<Tab>("products")
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)

  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<OrderRequest[]>([])
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [reviews, setReviews] = useState<ReviewRow[]>([])

  // Product filters & modal
  const [prodSearch, setProdSearch] = useState("")
  const [prodCat, setProdCat] = useState("all")
  const [prodStatus, setProdStatus] = useState("all")
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [pendingImages, setPendingImages] = useState<{ full: Blob; thumbnail: Blob; previewUrl: string } | null>(null)
  const prodDialogRef = useRef<HTMLDialogElement>(null)

  // Order filters
  const [orderStatusFilter, setOrderStatusFilter] = useState("all")

  // Sales filters & modal
  const [saleSearch, setSaleSearch] = useState("")
  const [saleMonth, setSaleMonth] = useState("")
  const [editingSale, setEditingSale] = useState<Omit<SaleRecord, "id"> & { id?: string } | null>(null)
  const saleDialogRef = useRef<HTMLDialogElement>(null)

  const flash = (msg: string, isErr = false) => {
    if (isErr) { setError(msg); setNotice("") }
    else { setNotice(msg); setError("") }
  }

  // Supabase auth session check
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session?.user) {
        const { data: member } = await supabase.from("admin_members").select("email").eq("user_id", data.session.user.id).maybeSingle()
        if (member) setAuthedEmail(member.email)
        else { await supabase.auth.signOut(); setAuthError("This account is not authorized as an admin.") }
      }
      setAuthReady(true)
    })
  }, [supabase])

  const loadAll = async () => {
    setLoading(true)
    setError("")
    try {
      if (supabase) {
        const [p, o, s, r] = await Promise.all([
          supabase.from("products").select("*").order("sort_order", { ascending: true }).order("name", { ascending: true }),
          supabase.from("order_requests").select("*").order("created_at", { ascending: false }),
          supabase.from("sales").select("*").order("sold_at", { ascending: false }),
          supabase.from("customer_reviews").select("*").order("created_at", { ascending: false })
        ])
        if (p.error) throw p.error
        setProducts((p.data || []) as Product[])
        setOrders((o.data || []) as OrderRequest[])
        setSales((s.data || []) as SaleRecord[])
        setReviews((r.data || []) as ReviewRow[])
      } else {
        const res = await fetch("/api/admin/state", { cache: "no-store" })
        if (!res.ok) throw new Error("Local preview API is unavailable. Run npm run preview.")
        const data = await res.json()
        setProducts(data.products || [])
        setOrders(data.orders || [])
        setSales(data.sales || [])
        setReviews(data.reviews || [])
      }
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not load admin data.", true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (authReady && authedEmail) loadAll()
  }, [authReady, authedEmail])

  const signIn = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setAuthBusy(true); setAuthError("")
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword })
      if (err) throw err
      const { data: member } = await supabase.from("admin_members").select("email").eq("user_id", data.user.id).maybeSingle()
      if (!member) {
        await supabase.auth.signOut()
        throw new Error("This account does not have admin access.")
      }
      setAuthedEmail(member.email)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed.")
    } finally {
      setAuthBusy(false)
    }
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setAuthedEmail(null)
  }

  // ---- Products CRUD ----
  const openNewProduct = () => {
    setPendingImages(null)
    setEditingProduct({
      id: "",
      category: "earrings",
      name: "",
      description: "",
      alt: "",
      image: "images/optimized/products/molten-hoops.webp",
      thumbnail: "images/optimized/products/molten-hoops-thumb.webp",
      price: 1200,
      price_is_sample: false,
      pricing_unit: "piece",
      size_options: [],
      status: "published",
      sort_order: (products.length + 1) * 1,
      featured_order: null
    })
    prodDialogRef.current?.showModal()
  }

  const openEditProduct = (p: Product) => {
    setPendingImages(null)
    setEditingProduct({ ...p, size_options: Array.isArray(p.size_options) ? p.size_options.map(s => ({ ...s })) : [] })
    prodDialogRef.current?.showModal()
  }

  const handleImagePick = async (file: File | undefined) => {
    if (!file) return
    try {
      const compressed = await compressProductImage(file)
      const previewUrl = await blobToDataUrl(compressed.thumbnail)
      setPendingImages({ full: compressed.full, thumbnail: compressed.thumbnail, previewUrl })
      flash(`Compressed to ${Math.round(compressed.fullBytes / 1024)} KB WebP (${compressed.width}×${compressed.height}).`)
    } catch (err) {
      flash(err instanceof Error ? err.message : "Image compression failed.", true)
    }
  }

  const saveProduct = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingProduct) return
    const isNew = !editingProduct.id
    const id = editingProduct.id || slugify(editingProduct.name || "piece-" + Date.now())
    if (!editingProduct.name.trim()) { flash("Enter a product name.", true); return }

    let imageUrl = editingProduct.image
    let thumbUrl = editingProduct.thumbnail
    try {
      if (pendingImages) {
        if (supabase) {
          const ts = Date.now()
          const fullPath = `${id}-${ts}.webp`
          const thumbPath = `${id}-${ts}-thumb.webp`
          const u1 = await supabase.storage.from("product-images").upload(fullPath, pendingImages.full, { contentType: "image/webp", upsert: true })
          if (u1.error) throw u1.error
          const u2 = await supabase.storage.from("product-images").upload(thumbPath, pendingImages.thumbnail, { contentType: "image/webp", upsert: true })
          if (u2.error) throw u2.error
          imageUrl = supabase.storage.from("product-images").getPublicUrl(fullPath).data.publicUrl
          thumbUrl = supabase.storage.from("product-images").getPublicUrl(thumbPath).data.publicUrl
        } else {
          const [fullData, thumbData] = await Promise.all([blobToDataUrl(pendingImages.full), blobToDataUrl(pendingImages.thumbnail)])
          imageUrl = fullData
          thumbUrl = thumbData
        }
      }

      const sizes: SizeOption[] = (editingProduct.size_options || [])
        .filter(s => s.label.trim())
        .map((s, i) => ({
          id: s.id || `opt-${i + 1}`,
          label: s.label.trim(),
          price: Math.max(0, Number(s.price) || 0)
        }))

      const payload: Product = {
        ...editingProduct,
        id,
        name: editingProduct.name.trim(),
        alt: editingProduct.alt.trim() || `${editingProduct.name.trim()} by Lanah Jewels`,
        image: imageUrl,
        thumbnail: thumbUrl,
        size_options: sizes,
        price: sizes.length ? Math.min(...sizes.map(s => s.price)) : (editingProduct.price === null ? null : Number(editingProduct.price) || 0),
        sort_order: Number(editingProduct.sort_order) || 100,
        featured_order: editingProduct.featured_order ? Number(editingProduct.featured_order) : null
      }

      if (supabase) {
        const res = await supabase.from("products").upsert(payload).select().single()
        if (res.error) throw res.error
      } else {
        const res = await fetch("/api/admin/products", {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
        if (!res.ok) throw new Error("Failed to save product.")
      }
      prodDialogRef.current?.close()
      await loadAll()
      flash(`Saved "${payload.name}".`)
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not save product.", true)
    }
  }

  const deleteProduct = async (p: Product) => {
    if (!confirm(`Delete "${p.name}"? This cannot be undone.`)) return
    try {
      if (supabase) {
        const { error: err } = await supabase.from("products").delete().eq("id", p.id)
        if (err) throw err
      } else {
        await fetch(`/api/admin/products/${encodeURIComponent(p.id)}`, { method: "DELETE" })
      }
      await loadAll()
      flash(`Deleted "${p.name}".`)
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not delete product.", true)
    }
  }

  // ---- Orders ----
  const updateOrderStatus = async (order: OrderRequest, status: OrderRequest["status"]) => {
    try {
      if (supabase) {
        const { error: err } = await supabase.from("order_requests").update({ status }).eq("id", order.id)
        if (err) throw err
      } else {
        await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status })
        })
      }
      await loadAll()
      flash(`Updated ${order.reference} to ${status}.`)
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not update order.", true)
    }
  }

  const deleteOrder = async (order: OrderRequest) => {
    if (!confirm(`Remove enquiry ${order.reference}?`)) return
    try {
      if (supabase) {
        const { error: err } = await supabase.from("order_requests").delete().eq("id", order.id)
        if (err) throw err
      } else {
        await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, { method: "DELETE" })
      }
      await loadAll()
      flash(`Removed ${order.reference}.`)
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not remove order.", true)
    }
  }

  // ---- Sales ----
  const openSaleFromOrder = (order: OrderRequest) => {
    const items: SaleItem[] = order.items.map(i => {
      const matched = products.find(p => p.id === i.productId)
      return {
        productId: i.productId || matched?.id || "",
        name: i.name,
        size: i.size || "",
        quantity: Number(i.quantity) || 1,
        unitPrice: Number(i.unitPrice) || Number(matched?.price) || 0
      }
    })
    const subtotal = items.reduce((s, it) => s + it.quantity * it.unitPrice, 0)
    setEditingSale({
      request_id: order.id,
      customer_name: order.customer_name,
      customer_phone: order.whatsapp,
      items,
      subtotal_inr: subtotal,
      adjustment_inr: 0,
      total_inr: subtotal,
      payment_method: "UPI",
      payment_status: "paid",
      sale_status: "recorded",
      notes: order.custom_details || `From enquiry ${order.reference}`,
      sold_at: new Date().toISOString().slice(0, 10)
    })
    setTab("sales")
    setTimeout(() => saleDialogRef.current?.showModal(), 20)
  }

  const openNewSale = () => {
    const first = products[0]
    const price = Number(first?.price) || 0
    setEditingSale({
      request_id: null,
      customer_name: "",
      customer_phone: "",
      items: [{ productId: first?.id || "", name: first?.name || "", size: "", quantity: 1, unitPrice: price }],
      subtotal_inr: price,
      adjustment_inr: 0,
      total_inr: price,
      payment_method: "UPI",
      payment_status: "paid",
      sale_status: "recorded",
      notes: "",
      sold_at: new Date().toISOString().slice(0, 10)
    })
    saleDialogRef.current?.showModal()
  }

  const saveSale = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingSale) return
    const items = editingSale.items.filter(i => i.name.trim() && i.quantity > 0)
    if (!editingSale.customer_name.trim() || !items.length) {
      flash("Customer name and at least one item are required.", true)
      return
    }
    const subtotal = items.reduce((s, it) => s + it.quantity * (Number(it.unitPrice) || 0), 0)
    const adjustment = Number(editingSale.adjustment_inr) || 0
    const total = Math.max(0, subtotal + adjustment)
    const payload = {
      ...editingSale,
      customer_name: editingSale.customer_name.trim(),
      items,
      subtotal_inr: subtotal,
      adjustment_inr: adjustment,
      total_inr: total,
      sold_at: new Date(editingSale.sold_at + "T12:00:00").toISOString()
    }
    try {
      if (supabase) {
        const res = await supabase.from("sales").insert(payload).select().single()
        if (res.error) throw res.error
        if (payload.request_id) {
          await supabase.from("order_requests").update({ status: "completed" }).eq("id", payload.request_id)
        }
      } else {
        const res = await fetch("/api/admin/sales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
        if (!res.ok) throw new Error("Failed to record sale.")
      }
      saleDialogRef.current?.close()
      await loadAll()
      flash(`Recorded sale for ${payload.customer_name} (${inr(total)}).`)
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not record sale.", true)
    }
  }

  const toggleVoidSale = async (sale: SaleRecord) => {
    const next = sale.sale_status === "void" ? "recorded" : "void"
    try {
      if (supabase) {
        const { error: err } = await supabase.from("sales").update({ sale_status: next }).eq("id", sale.id)
        if (err) throw err
      } else {
        await fetch(`/api/admin/sales/${encodeURIComponent(sale.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sale_status: next })
        })
      }
      await loadAll()
      flash(next === "void" ? "Sale marked void (kept in history)." : "Sale restored.")
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not update sale.", true)
    }
  }

  const exportSalesCsv = () => {
    const header = ["Date", "Customer", "Phone", "Items", "Subtotal INR", "Adjustment INR", "Total INR", "Payment Method", "Payment Status", "Status", "Notes"]
    const rows = sales.map(s => [
      s.sold_at.slice(0, 10),
      s.customer_name,
      s.customer_phone || "",
      s.items.map(i => `${i.name}${i.size ? ` (${i.size})` : ""} x${i.quantity}`).join("; "),
      s.subtotal_inr,
      s.adjustment_inr,
      s.total_inr,
      s.payment_method,
      s.payment_status,
      s.sale_status,
      s.notes || ""
    ])
    const csv = [header, ...rows].map(r => r.map(csvEscape).join(",")).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `lanah-jewels-sales-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // ---- Reviews ----
  const updateReview = async (id: string, status: ReviewRow["status"]) => {
    try {
      if (supabase) {
        const { error: err } = await supabase.from("customer_reviews").update({ status }).eq("id", id)
        if (err) throw err
      } else {
        await fetch(`/api/admin/reviews/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status })
        })
      }
      await loadAll()
      flash(`Review marked ${status}.`)
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not update review.", true)
    }
  }

  const deleteReview = async (id: string) => {
    if (!confirm("Delete this review?")) return
    try {
      if (supabase) {
        const { error: err } = await supabase.from("customer_reviews").delete().eq("id", id)
        if (err) throw err
      } else {
        await fetch(`/api/admin/reviews/${encodeURIComponent(id)}`, { method: "DELETE" })
      }
      await loadAll()
      flash("Review deleted.")
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not delete review.", true)
    }
  }

  // ---- Derived metrics ----
  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase()
    return products.filter(p => {
      if (prodCat !== "all" && p.category !== prodCat) return false
      if (prodStatus !== "all" && p.status !== prodStatus) return false
      if (!q) return true
      return `${p.name} ${p.description} ${CATEGORY_LABELS[p.category] || ""}`.toLowerCase().includes(q)
    })
  }, [products, prodSearch, prodCat, prodStatus])

  const filteredOrders = useMemo(
    () => orders.filter(o => orderStatusFilter === "all" || o.status === orderStatusFilter),
    [orders, orderStatusFilter]
  )

  const filteredSales = useMemo(() => {
    const q = saleSearch.trim().toLowerCase()
    return sales.filter(s => {
      if (saleMonth && !s.sold_at.startsWith(saleMonth)) return false
      if (!q) return true
      return `${s.customer_name} ${s.customer_phone || ""} ${s.items.map(i => i.name).join(" ")}`.toLowerCase().includes(q)
    })
  }, [sales, saleMonth, saleSearch])

  const activeSales = useMemo(() => sales.filter(s => s.sale_status === "recorded"), [sales])
  const totalRevenue = activeSales.reduce((s, x) => s + Number(x.total_inr || 0), 0)
  const totalPieces = activeSales.reduce((s, x) => s + x.items.reduce((a, b) => a + (Number(b.quantity) || 0), 0), 0)
  const avgSale = activeSales.length ? totalRevenue / activeSales.length : 0

  const months = useMemo(() => lastSixMonths(), [])
  const monthlyTotals = useMemo(() => {
    const map: Record<string, number> = {}
    for (const s of activeSales) {
      const k = s.sold_at.slice(0, 7)
      map[k] = (map[k] || 0) + Number(s.total_inr || 0)
    }
    const max = Math.max(1, ...months.map(m => map[m.key] || 0))
    return months.map(m => ({ ...m, total: map[m.key] || 0, pct: Math.round(((map[m.key] || 0) / max) * 100) }))
  }, [activeSales, months])

  const topPieces = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; rev: number }>()
    for (const s of activeSales) {
      for (const i of s.items) {
        const cur = map.get(i.name) || { name: i.name, qty: 0, rev: 0 }
        cur.qty += Number(i.quantity) || 0
        cur.rev += (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0)
        map.set(i.name, cur)
      }
    }
    return [...map.values()].sort((a, b) => b.rev - a.rev).slice(0, 5)
  }, [activeSales])

  const newOrdersCount = orders.filter(o => o.status === "new").length
  const pendingReviewsCount = reviews.filter(r => r.status === "pending").length

  if (!authReady) return <div className="adm-auth-shell"><p>Checking session…</p></div>
  if (!authedEmail) {
    return (
      <div className="adm-auth-shell">
        <form className="adm-auth-card" onSubmit={signIn}>
          <div className="adm-brand"><img src="images/optimized/lanah-mark.svg" alt="" width="36" height="36" /><div>Lanah<span>Admin Studio</span></div></div>
          <h1>Sign in</h1>
          <p>Manage Lanah Jewels products, enquiries, sales, and reviews.</p>
          {authError && <div className="adm-notice is-error">{authError}</div>}
          <div className="adm-field">
            <label htmlFor="adm-email">Email</label>
            <input id="adm-email" className="adm-input" type="email" required value={loginEmail} onChange={e => setLoginEmail(e.target.value)} />
          </div>
          <div className="adm-field">
            <label htmlFor="adm-pass">Password</label>
            <input id="adm-pass" className="adm-input" type="password" required value={loginPassword} onChange={e => setLoginPassword(e.target.value)} />
          </div>
          <button type="submit" className="adm-btn" style={{ width: "100%" }} disabled={authBusy}>
            {authBusy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="adm-shell">
      <header className="adm-header">
        <div className="adm-header-inner">
          <div className="adm-brand"><img src="images/optimized/lanah-mark.svg" alt="" width="36" height="36" /><div>Lanah<span>Products &amp; Sales</span></div></div>
          <nav className="adm-tabs" aria-label="Admin sections">
            <button type="button" className={`adm-tab ${tab === "products" ? "is-active" : ""}`} onClick={() => setTab("products")}>
              <Package size={15} /> Products <span className="adm-badge">{products.length}</span>
            </button>
            <button type="button" className={`adm-tab ${tab === "orders" ? "is-active" : ""}`} onClick={() => setTab("orders")}>
              <ShoppingBag size={15} /> Enquiries {newOrdersCount > 0 && <span className="adm-badge">{newOrdersCount}</span>}
            </button>
            <button type="button" className={`adm-tab ${tab === "sales" ? "is-active" : ""}`} onClick={() => setTab("sales")}>
              <TrendingUp size={15} /> Sales <span className="adm-badge">{activeSales.length}</span>
            </button>
            <button type="button" className={`adm-tab ${tab === "reviews" ? "is-active" : ""}`} onClick={() => setTab("reviews")}>
              <MessageSquare size={15} /> Reviews {pendingReviewsCount > 0 && <span className="adm-badge">{pendingReviewsCount}</span>}
            </button>
          </nav>
          <div className="adm-header-actions">
            <span className="adm-mode-pill">{isRemote ? "Supabase Live" : "Local Preview"}</span>
            <a className="adm-btn adm-btn-secondary adm-btn-sm" href="products.html" target="_blank" rel="noreferrer">
              <ExternalLink size={14} /> Store
            </a>
            {isRemote && (
              <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={signOut}>
                <LogOut size={14} /> Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="adm-main">
        {notice && <div className="adm-notice">{notice}</div>}
        {error && <div className="adm-notice is-error">{error}</div>}
        {loading && <p style={{ color: "var(--muted)" }}>Loading…</p>}

        {/* PRODUCTS TAB */}
        {!loading && tab === "products" && (
          <section>
            <div className="adm-toolbar">
              <div>
                <h1>Products</h1>
                <p className="adm-toolbar-sub">Add, edit, price, size, feature, or archive your curated jewellery pieces.</p>
              </div>
              <div className="adm-controls">
                <input className="adm-input" placeholder="Search pieces…" value={prodSearch} onChange={e => setProdSearch(e.target.value)} />
                <select className="adm-select" value={prodCat} onChange={e => setProdCat(e.target.value)}>
                  <option value="all">All categories</option>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select className="adm-select" value={prodStatus} onChange={e => setProdStatus(e.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
                <button type="button" className="adm-btn" onClick={openNewProduct}>
                  <Plus size={15} /> Add piece
                </button>
              </div>
            </div>

            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Piece</th><th>Category</th><th>Price</th><th>Featured</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredProducts.map(p => (
                    <tr key={p.id}>
                      <td>
                        <div className="adm-prod-cell">
                          <img className="adm-prod-thumb" src={p.thumbnail || p.image} alt="" />
                          <div>
                            <div style={{ fontWeight: 600 }}>{p.name}</div>
                            <div style={{ fontSize: 12, color: "var(--muted)" }}>
                              {p.size_options?.length ? `${p.size_options.length} sizes` : `per ${p.pricing_unit || "piece"}`}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{CATEGORY_LABELS[p.category] || p.category}</td>
                      <td style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                        {p.size_options?.length
                          ? `From ${inr(Math.min(...p.size_options.map(s => s.price)))}`
                          : (p.price ? inr(p.price) : "—")}
                      </td>
                      <td>{p.featured_order ? `#${p.featured_order}` : "—"}</td>
                      <td><span className={`adm-status adm-status-${p.status}`}>{p.status}</span></td>
                      <td>
                        <div className="adm-row-actions">
                          <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => openEditProduct(p)}>
                            <Edit3 size={13} /> Edit
                          </button>
                          <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => deleteProduct(p)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!filteredProducts.length && <div className="adm-empty">No pieces match your filter.</div>}
            </div>
          </section>
        )}

        {/* ORDERS / ENQUIRIES TAB */}
        {!loading && tab === "orders" && (
          <section>
            <div className="adm-toolbar">
              <div>
                <h1>Orders &amp; Enquiries</h1>
                <p className="adm-toolbar-sub">Customer requests submitted from the storefront. Convert any confirmed order into a recorded sale.</p>
              </div>
              <div className="adm-controls">
                <select className="adm-select" value={orderStatusFilter} onChange={e => setOrderStatusFilter(e.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            {!filteredOrders.length ? (
              <div className="adm-empty">No order enquiries yet. Submissions from the website will appear here.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr><th>Ref</th><th>Customer</th><th>Requested Pieces</th><th>Status</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map(o => {
                      const waNum = o.whatsapp.replace(/\D/g, "")
                      return (
                        <tr key={o.id}>
                          <td style={{ fontWeight: 600 }}>{o.reference}<div style={{ fontSize: 11, color: "var(--muted)" }}>{o.created_at.slice(0, 10)}</div></td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{o.customer_name}</div>
                            <a style={{ fontSize: 12, color: "var(--accent)", textDecoration: "underline" }} href={`https://wa.me/${waNum.length === 10 ? "91" + waNum : waNum}`} target="_blank" rel="noreferrer">{o.whatsapp}</a>
                          </td>
                          <td>
                            {o.items.map((i, idx) => (
                              <div key={idx} style={{ fontSize: 12 }}>{i.name}{i.size ? ` (${i.size})` : ""} × {i.quantity}</div>
                            ))}
                            {o.custom_details && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>{o.custom_details}</div>}
                          </td>
                          <td>
                            <select className="adm-select" value={o.status} onChange={e => updateOrderStatus(o, e.target.value as OrderRequest["status"])}>
                              <option value="new">New</option>
                              <option value="contacted">Contacted</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </td>
                          <td>
                            <div className="adm-row-actions">
                              <button type="button" className="adm-btn adm-btn-sm" onClick={() => openSaleFromOrder(o)}>Record as Sale</button>
                              <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => deleteOrder(o)}><Trash2 size={13} /></button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* SALES TAB */}
        {!loading && tab === "sales" && (
          <section>
            <div className="adm-toolbar">
              <div>
                <h1>Sales</h1>
                <p className="adm-toolbar-sub">Permanent sales ledger in INR. Track revenue, best sellers, and export CSV anytime.</p>
              </div>
              <div className="adm-controls">
                <button type="button" className="adm-btn adm-btn-secondary" onClick={exportSalesCsv}>
                  <Download size={15} /> Export CSV
                </button>
                <button type="button" className="adm-btn" onClick={openNewSale}>
                  <Plus size={15} /> Record sale
                </button>
              </div>
            </div>

            <div className="adm-kpis">
              <div className="adm-kpi"><div className="adm-kpi-label">Total Revenue</div><div className="adm-kpi-value">{inr(totalRevenue)}</div></div>
              <div className="adm-kpi"><div className="adm-kpi-label">Recorded Sales</div><div className="adm-kpi-value">{activeSales.length}</div></div>
              <div className="adm-kpi"><div className="adm-kpi-label">Pieces Sold</div><div className="adm-kpi-value">{totalPieces}</div></div>
              <div className="adm-kpi"><div className="adm-kpi-label">Average Order</div><div className="adm-kpi-value">{inr(avgSale)}</div></div>
            </div>

            <div className="adm-analytics">
              <div className="adm-panel">
                <h2>Last 6 Months Revenue</h2>
                <div className="adm-bars">
                  {monthlyTotals.map(m => (
                    <div className="adm-bar-col" key={m.key}>
                      <span className="adm-bar-val">{m.total > 0 ? inr(m.total) : "—"}</span>
                      <div className="adm-bar" style={{ height: `${Math.max(4, m.pct * 1.1)}px`, opacity: m.total > 0 ? 1 : 0.2 }} />
                      <span className="adm-bar-lbl">{m.label}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="adm-panel">
                <h2>Top-Selling Pieces</h2>
                {!topPieces.length ? (
                  <p style={{ fontSize: 13, color: "var(--muted)" }}>Record your first sale to see top performers.</p>
                ) : (
                  <div className="adm-top-list">
                    {topPieces.map(tp => (
                      <div className="adm-top-row" key={tp.name}>
                        <div><strong>{tp.name}</strong><div><span>{tp.qty} sold</span></div></div>
                        <strong>{inr(tp.rev)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="adm-toolbar" style={{ marginBottom: 14 }}>
              <div className="adm-controls">
                <input className="adm-input" placeholder="Search customer or piece…" value={saleSearch} onChange={e => setSaleSearch(e.target.value)} />
                <input className="adm-input" type="month" value={saleMonth} onChange={e => setSaleMonth(e.target.value)} />
                {saleMonth && <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => setSaleMonth("")}>Clear month</button>}
              </div>
            </div>

            {!filteredSales.length ? (
              <div className="adm-empty">No sales recorded yet. Click “Record sale” to log a WhatsApp or walk-in order.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {filteredSales.map(s => (
                      <tr key={s.id} style={{ opacity: s.sale_status === "void" ? 0.6 : 1 }}>
                        <td>{s.sold_at.slice(0, 10)}</td>
                        <td><div style={{ fontWeight: 600 }}>{s.customer_name}</div><div style={{ fontSize: 12, color: "var(--muted)" }}>{s.customer_phone}</div></td>
                        <td>{s.items.map((i, idx) => <div key={idx} style={{ fontSize: 12 }}>{i.name}{i.size ? ` (${i.size})` : ""} × {i.quantity}</div>)}</td>
                        <td style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{inr(s.total_inr)}</td>
                        <td><div style={{ fontSize: 12 }}>{s.payment_method}</div><span className={`adm-status adm-status-${s.payment_status}`}>{s.payment_status}</span></td>
                        <td><span className={`adm-status adm-status-${s.sale_status}`}>{s.sale_status}</span></td>
                        <td>
                          <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => toggleVoidSale(s)}>
                            {s.sale_status === "void" ? <><RotateCcw size={13} /> Restore</> : <><Ban size={13} /> Void</>}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* REVIEWS TAB */}
        {!loading && tab === "reviews" && (
          <section>
            <div className="adm-toolbar">
              <div>
                <h1>Reviews</h1>
                <p className="adm-toolbar-sub">Approve genuine customer stories before they appear on the homepage.</p>
              </div>
            </div>
            {!reviews.length ? (
              <div className="adm-empty">No customer reviews submitted yet.</div>
            ) : (
              <div className="adm-review-grid">
                {reviews.map(r => (
                  <article className="adm-review-card" key={r.id}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>{r.name}{r.city ? ` · ${r.city}` : ""}</strong>
                      <span className={`adm-status adm-status-${r.status}`}>{r.status}</span>
                    </div>
                    <div style={{ color: "var(--accent)", fontSize: 13 }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</div>
                    <p>“{r.content}”</p>
                    <div className="adm-row-actions">
                      {r.status !== "approved" && <button type="button" className="adm-btn adm-btn-sm" onClick={() => updateReview(r.id, "approved")}><Check size={13} /> Approve</button>}
                      {r.status !== "rejected" && <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => updateReview(r.id, "rejected")}>Reject</button>}
                      <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => deleteReview(r.id)}><Trash2 size={13} /></button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* PRODUCT EDIT DIALOG */}
      <dialog ref={prodDialogRef} className="adm-dialog" aria-labelledby="prod-dlg-title">
        <div className="adm-dialog-head">
          <h2 id="prod-dlg-title">{editingProduct?.id ? "Edit piece" : "Add piece"}</h2>
          <button type="button" className="adm-close" onClick={() => prodDialogRef.current?.close()} aria-label="Close"><X size={20} /></button>
        </div>
        {editingProduct && (
          <form onSubmit={saveProduct}>
            <div className="adm-field">
              <label>Photo (compressed to WebP automatically)</label>
              <div className="adm-upload-box">
                <img className="adm-upload-preview" src={pendingImages?.previewUrl || editingProduct.thumbnail || editingProduct.image} alt="" />
                <label className="adm-btn adm-btn-secondary adm-btn-sm" style={{ cursor: "pointer" }}>
                  <Upload size={14} /> Choose photo
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={e => handleImagePick(e.target.files?.[0])} />
                </label>
              </div>
            </div>
            <div className="adm-field-grid">
              <div className="adm-field">
                <label htmlFor="p-name">Name</label>
                <input id="p-name" className="adm-input" required value={editingProduct.name} onChange={e => setEditingProduct({ ...editingProduct, name: e.target.value })} />
              </div>
              <div className="adm-field">
                <label htmlFor="p-cat">Category</label>
                <select id="p-cat" className="adm-select" value={editingProduct.category} onChange={e => setEditingProduct({ ...editingProduct, category: e.target.value })}>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
            <div className="adm-field">
              <label htmlFor="p-desc">Description</label>
              <textarea id="p-desc" className="adm-textarea" value={editingProduct.description} onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })} />
            </div>
            <div className="adm-field-grid">
              <div className="adm-field">
                <label htmlFor="p-price">Base Price (INR)</label>
                <input id="p-price" className="adm-input" type="number" min="0" value={editingProduct.price ?? ""} onChange={e => setEditingProduct({ ...editingProduct, price: e.target.value ? Number(e.target.value) : null })} />
              </div>
              <div className="adm-field">
                <label htmlFor="p-unit">Unit</label>
                <select id="p-unit" className="adm-select" value={editingProduct.pricing_unit || "piece"} onChange={e => setEditingProduct({ ...editingProduct, pricing_unit: e.target.value })}>
                  <option value="piece">piece</option>
                  <option value="pair">pair</option>
                  <option value="set">set</option>
                </select>
              </div>
            </div>
            <div className="adm-field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label>Optional Sizes / Lengths</label>
                <button
                  type="button"
                  className="adm-btn adm-btn-secondary adm-btn-sm"
                  onClick={() => setEditingProduct({
                    ...editingProduct,
                    size_options: [...(editingProduct.size_options || []), { id: "s-" + Date.now(), label: "", price: Number(editingProduct.price) || 0 }]
                  })}
                >
                  <Plus size={13} /> Add size
                </button>
              </div>
              {(editingProduct.size_options || []).map((opt, idx) => (
                <div className="adm-size-row" key={opt.id || idx}>
                  <input className="adm-input" placeholder="e.g. 16 in / Size 2.6" value={opt.label} onChange={e => {
                    const next = [...(editingProduct.size_options || [])]
                    next[idx] = { ...opt, label: e.target.value }
                    setEditingProduct({ ...editingProduct, size_options: next })
                  }} />
                  <input className="adm-input" type="number" min="0" placeholder="Price" value={opt.price} onChange={e => {
                    const next = [...(editingProduct.size_options || [])]
                    next[idx] = { ...opt, price: Number(e.target.value) || 0 }
                    setEditingProduct({ ...editingProduct, size_options: next })
                  }} />
                  <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => {
                    const next = (editingProduct.size_options || []).filter((_, i) => i !== idx)
                    setEditingProduct({ ...editingProduct, size_options: next })
                  }}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
            <div className="adm-field-grid">
              <div className="adm-field">
                <label htmlFor="p-status">Status</label>
                <select id="p-status" className="adm-select" value={editingProduct.status} onChange={e => setEditingProduct({ ...editingProduct, status: e.target.value })}>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="adm-field">
                <label htmlFor="p-feat">Homepage feature rank (optional)</label>
                <input id="p-feat" className="adm-input" type="number" min="1" placeholder="1, 2, 3…" value={editingProduct.featured_order ?? ""} onChange={e => setEditingProduct({ ...editingProduct, featured_order: e.target.value ? Number(e.target.value) : null })} />
              </div>
            </div>
            <div className="adm-dialog-foot">
              <button type="button" className="adm-btn adm-btn-secondary" onClick={() => prodDialogRef.current?.close()}>Cancel</button>
              <button type="submit" className="adm-btn">Save piece</button>
            </div>
          </form>
        )}
      </dialog>

      {/* RECORD SALE DIALOG */}
      <dialog ref={saleDialogRef} className="adm-dialog" aria-labelledby="sale-dlg-title">
        <div className="adm-dialog-head">
          <h2 id="sale-dlg-title">Record sale</h2>
          <button type="button" className="adm-close" onClick={() => saleDialogRef.current?.close()} aria-label="Close"><X size={20} /></button>
        </div>
        {editingSale && (
          <form onSubmit={saveSale}>
            <div className="adm-field-grid">
              <div className="adm-field">
                <label htmlFor="s-cust">Customer name</label>
                <input id="s-cust" className="adm-input" required value={editingSale.customer_name} onChange={e => setEditingSale({ ...editingSale, customer_name: e.target.value })} />
              </div>
              <div className="adm-field">
                <label htmlFor="s-phone">Phone / WhatsApp</label>
                <input id="s-phone" className="adm-input" value={editingSale.customer_phone || ""} onChange={e => setEditingSale({ ...editingSale, customer_phone: e.target.value })} />
              </div>
            </div>
            <div className="adm-field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label>Sold items</label>
                <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => setEditingSale({
                  ...editingSale,
                  items: [...editingSale.items, { name: "", quantity: 1, unitPrice: 0 }]
                })}><Plus size={13} /> Add item</button>
              </div>
              {editingSale.items.map((item, idx) => (
                <div className="adm-sale-row" key={idx}>
                  <input className="adm-input" placeholder="Piece name" list="lnj-product-names" value={item.name} onChange={e => {
                    const matched = products.find(p => p.name === e.target.value)
                    const next = [...editingSale.items]
                    next[idx] = { ...item, name: e.target.value, productId: matched?.id || "", unitPrice: matched?.price || item.unitPrice }
                    setEditingSale({ ...editingSale, items: next })
                  }} />
                  <input className="adm-input" type="number" min="1" value={item.quantity} onChange={e => {
                    const next = [...editingSale.items]
                    next[idx] = { ...item, quantity: Math.max(1, Number(e.target.value) || 1) }
                    setEditingSale({ ...editingSale, items: next })
                  }} />
                  <input className="adm-input" type="number" min="0" placeholder="₹" value={item.unitPrice} onChange={e => {
                    const next = [...editingSale.items]
                    next[idx] = { ...item, unitPrice: Math.max(0, Number(e.target.value) || 0) }
                    setEditingSale({ ...editingSale, items: next })
                  }} />
                  <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => setEditingSale({
                    ...editingSale,
                    items: editingSale.items.filter((_, i) => i !== idx)
                  })}><Trash2 size={13} /></button>
                </div>
              ))}
              <datalist id="lnj-product-names">
                {products.map(p => <option key={p.id} value={p.name} />)}
              </datalist>
            </div>
            <div className="adm-field-grid">
              <div className="adm-field">
                <label htmlFor="s-adj">Adjustment / Discount / Shipping (₹)</label>
                <input id="s-adj" className="adm-input" type="number" value={editingSale.adjustment_inr} onChange={e => setEditingSale({ ...editingSale, adjustment_inr: Number(e.target.value) || 0 })} />
              </div>
              <div className="adm-field">
                <label htmlFor="s-date">Sale date</label>
                <input id="s-date" className="adm-input" type="date" value={editingSale.sold_at} onChange={e => setEditingSale({ ...editingSale, sold_at: e.target.value })} />
              </div>
            </div>
            <div className="adm-field-grid">
              <div className="adm-field">
                <label htmlFor="s-method">Payment method</label>
                <select id="s-method" className="adm-select" value={editingSale.payment_method} onChange={e => setEditingSale({ ...editingSale, payment_method: e.target.value as SaleRecord["payment_method"] })}>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="COD">COD</option>
                  <option value="Card">Card</option>
                </select>
              </div>
              <div className="adm-field">
                <label htmlFor="s-pay">Payment status</label>
                <select id="s-pay" className="adm-select" value={editingSale.payment_status} onChange={e => setEditingSale({ ...editingSale, payment_status: e.target.value as SaleRecord["payment_status"] })}>
                  <option value="paid">Paid</option>
                  <option value="partial">Partial</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>
            <div className="adm-field">
              <label htmlFor="s-notes">Notes</label>
              <textarea id="s-notes" className="adm-textarea" value={editingSale.notes || ""} onChange={e => setEditingSale({ ...editingSale, notes: e.target.value })} />
            </div>
            <div className="adm-dialog-foot">
              <strong style={{ marginRight: "auto", fontSize: 16 }}>
                Total: {inr(Math.max(0, editingSale.items.reduce((s, i) => s + i.quantity * (Number(i.unitPrice) || 0), 0) + (Number(editingSale.adjustment_inr) || 0)))}
              </strong>
              <button type="button" className="adm-btn adm-btn-secondary" onClick={() => saleDialogRef.current?.close()}>Cancel</button>
              <button type="submit" className="adm-btn">Save sale</button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  )
}

const rootEl = document.getElementById("admin-root")
if (rootEl) createRoot(rootEl).render(<AdminApp />)
