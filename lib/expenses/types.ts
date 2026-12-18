import { resolveExpenseCategory, type ExpenseGroup } from './categories'

export interface ExpenseBillItemInput {
  description: string
  unit: string | null
  qty: number
  unitPrice: number
  netAmount: number
  vatPercent: number
  vatAmount: number
  amountInclVat: number
  group: ExpenseGroup | null
  category: string | null
  subCategory: string | null
}

export interface ExpenseBillInput {
  /** YYYY-MM-DD */
  billDate: string
  supplierName: string
  supplierTrn: string | null
  invoiceNo: string | null
  paymentMethod: string | null
  notes: string | null
  netTotal: number
  vatTotal: number
  grandTotal: number
  items: ExpenseBillItemInput[]
}

export interface ExpenseBillListRow {
  id: number
  billDate: string
  monthKey: string
  supplierName: string
  supplierTrn: string | null
  invoiceNo: string | null
  paymentMethod: string | null
  netTotal: number
  vatTotal: number
  grandTotal: number
  imageFileName: string | null
  hasImage: boolean
  notes: string | null
  createdAt: string
  items: Array<ExpenseBillItemInput & { id: number; sortOrder: number }>
}

export interface ExpenseBillDetail extends ExpenseBillListRow {
  imageData: string | null
}

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function toNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const cleaned = v.replace(/,/g, '').replace(/[^\d.-]/g, '').trim()
    if (!cleaned) return fallback
    const n = Number(cleaned)
    return Number.isFinite(n) ? n : fallback
  }
  return fallback
}

/**
 * Reconcile a single line item's math so netAmount + vatAmount === amountInclVat.
 */
export function normalizeExpenseItem(
  raw: Partial<ExpenseBillItemInput> & { supplierName?: string | null }
): ExpenseBillItemInput {
  const description = String(raw.description ?? '').trim() || 'Item'
  const unit = raw.unit != null && String(raw.unit).trim() !== '' ? String(raw.unit).trim() : null
  const qty = toNumber(raw.qty, 1) || 1
  let unitPrice = toNumber(raw.unitPrice, 0)
  let netAmount = toNumber(raw.netAmount, 0)
  let vatPercent = raw.vatPercent !== undefined && raw.vatPercent !== null ? toNumber(raw.vatPercent, 5) : 5
  let vatAmount = toNumber(raw.vatAmount, 0)
  let amountInclVat = toNumber(raw.amountInclVat, 0)

  // If netAmount is missing but qty & unitPrice exist
  if (netAmount <= 0 && unitPrice > 0 && qty > 0) {
    netAmount = round2(qty * unitPrice)
  }

  // If only amountInclVat is present (e.g. VAT-inclusive receipt), derive net & VAT
  if (netAmount <= 0 && amountInclVat > 0) {
    if (vatAmount > 0) {
      netAmount = round2(amountInclVat - vatAmount)
    } else if (vatPercent > 0) {
      netAmount = round2(amountInclVat / (1 + vatPercent / 100))
      vatAmount = round2(amountInclVat - netAmount)
    } else {
      netAmount = round2(amountInclVat)
    }
  }

  // If vatAmount is missing but netAmount & vatPercent exist
  if (vatAmount <= 0 && netAmount > 0 && vatPercent > 0) {
    if (amountInclVat > netAmount) {
      vatAmount = round2(amountInclVat - netAmount)
    } else {
      vatAmount = round2((netAmount * vatPercent) / 100)
    }
  }

  // If amountInclVat is missing, sum net + vat
  if (amountInclVat <= 0 && netAmount > 0) {
    amountInclVat = round2(netAmount + vatAmount)
  }

  // Infer unitPrice if missing
  if (unitPrice <= 0 && netAmount > 0 && qty > 0) {
    unitPrice = round2(netAmount / qty)
  }

  // Infer vatPercent if vatAmount is 0 and net === total
  if (vatAmount === 0 && netAmount > 0 && Math.abs(amountInclVat - netAmount) < 0.02) {
    vatPercent = 0
  }

  const classified = resolveExpenseCategory({
    group: raw.group,
    category: raw.category,
    subCategory: raw.subCategory,
    description,
    supplierName: raw.supplierName,
  })

  return {
    description,
    unit,
    qty: round2(qty),
    unitPrice: round2(unitPrice),
    netAmount: round2(netAmount),
    vatPercent: round2(vatPercent),
    vatAmount: round2(vatAmount),
    amountInclVat: round2(amountInclVat),
    group: classified.group,
    category: classified.category,
    subCategory: classified.subCategory,
  }
}

export function recalculateBillTotals(items: ExpenseBillItemInput[]): {
  netTotal: number
  vatTotal: number
  grandTotal: number
} {
  const netTotal = round2(items.reduce((s, i) => s + (Number(i.netAmount) || 0), 0))
  const vatTotal = round2(items.reduce((s, i) => s + (Number(i.vatAmount) || 0), 0))
  const grandTotal = round2(items.reduce((s, i) => s + (Number(i.amountInclVat) || 0), 0))
  return { netTotal, vatTotal, grandTotal }
}

/** Normalize date string to YYYY-MM-DD, falling back to today. */
export function normalizeBillDate(raw: unknown): string {
  const fallback = new Date().toISOString().slice(0, 10)
  if (typeof raw !== 'string') return fallback
  const s = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const d = new Date(s)
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  return fallback
}

export function monthKeyFromDateStr(yyyyMmDd: string): string {
  return yyyyMmDd.slice(0, 7)
}
