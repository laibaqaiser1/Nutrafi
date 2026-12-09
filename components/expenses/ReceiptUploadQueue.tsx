'use client'

import { useCallback, useRef, useState } from 'react'
import { compressReceiptImage } from '@/lib/expenses/compress-image'
import type { ExpenseBillInput } from '@/lib/expenses/types'
import type { DuplicateBillMatch } from '@/lib/expenses/find-duplicate'
import { BillItemsEditor } from './BillItemsEditor'

type QueueStatus =
  | 'queued'
  | 'compressing'
  | 'extracting'
  | 'ready'
  | 'saving'
  | 'saved'
  | 'failed'

interface QueueItem {
  localId: string
  file: File
  fileName: string
  previewUrl: string | null
  compressedDataUrl: string | null
  status: QueueStatus
  error: string | null
  extracted: ExpenseBillInput | null
  duplicate: DuplicateBillMatch | null
  savedMonthKey?: string
  expanded: boolean
}

interface ReceiptUploadQueueProps {
  onSavedBills: (savedMonths: string[]) => void
}

const MAX_CONCURRENCY = 2

export function ReceiptUploadQueue({ onSavedBills }: ReceiptUploadQueueProps) {
  const [items, setItems] = useState<QueueItem[]>([])
  const [dragActive, setDragActive] = useState(false)
  const [savingAll, setSavingAll] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const activeCountRef = useRef(0)
  const itemsRef = useRef<QueueItem[]>([])
  itemsRef.current = items

  const updateItem = useCallback((localId: string, patch: Partial<QueueItem>) => {
    setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, ...patch } : it)))
  }, [])

  const processOne = useCallback(
    async (item: QueueItem) => {
      try {
        let compressed = item.compressedDataUrl
        if (!compressed) {
          updateItem(item.localId, { status: 'compressing', error: null })
          compressed = await compressReceiptImage(item.file)
          updateItem(item.localId, {
            compressedDataUrl: compressed,
            previewUrl: compressed,
          })
        }

        updateItem(item.localId, { status: 'extracting', error: null })
        const res = await fetch('/api/expenses/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageData: compressed,
            fileName: item.fileName,
          }),
        })

        const body = (await res.json().catch(() => ({}))) as {
          bill?: ExpenseBillInput
          duplicate?: DuplicateBillMatch | null
          error?: string
        }

        if (!res.ok || !body.bill) {
          throw new Error(body.error || `Extraction failed (${res.status})`)
        }

        updateItem(item.localId, {
          status: 'ready',
          extracted: body.bill,
          duplicate: body.duplicate ?? null,
          error: null,
        })
      } catch (err) {
        updateItem(item.localId, {
          status: 'failed',
          error: err instanceof Error ? err.message : 'Extraction failed',
        })
      }
    },
    [updateItem]
  )

  const pumpQueue = useCallback(() => {
    const runNext = () => {
      if (activeCountRef.current >= MAX_CONCURRENCY) return
      const next = itemsRef.current.find((it) => it.status === 'queued')
      if (!next) return

      activeCountRef.current += 1
      // Mark immediately so a parallel worker doesn't pick the same item
      updateItem(next.localId, { status: 'compressing' })
      void processOne(next).finally(() => {
        activeCountRef.current -= 1
        setTimeout(() => runNext(), 0)
      })

      if (activeCountRef.current < MAX_CONCURRENCY) {
        setTimeout(() => runNext(), 0)
      }
    }
    runNext()
  }, [processOne, updateItem])

  const enqueueFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'))
      if (files.length === 0) return

      const newItems: QueueItem[] = files.map((file) => ({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        fileName: file.name,
        previewUrl: null,
        compressedDataUrl: null,
        status: 'queued',
        error: null,
        extracted: null,
        duplicate: null,
        expanded: false,
      }))

      setItems((prev) => {
        const next = [...prev, ...newItems]
        itemsRef.current = next
        return next
      })
      setTimeout(() => pumpQueue(), 0)
    },
    [pumpQueue]
  )

  const retryItem = (localId: string) => {
    setItems((prev) => {
      const next = prev.map((it) =>
        it.localId === localId ? { ...it, status: 'queued' as const, error: null } : it
      )
      itemsRef.current = next
      return next
    })
    setTimeout(() => pumpQueue(), 0)
  }

  const removeItem = (localId: string) => {
    setItems((prev) => prev.filter((it) => it.localId !== localId))
  }

  const saveOne = async (item: QueueItem): Promise<string | null> => {
    if (!item.extracted) return null
    updateItem(item.localId, { status: 'saving', error: null })
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...item.extracted,
          imageData: item.compressedDataUrl,
          imageFileName: item.fileName,
        }),
      })
      const body = (await res.json().catch(() => ({}))) as { monthKey?: string; error?: string }
      if (!res.ok) {
        throw new Error(body.error || 'Failed to save bill')
      }
      const mk = body.monthKey || item.extracted.billDate.slice(0, 7)
      updateItem(item.localId, { status: 'saved', savedMonthKey: mk, expanded: false })
      return mk
    } catch (err) {
      updateItem(item.localId, {
        status: 'ready',
        error: err instanceof Error ? err.message : 'Failed to save bill',
      })
      return null
    }
  }

  const handleSaveOne = async (item: QueueItem) => {
    const mk = await saveOne(item)
    if (mk) onSavedBills([mk])
  }

  const handleSaveAllReady = async () => {
    const readyItems = items.filter(
      (it) => it.status === 'ready' && it.extracted && !it.duplicate
    )
    if (readyItems.length === 0) return
    setSavingAll(true)
    const months: string[] = []
    for (const item of readyItems) {
      const mk = await saveOne(item)
      if (mk) months.push(mk)
    }
    setSavingAll(false)
    if (months.length > 0) onSavedBills(months)
  }

  const clearFinished = () => {
    setItems((prev) => prev.filter((it) => it.status !== 'saved'))
  }

  const readyCount = items.filter((it) => it.status === 'ready' && !it.duplicate).length
  const savedCount = items.filter((it) => it.status === 'saved').length
  const busyCount = items.filter(
    (it) => it.status === 'queued' || it.status === 'compressing' || it.status === 'extracting'
  ).length

  return (
    <div className="bg-white rounded-lg shadow border border-gray-200 p-4 mb-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">Upload Receipt Photos</h2>
        </div>
        <div className="flex items-center gap-2">
          {savedCount > 0 && (
            <button
              type="button"
              onClick={clearFinished}
              className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Clear saved ({savedCount})
            </button>
          )}
          {readyCount > 0 && (
            <button
              type="button"
              onClick={handleSaveAllReady}
              disabled={savingAll}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-nutrafi-primary text-white hover:bg-nutrafi-dark disabled:opacity-50"
            >
              {savingAll ? 'Saving…' : `Save all ready (${readyCount})`}
            </button>
          )}
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragActive(true)
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragActive(false)
          if (e.dataTransfer.files?.length) enqueueFiles(e.dataTransfer.files)
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
          dragActive
            ? 'border-nutrafi-primary bg-[#f0f4e8]'
            : 'border-gray-300 hover:border-nutrafi-primary/70 hover:bg-gray-50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) enqueueFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <p className="text-sm font-medium text-gray-800">
          Drop receipt images here, or <span className="text-nutrafi-primary underline">browse files</span>
        </p>
        <p className="text-xs text-gray-500 mt-1">
          Supports JPG, PNG, WebP · English, Arabic, printed & handwritten UAE tax invoices
        </p>
      </div>

      {items.length > 0 && (
        <div className="mt-4 space-y-2.5">
          {busyCount > 0 && (
            <div className="text-xs text-nutrafi-dark bg-[#f0f4e8] border border-nutrafi-primary/30 rounded-md px-3 py-2 flex items-center justify-between">
              <span>
                Processing receipts… ({items.length - busyCount} of {items.length} done)
              </span>
              <span className="font-medium">{busyCount} remaining</span>
            </div>
          )}

          {items.map((item) => (
            <div
              key={item.localId}
              className="border border-gray-200 rounded-lg overflow-hidden bg-white"
            >
              <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-gray-50/70">
                <div className="flex items-center gap-3 min-w-0">
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.fileName}
                      className="w-10 h-10 rounded object-cover border border-gray-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded bg-gray-200 flex items-center justify-center text-[10px] text-gray-500 shrink-0">
                      IMG
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-gray-900 truncate max-w-[220px]">
                        {item.extracted?.supplierName || item.fileName}
                      </span>
                      <StatusBadge status={item.status} />
                      {item.duplicate && item.status !== 'saved' && (
                        <span className="inline-flex items-center rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 text-[11px] font-medium">
                          Possible duplicate
                        </span>
                      )}
                    </div>
                    {item.duplicate && item.status !== 'saved' && (
                      <p className="text-xs text-amber-800 mt-0.5">
                        Already saved: {item.duplicate.reason} (saved {item.duplicate.billDate})
                      </p>
                    )}
                    {item.extracted ? (
                      <p className="text-xs text-gray-600 mt-0.5 tabular-nums">
                        {item.extracted.billDate} · {item.extracted.items.length} item
                        {item.extracted.items.length === 1 ? '' : 's'} ·{' '}
                        <strong className="text-gray-900">
                          {item.extracted.grandTotal.toFixed(2)} AED
                        </strong>
                        {item.savedMonthKey && (
                          <span className="ml-2 text-green-700">
                            (added to {item.savedMonthKey})
                          </span>
                        )}
                      </p>
                    ) : item.error ? (
                      <p className="text-xs text-red-600 mt-0.5">{item.error}</p>
                    ) : (
                      <p className="text-xs text-gray-400 mt-0.5 truncate">{item.fileName}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.status === 'ready' && item.extracted && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateItem(item.localId, { expanded: !item.expanded })}
                        className="px-2.5 py-1 text-xs rounded border border-gray-300 text-gray-700 hover:bg-white"
                      >
                        {item.expanded ? 'Hide details' : 'Review / Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveOne(item)}
                        className={`px-3 py-1 text-xs font-medium rounded ${
                          item.duplicate
                            ? 'bg-amber-600 text-white hover:bg-amber-700'
                            : 'bg-nutrafi-primary text-white hover:bg-nutrafi-dark'
                        }`}
                      >
                        {item.duplicate ? 'Save anyway' : 'Save'}
                      </button>
                    </>
                  )}
                  {item.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => retryItem(item.localId)}
                      className="px-2.5 py-1 text-xs font-medium rounded border border-nutrafi-primary text-nutrafi-dark hover:bg-[#f0f4e8]"
                    >
                      Retry
                    </button>
                  )}
                  {item.status !== 'saving' && item.status !== 'extracting' && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.localId)}
                      className="px-2 py-1 text-xs text-gray-500 hover:text-red-600"
                      title="Remove from queue"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>

              {item.expanded && item.extracted && (
                <div className="p-3 border-t border-gray-200 grid grid-cols-1 lg:grid-cols-12 gap-4 bg-white">
                  <div className="lg:col-span-4">
                    {item.previewUrl && (
                      <img
                        src={item.previewUrl}
                        alt={item.fileName}
                        className="w-full max-h-[420px] object-contain rounded border border-gray-200 bg-gray-50"
                      />
                    )}
                  </div>
                  <div className="lg:col-span-8">
                    <BillItemsEditor
                      value={item.extracted}
                      onChange={(next) => updateItem(item.localId, { extracted: next })}
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function StatusBadge({ status }: { status: QueueStatus }) {
  const styles: Record<QueueStatus, string> = {
    queued: 'bg-gray-100 text-gray-700',
    compressing: 'bg-blue-50 text-blue-700',
    extracting: 'bg-amber-50 text-amber-800',
    ready: 'bg-[#f0f4e8] text-nutrafi-dark',
    saving: 'bg-blue-50 text-blue-700',
    saved: 'bg-green-100 text-green-800',
    failed: 'bg-red-100 text-red-700',
  }
  const labels: Record<QueueStatus, string> = {
    queued: 'Queued',
    compressing: 'Preparing…',
    extracting: 'Extracting…',
    ready: 'Ready',
    saving: 'Saving…',
    saved: 'Saved',
    failed: 'Failed',
  }
  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${styles[status]}`}>
      {labels[status]}
    </span>
  )
}
