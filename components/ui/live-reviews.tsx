"use client"
import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, MessageSquareText, Star } from "lucide-react"

export interface ReviewItem {
  id: string
  name: string
  city?: string
  rating: number
  content: string
}

export function LiveReviews({ endpoint }: { endpoint?: string }) {
  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [loading, setLoading] = useState(Boolean(endpoint))
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (!endpoint || !endpoint.startsWith("/")) { setLoading(false); return }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    let mounted = true
    fetch(endpoint, { signal: controller.signal, cache: "no-store" })
      .then(async res => {
        if (!res.ok) return []
        const rows = await res.json()
        return Array.isArray(rows) ? rows : []
      })
      .then(rows => {
        if (!mounted) return
        const valid = rows.filter(
          (r: unknown): r is ReviewItem =>
            Boolean(r) &&
            typeof r === "object" &&
            typeof (r as ReviewItem).name === "string" &&
            typeof (r as ReviewItem).content === "string" &&
            Number.isInteger((r as ReviewItem).rating)
        )
        setReviews(valid)
      })
      .catch(() => {})
      .finally(() => { clearTimeout(timer); if (mounted) setLoading(false) })
    return () => { mounted = false; clearTimeout(timer); controller.abort() }
  }, [endpoint])

  const openFeedback = () => window.dispatchEvent(new CustomEvent("lanah:add-feedback"))
  const active = reviews[index % Math.max(1, reviews.length)]

  return (
    <section className="lnj-reviews" aria-labelledby="reviews-title">
      <div className="lnj-reviews-inner">
        <div className="lnj-reviews-intro">
          <h2 id="reviews-title">Customer love.</h2>
          <p>Real notes shared by people wearing Lanah Jewels every day. Every review is approved before it appears here.</p>
          <button type="button" className="lnj-primary-btn" onClick={openFeedback}>
            Share your experience
            <MessageSquareText size={16} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>

        <div className="lnj-review-stage">
          {loading ? (
            <div className="lnj-review-empty" aria-busy="true">
              <h3>Loading reviews…</h3>
              <p>Fetching approved customer notes.</p>
            </div>
          ) : !active ? (
            <div className="lnj-review-empty">
              <MessageSquareText size={28} strokeWidth={1.5} aria-hidden="true" />
              <h3>Be the first to share.</h3>
              <p>No reviews are published yet. If you’ve worn a piece from Lanah Jewels, we’d love to hear how it sparkles.</p>
            </div>
          ) : (
            <article className="lnj-review-card">
              <div className="lnj-review-top">
                <div className="lnj-stars" aria-label={`${active.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map(n => (
                    <Star key={n} size={16} fill={n <= active.rating ? "currentColor" : "none"} strokeWidth={1.6} aria-hidden="true" />
                  ))}
                </div>
                {reviews.length > 1 && (
                  <div className="lnj-review-controls">
                    <button type="button" aria-label="Previous review" onClick={() => setIndex(i => (i - 1 + reviews.length) % reviews.length)}>
                      <ChevronLeft size={16} />
                    </button>
                    <span>{(index % reviews.length) + 1} / {reviews.length}</span>
                    <button type="button" aria-label="Next review" onClick={() => setIndex(i => (i + 1) % reviews.length)}>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>
              <blockquote>“{active.content}”</blockquote>
              <div className="lnj-review-meta">
                <strong>{active.name}</strong>
                {active.city ? <span>{active.city}</span> : null}
              </div>
            </article>
          )}
        </div>
      </div>
    </section>
  )
}
