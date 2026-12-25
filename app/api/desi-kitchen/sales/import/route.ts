import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { parseDesiKitchenSalesWorkbook } from '@/lib/desi-kitchen/parse-sales-report'
import { importDesiKitchenSalesReport } from '@/lib/desi-kitchen/sales-stats'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Upload an Excel file' }, { status: 400 })
    }

    const fileName = file.name || 'sales-report.xlsx'
    if (!/\.(xlsx|xls|csv)$/i.test(fileName)) {
      return NextResponse.json({ error: 'Upload a .xlsx, .xls, or .csv report' }, { status: 400 })
    }

    const saleDateRaw = form.get('saleDate')
    const saleDate = typeof saleDateRaw === 'string' ? saleDateRaw.trim() : ''
    if (saleDate && !/^\d{4}-\d{2}-\d{2}$/.test(saleDate)) {
      return NextResponse.json({ error: 'Pick a valid sale date' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const report = parseDesiKitchenSalesWorkbook(buffer)
    const result = await importDesiKitchenSalesReport({
      fileName,
      report,
      saleDate: saleDate || undefined,
    })
    return NextResponse.json(result)
  } catch (error) {
    console.error('desi kitchen sales import error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to import sales report' },
      { status: 400 }
    )
  }
}
