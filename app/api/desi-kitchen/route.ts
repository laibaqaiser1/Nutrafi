import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { prisma } from '@/lib/prisma'
import { DESI_KITCHEN_CATEGORIES } from '@/lib/desi-kitchen/catalog'
import { z } from 'zod'

const variantSchema = z.object({
  label: z.string().min(1),
  price: z.number().min(0),
})

const itemSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  category: z.enum(DESI_KITCHEN_CATEGORIES),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
  variants: z.array(variantSchema).min(1),
  addonIds: z.array(z.number().int().positive()).optional(),
})

const itemInclude = {
  variants: { orderBy: { sortOrder: 'asc' as const } },
  addons: { include: { addon: true } },
}

function serializeItem(item: {
  id: number
  name: string
  description: string | null
  category: string
  status: string
  variants: Array<{ id: number; label: string; price: number; sortOrder: number }>
  addons: Array<{ addon: { id: number; name: string; price: number; status: string } }>
}) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.category,
    status: item.status,
    variants: item.variants,
    addons: item.addons.map((link) => link.addon),
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleMenu)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search')?.trim()
    const category = searchParams.get('category')?.trim()
    const status = searchParams.get('status')?.trim()

    const where: {
      name?: { contains: string; mode: 'insensitive' }
      category?: (typeof DESI_KITCHEN_CATEGORIES)[number]
      status?: string
    } = {}

    if (search) where.name = { contains: search, mode: 'insensitive' }
    if (category && DESI_KITCHEN_CATEGORIES.includes(category as (typeof DESI_KITCHEN_CATEGORIES)[number])) {
      where.category = category as (typeof DESI_KITCHEN_CATEGORIES)[number]
    }
    if (status) where.status = status

    const [items, addons] = await Promise.all([
      prisma.desiKitchenItem.findMany({
        where,
        include: itemInclude,
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      prisma.desiKitchenAddon.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { name: 'asc' },
      }),
    ])

    return NextResponse.json({
      items: items.map(serializeItem),
      addons,
    })
  } catch (error) {
    console.error('Error listing Desi Kitchen items:', error)
    return NextResponse.json({ error: 'Failed to load Desi Kitchen menu' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleMenu)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = itemSchema.parse(await request.json())
    const created = await prisma.desiKitchenItem.create({
      data: {
        name: parsed.name.trim(),
        description: parsed.description?.trim() || null,
        category: parsed.category,
        status: parsed.status,
        variants: {
          create: parsed.variants.map((variant, index) => ({
            label: variant.label.trim(),
            price: variant.price,
            sortOrder: index,
          })),
        },
        addons: {
          create: (parsed.addonIds ?? []).map((addonId) => ({ addonId })),
        },
      },
      include: itemInclude,
    })

    return NextResponse.json(serializeItem(created), { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    console.error('Error creating Desi Kitchen item:', error)
    return NextResponse.json({ error: 'Failed to create Desi Kitchen item' }, { status: 500 })
  }
}
