"use client"
import * as React from "react"
import { approach, baselineAt, beamTarget, drift, fitSize, hexToRgb, wordHeight } from "@/lib/beam"

export type FooterLink = { label: string; href?: string }
export type FooterColumn = { title: string; links: FooterLink[] }

const DEFAULT_COLUMNS: FooterColumn[] = [
  {
    title: "Explore",
    links: [
      { label: "The collection", href: "products.html" },
      { label: "Our story", href: "#about" },
      { label: "Customer love", href: "#reviews" },
      { label: "Instagram @lanah.jewels", href: "https://www.instagram.com/lanah.jewels/" }
    ]
  },
  {
    title: "Connect",
    links: [
      { label: "Gifting & curation", href: "#contact" },
      { label: "Share feedback", href: "#feedback-form" },
      { label: "Good to know", href: "#questions-title" },
      { label: "Privacy & customer info", href: "legal.html" },
      { label: "Back to top", href: "#home" }
    ]
  }
]

export default function BeamWordmarkFooter({
  wordmark = "LANAH",
  company = "Lanah Jewels",
  year = new Date().getFullYear(),
  columns = DEFAULT_COLUMNS,
  cut = 0.1,
  background = "#211811",
  ink = "#FDF8F2",
  muted = "#D8C3A8",
  accent = "#E8C98E",
  wordTop = "#C89B49",
  wordFoot = "#3B2B1C",
  fontSans = "'Cormorant Garamond', Georgia, serif",
  wordWeight = 600
}: {
  wordmark?: string
  company?: string
  year?: number
  columns?: FooterColumn[]
  cut?: number
  background?: string
  ink?: string
  muted?: string
  accent?: string
  wordTop?: string
  wordFoot?: string
  fontSans?: string
  wordWeight?: number
}) {
  const letters = React.useMemo(() => Array.from(wordmark), [wordmark])
  const rootRef = React.useRef<HTMLElement>(null)
  const innerRef = React.useRef<HTMLDivElement>(null)
  const [size, setSize] = React.useState(0)
  const [base, setBase] = React.useState(0.8)
  const [seen, setSeen] = React.useState(false)
  const [visible, setVisible] = React.useState(false)
  const [reduced, setReduced] = React.useState(false)
  const ptr = React.useRef({ u: 0.5, x: 0, y: 0, inside: false })

  React.useLayoutEffect(() => {
    const root = rootRef.current, inner = innerRef.current
    if (!root || !inner) return
    let frame = 0, alive = true
    const fit = () => {
      const box = inner.parentElement!
      const style = getComputedStyle(box)
      const target = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      inner.style.fontSize = "100px"
      const next = fitSize(inner.getBoundingClientRect().width, target, target * 0.42)
      inner.style.fontSize = next + "px"
      setSize(next)
      const ctx = document.createElement("canvas").getContext("2d")
      if (ctx) {
        ctx.font = wordWeight + " 100px " + fontSans
        const m = ctx.measureText(wordmark)
        setBase(baselineAt(m.fontBoundingBoxAscent, m.fontBoundingBoxDescent))
      }
      const rect = root.getBoundingClientRect()
      root.style.setProperty("--bwf-rw", rect.width + "px")
      root.style.setProperty("--bwf-rh", rect.height + "px")
      inner.querySelectorAll<HTMLElement>(".bwf-l").forEach(span => {
        let x = 0, y = 0, el: HTMLElement | null = span
        while (el && el !== root) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent as HTMLElement | null }
        span.style.setProperty("--bwf-x", x + "px")
        span.style.setProperty("--bwf-y", y + "px")
      })
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit) }
    fit()
    const observer = new ResizeObserver(schedule)
    observer.observe(root)
    document.fonts.ready.then(() => { if (alive) schedule() })
    return () => { alive = false; cancelAnimationFrame(frame); observer.disconnect() }
  }, [wordmark, fontSans, wordWeight])

  React.useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReduced(mq.matches)
    update()
    mq.addEventListener("change", update)
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
      if (entry.isIntersecting) setSeen(true)
    }, { threshold: 0.1 })
    if (rootRef.current) observer.observe(rootRef.current)
    return () => { observer.disconnect(); mq.removeEventListener("change", update) }
  }, [])

  React.useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (reduced || !visible) { root.style.setProperty("--bwf-g", "0"); return }
    let raf = 0, last = performance.now(), t = last / 1000, beam = 58, x = 0, y = 0, glow = 0
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt
      const p = ptr.current
      beam = approach(beam, p.inside ? beamTarget(p.u) * 0.75 + drift(t) * 0.25 : drift(t), 0.035, dt)
      x = approach(x, p.x, 0.16, dt); y = approach(y, p.y, 0.16, dt)
      glow = approach(glow, p.inside ? 1 : 0, 0.06, dt)
      root.style.setProperty("--bwf-b", beam.toFixed(2) + "%")
      root.style.setProperty("--bwf-px", x.toFixed(1) + "px")
      root.style.setProperty("--bwf-py", y.toFixed(1) + "px")
      root.style.setProperty("--bwf-g", glow.toFixed(3))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reduced, visible])

  const pointer = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === "touch" || reduced) return
    const rect = e.currentTarget.getBoundingClientRect()
    ptr.current = { x: e.clientX - rect.left, y: e.clientY - rect.top, u: (e.clientX - rect.left) / rect.width, inside: e.type !== "pointerleave" }
  }

  const follow = (e: React.MouseEvent<HTMLAnchorElement>, href?: string) => {
    if (href === "#feedback-form") {
      e.preventDefault()
      window.dispatchEvent(new CustomEvent("lanah:add-feedback"))
    }
  }

  const vars = {
    "--bwf-bg": background,
    "--bwf-ink": ink,
    "--bwf-muted": muted,
    "--bwf-acc": hexToRgb(accent),
    "--bwf-wt": wordTop,
    "--bwf-wf": wordFoot,
    "--bwf-sans": fontSans,
    "--bwf-ww": wordWeight,
    "--bwf-b": "58%",
    "--bwf-px": "50%",
    "--bwf-py": "50%",
    "--bwf-g": "0"
  } as React.CSSProperties

  return (
    <footer
      ref={rootRef}
      className="bwf"
      style={vars}
      data-in={seen || reduced ? "true" : "false"}
      onPointerMove={pointer}
      onPointerEnter={pointer}
      onPointerLeave={pointer}
    >
      <div className="bwf-rule" aria-hidden="true" />
      <div className="bwf-sky" aria-hidden="true"><div className="bwf-wash" /><div className="bwf-beam" /><div className="bwf-glow" /></div>
      <div className="bwf-inner">
        <div className="bwf-col">
          <p className="bwf-label">© {year} {company}</p>
          <p className="bwf-brand-line">Everyday sparkle.<br />Made to last.</p>
          <div className="bwf-credits">
            <p>Anti-tarnish stainless steel · <b>Calicut, Kerala</b></p>
            <p><a href="https://www.instagram.com/lanah.jewels/" target="_blank" rel="noopener noreferrer">@lanah.jewels</a> · <a href="mailto:hello@lanahjewels.in">hello@lanahjewels.in</a></p>
          </div>
        </div>
        {columns.map(col => (
          <nav className="bwf-col" aria-label={col.title} key={col.title}>
            <p className="bwf-label">{col.title}</p>
            <ul className="bwf-links">
              {col.links.map(link => (
                <li key={link.label}>
                  <a className="bwf-link" href={link.href || "#"} target={link.href?.startsWith("http") ? "_blank" : undefined} rel={link.href?.startsWith("http") ? "noopener noreferrer" : undefined} onClick={e => follow(e, link.href)}>
                    <span>{link.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="bwf-word" style={{ height: size ? wordHeight(size, base, cut) : "22vw" }}>
        <span className="lnj-sr">{wordmark}</span>
        <div className="bwf-word-box">
          <div ref={innerRef} className="bwf-word-in" aria-hidden="true">
            {letters.map((char, i) => (
              <span className="bwf-lw" key={i} style={{ "--bwf-d": 150 + i * 60 + "ms" } as React.CSSProperties}>
                <span className="bwf-l">{char === " " ? "\u00a0" : char}</span>
              </span>
            ))}
          </div>
        </div>
        <div className="bwf-foot" aria-hidden="true" />
      </div>
    </footer>
  )
}
