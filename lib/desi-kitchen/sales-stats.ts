import { prisma } from '@/lib/prisma'
import { matchProductToMenu, type MenuMatchTarget } from '@/lib/desi-kitchen/match-sales'
import type { ParsedSalesReport } from '@/lib/desi-kitchen/parse-sales-report'

function noonUtc(date: string): Date {
  return new Date(`${date}T12:00:00.000Z`)
}

function dateKey(value: Date): string {
  return value.toISOString().slice(0, 10)
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

function formatDay(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}-${month}-${year}`
}

async function loadMenuTargets(): Promise<MenuMatchTarget[]> {
  const items = await prisma.desiKitchenItem.findMany({
    include: { variants: { orderBy: { sortOrder: 'asc' } } },
  })
  return items.flatMap((item) =>
    item.variants.map((variant) => ({
      itemId: item.id,
      variantId: variant.id,
      itemName: item.name,
      variantLabel: variant.label,
      category: item.category,
    }))
  )
}

export async function getLatestDesiKitchenSalesRange(): Promise<{ from: string; to: string } | null> {
  const [daily, products] = await Promise.all([
    prisma.desiKitchenDailySale.aggregate({
      _min: { saleDate: true },
      _max: { saleDate: true },
    }),
    prisma.desiKitchenSalesImport.aggregate({
      where: { reportType: 'SALES_BY_PRODUCT' },
      _min: { fromDate: true },
      _max: { toDate: true },
    }),
  ])

  const starts = [daily._min.saleDate, products._min.fromDate].filter((value): value is Date => Boolean(value))
  const ends = [daily._max.saleDate, products._max.toDate].filter((value): value is Date => Boolean(value))
  if (starts.length === 0 || ends.length === 0) return null

  const from = starts.reduce((min, value) => (value < min ? value : min))
  const to = ends.reduce((max, value) => (value > max ? value : max))
  return { from: dateKey(from), to: dateKey(to) }
}

export async function importDesiKitchenSalesReport(params: {
  fileName: string
  report: ParsedSalesReport
}) {
  const fromDate = noonUtc(params.report.fromDate)
  const toDate = noonUtc(params.report.toDate)

  if (params.report.reportType === 'DAILY_SALES') {
    return importDailySales({
      fileName: params.fileName,
      fromDate,
      toDate,
      from: params.report.fromDate,
      to: params.report.toDate,
      rows: params.report.rows,
    })
  }

  return importProductSales({
    fileName: params.fileName,
    fromDate,
    toDate,
    from: params.report.fromDate,
    to: params.report.toDate,
    rows: params.report.rows,
  })
}

async function importDailySales(params: {
  fileName: string
  fromDate: Date
  toDate: Date
  from: string
  to: string
  rows: Array<{
    date: string
    invoices: number
    subtotal: number
    vat: number
    discount: number
    total: number
  }>
}) {
  const existingRows = await prisma.desiKitchenDailySale.findMany({
    select: { saleDate: true },
  })
  const existingDates = new Set(existingRows.map((row) => dateKey(row.saleDate)))
  const newRows = params.rows.filter((row) => !existingDates.has(row.date))
  const skippedDates = params.rows.length - newRows.length

  let createdId: number | null = null
  if (newRows.length > 0) {
    const created = await prisma.desiKitchenSalesImport.create({
      data: {
        fileName: params.fileName,
        reportType: 'DAILY_SALES',
        fromDate: params.fromDate,
        toDate: params.toDate,
        dailyRows: {
          create: newRows.map((row) => ({
            saleDate: noonUtc(row.date),
            invoices: row.invoices,
            subtotal: row.subtotal,
            vat: row.vat,
            discount: row.discount,
            total: row.total,
          })),
        },
      },
    })
    createdId = created.id
  }

  const range = await getLatestDesiKitchenSalesRange()
  const message =
    newRows.length === 0
      ? `These invoice dates were already imported (${formatDay(params.from)} to ${formatDay(params.to)}). Existing totals stay as they are.`
      : skippedDates > 0
        ? `Added ${newRows.length} new invoice date${newRows.length === 1 ? '' : 's'}. ${skippedDates} date${skippedDates === 1 ? ' was' : 's were'} already imported.`
        : `Imported ${newRows.length} daily sales row${newRows.length === 1 ? '' : 's'}.`

  return {
    id: createdId,
    reportType: 'DAILY_SALES' as const,
    fromDate: params.from,
    toDate: params.to,
    statsFrom: range?.from ?? params.from,
    statsTo: range?.to ?? params.to,
    rowCount: newRows.length,
    matchedCount: 0,
    addedDates: newRows.length,
    skippedDates,
    duplicate: newRows.length === 0,
    message,
  }
}

async function importProductSales(params: {
  fileName: string
  fromDate: Date
  toDate: Date
  from: string
  to: string
  rows: Array<{ productName: string; qty: number; total: number }>
}) {
  const existingSamePeriod = await prisma.desiKitchenSalesImport.findFirst({
    where: {
      reportType: 'SALES_BY_PRODUCT',
      fromDate: params.fromDate,
      toDate: params.toDate,
    },
    select: { id: true, fileName: true },
  })

  if (existingSamePeriod) {
    const range = await getLatestDesiKitchenSalesRange()
    return {
      id: existingSamePeriod.id,
      reportType: 'SALES_BY_PRODUCT' as const,
      fromDate: params.from,
      toDate: params.to,
      statsFrom: range?.from ?? params.from,
      statsTo: range?.to ?? params.to,
      rowCount: 0,
      matchedCount: 0,
      addedDates: 0,
      skippedDates: 0,
      duplicate: true,
      message: `This Sales by Product period (${formatDay(params.from)} to ${formatDay(params.to)}) is already imported. Existing quantities and sales stay as they are.`,
    }
  }

  const overlapping = await prisma.desiKitchenSalesImport.findFirst({
    where: {
      reportType: 'SALES_BY_PRODUCT',
      fromDate: { lte: params.toDate },
      toDate: { gte: params.fromDate },
    },
    select: { fromDate: true, toDate: true },
  })

  if (overlapping) {
    throw new Error(
      `This Sales by Product report (${formatDay(params.from)} to ${formatDay(params.to)}) overlaps an import already saved for ${formatDay(dateKey(overlapping.fromDate))} to ${formatDay(dateKey(overlapping.toDate))}. Upload a separate period so each day's dish sales are counted once.`
    )
  }

  const targets = await loadMenuTargets()
  const productRows = params.rows.map((row) => {
    const match = matchProductToMenu(row.productName, targets)
    return {
      productName: row.productName,
      qty: row.qty,
      total: row.total,
      matched: match.matched,
      matchLabel: match.matchLabel,
      itemId: match.itemId,
      variantId: match.variantId,
    }
  })

  const created = await prisma.desiKitchenSalesImport.create({
    data: {
      fileName: params.fileName,
      reportType: 'SALES_BY_PRODUCT',
      fromDate: params.fromDate,
      toDate: params.toDate,
      productRows: { create: productRows },
    },
  })

  const range = await getLatestDesiKitchenSalesRange()
  const matchedCount = productRows.filter((row) => row.matched).length
  return {
    id: created.id,
    reportType: 'SALES_BY_PRODUCT' as const,
    fromDate: params.from,
    toDate: params.to,
    statsFrom: range?.from ?? params.from,
    statsTo: range?.to ?? params.to,
    rowCount: productRows.length,
    matchedCount,
    addedDates: 0,
    skippedDates: 0,
    duplicate: false,
    message: `Added ${productRows.length} products to dish sales. ${matchedCount} matched the Desi Kitchen menu.`,
  }
}

export async function getDesiKitchenSalesStats(from: string, to: string) {
  const fromDate = noonUtc(from)
  const toDate = noonUtc(to)

  const [dailyRows, productImports] = await Promise.all([
    prisma.desiKitchenDailySale.findMany({
      where: {
        saleDate: { gte: fromDate, lte: toDate },
      },
      orderBy: { saleDate: 'asc' },
    }),
    prisma.desiKitchenSalesImport.findMany({
      where: {
        reportType: 'SALES_BY_PRODUCT',
        fromDate: { lte: toDate },
        toDate: { gte: fromDate },
      },
      include: {
        productRows: {
          include: { item: true, variant: true },
        },
      },
      orderBy: { fromDate: 'asc' },
    }),
  ])

  const dailyByDate = new Map<
    string,
    { date: string; invoices: number; subtotal: number; vat: number; discount: number; total: number }
  >()
  for (const row of dailyRows) {
    const key = dateKey(row.saleDate)
    if (dailyByDate.has(key)) continue
    dailyByDate.set(key, {
      date: key,
      invoices: row.invoices,
      subtotal: row.subtotal,
      vat: row.vat,
      discount: row.discount,
      total: row.total,
    })
  }

  const matchedMap = new Map<
    string,
    { itemId: number | null; dishName: string; qty: number; sales: number; posNames: string[] }
  >()
  const unmatchedMap = new Map<string, { productName: string; qty: number; sales: number }>()
  let deliveryCharges = 0
  let deliveryChargeQty = 0

  for (const productImport of productImports) {
    for (const row of productImport.productRows) {
      if (row.matchLabel === 'Delivery charge') {
        deliveryCharges += row.total
        deliveryChargeQty += row.qty
        continue
      }
      if (row.matched && row.matchLabel) {
        const key = row.matchLabel
        const current = matchedMap.get(key) ?? {
          itemId: row.itemId,
          dishName: row.matchLabel,
          qty: 0,
          sales: 0,
          posNames: [],
        }
        current.qty += row.qty
        current.sales += row.total
        if (!current.posNames.includes(row.productName)) current.posNames.push(row.productName)
        matchedMap.set(key, current)
      } else {
        const current = unmatchedMap.get(row.productName) ?? {
          productName: row.productName,
          qty: 0,
          sales: 0,
        }
        current.qty += row.qty
        current.sales += row.total
        unmatchedMap.set(row.productName, current)
      }
    }
  }

  const byDish = [...matchedMap.values()]
    .map((row) => ({ ...row, qty: round2(row.qty), sales: round2(row.sales) }))
    .sort((a, b) => b.qty - a.qty || a.dishName.localeCompare(b.dishName))

  const unmatched = [...unmatchedMap.values()]
    .map((row) => ({ ...row, qty: round2(row.qty), sales: round2(row.sales) }))
    .sort((a, b) => b.qty - a.qty || a.productName.localeCompare(b.productName))

  const byDay = [...dailyByDate.values()].sort((a, b) => a.date.localeCompare(b.date))
  const dishesSold = round2(byDish.reduce((sum, row) => sum + row.qty, 0))
  const dishSales = round2(byDish.reduce((sum, row) => sum + row.sales, 0))
  const invoices = byDay.reduce((sum, row) => sum + row.invoices, 0)
  const dailySales = round2(byDay.reduce((sum, row) => sum + row.total, 0))

  const latestImports = await prisma.desiKitchenSalesImport.findMany({
    orderBy: { createdAt: 'desc' },
    take: 6,
    select: {
      id: true,
      fileName: true,
      reportType: true,
      fromDate: true,
      toDate: true,
      createdAt: true,
    },
  })

  return {
    from,
    to,
    dishesSold,
    dishSales,
    unmatchedCount: unmatched.length,
    deliveryCharges: round2(deliveryCharges),
    deliveryChargeQty: round2(deliveryChargeQty),
    invoices,
    dailySales,
    byDish,
    unmatched,
    byDay,
    productReports: productImports.map((row) => ({
      fileName: row.fileName,
      from: dateKey(row.fromDate),
      to: dateKey(row.toDate),
    })),
    productReport: productImports[0]
      ? {
          fileName: productImports[0].fileName,
          from: dateKey(productImports[0].fromDate),
          to: dateKey(productImports[0].toDate),
        }
      : null,
    recentImports: latestImports.map((row) => ({
      id: row.id,
      fileName: row.fileName,
      reportType: row.reportType,
      from: dateKey(row.fromDate),
      to: dateKey(row.toDate),
      createdAt: row.createdAt.toISOString(),
    })),
  }
}
