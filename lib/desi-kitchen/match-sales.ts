export type MenuMatchTarget = {
  itemId: number
  variantId: number
  itemName: string
  variantLabel: string
  category: string
}

export type ProductMatch = {
  matched: boolean
  itemId: number | null
  variantId: number | null
  matchLabel: string | null
  kind: 'menu' | 'charge' | 'other'
}

const POS_ALIASES: Record<string, { item: string; variant?: string }> = {
  'SINGLE SERVING BIRYANI': { item: 'Biryani', variant: 'Single Serving' },
  'FAMILY PORTION BIRYANI': { item: 'Biryani', variant: 'Family' },
  'DOUBLE CHICKEN PORTION': { item: 'Biryani', variant: 'Double Chicken Portion' },
  'KARACHI BUN KEBAB': { item: 'Bun Kebab', variant: 'Regular' },
  'KARACHI BUN KEBAB POTATO BUN': { item: 'Bun Kebab in Potato Bun', variant: 'Regular' },
  'BIHARI ROLL': { item: 'Chicken Bihari Roll', variant: 'Regular' },
  'MALAI BOTI ROLL': { item: 'Chicken Malai Boti Roll', variant: 'Regular' },
  'TIKKA ROLL': { item: 'Chicken Tikka Roll', variant: 'Regular' },
  'SAMOSA SINGLE PIECE': { item: 'Samosa', variant: 'Regular' },
  'SAMOSA CHAAT FULL': { item: 'Samosa Chaat Double', variant: 'Regular' },
  'SAMOSA CHAAT SINGLE': { item: 'Samosa Chaat Single', variant: 'Regular' },
  'SAMOSA PLATE': { item: 'Samosa Plate', variant: 'Regular' },
  'SHAMI KEBAB PLATE': { item: 'Shami Kebab Plate', variant: 'Regular' },
  'SPECIAL KHEER': { item: 'Shahi Kheer', variant: 'Regular' },
  'GUR TEA LARGE': { item: 'Gur Wali Chai', variant: 'Large' },
  'GUR CHAI MEDIUM': { item: 'Gur Wali Chai', variant: 'Medium' },
  'GUR CHAI LARGE': { item: 'Gur Wali Chai', variant: 'Large' },
  'DOODH PATI MEDIUM': { item: 'Doodh Patti', variant: 'Medium' },
  'DOODH PATI LARGE': { item: 'Doodh Patti', variant: 'Large' },
}

export function normalizePosName(value: string): string {
  return value
    .toUpperCase()
    .replace(/,/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\bMEDIAM\b/g, 'MEDIUM')
    .replace(/\bDODH\b/g, 'DOODH')
    .replace(/\bGURH\b/g, 'GUR')
    .replace(/\bKABAB\b/g, 'KEBAB')
    .replace(/\bCHAT\b/g, 'CHAAT')
    .replace(/\s+/g, ' ')
    .trim()
}

function findTarget(
  targets: MenuMatchTarget[],
  itemName: string,
  variantLabel?: string
): MenuMatchTarget | null {
  const itemKey = itemName.toLowerCase()
  const variantKey = variantLabel?.toLowerCase()
  return (
    targets.find((target) => {
      if (target.itemName.toLowerCase() !== itemKey) return false
      if (!variantKey) return true
      return target.variantLabel.toLowerCase() === variantKey
    }) ?? null
  )
}

export function matchProductToMenu(productName: string, targets: MenuMatchTarget[]): ProductMatch {
  const normalized = normalizePosName(productName)
  if (!normalized) {
    return { matched: false, itemId: null, variantId: null, matchLabel: null, kind: 'other' }
  }
  if (normalized === 'DELIVERY CHARGE') {
    return { matched: false, itemId: null, variantId: null, matchLabel: 'Delivery charge', kind: 'charge' }
  }

  const alias = POS_ALIASES[normalized]
  if (alias) {
    const target = findTarget(targets, alias.item, alias.variant)
    if (target) {
      const matchLabel =
        target.variantLabel && target.variantLabel !== 'Regular'
          ? `${target.itemName} · ${target.variantLabel}`
          : target.itemName
      return {
        matched: true,
        itemId: target.itemId,
        variantId: target.variantId,
        matchLabel,
        kind: 'menu',
      }
    }
  }

  const exact = targets.find((target) => {
    const full =
      target.variantLabel && target.variantLabel !== 'Regular'
        ? `${target.itemName} ${target.variantLabel}`
        : target.itemName
    return normalizePosName(full) === normalized || normalizePosName(target.itemName) === normalized
  })
  if (exact) {
    const matchLabel =
      exact.variantLabel && exact.variantLabel !== 'Regular'
        ? `${exact.itemName} · ${exact.variantLabel}`
        : exact.itemName
    return {
      matched: true,
      itemId: exact.itemId,
      variantId: exact.variantId,
      matchLabel,
      kind: 'menu',
    }
  }

  return { matched: false, itemId: null, variantId: null, matchLabel: null, kind: 'other' }
}
