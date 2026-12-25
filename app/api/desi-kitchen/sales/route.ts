import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { getDesiKitchenSalesStats, getLatestDesiKitchenSalesRange } from '@/lib/desi-kitchen/sales-stats'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    let from = searchParams.get('from')?.trim() || ''
    let to = searchParams.get('to')?.trim() || ''

    if (!from || !to) {
      const latest = await getLatestDesiKitchenSalesRange()
      from = latest?.from || new Date().toISOString().slice(0, 10)
      to = latest?.to || from
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return NextResponse.json({ error: 'Invalid from/to date' }, { status: 400 })
    }
    if (from > to) {
      return NextResponse.json({ error: 'from must be on or before to' }, { status: 400 })
    }

    return NextResponse.json(await getDesiKitchenSalesStats(from, to))
  } catch (error) {
    console.error('desi kitchen sales stats error:', error)
    return NextResponse.json({ error: 'Failed to load Desi Kitchen sales stats' }, { status: 500 })
  }
}
