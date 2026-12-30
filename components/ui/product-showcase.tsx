"use client"
import { useEffect, useMemo, useRef, useState } from "react"
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel"
import Autoplay from "embla-carousel-autoplay"
import { useInView } from "framer-motion"
import { useReducedMotion } from "@/lib/use-reduced-motion"
import { LayoutGrid, ArrowUpRight } from "lucide-react"
import { products as localProducts, type Product } from "@/ui/products"
import "@/ui/product-showcase.css"

const formatINR = (value: number) => "₹" + Number(value || 0).toLocaleString("en-IN")

function ProductPrice({ product }: { product: Product }) {
  const sizes = Array.isArray(product.size_options) ? product.size_options : []
  const minPrice = sizes.length
    ? Math.min(...sizes.map(o => Number(o.price) || 0))
    : Number(product.price) || null
  if (!minPrice) return null
  return (
    <div className="showcase-price-row">
      <span>
        {sizes.length ? "From " : ""}
        {formatINR(minPrice)}
        {product.pricing_unit ? <small className="showcase-price-unit">per {product.pricing_unit}</small> : null}
      </span>
    </div>
  )
}

export function ProductShowcase({ products = localProducts }: { products?: Product[] }) {
  const featured = useMemo(
    () =>
      [...products]
        .filter(p => p.status === "published")
        .sort((a, b) => (a.featured_order ?? Number.MAX_SAFE_INTEGER) - (b.featured_order ?? Number.MAX_SAFE_INTEGER) || a.sort_order - b.sort_order),
    [products]
  )
  const section = useRef<HTMLDivElement>(null)
  const interacted = useRef(false)
  const inView = useInView(section, { amount: 0.2 })
  const reduced = useReducedMotion()
  const autoplay = useMemo(
    () => Autoplay({ active: !reduced, delay: 4800, stopOnInteraction: true, playOnInit: false }),
    [reduced]
  )
  const [main, setMain] = useState<CarouselApi>()
  const [thumbs, setThumbs] = useState<CarouselApi>()
  const [details, setDetails] = useState<CarouselApi>()
  const [current, setCurrent] = useState(0)

  useEffect(() => {
    if (!main || !thumbs || !details) return
    const apis = [main, thumbs, details]
    const handlers = apis.map(source => {
      const sync = () => {
        const selected = source.selectedScrollSnap()
        setCurrent(selected)
        apis.forEach(api => { if (api !== source && api.selectedScrollSnap() !== selected) api.scrollTo(selected, !!reduced) })
      }
      source.on("select", sync)
      return sync
    })
    return () => { apis.forEach((api, i) => api.off("select", handlers[i])) }
  }, [main, thumbs, details, reduced])

  useEffect(() => {
    if (!main) return
    if (!reduced && inView && !interacted.current) autoplay.play()
    else autoplay.stop()
  }, [main, reduced, inView, autoplay])

  const stopForInteraction = () => { interacted.current = true; autoplay.stop() }
  const select = (index: number) => { stopForInteraction(); main?.scrollTo(index, !!reduced) }

  if (!featured.length) {
    return (
      <div className="wrap">
        <h2 id="showcase-title">The current edit.</h2>
        <p>New pieces are being curated. Check back soon.</p>
        <a className="text-link" href="products.html">View collection</a>
      </div>
    )
  }

  return (
    <div ref={section} className="showcase-inner" onPointerDownCapture={() => stopForInteraction()}>
      <div className="showcase-top">
        <div className="showcase-intro">
          <h2 id="showcase-title">Everyday pieces <br />you’ll reach for daily.</h2>
          <p>Lightweight, skin-friendly anti-tarnish stainless steel jewellery designed to keep its warm gold sparkle day after day.</p>
          <div className="showcase-actions">
            <a className="showcase-cta" href="products.html">
              View all pieces
              <LayoutGrid size={15} strokeWidth={1.7} aria-hidden="true" />
            </a>
          </div>
        </div>
        <Carousel
          setApi={setMain}
          plugins={[autoplay]}
          opts={{ loop: true, duration: reduced ? 0 : 25 }}
          className="showcase-main showcase-viewport"
          aria-label="Featured anti-tarnish jewellery"
          tabIndex={0}
          onKeyDownCapture={e => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault()
              select(current + (e.key === "ArrowRight" ? 1 : -1))
            }
          }}
        >
          <CarouselContent className="showcase-track">
            {featured.map((product, index) => (
              <CarouselItem className="showcase-slide" key={product.id} aria-hidden={current !== index}>
                <a className="showcase-image-frame" href={"products.html#" + product.id} aria-label={"View " + product.name} tabIndex={current === index ? 0 : -1}>
                  <img src={product.image} alt={product.alt} width={1200} height={1200} loading="lazy" draggable={false} />
                </a>
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
      </div>
      <div className="showcase-bottom">
        <div className="showcase-thumbnails">
          <Carousel setApi={setThumbs} opts={{ loop: true, duration: reduced ? 0 : 25 }} className="showcase-thumb-viewport showcase-viewport" aria-label="Choose a featured piece">
            <CarouselContent className="showcase-track">
              {featured.map((product, index) => (
                <CarouselItem className="showcase-thumb-slide" key={product.id}>
                  <button type="button" className="showcase-thumb" aria-label={"Show " + product.name} aria-pressed={current === index} onClick={() => select(index)}>
                    <img src={product.thumbnail} alt="" width={160} height={160} loading="lazy" draggable={false} />
                  </button>
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>
        </div>
        <Carousel setApi={setDetails} opts={{ loop: true, duration: reduced ? 0 : 25 }} className="showcase-details showcase-viewport">
          <CarouselContent className="showcase-track">
            {featured.map((product, index) => (
              <CarouselItem key={product.id} className="showcase-detail-slide" aria-hidden={current !== index}>
                <h3><a href={"products.html#" + product.id} tabIndex={current === index ? 0 : -1}>{product.name}</a></h3>
                <ProductPrice product={product} />
                <p>{product.description}</p>
                <a href={"products.html#" + product.id} tabIndex={current === index ? 0 : -1} className="showcase-detail-cta">
                  View piece details
                  <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
                </a>
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
      </div>
    </div>
  )
}

export default ProductShowcase
