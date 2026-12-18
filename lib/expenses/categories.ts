export type ExpenseGroup = 'COGS' | 'OPEX' | 'CAPEX'

export interface ExpenseCategoryRef {
  group: ExpenseGroup
  category: string
  subCategory: string
}

export const EXPENSE_GROUPS: ExpenseGroup[] = ['COGS', 'OPEX', 'CAPEX']

/** Clickable inventory items. New produce names can still be typed in review. */
export const INVENTORY_SUBCATEGORIES = [
  'Atta',
  'Rice',
  'Biryani',
  'Cheese',
  'Al marai',
  'Chicken',
  'Tender Chicken',
  'Salmon',
  'Shrimps',
  'White Fish',
  'Tenderloine Beef',
  'Cooking Cream',
  'Bakery',
  'Fruits & Vegetables',
  'Potato',
  'Tomato',
  'Onion',
  'Lemon',
  'Carrot',
  'Cucumber',
  'Beetroot',
  'Blueberry',
  'Rocca',
  'Spinach',
  'Coriander',
  'Parsley',
  'Eggs',
  'Other Items',
  'Misc',
] as const

export const PACKING_SUBCATEGORIES = ['General Packing', 'Meal Plan Packing'] as const

export const CATEGORY_TREE: Record<
  ExpenseGroup,
  Array<{ category: string; subCategories: string[] }>
> = {
  COGS: [
    { category: 'Inventory', subCategories: [...INVENTORY_SUBCATEGORIES] },
    { category: 'Packing', subCategories: [...PACKING_SUBCATEGORIES] },
  ],
  OPEX: [
    { category: 'OPEX', subCategories: ['OPEX'] },
    { category: 'Mess', subCategories: ['Mess'] },
  ],
  CAPEX: [{ category: 'Kitchen Supplies', subCategories: ['Kitchen Supplies'] }],
}

export function isExpenseGroup(v: unknown): v is ExpenseGroup {
  return v === 'COGS' || v === 'OPEX' || v === 'CAPEX'
}

export function categoriesForGroup(group: ExpenseGroup): string[] {
  return CATEGORY_TREE[group].map((c) => c.category)
}

export function subCategoriesFor(group: ExpenseGroup, category: string): string[] {
  return CATEGORY_TREE[group].find((c) => c.category === category)?.subCategories ?? []
}

export function defaultCategoryForGroup(group: ExpenseGroup): ExpenseCategoryRef {
  if (group === 'OPEX') return { group, category: 'OPEX', subCategory: 'OPEX' }
  if (group === 'CAPEX') {
    return { group, category: 'Kitchen Supplies', subCategory: 'Kitchen Supplies' }
  }
  return { group: 'COGS', category: 'Inventory', subCategory: 'Other Items' }
}

function norm(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasAny(haystack: string, needles: string[]): boolean {
  return needles.some((needle) => {
    const n = norm(needle)
    if (!n) return false
    if (n.includes(' ')) return haystack.includes(n)
    return new RegExp(`(?:^| )${escapeRegExp(n)}(?: |$)`).test(haystack)
  })
}

interface Rule {
  match: string[]
  ref: ExpenseCategoryRef
}

const RULES: Rule[] = [
  {
    match: ['kitchen supply', 'kitchen supplies', 'utensil', 'cookware', 'knife', 'pan', 'pot', 'equipment'],
    ref: { group: 'CAPEX', category: 'Kitchen Supplies', subCategory: 'Kitchen Supplies' },
  },
  {
    match: ['mess', 'staff meal', 'staff food'],
    ref: { group: 'OPEX', category: 'Mess', subCategory: 'Mess' },
  },
  {
    match: [
      'rent',
      'dewa',
      'electric',
      'water bill',
      'utility',
      'utilities',
      'salary',
      'salaries',
      'wage',
      'fuel',
      'petrol',
      'diesel',
      'adnoc',
      'enoc',
      'delivery',
      'talabat',
      'software',
      'subscription',
      'repair',
      'maintenance',
      'internet',
      'wifi',
    ],
    ref: { group: 'OPEX', category: 'OPEX', subCategory: 'OPEX' },
  },
  {
    match: ['meal plan pack', 'meal plan packing', 'meal packing', 'meal plan', 'meal box'],
    ref: { group: 'COGS', category: 'Packing', subCategory: 'Meal Plan Packing' },
  },
  {
    match: ['packing', 'packaging', 'container', 'foil', 'cling', 'takeaway box', 'food box'],
    ref: { group: 'COGS', category: 'Packing', subCategory: 'General Packing' },
  },
  {
    match: ['tender chicken', 'chicken tender'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Tender Chicken' },
  },
  {
    match: ['tenderloin', 'tenderloine', 'beef tender'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Tenderloine Beef' },
  },
  {
    match: ['cooking cream', 'thick cream'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Cooking Cream' },
  },
  {
    match: ['white fish', 'fish fillet', 'hammour', 'hamour'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'White Fish' },
  },
  {
    match: ['atta', 'wheat flour', 'flour', 'maida'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Atta' },
  },
  {
    match: ['biryani'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Biryani' },
  },
  {
    match: ['basmati', 'rice'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Rice' },
  },
  {
    match: ['cheese'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Cheese' },
  },
  {
    match: ['al marai', 'almarai', 'al-marai', 'milk', 'laban', 'yoghurt', 'yogurt', 'butter'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Al marai' },
  },
  {
    match: ['salmon'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Salmon' },
  },
  {
    match: ['shrimp', 'prawn'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Shrimps' },
  },
  {
    match: ['chicken'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Chicken' },
  },
  {
    match: ['beef'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Tenderloine Beef' },
  },
  {
    match: ['bread', 'bun', 'bakery', 'croissant', 'pita', 'samoon'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Bakery' },
  },
  {
    match: ['potato'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Potato' },
  },
  {
    match: ['tomato'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Tomato' },
  },
  {
    match: ['onion'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Onion' },
  },
  {
    match: ['lemon'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Lemon' },
  },
  {
    match: ['carrot'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Carrot' },
  },
  {
    match: ['cucumber', 'kiyar', 'khiyar'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Cucumber' },
  },
  {
    match: ['beetroot', 'beet root'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Beetroot' },
  },
  {
    match: ['blueberry', 'blue berry'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Blueberry' },
  },
  {
    match: ['rocca', 'rocket', 'arugula'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Rocca' },
  },
  {
    match: ['spinach'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Spinach' },
  },
  {
    match: ['coriander', 'corriander', 'daniya'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Coriander' },
  },
  {
    match: ['parsley', 'bagdunisa', 'baqdunis'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Parsley' },
  },
  {
    match: ['egg'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Eggs' },
  },
  {
    match: ['fruit', 'vegetable', 'veg'],
    ref: { group: 'COGS', category: 'Inventory', subCategory: 'Fruits & Vegetables' },
  },
]

export function classifyExpenseItem(description: string, supplierName?: string | null): ExpenseCategoryRef {
  const haystack = norm(`${description} ${supplierName ?? ''}`)
  for (const rule of RULES) {
    if (hasAny(haystack, rule.match.map(norm))) return rule.ref
  }
  return { group: 'COGS', category: 'Inventory', subCategory: 'Other Items' }
}

export function resolveExpenseCategory(raw: {
  group?: unknown
  category?: unknown
  subCategory?: unknown
  description?: unknown
  supplierName?: unknown
}): ExpenseCategoryRef {
  const group = isExpenseGroup(raw.group) ? raw.group : null
  const category = typeof raw.category === 'string' ? raw.category.trim() : ''
  const subCategory = typeof raw.subCategory === 'string' ? raw.subCategory.trim() : ''

  if (group && category && subCategory) {
    const allowedCats = categoriesForGroup(group)
    if (allowedCats.includes(category)) {
      const allowedSubs = subCategoriesFor(group, category)
      // Inventory accepts extra item names typed during review
      if (category === 'Inventory' || allowedSubs.includes(subCategory)) {
        return { group, category, subCategory }
      }
    }
  }

  return classifyExpenseItem(String(raw.description ?? ''), typeof raw.supplierName === 'string' ? raw.supplierName : null)
}

export function categoryCatalogPrompt(): string {
  return `Classify EVERY line item into group, category, and subCategory using ONLY this chart:
COGS / Inventory / one of: ${INVENTORY_SUBCATEGORIES.join(', ')}. If a food item is not listed, use a short English item name (e.g. Potato) as subCategory under Inventory.
COGS / Packing / General Packing or Meal Plan Packing.
OPEX / OPEX / OPEX — rent, utilities, salaries, repairs, fuel, delivery, software, and other running costs.
OPEX / Mess / Mess — staff mess purchases.
CAPEX / Kitchen Supplies / Kitchen Supplies — utensils, cookware, equipment, kitchen supplies.`
}
