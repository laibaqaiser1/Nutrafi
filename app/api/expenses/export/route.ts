import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { prisma, withRetry } from '@/lib/prisma'
import { buildMonthlyExpensesExcelBuffer } from '@/lib/expenses/export-excel'

export const dynamic = 'force-dynamic'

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

    const bills = await withRetry(() =>
      prisma.expenseBill.findMany({
        where: { monthKey },
        orderBy: [{ billDate: 'asc' }, { id: 'asc' }],
        select: {
          billDate: true,
          supplierName: true,
          items: {
            orderBy: { sortOrder: 'asc' },
            select: {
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
      })
    )

    const buffer = await buildMonthlyExpensesExcelBuffer(monthKey, bills)
    const filename = `company-expenses-${monthKey}.xlsx`

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error('Error exporting monthly expenses Excel:', error)
    return NextResponse.json({ error: 'Failed to export expenses sheet' }, { status: 500 })
  }
}
