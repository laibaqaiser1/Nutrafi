import { categoryCatalogPrompt } from './categories'
import {
  normalizeBillDate,
  normalizeExpenseItem,
  recalculateBillTotals,
  round2,
  toNumber,
  type ExpenseBillInput,
  type ExpenseBillItemInput,
} from './types'

export interface ExtractReceiptResult {
  ok: boolean
  data?: ExpenseBillInput
  model?: string
  error?: string
}

const SYSTEM_PROMPT = `You are an expert accountant extracting structured data from UAE company expense receipts and tax invoices (printed thermal slips, A4 supplier invoices, bilingual English/Arabic bills, and handwritten invoices).

Return ONLY a valid JSON object matching this exact schema:
{
  "billDate": "YYYY-MM-DD",
  "supplierName": "string",
  "supplierTrn": "string or null",
  "invoiceNo": "string or null",
  "paymentMethod": "Cash | Credit | Card | Bank Transfer | null",
  "notes": "string or null",
  "netTotal": number,
  "vatTotal": number,
  "grandTotal": number,
  "items": [
    {
      "description": "string",
      "unit": "string or null (e.g. KG, BOX, PCS, PC, PAC, BAG, CTN, LTR, BIG)",
      "qty": number,
      "unitPrice": number,
      "netAmount": number,
      "vatPercent": number,
      "vatAmount": number,
      "amountInclVat": number,
      "group": "COGS | OPEX | CAPEX",
      "category": "string",
      "subCategory": "string"
    }
  ]
}

${categoryCatalogPrompt()}

Critical rules:
1. Extract EVERY line item on the receipt into "items". If a receipt has no itemized table, create 1 item summarizing the purchase.
2. Prefer clean English item descriptions (translate or keep English part when bilingual Arabic/English is printed).
3. COPY the printed numbers from the receipt. Do NOT calculate prices, VAT, or totals.
   - "amountInclVat" must be the printed line total.
   - "netAmount" must be the printed line net / amount before VAT when that column exists.
   - "vatAmount" must be the printed line VAT amount. If the receipt has no line VAT amount, use 0.
   - "vatPercent" must be the printed VAT % on that line or invoice. If no VAT % is printed, use 0.
   - "netTotal", "vatTotal", and "grandTotal" must be the printed invoice Subtotal / VAT / Grand Total.
   - Never compute VAT as 5% of net, never split a VAT-inclusive total with / 1.05, and never replace a printed VAT or Grand Total with a newly calculated sum.
4. Read handwritten numbers carefully (e.g. "12.6" means 12.60, ".90" means 0.90). The invoice VAT and Grand Total in the JSON must match the VAT and Grand Total printed on the receipt.
5. Date format on UAE bills is usually DD/MM/YYYY or DD-MM-YY (e.g. 18/11/2026 -> "2026-11-18", 17-11-26 -> "2026-11-17"). Always output ISO "YYYY-MM-DD". If year is cut off, infer 2026.
6. "supplierName" must be the vendor/seller name at the top of the receipt (NOT the buyer "Nutrafi Kitchen").
7. All numeric fields must be JSON numbers (not strings).
8. Every item must include group, category, and subCategory from the chart above.`

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

const DEFAULT_RECEIPT_MODEL = 'gpt-6-luna'
const DEFAULT_RECEIPT_FALLBACK_MODEL = 'gpt-6.1-terra'

function isGpt6Model(model: string): boolean {
  return model.startsWith('gpt-6')
}

function isBillingOrAuthError(error: string | undefined): boolean {
  const text = (error ?? '').toLowerCase()
  return (
    text.includes('incorrect api key') ||
    text.includes('invalid api key') ||
    text.includes('insufficient_quota') ||
    text.includes('exceeded your current quota') ||
    text.includes('billing')
  )
}

function isWeakExtraction(bill: ExpenseBillInput | undefined): boolean {
  if (!bill) return true
  if (bill.items.length === 0) return true
  if (bill.grandTotal <= 0 && bill.netTotal <= 0) return true
  if (bill.supplierName === 'Unknown Supplier' && !bill.invoiceNo) return true
  return false
}

function buildBillFromParsed(parsed: Record<string, unknown>): ExpenseBillInput {
  const supplierName = String(parsed.supplierName ?? '').trim() || 'Unknown Supplier'
  const rawItems = Array.isArray(parsed.items) ? parsed.items : []
  let items: ExpenseBillItemInput[] = rawItems.map((it) =>
    normalizeExpenseItem({
      ...(it as Partial<ExpenseBillItemInput>),
      supplierName,
    })
  )

  if (items.length === 0) {
    const net = toNumber(parsed.netTotal, 0)
    const vat = toNumber(parsed.vatTotal, 0)
    const grand = toNumber(parsed.grandTotal, 0)
    items = [
      normalizeExpenseItem({
        description: String(parsed.supplierName ?? 'Expense'),
        unit: null,
        qty: 1,
        unitPrice: net || grand,
        netAmount: net,
        vatPercent: 0,
        vatAmount: vat,
        amountInclVat: grand,
        supplierName,
      }),
    ]
  }

  const computed = recalculateBillTotals(items)
  const parsedGrand = round2(toNumber(parsed.grandTotal, 0))
  const parsedNet = round2(toNumber(parsed.netTotal, 0))
  const parsedVat = round2(toNumber(parsed.vatTotal, 0))
  const vatTotalProvided =
    parsed.vatTotal !== undefined && parsed.vatTotal !== null && parsed.vatTotal !== ''

  return {
    billDate: normalizeBillDate(parsed.billDate),
    supplierName,
    supplierTrn:
      parsed.supplierTrn != null && String(parsed.supplierTrn).trim() !== ''
        ? String(parsed.supplierTrn).trim()
        : null,
    invoiceNo:
      parsed.invoiceNo != null && String(parsed.invoiceNo).trim() !== ''
        ? String(parsed.invoiceNo).trim()
        : null,
    paymentMethod:
      parsed.paymentMethod != null && String(parsed.paymentMethod).trim() !== ''
        ? String(parsed.paymentMethod).trim()
        : null,
    notes:
      parsed.notes != null && String(parsed.notes).trim() !== ''
        ? String(parsed.notes).trim()
        : null,
    // Prefer the totals printed on the receipt. Line sums are only a fallback.
    netTotal: parsedNet > 0 ? parsedNet : computed.netTotal,
    vatTotal: vatTotalProvided ? parsedVat : computed.vatTotal,
    grandTotal: parsedGrand > 0 ? parsedGrand : computed.grandTotal,
    items,
  }
}

async function extractWithModel(params: {
  apiKey: string
  model: string
  imageDataUrl: string
  fileName?: string
}): Promise<ExtractReceiptResult> {
  const maxAttempts = 3

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const body: Record<string, unknown> = {
        model: params.model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Extract all invoice header fields and every line item from this receipt image${params.fileName ? ` (${params.fileName})` : ''}.`,
              },
              {
                type: 'image_url',
                image_url: {
                  url: params.imageDataUrl,
                  detail: 'high',
                },
              },
            ],
          },
        ],
      }

      // GPT-6 defaults to medium reasoning, which costs extra tokens. Receipt OCR
      // does not need that, and Chat Completions is reliable with effort none.
      if (isGpt6Model(params.model)) {
        body.reasoning_effort = 'none'
      } else {
        body.temperature = 0
      }

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      })

      const raw = await res.json().catch(() => ({}))

      if (!res.ok) {
        const errMsg =
          typeof (raw as { error?: { message?: string } }).error?.message === 'string'
            ? (raw as { error: { message: string } }).error.message
            : `HTTP ${res.status}`

        if ((res.status === 429 || res.status >= 500) && attempt < maxAttempts) {
          await sleep(1200 * attempt)
          continue
        }
        return { ok: false, model: params.model, error: errMsg }
      }

      const content = (raw as { choices?: Array<{ message?: { content?: string } }> })
        .choices?.[0]?.message?.content
      if (!content) {
        return { ok: false, model: params.model, error: 'Empty response from OpenAI Vision' }
      }

      const parsed = JSON.parse(content) as Record<string, unknown>
      return { ok: true, model: params.model, data: buildBillFromParsed(parsed) }
    } catch (err) {
      if (attempt < maxAttempts) {
        await sleep(1000 * attempt)
        continue
      }
      return {
        ok: false,
        model: params.model,
        error: err instanceof Error ? err.message : 'Receipt extraction failed',
      }
    }
  }

  return { ok: false, model: params.model, error: 'Receipt extraction failed after retries' }
}

export async function extractReceiptFromImage(params: {
  imageDataUrl: string
  fileName?: string
}): Promise<ExtractReceiptResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) {
    return { ok: false, error: 'OPENAI_API_KEY is not configured on the server.' }
  }

  const primaryModel = process.env.OPENAI_RECEIPT_MODEL?.trim() || DEFAULT_RECEIPT_MODEL
  const fallbackModel =
    process.env.OPENAI_RECEIPT_FALLBACK_MODEL?.trim() || DEFAULT_RECEIPT_FALLBACK_MODEL

  const primary = await extractWithModel({
    apiKey,
    model: primaryModel,
    imageDataUrl: params.imageDataUrl,
    fileName: params.fileName,
  })

  const shouldFallback =
    fallbackModel &&
    fallbackModel !== primaryModel &&
    !isBillingOrAuthError(primary.error) &&
    (!primary.ok || isWeakExtraction(primary.data))

  if (!shouldFallback) return primary

  const fallback = await extractWithModel({
    apiKey,
    model: fallbackModel,
    imageDataUrl: params.imageDataUrl,
    fileName: params.fileName,
  })

  if (fallback.ok && !isWeakExtraction(fallback.data)) return fallback
  if (primary.ok) return primary
  return fallback.ok ? fallback : primary
}
