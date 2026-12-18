import ExcelJS from 'exceljs'
import fs from 'fs'
import path from 'path'
import { format } from 'date-fns'
import { resolveExpenseCategory } from './categories'
import { round2 } from './types'

const TEMPLATE_PATH = path.join(process.cwd(), 'templates', 'Template Bills.xlsx')

export interface ExpenseSheetRowSource {
  billDate: Date
  supplierName: string
  items: Array<{
    description: string
    unit: string | null
    qty: number
    unitPrice: number
    netAmount: number
    vatPercent: number
    vatAmount: number
    amountInclVat: number
    group?: string | null
    category?: string | null
    subCategory?: string | null
  }>
}

function cloneStyle(style: Partial<ExcelJS.Style> | undefined): Partial<ExcelJS.Style> {
  if (!style) return {}
  return JSON.parse(JSON.stringify(style)) as Partial<ExcelJS.Style>
}

export async function buildMonthlyExpensesExcelBuffer(
  monthKey: string,
  bills: ExpenseSheetRowSource[]
): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook()
  let worksheet: ExcelJS.Worksheet | undefined
  let sampleRowStyles: Array<Partial<ExcelJS.Style>> = []

  if (fs.existsSync(TEMPLATE_PATH)) {
    await workbook.xlsx.readFile(TEMPLATE_PATH)
    worksheet = workbook.getWorksheet(1)
    if (worksheet) {
      // Capture row 2 cell styles from template before clearing placeholder rows
      const templateRow2 = worksheet.getRow(2)
      for (let c = 1; c <= 11; c++) {
        sampleRowStyles[c] = cloneStyle(templateRow2.getCell(c).style)
      }
      if (worksheet.rowCount > 1) {
        worksheet.spliceRows(2, worksheet.rowCount - 1)
      }
      worksheet.name = monthKey
    }
  }

  if (!worksheet) {
    worksheet = workbook.addWorksheet(monthKey)
    const headerRow = worksheet.getRow(1)
    headerRow.values = [
      'Sr#',
      'Date',
      'item name/description',
      'unit',
      'qty',
      'unit price',
      'net amount',
      'vat %',
      'vat amount',
      'amount including vat',
      'supplier name',
    ]
    headerRow.height = 22.8
    headerRow.font = { bold: true }
    ;[8, 14, 34, 10, 10, 14, 14, 10, 14, 18, 28].forEach((w, i) => {
      worksheet!.getColumn(i + 1).width = w
    })
  }

  // Give all columns comfortable width so numbers and descriptions never clip
  const minColWidths = [8, 14, 38, 12, 11, 14, 15, 11, 14, 20, 32, 12, 18, 20]
  minColWidths.forEach((w, i) => {
    const col = worksheet!.getColumn(i + 1)
    if ((col.width ?? 0) < w) col.width = w
  })
  const headerRow = worksheet.getRow(1)
  headerRow.getCell(12).value = 'Group'
  headerRow.getCell(13).value = 'Category'
  headerRow.getCell(14).value = 'Sub-Category'
  headerRow.height = Math.max(headerRow.height ?? 0, 26)

  let sr = 1
  let rowIndex = 2
  let sumNet = 0
  let sumVat = 0
  let sumIncl = 0

  for (const bill of bills) {
    const dateLabel = format(new Date(bill.billDate), 'dd/MM/yyyy')
    for (const item of bill.items) {
      const classified = resolveExpenseCategory({
        group: item.group,
        category: item.category,
        subCategory: item.subCategory,
        description: item.description,
        supplierName: bill.supplierName,
      })
      const row = worksheet.getRow(rowIndex)
      row.height = 24
      row.values = [
        sr,
        dateLabel,
        item.description,
        item.unit ?? '',
        round2(item.qty),
        round2(item.unitPrice),
        round2(item.netAmount),
        round2(item.vatPercent),
        round2(item.vatAmount),
        round2(item.amountInclVat),
        bill.supplierName,
        classified.group,
        classified.category,
        classified.subCategory,
      ]

      for (let c = 1; c <= 14; c++) {
        const cell = row.getCell(c)
        if (sampleRowStyles[c]) {
          cell.style = cloneStyle(sampleRowStyles[c])
        }
        cell.alignment = {
          ...(cell.alignment ?? {}),
          vertical: 'middle',
          wrapText: c === 3 || c === 11 || c === 14,
        }
        if (c === 5 || c === 6 || c === 7 || c === 9 || c === 10) {
          cell.numFmt = '#,##0.00'
        } else if (c === 8) {
          cell.numFmt = '0.##'
        }
      }

      sumNet += item.netAmount
      sumVat += item.vatAmount
      sumIncl += item.amountInclVat
      sr++
      rowIndex++
    }
  }

  // Add Total row at bottom
  if (sr > 1) {
    const totalRow = worksheet.getRow(rowIndex)
    totalRow.height = 26
    totalRow.getCell(3).value = 'TOTAL'
    totalRow.getCell(7).value = round2(sumNet)
    totalRow.getCell(9).value = round2(sumVat)
    totalRow.getCell(10).value = round2(sumIncl)

    for (let c = 1; c <= 14; c++) {
      const cell = totalRow.getCell(c)
      const base = sampleRowStyles[c] ? cloneStyle(sampleRowStyles[c]) : {}
      cell.style = {
        ...base,
        font: { ...(base.font ?? {}), bold: true },
        fill: {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF0F4E8' },
        },
      }
      if (c === 7 || c === 9 || c === 10) {
        cell.numFmt = '#,##0.00'
      }
    }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return buffer as ArrayBuffer
}
