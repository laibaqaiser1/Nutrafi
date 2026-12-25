export const DESI_KITCHEN_CATEGORIES = [
  'TEA',
  'BUN_KEBABS',
  'SNACKS_ROLLS',
  'BIRYANI',
  'SWEET_TREAT',
] as const

export type DesiKitchenCategory = (typeof DESI_KITCHEN_CATEGORIES)[number]

export const DESI_KITCHEN_CATEGORY_LABELS: Record<DesiKitchenCategory, string> = {
  TEA: 'Tea',
  BUN_KEBABS: 'Bun Kebabs',
  SNACKS_ROLLS: 'Snacks & Rolls',
  BIRYANI: 'Biryani',
  SWEET_TREAT: 'Sweet Treat',
}

export function formatDesiKitchenCategory(category: string): string {
  return DESI_KITCHEN_CATEGORY_LABELS[category as DesiKitchenCategory] ?? category
}

export function formatDesiKitchenPrices(
  variants: Array<{ label: string; price: number }>
): string[] {
  if (variants.length === 0) return ['-']
  if (variants.length === 1 && (variants[0].label === 'Regular' || !variants[0].label)) {
    return [`AED ${variants[0].price}`]
  }
  return variants.map((variant) => `${variant.label} AED ${variant.price}`)
}
