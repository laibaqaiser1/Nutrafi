import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { prisma, withRetry } from '@/lib/prisma'
import { resolveExpenseCategory } from '@/lib/expenses/categories'
import {
  monthKeyFromDateStr,
  normalizeBillDate,
  normalizeExpenseItem,
  recalculateBillTotals,
  round2,
  type ExpenseBillItemInput,
} from '@/lib/expenses/types'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const itemSchema = z.object({
  description: z.string().min(1),
  unit: z.string().nullable().optional(),
  qty: z.number().or(z.string()).optional(),
  unitPrice: z.number().or(z.string()).optional(),
  netAmount: z.number().or(z.string()).optional(),
  vatPercent: z.number().or(z.string()).optional(),
  vatAmount: z.number().or(z.string()).optional(),
  amountInclVat: z.number().or(z.string()).optional(),
  group: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  subCategory: z.string().nullable().optional(),
})

const createBillSchema = z.object({
  billDate: z.string().min(1),
  supplierName: z.string().min(1),
  supplierTrn: z.string().nullable().optional(),
  invoiceNo: z.string().nullable().optional(),
  paymentMethod: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  imageData: z.string().nullable().optional(),
  imageFileName: z.string().nullable().optional(),
  netTotal: z.number().or(z.string()).optional(),
  vatTotal: z.number().or(z.string()).optional(),
  grandTotal: z.number().or(z.string()).optional(),
  items: z.array(itemSchema).min(1),
})

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const monthParam = searchParams.get('month')?.trim()
    const monthKey =
      monthParam && /^\d{4}-\d{2}$/.test(monthParam)
        ? monthParam
        : new Date().toISOString().slice(0, 7)
    const loadAll = searchParams.get('all') === '1'

    const [bills, monthGroups] = await withRetry(() =>
      Promise.all([
        prisma.expenseBill.findMany({
          where: loadAll ? undefined : { monthKey },
          orderBy: loadAll
            ? [{ billDate: 'desc' }, { id: 'desc' }]
            : [{ billDate: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            billDate: true,
            monthKey: true,
            supplierName: true,
            supplierTrn: true,
            invoiceNo: true,
            paymentMethod: true,
            netTotal: true,
            vatTotal: true,
            grandTotal: true,
            imageFileName: true,
            notes: true,
            createdAt: true,
            // Check image presence without shipping base64 payload in list view
            items: {
              orderBy: { sortOrder: 'asc' },
              select: {
                id: true,
                sortOrder: true,
                description: true,
                unit: true,
                qty: true,
                unitPrice: true,
                netAmount: true,
                vatPercent: true,
                vatAmount: true,
                amountInclVat: true,
                group: true,
                category: true,
                subCategory: true,
              },
            },
          },
        }),
        prisma.expenseBill.groupBy({
          by: ['monthKey'],
          _count: { id: true },
          _sum: { grandTotal: true },
          orderBy: { monthKey: 'desc' },
        }),
      ])
    )

    // Determine which bills have an image stored using a tiny ID query
    const billIds = bills.map((b) => b.id)
    const withImageRows =
      billIds.length > 0
        ? await prisma.expenseBill.findMany({
            where: { id: { in: billIds }, imageData: { not: null } },
            select: { id: true },
          })
        : []
    const hasImageSet = new Set(withImageRows.map((r) => r.id))

    const unclassifiedIds: Array<{
      id: number
      group: string
      category: string
      subCategory: string
    }> = []

    const rows = bills.map((b) => ({
      ...b,
      billDate: b.billDate.toISOString().slice(0, 10),
      createdAt: b.createdAt.toISOString(),
      hasImage: hasImageSet.has(b.id),
      items: b.items.map((it) => {
        const classified = resolveExpenseCategory({
          group: it.group,
          category: it.category,
          subCategory: it.subCategory,
          description: it.description,
          supplierName: b.supplierName,
        })
        if (!it.group || !it.category || !it.subCategory) {
          unclassifiedIds.push({ id: it.id, ...classified })
        }
        return {
          ...it,
          group: classified.group,
          category: classified.category,
          subCategory: classified.subCategory,
        }
      }),
    }))

    if (unclassifiedIds.length > 0) {
      await Promise.all(
        unclassifiedIds.map((row) =>
          prisma.expenseBillItem.update({
            where: { id: row.id },
            data: {
              group: row.group,
              category: row.category,
              subCategory: row.subCategory,
            },
          })
        )
      )
    }

    const summary = {
      billsCount: rows.length,
      itemsCount: rows.reduce((s, b) => s + b.items.length, 0),
      netTotal: round2(rows.reduce((s, b) => s + b.netTotal, 0)),
      vatTotal: round2(rows.reduce((s, b) => s + b.vatTotal, 0)),
      grandTotal: round2(rows.reduce((s, b) => s + b.grandTotal, 0)),
    }

    const availableMonths = monthGroups.map((g) => ({
      monthKey: g.monthKey,
      count: g._count.id,
      grandTotal: round2(g._sum.grandTotal ?? 0),
    }))

    return NextResponse.json({
      monthKey,
      summary,
      bills: rows,
      availableMonths,
      all: loadAll,
    })
  } catch (error) {
    console.error('Error listing expense bills:', error)
    return NextResponse.json({ error: 'Failed to load company expenses' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = createBillSchema.parse(body)

    const billDateStr = normalizeBillDate(parsed.billDate)
    const monthKey = monthKeyFromDateStr(billDateStr)
    const normalizedItems = parsed.items.map((it) =>
      normalizeExpenseItem({
        ...(it as Partial<ExpenseBillItemInput>),
        supplierName: parsed.supplierName,
      })
    )
    const lineTotals = recalculateBillTotals(normalizedItems)
    const totals = {
      netTotal:
        parsed.netTotal != null && Number(parsed.netTotal) > 0
          ? round2(Number(parsed.netTotal))
          : lineTotals.netTotal,
      vatTotal: parsed.vatTotal != null ? round2(Number(parsed.vatTotal)) : lineTotals.vatTotal,
      grandTotal:
        parsed.grandTotal != null && Number(parsed.grandTotal) > 0
          ? round2(Number(parsed.grandTotal))
          : lineTotals.grandTotal,
    }

    const userId =
      session.user?.id != null && !Number.isNaN(Number(session.user.id))
        ? Number(session.user.id)
        : null

    const created = await prisma.expenseBill.create({
      data: {
        billDate: new Date(`${billDateStr}T12:00:00.000Z`),
        monthKey,
        supplierName: parsed.supplierName.trim(),
        supplierTrn: parsed.supplierTrn?.trim() || null,
        invoiceNo: parsed.invoiceNo?.trim() || null,
        paymentMethod: parsed.paymentMethod?.trim() || null,
        notes: parsed.notes?.trim() || null,
        imageData: parsed.imageData || null,
        imageFileName: parsed.imageFileName?.trim() || null,
        netTotal: totals.netTotal,
        vatTotal: totals.vatTotal,
        grandTotal: totals.grandTotal,
        createdByUserId: userId,
        items: {
          create: normalizedItems.map((it, idx) => ({
            sortOrder: idx,
            description: it.description,
            unit: it.unit,
            qty: it.qty,
            unitPrice: it.unitPrice,
            netAmount: it.netAmount,
            vatPercent: it.vatPercent,
            vatAmount: it.vatAmount,
            amountInclVat: it.amountInclVat,
            group: it.group,
            category: it.category,
            subCategory: it.subCategory,
          })),
        },
      },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
      },
    })

    return NextResponse.json(
      {
        id: created.id,
        billDate: created.billDate.toISOString().slice(0, 10),
        monthKey: created.monthKey,
        supplierName: created.supplierName,
        supplierTrn: created.supplierTrn,
        invoiceNo: created.invoiceNo,
        paymentMethod: created.paymentMethod,
        netTotal: created.netTotal,
        vatTotal: created.vatTotal,
        grandTotal: created.grandTotal,
        imageFileName: created.imageFileName,
        hasImage: Boolean(created.imageData),
        notes: created.notes,
        createdAt: created.createdAt.toISOString(),
        items: created.items,
      },
      { status: 201 }
    )
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || 'Invalid bill data' }, { status: 400 })
    }
    console.error('Error creating expense bill:', error)
    return NextResponse.json({ error: 'Failed to save expense bill' }, { status: 500 })
  }
}
