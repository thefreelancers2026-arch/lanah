import catalogue from "../data/products.json"

export type SizeOption = {
  id: string
  label: string
  price: number
}

export type Product = {
  id: string
  category: string
  name: string
  image: string
  thumbnail: string
  alt: string
  description: string
  status: string
  sort_order: number
  featured_order: number | null
  pricing_unit?: string
  size_options?: SizeOption[]
  price?: number | null
  price_is_sample?: boolean
}

export const CATEGORY_LABELS: Record<string, string> = {
  earrings: "Earrings",
  necklaces: "Necklaces & Chokers",
  bangles: "Bracelets & Bangles",
  rings: "Rings",
  bridal: "Bridal & Sets",
  hair: "Hair & Body Pieces"
}

export const products: Product[] = catalogue as Product[]
