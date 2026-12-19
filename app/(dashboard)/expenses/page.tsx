'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import type { ExpenseBillListRow } from '@/lib/expenses/types'
import { billMatchesSearch } from '@/lib/expenses/search'
import { ReceiptUploadQueue } from '@/components/expenses/ReceiptUploadQueue'
import { BillDetailModal } from '@/components/expenses/BillDetailModal'
import { ExpenseCategoryView } from '@/components/expenses/ExpenseCategoryView'

interface ExpensesResponse {
  monthKey: string
  summary: {
    billsCount: number
    itemsCount: number
    netTotal: number
    vatTotal: number
    grandTotal: number
  }
  bills: ExpenseBillListRow[]
  availableMonths: Array<{ monthKey: string; count: number; grandTotal: number }>
}

function normText(v: string | null | undefined): string {
  return (v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim()
}

function getDuplicateBillIds(bills: ExpenseBillListRow[]): Set<number> {
  const dupIds = new Set<number>()
  for (let i = 0; i < bills.length; i++) {
    const a = bills[i]
    const aInv = normText(a.invoiceNo)
    const aSup = normText(a.supplierName)
    const aTrn = normText(a.supplierTrn)
    for (let j = i + 1; j < bills.length; j++) {
      const b = bills[j]
      const bInv = normText(b.invoiceNo)
      const bSup = normText(b.supplierName)
      const bTrn = normText(b.supplierTrn)

      const sameSupplier =
        (aTrn && bTrn && aTrn === bTrn) ||
        (aSup && bSup && (aSup === bSup || aSup.includes(bSup) || bSup.includes(aSup)))

      const sameInvoice = Boolean(aInv && bInv && aInv === bInv && sameSupplier)
      const sameDateAndTotal = Boolean(
        a.billDate === b.billDate && sameSupplier && Math.abs(a.grandTotal - b.grandTotal) <= 0.05
      )

      if (sameInvoice || sameDateAndTotal) {
        dupIds.add(a.id)
        dupIds.add(b.id)
      }
    }
  }
  return dupIds
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) return monthKey
  return format(new Date(y, m - 1, 1), 'MMM yyyy')
}

export default function ExpensesPage() {
  const [monthKey, setMonthKey] = useState<string>(() => new Date().toISOString().slice(0, 7))
  const [data, setData] = useState<ExpensesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedBillId, setSelectedBillId] = useState<number | null>(null)
  const [viewMode, setViewMode] = useState<'receipts' | 'categories'>('receipts')
  const [searchQuery, setSearchQuery] = useState('')
  const [allBills, setAllBills] = useState<ExpenseBillListRow[] | null>(null)
  const [searchLoading, setSearchLoading] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const PAGE_SIZE_OPTIONS = [10, 20, 50] as const

  const fetchExpenses = useCallback(async (targetMonth: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/expenses?month=${encodeURIComponent(targetMonth)}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to load expenses')
      }
      const json = (await res.json()) as ExpensesResponse
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load expenses')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchExpenses(monthKey)
  }, [monthKey, fetchExpenses])

  const fetchAllBills = useCallback(async () => {
    setSearchLoading(true)
    try {
      const res = await fetch('/api/expenses?all=1')
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to search receipts')
      }
      const json = (await res.json()) as ExpensesResponse
      setAllBills(json.bills)
    } catch (e) {
      setAllBills([])
      setError(e instanceof Error ? e.message : 'Failed to search receipts')
    } finally {
      setSearchLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!searchQuery.trim()) return
    if (allBills) return
    void fetchAllBills()
  }, [searchQuery, allBills, fetchAllBills])

  const handleSavedBills = useCallback(
    (savedMonths: string[]) => {
      // If saved bills belong to a different month and current month has 0 bills, jump to that month
      const target = savedMonths[0]
      if (target && target !== monthKey && (data?.bills.length ?? 0) === 0) {
        setMonthKey(target)
      } else {
        void fetchExpenses(monthKey)
      }
      setAllBills(null)
    },
    [monthKey, data?.bills.length, fetchExpenses]
  )

  const handleDownloadExcel = () => {
    window.open(`/api/expenses/export?month=${encodeURIComponent(monthKey)}`, '_blank')
  }

  const isSearching = searchQuery.trim().length > 0
  const listedBills = useMemo(() => {
    if (!isSearching) return data?.bills ?? []
    return (allBills ?? []).filter((bill) => billMatchesSearch(bill, searchQuery))
  }, [isSearching, data?.bills, allBills, searchQuery])

  const totalPages = Math.max(1, Math.ceil(listedBills.length / pageSize))
  const pagedBills = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return listedBills.slice(start, start + pageSize)
  }, [listedBills, currentPage, pageSize])

  useEffect(() => {
    setCurrentPage(1)
  }, [monthKey, searchQuery, pageSize])

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  const listedSummary = useMemo(() => {
    const bills = listedBills
    return {
      billsCount: bills.length,
      itemsCount: bills.reduce((sum, bill) => sum + bill.items.length, 0),
      netTotal: bills.reduce((sum, bill) => sum + bill.netTotal, 0),
      vatTotal: bills.reduce((sum, bill) => sum + bill.vatTotal, 0),
      grandTotal: bills.reduce((sum, bill) => sum + bill.grandTotal, 0),
    }
  }, [listedBills])

  const duplicateBillIds = useMemo(
    () => getDuplicateBillIds(isSearching ? allBills ?? [] : data?.bills ?? []),
    [isSearching, allBills, data?.bills]
  )

  return (
    <div className="p-2 lg:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 lg:mb-6">
        <div>
          <h1 className="text-lg lg:text-2xl font-bold text-gray-900">Company Expenses</h1>
          <p className="text-xs lg:text-sm text-gray-600 mt-0.5">
            Scan receipts, review extracted items, and export monthly expense sheets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => {
              if (e.target.value) setMonthKey(e.target.value)
            }}
            className="h-10 px-3 border border-gray-300 rounded-lg bg-white text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-nutrafi-primary"
          />
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={loading || !data || data.bills.length === 0}
            className="h-10 px-4 rounded-lg bg-nutrafi-primary text-white hover:bg-nutrafi-dark text-sm font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            Download Excel ({formatMonthLabel(monthKey)})
          </button>
        </div>
      </div>

      {/* Quick switch pills for months that already have saved bills */}
      {data && data.availableMonths.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mb-4">
          <span className="text-xs text-gray-500 mr-1">Months with bills:</span>
          {data.availableMonths.map((m) => (
            <button
              key={m.monthKey}
              type="button"
              onClick={() => setMonthKey(m.monthKey)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                m.monthKey === monthKey
                  ? 'bg-nutrafi-primary text-white border-nutrafi-primary'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              {formatMonthLabel(m.monthKey)} ({m.count})
            </button>
          ))}
        </div>
      )}

      {/* Monthly summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <SummaryCard
          label={`Bills · ${formatMonthLabel(monthKey)}`}
          value={String(data?.summary.billsCount ?? 0)}
          sub={`${data?.summary.itemsCount ?? 0} line items`}
        />
        <SummaryCard
          label="Net Amount (Before VAT)"
          value={`${(data?.summary.netTotal ?? 0).toFixed(2)} AED`}
        />
        <SummaryCard
          label="VAT Total"
          value={`${(data?.summary.vatTotal ?? 0).toFixed(2)} AED`}
        />
        <SummaryCard
          label="Grand Total (Incl. VAT)"
          value={`${(data?.summary.grandTotal ?? 0).toFixed(2)} AED`}
          accent
        />
      </div>

      {/* Multi-receipt upload + extraction queue */}
      <ReceiptUploadQueue onSavedBills={handleSavedBills} />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Monthly portal view */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-gray-900">
              {viewMode === 'receipts' && isSearching
                ? `Search results (${listedBills.length})`
                : `${formatMonthLabel(monthKey)} ${
                    viewMode === 'receipts' ? `Receipts (${data?.bills.length ?? 0})` : 'Categories'
                  }`}
            </h2>
            {(loading || (isSearching && searchLoading)) && (
              <span className="text-xs text-gray-500">Loading…</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'receipts' && (
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search store, invoice no, TRN…"
                className="h-9 w-56 sm:w-72 px-3 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-nutrafi-primary"
              />
            )}
          <div className="inline-flex rounded-full bg-gray-100 p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setViewMode('receipts')}
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                viewMode === 'receipts'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Receipts ({data?.bills.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('categories')}
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                viewMode === 'categories'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Categories
            </button>
          </div>
          </div>
        </div>

        {viewMode === 'categories' ? (
          <ExpenseCategoryView
            key={monthKey}
            bills={data?.bills ?? []}
            loading={loading}
            monthLabel={formatMonthLabel(monthKey)}
            onOpenBill={setSelectedBillId}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-nutrafi-primary text-left text-white">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-4 py-2.5 font-semibold">Supplier</th>
                  <th className="px-4 py-2.5 font-semibold">Invoice No</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Items</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Net</th>
                  <th className="px-4 py-2.5 font-semibold text-right">VAT</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Total (AED)</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {listedBills.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-gray-500">
                      {loading || (isSearching && searchLoading)
                        ? 'Loading…'
                        : isSearching
                          ? `No receipts match “${searchQuery.trim()}”.`
                          : `No receipts saved for ${formatMonthLabel(monthKey)} yet.`}
                    </td>
                  </tr>
                ) : (
                  <>
                    {pagedBills.map((bill) => {
                      const isDuplicate = duplicateBillIds.has(bill.id)
                      return (
                        <tr
                          key={bill.id}
                          className={`border-t border-gray-100 ${
                            isDuplicate
                              ? 'bg-amber-50/60 hover:bg-amber-50'
                              : 'hover:bg-[#f0f4e8]/50'
                          }`}
                        >
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            {format(new Date(`${bill.billDate}T12:00:00`), 'dd/MM/yyyy')}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-gray-900">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span>{bill.supplierName}</span>
                              {isDuplicate && (
                                <span className="inline-flex items-center rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 text-[11px] font-medium">
                                  Duplicate
                                </span>
                              )}
                            </div>
                            {bill.supplierTrn && (
                              <span className="block text-[11px] font-normal text-gray-500">
                                TRN: {bill.supplierTrn}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600">{bill.invoiceNo || '—'}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{bill.items.length}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {bill.netTotal.toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {bill.vatTotal.toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-gray-900">
                            {bill.grandTotal.toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedBillId(bill.id)}
                              className="px-2.5 py-1 text-xs font-medium rounded border border-nutrafi-primary text-nutrafi-dark hover:bg-[#f0f4e8]"
                            >
                              View receipt & edit
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                    <tr className="border-t-2 border-nutrafi-primary/40 bg-[#f0f4e8] font-semibold">
                      <td colSpan={3} className="px-4 py-2.5 text-right text-gray-900">
                        TOTAL
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-gray-900">
                        {listedSummary.itemsCount}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-gray-900">
                        {listedSummary.netTotal.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-gray-900">
                        {listedSummary.vatTotal.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-nutrafi-dark">
                        {listedSummary.grandTotal.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5"></td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
            {listedBills.length > 0 && (
              <div className="bg-white px-4 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-gray-200 text-sm">
                <div className="flex flex-wrap items-center gap-4">
                  <p className="text-xs text-gray-700">
                    Showing{' '}
                    <span className="font-medium">{(currentPage - 1) * pageSize + 1}</span> to{' '}
                    <span className="font-medium">
                      {Math.min(currentPage * pageSize, listedBills.length)}
                    </span>{' '}
                    of <span className="font-medium">{listedBills.length}</span> receipts
                  </p>
                  <div className="flex items-center gap-2 text-xs">
                    <label htmlFor="expenses-page-size" className="text-gray-600 whitespace-nowrap">
                      Rows per page
                    </label>
                    <select
                      id="expenses-page-size"
                      value={String(pageSize)}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10)
                        if (!Number.isNaN(n) && n > 0) setPageSize(n)
                      }}
                      className="px-2 py-1 border border-gray-300 rounded text-gray-900 focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
                    >
                      {PAGE_SIZE_OPTIONS.map((n) => (
                        <option key={n} value={String(n)}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <nav className="relative z-0 inline-flex rounded shadow-sm -space-x-px" aria-label="Pagination">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="relative inline-flex items-center px-2 py-1.5 rounded-l border border-gray-300 bg-white text-xs font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                    let pageNum = i + 1
                    if (totalPages > 7) {
                      if (currentPage <= 4) pageNum = i + 1
                      else if (currentPage >= totalPages - 3) pageNum = totalPages - 6 + i
                      else pageNum = currentPage - 3 + i
                    }
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`relative inline-flex items-center px-2 py-1.5 border text-xs font-medium ${
                          currentPage === pageNum
                            ? 'z-10 bg-nutrafi-primary border-nutrafi-primary text-white'
                            : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                        }`}
                      >
                        {pageNum}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="relative inline-flex items-center px-2 py-1.5 rounded-r border border-gray-300 bg-white text-xs font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </nav>
              </div>
            )}
          </div>
        )}
      </div>

      <BillDetailModal
        billId={selectedBillId}
        onClose={() => setSelectedBillId(null)}
        onUpdated={() => {
          void fetchExpenses(monthKey)
          setAllBills(null)
        }}
        onDeleted={() => {
          void fetchExpenses(monthKey)
          setAllBills(null)
        }}
      />
    </div>
  )
}

function SummaryCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string
  value: string
  sub?: string
  accent?: boolean
}) {
  return (
    <div
      className={`rounded-xl border bg-white shadow-sm p-4 ${
        accent ? 'border-nutrafi-primary/40 bg-[#f7faf2]' : 'border-gray-200'
      }`}
    >
      <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
      <p
        className={`text-xl lg:text-2xl font-bold tabular-nums ${
          accent ? 'text-nutrafi-dark' : 'text-gray-900'
        }`}
      >
        {value}
      </p>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  )
}
