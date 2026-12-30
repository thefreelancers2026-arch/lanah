"use client"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { Star, X } from "lucide-react"

export function FeedbackForm({ endpoint = "" }: { endpoint?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const retryRef = useRef({ payload: "", key: "" })
  const [name, setName] = useState("")
  const [city, setCity] = useState("")
  const [rating, setRating] = useState(5)
  const [content, setContent] = useState("")
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState("")
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const open = () => { setStatus(""); setError(false); if (!dialog.open) dialog.showModal() }
    window.addEventListener("lanah:add-feedback", open)
    return () => { window.removeEventListener("lanah:add-feedback", open); dialog.close() }
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(false)
    setStatus("")
    if (!name.trim()) { setError(true); setStatus("Enter your name."); return }
    if (!city.trim()) { setError(true); setStatus("Enter your city."); return }
    if (!content.trim()) { setError(true); setStatus("Share a short note about your piece."); return }
    if (website.trim()) { setWebsite(""); setError(true); setStatus("Please submit again without autofilling hidden fields."); return }
    if (!consent) { setError(true); setStatus("Please agree to publication after review."); return }

    if (!endpoint) {
      setError(false)
      setStatus("Review submissions will open once the live store API is connected.")
      return
    }

    const serialized = JSON.stringify({
      name: name.trim(),
      city: city.trim(),
      rating,
      content: content.trim(),
      consentToPublish: true,
      website
    })
    if (retryRef.current.payload !== serialized || !retryRef.current.key) {
      retryRef.current = {
        payload: serialized,
        key: crypto?.randomUUID?.() || "00000000-0000-4000-8000-" + Date.now().toString().padStart(12, "0").slice(-12)
      }
    }

    setBusy(true)
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": retryRef.current.key },
        body: serialized
      })
      if (!res.ok) {
        if (res.status === 404 || res.status === 405 || res.status === 503) {
          setStatus("Review submissions will open once the live store API is connected.")
          return
        }
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || "Could not submit your review right now.")
      }
      setStatus("Thank you! Your review has been sent for approval.")
      setName(""); setCity(""); setContent(""); setRating(5); setConsent(false)
      retryRef.current = { payload: "", key: "" }
    } catch (err) {
      setError(true)
      setStatus(err instanceof Error ? err.message : "Could not reach the server.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      id="feedback-dialog"
      className="lnj-feedback-dialog"
      aria-labelledby="feedback-dialog-title"
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}
    >
      <button type="button" className="lnj-feedback-close" aria-label="Close feedback" onClick={() => dialogRef.current?.close()}>
        <X size={20} aria-hidden="true" />
      </button>
      <div className="lnj-feedback-heading">
        <h2 id="feedback-dialog-title">Share your story.</h2>
        <p>Tell us how you styled your Lanah Jewels piece.</p>
      </div>
      <form className="lnj-feedback-form" onSubmit={submit}>
        <div aria-hidden="true" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>
          <label htmlFor="fb-web">Leave empty</label>
          <input id="fb-web" name="website" value={website} onChange={e => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" />
        </div>
        <div className="lnj-feedback-fields">
          <div>
            <label htmlFor="fb-name">Your name</label>
            <input id="fb-name" maxLength={80} required value={name} onChange={e => setName(e.target.value)} disabled={busy} />
          </div>
          <fieldset>
            <legend>Your rating</legend>
            <div className="lnj-rating-input">
              {[1, 2, 3, 4, 5].map(val => (
                <label key={val} className={val <= rating ? "is-selected" : ""}>
                  <input type="radio" name="rating" value={val} checked={rating === val} onChange={() => setRating(val)} disabled={busy} />
                  <Star size={22} fill={val <= rating ? "currentColor" : "none"} strokeWidth={1.6} aria-hidden="true" />
                  <span className="lnj-sr">{val} stars</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <label htmlFor="fb-city">Your city</label>
        <input id="fb-city" maxLength={80} required value={city} onChange={e => setCity(e.target.value)} placeholder="e.g. Calicut, Kochi, Bengaluru" disabled={busy} />
        <label htmlFor="fb-content">Your note</label>
        <textarea id="fb-content" maxLength={1200} required value={content} onChange={e => setContent(e.target.value)} placeholder="How was the sparkle, comfort, and packaging?" disabled={busy} />
        <label className="lnj-feedback-consent">
          <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={busy} required />
          <span>I agree my name, city, rating, and note may be published after review.</span>
        </label>
        <button type="submit" className="lnj-primary-btn" disabled={busy}>
          {busy ? "Sending…" : "Submit review"}
        </button>
        <p className={"lnj-feedback-status" + (error ? " is-error" : "")} role="status" aria-live="polite">{status}</p>
      </form>
    </dialog>
  )
}
