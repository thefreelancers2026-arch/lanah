import { createRoot } from "react-dom/client"
import PrismCometPreloader from "@/components/ui/prism-comet-preloader"

const mount = document.getElementById("brand-intro")
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
const navType = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type

function release() {
  document.documentElement.classList.remove("intro-pending")
  if (window.scrollY < 80 && !reduced) document.documentElement.classList.add("intro-reveal")
  mount?.remove()
  setTimeout(() => document.documentElement.classList.remove("intro-reveal"), 900)
}

if (mount && !location.hash && !reduced && navType !== "back_forward") {
  const root = createRoot(mount)
  root.render(
    <PrismCometPreloader
      word="LANAH"
      caption="Anti-tarnish stainless steel jewellery"
      durationMs={2600}
      onComplete={() => {
        root.unmount()
        release()
      }}
    />
  )
} else {
  release()
}
