import * as XLSX from 'xlsx'

export type ParsedDailyRow = {
  date: string
  invoices: number
  subtotal: number
  vat: number
  discount: number
  total: number
}

export type ParsedProductRow = {
  productName: string
  qty: number
  total: number
}

export type ParsedSalesReport =
  | {
      reportType: 'DAILY_SALES'
      fromDate: string
      toDate: string
      rows: ParsedDailyRow[]
    }
  | {
      reportType: 'SALES_BY_PRODUCT'
      fromDate: string
      toDate: string
      rows: ParsedProductRow[]
    }

function cellText(value: unknown): string {
  if (value == null) return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${d}-${m}-${y}`
  }
  return String(value).trim()
}

function parseAmount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const text = cellText(value).replace(/,/g, '')
  const n = Number(text)
  return Number.isFinite(n) ? n : 0
}

function parseDmy(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const text = cellText(value)
  const dmy = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/)
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  }
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return iso ? text : null
}

function parseRange(rows: unknown[][]): { fromDate: string; toDate: string } | null {
  for (const row of rows.slice(0, 8)) {
    const text = row.map(cellText).join(' ')
    const match = text.match(/From\s+(\d{1,2}[-/]\d{1,2}[-/]\d{4})\s+To\s+(\d{1,2}[-/]\d{1,2}[-/]\d{4})/i)
    if (!match) continue
    const fromDate = parseDmy(match[1])
    const toDate = parseDmy(match[2])
    if (fromDate && toDate) return { fromDate, toDate }
  }
  return null
}

function headerIndex(rows: unknown[][], expected: string[]): number {
  return rows.findIndex((row) => {
    const cells = row.map((cell) => cellText(cell).toLowerCase())
    return expected.every((label) => cells.includes(label.toLowerCase()))
  })
}

export function parseDesiKitchenSalesWorkbook(buffer: Buffer): ParsedSalesReport {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) throw new Error('The Excel file has no sheets')
  const rows = XLSX.utils.sheet_to_json<(string | number | Date)[]>(workbook.Sheets[sheetName], {
    header: 1,
    raw: true,
    defval: '',
  }) as unknown[][]

  const range = parseRange(rows)
  if (!range) throw new Error('Could not read the report date range. Expected a line like "From 01-12-2026 To 20-12-2026".')

  const dailyHeader = headerIndex(rows, ['Date', 'Invoices', 'Total'])
  if (dailyHeader >= 0) {
    const header = rows[dailyHeader].map((cell) => cellText(cell).toLowerCase())
    const dateIdx = header.indexOf('date')
    const invoicesIdx = header.indexOf('invoices')
    const subtotalIdx = header.indexOf('subtotal')
    const vatIdx = header.indexOf('vat')
    const discountIdx = header.indexOf('discount')
    const totalIdx = header.indexOf('total')
    const parsed: ParsedDailyRow[] = []
    for (const row of rows.slice(dailyHeader + 1)) {
      const date = parseDmy(row[dateIdx])
      if (!date) continue
      parsed.push({
        date,
        invoices: Math.round(parseAmount(row[invoicesIdx])),
        subtotal: parseAmount(row[subtotalIdx]),
        vat: parseAmount(row[vatIdx]),
        discount: parseAmount(row[discountIdx]),
        total: parseAmount(row[totalIdx]),
      })
    }
    if (parsed.length === 0) throw new Error('No daily sales rows found in this report')
    return { reportType: 'DAILY_SALES', ...range, rows: parsed }
  }

  const productHeader = headerIndex(rows, ['Product', 'Qty Sold', 'Total'])
  if (productHeader >= 0) {
    const header = rows[productHeader].map((cell) => cellText(cell).toLowerCase())
    const productIdx = header.indexOf('product')
    const qtyIdx = header.findIndex((cell) => cell.includes('qty'))
    const totalIdx = header.indexOf('total')
    const parsed: ParsedProductRow[] = []
    for (const row of rows.slice(productHeader + 1)) {
      const productName = cellText(row[productIdx])
      if (!productName || productName.toUpperCase() === 'TOTAL') continue
      parsed.push({
        productName,
        qty: parseAmount(row[qtyIdx]),
        total: parseAmount(row[totalIdx]),
      })
    }
    if (parsed.length === 0) throw new Error('No product sales rows found in this report')
    return { reportType: 'SALES_BY_PRODUCT', ...range, rows: parsed }
  }

  throw new Error('Unrecognized report. Upload a Daily Sales Report or a Sales by Product report.')
}
