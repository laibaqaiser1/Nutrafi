import { PrismaClient, type DesiKitchenCategory } from '../lib/generated/prisma/client'
import * as dotenv from 'dotenv'

dotenv.config()

const prisma = new PrismaClient()

type SeedItem = {
  name: string
  category: DesiKitchenCategory
  variants: Array<{ label: string; price: number }>
  addons?: string[]
}

const ADDONS = [
  { name: 'Saffron', price: 2 },
  { name: 'Cheese', price: 2 },
]

const ITEMS: SeedItem[] = [
  {
    name: 'Doodh Patti',
    category: 'TEA',
    variants: [
      { label: 'Medium', price: 4 },
      { label: 'Large', price: 6 },
    ],
    addons: ['Saffron'],
  },
  {
    name: 'Gur Wali Chai',
    category: 'TEA',
    variants: [
      { label: 'Medium', price: 5 },
      { label: 'Large', price: 8 },
    ],
    addons: ['Saffron'],
  },
  {
    name: 'Bun Kebab',
    category: 'BUN_KEBABS',
    variants: [{ label: 'Regular', price: 12 }],
    addons: ['Cheese'],
  },
  {
    name: 'Bun Kebab in Potato Bun',
    category: 'BUN_KEBABS',
    variants: [{ label: 'Regular', price: 14 }],
    addons: ['Cheese'],
  },
  { name: 'Shami Kebab Plate', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 8 }] },
  { name: 'Samosa', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 3 }] },
  { name: 'Samosa Chaat Single', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 7 }] },
  { name: 'Samosa Chaat Double', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 10 }] },
  { name: 'Samosa Plate', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 8 }] },
  { name: 'Chicken Tikka Roll', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 8 }] },
  { name: 'Chicken Malai Boti Roll', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 9 }] },
  { name: 'Chicken Bihari Roll', category: 'SNACKS_ROLLS', variants: [{ label: 'Regular', price: 10 }] },
  {
    name: 'Biryani',
    category: 'BIRYANI',
    variants: [
      { label: 'Single Serving', price: 19 },
      { label: 'Double Chicken Portion', price: 26 },
      { label: 'Family', price: 48 },
    ],
  },
  { name: 'Shahi Kheer', category: 'SWEET_TREAT', variants: [{ label: 'Regular', price: 12 }] },
]

async function main() {
  const addonIds = new Map<string, number>()
  for (const addon of ADDONS) {
    const saved = await prisma.desiKitchenAddon.upsert({
      where: { name: addon.name },
      update: { price: addon.price, status: 'ACTIVE' },
      create: addon,
    })
    addonIds.set(saved.name, saved.id)
  }

  for (const item of ITEMS) {
    const existing = await prisma.desiKitchenItem.findFirst({
      where: { name: item.name, category: item.category },
    })

    const saved = existing
      ? await prisma.desiKitchenItem.update({
          where: { id: existing.id },
          data: { status: 'ACTIVE' },
        })
      : await prisma.desiKitchenItem.create({
          data: {
            name: item.name,
            category: item.category,
            status: 'ACTIVE',
          },
        })

    await prisma.desiKitchenItemVariant.deleteMany({ where: { itemId: saved.id } })
    await prisma.desiKitchenItemVariant.createMany({
      data: item.variants.map((variant, index) => ({
        itemId: saved.id,
        label: variant.label,
        price: variant.price,
        sortOrder: index,
      })),
    })

    await prisma.desiKitchenItemAddon.deleteMany({ where: { itemId: saved.id } })
    const addonLinks = (item.addons ?? [])
      .map((name) => addonIds.get(name))
      .filter((id): id is number => id != null)
      .map((addonId) => ({ itemId: saved.id, addonId }))
    if (addonLinks.length > 0) {
      await prisma.desiKitchenItemAddon.createMany({ data: addonLinks })
    }
  }

  console.log(`Seeded ${ITEMS.length} Desi Kitchen items and ${ADDONS.length} add-ons`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
