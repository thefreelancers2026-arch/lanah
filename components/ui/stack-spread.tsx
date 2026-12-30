"use client"

// Scroll-scattering jewellery lookbook for Lanah Jewels (adapted from StackSpread).
// Uses framer-motion (already installed), real Lanah product photos, blush-champagne palette,
// clickable piece links, reduced-motion support, and a clean non-overlapping mobile 2x4 grid.

import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
  useMotionValue,
  useSpring,
  useMotionValueEvent,
  type MotionValue,
} from "framer-motion"
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowRight, ChevronDown } from "lucide-react"
import { products as localProducts, type Product } from "@/ui/products"
import "@/ui/stack-spread.css"

const SCATTER_START = 0.1
const SCATTER_END = 0.88

const PARALLAX_X = 2.4
const PARALLAX_Y = 2.0
const PARALLAX_SPRING = { stiffness: 90, damping: 22, mass: 0.6 }
const parallaxDepth = (i: number, total: number) =>
  total <= 1 ? 1 : 0.55 + (i / (total - 1)) * 0.75

interface CardSlot {
  stackOffset: { x: number; y: number }
  stackRotate: number
  target: { x: number; y: number; rotate: number; scale: number; w: number; h: number }
  targetSm: { x: number; y: number }
  z: number
}

// 8 balanced slots: clustered deck at scroll=0 -> open frame around center copy at scroll=1
// Mobile (`targetSm`) forms a clean 2x4 grid leaving y=-14..+14dvh open for the center headline & CTA.
const CARD_SLOTS: CardSlot[] = [
  { stackOffset: { x: -8, y: -9 }, stackRotate: -16, target: { x: -25, y: -30, rotate: -2, scale: 0.92, w: 15, h: 24 }, targetSm: { x: -23, y: -36 }, z: 2 },
  { stackOffset: { x: 12, y: -9 }, stackRotate: 17, target: { x: 30, y: -28, rotate: 2, scale: 0.94, w: 16, h: 28 }, targetSm: { x: 23, y: -36 }, z: 3 },
  { stackOffset: { x: -14, y: 0 }, stackRotate: -5, target: { x: -37, y: 1, rotate: -1, scale: 0.96, w: 15, h: 29 }, targetSm: { x: -23, y: -21 }, z: 4 },
  { stackOffset: { x: 1, y: -10 }, stackRotate: -2, target: { x: 4, y: -33, rotate: 0, scale: 0.9, w: 17, h: 22 }, targetSm: { x: 23, y: -21 }, z: 5 },
  { stackOffset: { x: 15, y: 1 }, stackRotate: 6, target: { x: 37, y: 4, rotate: 1, scale: 0.94, w: 15, h: 29 }, targetSm: { x: -23, y: 21 }, z: 6 },
  { stackOffset: { x: -7, y: 9 }, stackRotate: 7, target: { x: -26, y: 31, rotate: 2, scale: 0.94, w: 16, h: 24 }, targetSm: { x: 23, y: 21 }, z: 7 },
  { stackOffset: { x: 7, y: 8 }, stackRotate: 3, target: { x: 3, y: 34, rotate: -1, scale: 0.92, w: 17, h: 22 }, targetSm: { x: -23, y: 36 }, z: 8 },
  { stackOffset: { x: 17, y: 11 }, stackRotate: -7, target: { x: 29, y: 31, rotate: 2, scale: 0.92, w: 15, h: 23 }, targetSm: { x: 23, y: 36 }, z: 9 },
]

function useResponsive() {
  const [isSmall, setIsSmall] = useState(false)
  useEffect(() => {
    const mqWidth = window.matchMedia("(max-width: 767px)")
    const mqCoarse = window.matchMedia("(pointer: coarse)")
    const read = () => setIsSmall(mqWidth.matches || mqCoarse.matches)
    read()
    mqWidth.addEventListener("change", read)
    mqCoarse.addEventListener("change", read)
    return () => {
      mqWidth.removeEventListener("change", read)
      mqCoarse.removeEventListener("change", read)
    }
  }, [])
  return isSmall
}

function usePointerParallax(active: boolean, enabled: boolean) {
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const x = useSpring(rawX, PARALLAX_SPRING)
  const y = useSpring(rawY, PARALLAX_SPRING)

  useEffect(() => {
    if (!enabled) return
    if (!active) {
      rawX.set(0)
      rawY.set(0)
      return
    }
    const onMove = (e: PointerEvent) => {
      rawX.set((e.clientX / window.innerWidth) * 2 - 1)
      rawY.set((e.clientY / window.innerHeight) * 2 - 1)
    }
    const onLeave = () => {
      rawX.set(0)
      rawY.set(0)
    }
    window.addEventListener("pointermove", onMove, { passive: true })
    document.addEventListener("pointerleave", onLeave)
    return () => {
      window.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerleave", onLeave)
    }
  }, [active, enabled, rawX, rawY])

  return { x, y }
}

function SpreadCard({
  product,
  slot,
  progress,
  reduce,
  isSmall,
  pointer,
  depth,
}: {
  product: Product
  slot: CardSlot
  progress: MotionValue<number>
  reduce: boolean
  isSmall: boolean
  pointer: { x: MotionValue<number>; y: MotionValue<number> }
  depth: number
}) {
  const stackRotate = reduce ? 0 : slot.stackRotate
  const endRotate = reduce || isSmall ? 0 : slot.target.rotate
  const endX = isSmall ? slot.targetSm.x : slot.target.x
  const endY = isSmall ? slot.targetSm.y : slot.target.y
  const stackScale = isSmall ? 0.78 : 0.82
  const restScale = isSmall ? 0.96 : slot.target.scale
  const unitY = isSmall ? "dvh" : "vh"

  const translate = useTransform(
    [progress, pointer.x, pointer.y],
    ([p, px, py]: number[]) => {
      const tx = slot.stackOffset.x + (endX - slot.stackOffset.x) * p
      const ty = slot.stackOffset.y + (endY - slot.stackOffset.y) * p
      const drift = depth * p
      const dx = tx - px * PARALLAX_X * drift
      const dy = ty - py * PARALLAX_Y * drift
      return `calc(-50% + ${dx}vw) calc(-50% + ${dy}${unitY})`
    }
  )
  const rotate = useTransform(progress, [0, 1], [stackRotate, endRotate])
  const scale = useTransform(progress, [0, 1], [stackScale, restScale])

  return (
    <motion.a
      href={`products.html#${product.id}`}
      className="lnj-spread-card"
      aria-label={`View ${product.name}`}
      style={{
        width: isSmall ? "40vw" : `${slot.target.w}vw`,
        height: isSmall ? "12.5dvh" : `${slot.target.h}vh`,
        maxWidth: isSmall ? "190px" : "280px",
        maxHeight: isSmall ? "120px" : "300px",
        zIndex: slot.z,
        translate,
        rotate,
        scale,
      }}
    >
      <div className="lnj-spread-face">
        <img
          src={isSmall ? (product.thumbnail || product.image) : (product.image || product.thumbnail)}
          alt={product.alt || product.name}
          draggable={false}
          loading="lazy"
          decoding="async"
        />
        <span className="lnj-spread-label">{product.name}</span>
      </div>
    </motion.a>
  )
}

export function StackSpread({ products = localProducts }: { products?: Product[] }) {
  const items = useMemo(() => {
    const published = products.filter(p => p.status === "published")
    if (!published.length) return []
    return CARD_SLOTS.map((_, i) => published[i % published.length])
  }, [products])

  const wrapRef = useRef<HTMLElement>(null)
  const reduce = useReducedMotion() === true
  const isSmall = useResponsive()

  const { scrollYProgress } = useScroll({
    target: wrapRef,
    offset: ["start start", "end end"],
  })

  const animatedProgress = useTransform(
    scrollYProgress,
    [0, SCATTER_START, SCATTER_END, 1],
    [0, 0, 1, 1]
  )
  const staticOne = useMotionValue(1)
  const progress = reduce ? staticOne : animatedProgress

  const [spread, setSpread] = useState(false)
  useMotionValueEvent(progress, "change", p => {
    setSpread(was => (was ? p > 0.96 : p >= 0.995))
  })

  const parallaxEnabled = !reduce && !isSmall
  const pointer = usePointerParallax(spread, parallaxEnabled)

  const copyOpacity = useTransform(progress, [0.22, 0.56], [0, 1])
  const copyScale = useTransform(progress, [0.22, 0.88], [0.88, 1])
  const hintOpacity = useTransform(progress, [0, SCATTER_START], [1, 0])

  if (!items.length) return null

  return (
    <section
      ref={wrapRef}
      className="lnj-spread-section"
      aria-labelledby="lookbook-title"
      style={{ height: reduce ? "100dvh" : isSmall ? "220dvh" : "290vh" }}
    >
      <div className="lnj-spread-sticky">
        <div className="lnj-spread-ambient" aria-hidden="true" />

        <motion.div
          className="lnj-spread-copy"
          style={{
            opacity: reduce ? 1 : copyOpacity,
            scale: reduce ? 1 : copyScale,
          }}
        >
          <p className="lnj-spread-kicker">The Lanah Edit</p>
          <h2 id="lookbook-title">
            Sparkle <span className="lnj-spread-mid">That</span> Stays.
          </h2>
          <p className="lnj-spread-sub">
            Anti-tarnish stainless steel pieces made to mix, stack, and wear every single day.
          </p>
          <a className="lnj-spread-cta" href="products.html">
            Explore all pieces
            <ArrowRight size={15} strokeWidth={1.8} aria-hidden="true" />
          </a>
        </motion.div>

        <div className="lnj-spread-stage">
          {items.map((product, i) => (
            <SpreadCard
              key={`${product.id}-${i}`}
              product={product}
              slot={CARD_SLOTS[i]}
              progress={progress}
              reduce={reduce}
              isSmall={isSmall}
              pointer={pointer}
              depth={parallaxEnabled ? parallaxDepth(i, items.length) : 0}
            />
          ))}
        </div>

        {!reduce && (
          <motion.div className="lnj-spread-hint" style={{ opacity: hintOpacity }} aria-hidden="true">
            <span>Scroll to explore</span>
            <ChevronDown size={16} strokeWidth={1.9} />
          </motion.div>
        )}
      </div>
    </section>
  )
}

export default StackSpread
