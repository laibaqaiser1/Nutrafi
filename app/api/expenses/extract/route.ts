import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth-helpers'
import { sessionHasPermission } from '@/lib/permissions'
import { PK } from '@/lib/permission-keys'
import { extractReceiptFromImage } from '@/lib/expenses/extract-receipt'
import { findDuplicateExpenseBill } from '@/lib/expenses/find-duplicate'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession()
    if (!session || !sessionHasPermission(session, PK.moduleReports)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await request.json().catch(() => null)) as {
      imageData?: unknown
      fileName?: unknown
    } | null

    const imageData = typeof body?.imageData === 'string' ? body.imageData.trim() : ''
    const fileName = typeof body?.fileName === 'string' ? body.fileName.trim() : undefined

    if (!imageData || !imageData.startsWith('data:image/')) {
      return NextResponse.json(
        { error: 'Please provide a valid receipt image (data URL).' },
        { status: 400 }
      )
    }

    // Soft guard (~6 MB base64 string) — client already compresses to ~150-300 KB
    if (imageData.length > 6 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'Image is too large after compression. Please upload a smaller image.' },
        { status: 413 }
      )
    }

    const result = await extractReceiptFromImage({ imageDataUrl: imageData, fileName })
    if (!result.ok || !result.data) {
      return NextResponse.json(
        { error: result.error || 'Could not extract receipt data' },
        { status: 502 }
      )
    }

    const duplicate = await findDuplicateExpenseBill(result.data)

    return NextResponse.json({ bill: result.data, duplicate, model: result.model })
  } catch (error) {
    console.error('Error extracting receipt:', error)
    return NextResponse.json({ error: 'Failed to extract receipt data' }, { status: 500 })
  }
}
