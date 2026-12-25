import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { parseIdParam } from '@/lib/parse-id'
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
  status: z.enum(['ACTIVE', 'INACTIVE']),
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

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleMenu)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: idParam } = await params
    const id = parseIdParam(idParam)
    if (id === null) {
      return NextResponse.json({ error: 'Invalid item ID' }, { status: 400 })
    }

    const item = await prisma.desiKitchenItem.findUnique({
      where: { id },
      include: itemInclude,
    })
    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    }

    const addons = await prisma.desiKitchenAddon.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
    })

    return NextResponse.json({ item: serializeItem(item), addons })
  } catch (error) {
    console.error('Error fetching Desi Kitchen item:', error)
    return NextResponse.json({ error: 'Failed to fetch item' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleMenu)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: idParam } = await params
    const id = parseIdParam(idParam)
    if (id === null) {
      return NextResponse.json({ error: 'Invalid item ID' }, { status: 400 })
    }

    const parsed = itemSchema.parse(await request.json())
    const updated = await prisma.$transaction(async (tx) => {
      await tx.desiKitchenItemVariant.deleteMany({ where: { itemId: id } })
      await tx.desiKitchenItemAddon.deleteMany({ where: { itemId: id } })
      return tx.desiKitchenItem.update({
        where: { id },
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
    })

    return NextResponse.json(serializeItem(updated))
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    console.error('Error updating Desi Kitchen item:', error)
    return NextResponse.json({ error: 'Failed to update item' }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleMenu)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: idParam } = await params
    const id = parseIdParam(idParam)
    if (id === null) {
      return NextResponse.json({ error: 'Invalid item ID' }, { status: 400 })
    }

    await prisma.desiKitchenItem.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error deleting Desi Kitchen item:', error)
    return NextResponse.json({ error: 'Failed to delete item' }, { status: 500 })
  }
}
