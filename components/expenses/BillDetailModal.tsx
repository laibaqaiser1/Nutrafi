'use client'

import { useEffect, useState } from 'react'
import type { ExpenseBillDetail, ExpenseBillInput } from '@/lib/expenses/types'
import { BillItemsEditor } from './BillItemsEditor'

interface BillDetailModalProps {
  billId: number | null
  onClose: () => void
  onUpdated: () => void
  onDeleted: () => void
}

export function BillDetailModal({
  billId,
  onClose,
  onUpdated,
  onDeleted,
}: BillDetailModalProps) {
  const [bill, setBill] = useState<ExpenseBillDetail | null>(null)
  const [draft, setDraft] = useState<ExpenseBillInput | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (billId == null) {
      setBill(null)
      setDraft(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    fetch(`/api/expenses/${billId}`)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          throw new Error(body.error || 'Failed to load bill')
        }
        return res.json() as Promise<ExpenseBillDetail>
      })
      .then((data) => {
        if (cancelled) return
        setBill(data)
        setDraft({
          billDate: data.billDate,
          supplierName: data.supplierName,
          supplierTrn: data.supplierTrn,
          invoiceNo: data.invoiceNo,
          paymentMethod: data.paymentMethod,
          notes: data.notes,
          netTotal: data.netTotal,
          vatTotal: data.vatTotal,
          grandTotal: data.grandTotal,
          items: data.items.map((it) => ({
            description: it.description,
            unit: it.unit,
            qty: it.qty,
            unitPrice: it.unitPrice,
            netAmount: it.netAmount,
            vatPercent: it.vatPercent,
            vatAmount: it.vatAmount,
            amountInclVat: it.amountInclVat,
            group: it.group,
            category: it.category,
            subCategory: it.subCategory,
          })),
        })
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load bill')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [billId])

  if (billId == null) return null

  const handleSave = async () => {
    if (!draft) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/expenses/${billId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to update bill')
      }
      onUpdated()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update bill')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Delete this bill and all its items from the monthly sheet?')) return
    setDeleting(true)
    setError(null)
    try {
      const res = await fetch(`/api/expenses/${billId}`, { method: 'DELETE' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to delete bill')
      }
      onDeleted()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete bill')
    } finally {
      setDeleting(false)
    }
  }

  const openImageInNewTab = () => {
    if (!bill?.imageData) return
    const win = window.open()
    if (!win) return
    win.document.write(
      `<html><head><title>${bill.imageFileName || 'Receipt'}</title></head><body style="margin:0;background:#111;display:flex;justify-content:center;align-items:center;min-height:100vh;"><img src="${bill.imageData}" style="max-width:100%;height:auto;" /></body></html>`
    )
    win.document.close()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 lg:p-6">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-[96vw] xl:max-w-[1440px] max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between bg-[#f0f4e8]">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              {bill ? `${bill.supplierName} · ${bill.billDate}` : 'Receipt details'}
            </h2>
            {bill?.imageFileName && (
              <p className="text-xs text-gray-500">{bill.imageFileName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-gray-600 hover:text-gray-900 rounded-md hover:bg-white/60 text-lg leading-none"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 lg:p-5">
          {loading ? (
            <div className="py-16 text-center text-sm text-gray-500">Loading receipt…</div>
          ) : error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </div>
          ) : draft ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-3 lg:sticky lg:top-0">
                <div className="border border-gray-200 rounded-lg overflow-hidden bg-gray-50">
                  {bill?.imageData ? (
                    <>
                      <img
                        src={bill.imageData}
                        alt={bill.imageFileName || 'Uploaded receipt'}
                        className="w-full max-h-[70vh] object-contain bg-gray-900/5"
                      />
                      <div className="px-3 py-2 border-t border-gray-200 bg-white flex justify-between items-center text-xs">
                        <span className="text-gray-500 truncate">{bill.imageFileName || 'Receipt photo'}</span>
                        <button
                          type="button"
                          onClick={openImageInNewTab}
                          className="text-nutrafi-primary hover:text-nutrafi-dark font-medium shrink-0 ml-2"
                        >
                          Open full size
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="py-16 text-center text-xs text-gray-400">
                      No receipt image attached
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-9">
                <BillItemsEditor value={draft} onChange={setDraft} disabled={saving || deleting} />
              </div>
            </div>
          ) : null}
        </div>

        <div className="px-5 py-3 border-t border-gray-200 bg-gray-50 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDelete}
            disabled={loading || saving || deleting}
            className="px-3.5 py-2 text-sm rounded-lg border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            {deleting ? 'Deleting…' : 'Delete bill'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading || saving || deleting || !draft}
              className="px-4 py-2 text-sm rounded-lg bg-nutrafi-primary text-white hover:bg-nutrafi-dark font-medium disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
