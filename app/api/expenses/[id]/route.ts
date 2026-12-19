import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { parseIdParam } from '@/lib/parse-id'
import { prisma } from '@/lib/prisma'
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

const updateBillSchema = z.object({
  billDate: z.string().min(1),
  supplierName: z.string().min(1),
  supplierTrn: z.string().nullable().optional(),
  invoiceNo: z.string().nullable().optional(),
  paymentMethod: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  netTotal: z.number().or(z.string()).optional(),
  vatTotal: z.number().or(z.string()).optional(),
  grandTotal: z.number().or(z.string()).optional(),
  items: z.array(itemSchema).min(1),
})

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: idParam } = await params
    const id = parseIdParam(idParam)
    if (id === null) {
      return NextResponse.json({ error: 'Invalid bill ID' }, { status: 400 })
    }

    const bill = await prisma.expenseBill.findUnique({
      where: { id },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    })

    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    }

    return NextResponse.json({
      id: bill.id,
      billDate: bill.billDate.toISOString().slice(0, 10),
      monthKey: bill.monthKey,
      supplierName: bill.supplierName,
      supplierTrn: bill.supplierTrn,
      invoiceNo: bill.invoiceNo,
      paymentMethod: bill.paymentMethod,
      netTotal: bill.netTotal,
      vatTotal: bill.vatTotal,
      grandTotal: bill.grandTotal,
      imageData: bill.imageData,
      imageFileName: bill.imageFileName,
      hasImage: Boolean(bill.imageData),
      notes: bill.notes,
      createdAt: bill.createdAt.toISOString(),
      items: bill.items.map((it) => {
        const classified = resolveExpenseCategory({
          group: it.group,
          category: it.category,
          subCategory: it.subCategory,
          description: it.description,
          supplierName: bill.supplierName,
        })
        return { ...it, ...classified }
      }),
    })
  } catch (error) {
    console.error('Error fetching expense bill:', error)
    return NextResponse.json({ error: 'Failed to load bill' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: idParam } = await params
    const id = parseIdParam(idParam)
    if (id === null) {
      return NextResponse.json({ error: 'Invalid bill ID' }, { status: 400 })
    }

    const body = await request.json()
    const parsed = updateBillSchema.parse(body)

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

    const updated = await prisma.$transaction(async (tx) => {
      await tx.expenseBillItem.deleteMany({ where: { billId: id } })
      return tx.expenseBill.update({
        where: { id },
        data: {
          billDate: new Date(`${billDateStr}T12:00:00.000Z`),
          monthKey,
          supplierName: parsed.supplierName.trim(),
          supplierTrn: parsed.supplierTrn?.trim() || null,
          invoiceNo: parsed.invoiceNo?.trim() || null,
          paymentMethod: parsed.paymentMethod?.trim() || null,
          notes: parsed.notes?.trim() || null,
          netTotal: totals.netTotal,
          vatTotal: totals.vatTotal,
          grandTotal: totals.grandTotal,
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
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      })
    })

    return NextResponse.json({
      id: updated.id,
      billDate: updated.billDate.toISOString().slice(0, 10),
      monthKey: updated.monthKey,
      supplierName: updated.supplierName,
      supplierTrn: updated.supplierTrn,
      invoiceNo: updated.invoiceNo,
      paymentMethod: updated.paymentMethod,
      netTotal: updated.netTotal,
      vatTotal: updated.vatTotal,
      grandTotal: updated.grandTotal,
      imageData: updated.imageData,
      imageFileName: updated.imageFileName,
      hasImage: Boolean(updated.imageData),
      notes: updated.notes,
      createdAt: updated.createdAt.toISOString(),
      items: updated.items,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || 'Invalid bill data' }, { status: 400 })
    }
    console.error('Error updating expense bill:', error)
    return NextResponse.json({ error: 'Failed to update bill' }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: idParam } = await params
    const id = parseIdParam(idParam)
    if (id === null) {
      return NextResponse.json({ error: 'Invalid bill ID' }, { status: 400 })
    }

    await prisma.expenseBill.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error deleting expense bill:', error)
    return NextResponse.json({ error: 'Failed to delete bill' }, { status: 500 })
  }
}
