import { prisma } from '@/lib/prisma'
import { monthKeyFromDateStr, type ExpenseBillInput } from './types'

export interface DuplicateBillMatch {
  id: number
  billDate: string
  supplierName: string
  invoiceNo: string | null
  grandTotal: number
  reason: string
}

function normText(v: string | null | undefined): string {
  return (v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim()
}

export async function findDuplicateExpenseBill(
  input: ExpenseBillInput
): Promise<DuplicateBillMatch | null> {
  const monthKey = monthKeyFromDateStr(input.billDate)
  const grandTotal = Number(input.grandTotal) || 0
  const targetInvoice = normText(input.invoiceNo)
  const targetSupplier = normText(input.supplierName)
  const targetTrn = normText(input.supplierTrn)

  // Fetch bills from the same month (plus any bill with the same invoiceNo if present)
  const candidates = await prisma.expenseBill.findMany({
    where: {
      OR: [
        { monthKey },
        ...(input.invoiceNo?.trim()
          ? [{ invoiceNo: { equals: input.invoiceNo.trim(), mode: 'insensitive' as const } }]
          : []),
      ],
    },
    select: {
      id: true,
      billDate: true,
      supplierName: true,
      supplierTrn: true,
      invoiceNo: true,
      grandTotal: true,
    },
    take: 200,
  })

  for (const bill of candidates) {
    const billDateStr = bill.billDate.toISOString().slice(0, 10)
    const billInvoice = normText(bill.invoiceNo)
    const billSupplier = normText(bill.supplierName)
    const billTrn = normText(bill.supplierTrn)

    const sameSupplier =
      (targetTrn && billTrn && targetTrn === billTrn) ||
      (targetSupplier &&
        billSupplier &&
        (targetSupplier === billSupplier ||
          targetSupplier.includes(billSupplier) ||
          billSupplier.includes(targetSupplier)))

    // 1. Exact invoice number + same supplier
    if (targetInvoice && billInvoice && targetInvoice === billInvoice && sameSupplier) {
      return {
        id: bill.id,
        billDate: billDateStr,
        supplierName: bill.supplierName,
        invoiceNo: bill.invoiceNo,
        grandTotal: bill.grandTotal,
        reason: `Same invoice #${bill.invoiceNo} from ${bill.supplierName}`,
      }
    }

    // 2. Same date + same supplier + same total (within 0.05 AED)
    if (
      billDateStr === input.billDate &&
      sameSupplier &&
      Math.abs(bill.grandTotal - grandTotal) <= 0.05
    ) {
      return {
        id: bill.id,
        billDate: billDateStr,
        supplierName: bill.supplierName,
        invoiceNo: bill.invoiceNo,
        grandTotal: bill.grandTotal,
        reason: `Same date, supplier & total (AED ${bill.grandTotal.toFixed(2)})`,
      }
    }
  }

  return null
}
