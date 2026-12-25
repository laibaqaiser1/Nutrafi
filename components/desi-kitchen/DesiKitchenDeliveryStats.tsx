'use client'

import { useCallback, useEffect, useState } from 'react'
import { format, startOfDay } from 'date-fns'
import { DateOrRangePicker } from '@/components/date-or-range-picker'

type SalesStats = {
  from: string
  to: string
  dishesSold: number
  dishSales: number
  unmatchedCount: number
  deliveryCharges: number
  invoices: number
  dailySales: number
  byDish: Array<{ dishName: string; qty: number; sales: number; posNames: string[] }>
  unmatched: Array<{ productName: string; qty: number; sales: number }>
  byDay: Array<{
    date: string
    invoices: number
    total: number
    vat: number
    discount: number
    dishesSold: number | null
    dishSales: number | null
  }>
  productReport: { fileName: string; from: string; to: string } | null
  productReports?: Array<{ fileName: string; from: string; to: string }>
}

export function DesiKitchenDeliveryStats() {
  const [startDate, setStartDate] = useState<Date | undefined>(() => startOfDay(new Date()))
  const [endDate, setEndDate] = useState<Date>(() => startOfDay(new Date()))
  const [stats, setStats] = useState<SalesStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [rangeReady, setRangeReady] = useState(false)
  const [saleDate, setSaleDate] = useState(() => format(startOfDay(new Date()), 'yyyy-MM-dd'))

  const fetchStats = useCallback(async (from: Date, to: Date) => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({
      from: format(from, 'yyyy-MM-dd'),
      to: format(to, 'yyyy-MM-dd'),
    })
    try {
      const res = await fetch(`/api/desi-kitchen/sales?${params.toString()}`)
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Failed to load Desi Kitchen sales')
      setStats(body as SalesStats)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Desi Kitchen sales')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const loadLatest = async () => {
      try {
        const res = await fetch('/api/desi-kitchen/sales')
        const body = await res.json().catch(() => ({}))
        if (res.ok && body.from && body.to) {
          const from = startOfDay(new Date(`${body.from}T12:00:00`))
          const to = startOfDay(new Date(`${body.to}T12:00:00`))
          setStartDate(from)
          setEndDate(to)
          setStats(body as SalesStats)
          setLoading(false)
          setRangeReady(true)
          return
        }
      } catch {
        // Fall through to today's range.
      }
      setRangeReady(true)
    }
    void loadLatest()
  }, [])

  useEffect(() => {
    if (!rangeReady) return
    void fetchStats(startDate ?? startOfDay(new Date()), endDate)
  }, [rangeReady, startDate, endDate, fetchStats])

  const handleUpload = async (file: File | null) => {
    if (!file) return
    if (!saleDate) {
      setError('Pick the sale date before uploading the report.')
      return
    }
    setUploading(true)
    setError(null)
    setNotice(null)
    try {
      const form = new FormData()
      form.set('file', file)
      form.set('saleDate', saleDate)
      const res = await fetch('/api/desi-kitchen/sales/import', { method: 'POST', body: form })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Failed to import report')
      const from = startOfDay(new Date(`${body.statsFrom || body.fromDate}T12:00:00`))
      const to = startOfDay(new Date(`${body.statsTo || body.toDate}T12:00:00`))
      setStartDate(from)
      setEndDate(to)
      setNotice(body.message || 'Sales report imported.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to import report')
    } finally {
      setUploading(false)
    }
  }

  const rangeLabel =
    stats?.from && stats?.to
      ? stats.from === stats.to
        ? format(new Date(stats.from + 'T12:00:00'), 'd MMM yyyy')
        : `${format(new Date(stats.from + 'T12:00:00'), 'd MMM yyyy')} → ${format(
            new Date(stats.to + 'T12:00:00'),
            'd MMM yyyy'
          )}`
      : '…'

  return (
    <div>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <label className="inline-flex items-center gap-2 text-sm">
            <span className="text-gray-700 font-medium whitespace-nowrap">Sale date</span>
            <input
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              className="h-10 px-3 border border-gray-300 rounded-lg text-sm text-gray-900"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-sm">
            <span className="px-3 py-2 rounded-lg bg-nutrafi-primary text-white font-medium cursor-pointer">
              {uploading ? 'Uploading…' : 'Upload Excel report'}
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null
                e.target.value = ''
                void handleUpload(file)
              }}
            />
          </label>
          <span className="text-xs text-gray-500">
            Pick the day, then upload that day&apos;s Sales by Product report.
          </span>
        </div>
        <DateOrRangePicker
          startDate={startDate}
          endDate={endDate}
          onDateChange={(newStart, newEnd) => {
            setStartDate(newStart ? startOfDay(newStart) : startOfDay(new Date()))
            setEndDate(startOfDay(newEnd))
          }}
          initialPreset="today"
          clearToPreset="today"
          presets={[
            { value: 'today', label: 'Today' },
            { value: 'yesterday', label: 'Yesterday' },
            { value: 60 * 24 * 7, label: 'Last 7 days' },
            { value: 'month', label: 'This month' },
            { value: 60 * 24 * 30, label: 'Last 30 days' },
          ]}
        />
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div>
      )}
      {notice && (
        <div className="mb-4 rounded-lg border border-nutrafi-primary/30 bg-[#f0f4e8] px-3 py-2 text-sm text-nutrafi-dark">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <StatCard label={`Dishes sold · ${rangeLabel}`} value={stats?.dishesSold} loading={loading} />
        <StatCard label="Matched dish sales (AED)" value={stats?.dishSales} loading={loading} money />
        <StatCard
          label={stats?.dailySales ? 'Daily report total (AED)' : 'Invoices'}
          value={stats?.dailySales ? stats.dailySales : stats?.invoices}
          loading={loading}
          money={Boolean(stats?.dailySales)}
        />
      </div>

      {(stats?.productReports?.length || stats?.productReport) && (
        <p className="text-xs text-gray-500 mb-3">
          Dish sales combine{' '}
          {(stats.productReports?.length ?? 1) === 1
            ? `${stats.productReports?.[0]?.fileName ?? stats.productReport?.fileName} (${stats.productReports?.[0]?.from ?? stats.productReport?.from} to ${stats.productReports?.[0]?.to ?? stats.productReport?.to})`
            : `${stats.productReports?.length} Sales by Product reports`}
          .
        </p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg shadow border border-nutrafi-primary/40 overflow-hidden">
          <div className="px-4 py-3 border-b border-nutrafi-primary/40">
            <h2 className="text-sm font-semibold text-black">Per dish</h2>
          </div>
          <div className="overflow-x-auto max-h-[28rem] overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-nutrafi-primary text-left text-white sticky top-0">
                <tr>
                  <th className="px-4 py-2 font-semibold">Dish</th>
                  <th className="px-4 py-2 font-semibold text-right">Qty sold</th>
                  <th className="px-4 py-2 font-semibold text-right">Sales (AED)</th>
                </tr>
              </thead>
              <tbody>
                {!stats || stats.byDish.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-gray-500">
                      {loading ? 'Loading…' : 'Upload a Sales by Product report to see dish sales'}
                    </td>
                  </tr>
                ) : (
                  stats.byDish.map((row) => (
                    <tr key={row.dishName} className="border-t border-gray-100">
                      <td className="px-4 py-2 text-gray-900">
                        {row.dishName}
                        <span className="block text-[11px] text-gray-500">{row.posNames.join(', ')}</span>
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{row.qty}</td>
                      <td className="px-4 py-2 text-right tabular-nums font-medium">{row.sales.toFixed(2)}</td>
                    </tr>
                  ))
                )}
                {stats && stats.byDish.length > 0 && (
                  <tr className="border-t-2 border-nutrafi-primary/40 bg-[#f0f4e8] font-semibold">
                    <td className="px-4 py-2">TOTAL</td>
                    <td className="px-4 py-2 text-right tabular-nums">{stats.dishesSold}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{stats.dishSales.toFixed(2)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-nutrafi-primary/40 overflow-hidden">
          <div className="px-4 py-3 border-b border-nutrafi-primary/40">
            <h2 className="text-sm font-semibold text-black">Daily breakdown</h2>
          </div>
          <div className="overflow-x-auto max-h-[28rem] overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-nutrafi-primary text-left text-white sticky top-0">
                <tr>
                  <th className="px-4 py-2 font-semibold">Date</th>
                  <th className="px-4 py-2 font-semibold text-right">Dishes sold</th>
                  <th className="px-4 py-2 font-semibold text-right">Dish sales (AED)</th>
                  <th className="px-4 py-2 font-semibold text-right">Invoices</th>
                  <th className="px-4 py-2 font-semibold text-right">Total (AED)</th>
                </tr>
              </thead>
              <tbody>
                {!stats || stats.byDay.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                      {loading ? 'Loading…' : 'Upload a day Sales by Product report or a Daily Sales Report'}
                    </td>
                  </tr>
                ) : (
                  stats.byDay.map((row) => (
                    <tr key={row.date} className="border-t border-gray-100">
                      <td className="px-4 py-2">{format(new Date(row.date + 'T12:00:00'), 'EEE, d MMM yyyy')}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{row.dishesSold ?? '—'}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{row.dishSales == null ? '—' : row.dishSales.toFixed(2)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{row.invoices || '—'}</td>
                      <td className="px-4 py-2 text-right tabular-nums font-medium">{row.total ? row.total.toFixed(2) : '—'}</td>
                    </tr>
                  ))
                )}
                {stats && stats.byDay.length > 0 && (
                  <tr className="border-t-2 border-nutrafi-primary/40 bg-[#f0f4e8] font-semibold">
                    <td className="px-4 py-2">TOTAL</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {stats.byDay.some((row) => row.dishesSold != null)
                        ? stats.byDay.reduce((sum, row) => sum + (row.dishesSold ?? 0), 0)
                        : '—'}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {stats.byDay.some((row) => row.dishSales != null)
                        ? stats.byDay.reduce((sum, row) => sum + (row.dishSales ?? 0), 0).toFixed(2)
                        : '—'}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{stats.invoices || '—'}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{stats.dailySales ? stats.dailySales.toFixed(2) : '—'}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {stats && stats.unmatched.length > 0 && (
        <div className="mt-4 bg-white rounded-lg shadow border border-amber-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-amber-200">
            <h2 className="text-sm font-semibold text-black">Not on Desi Kitchen menu ({stats.unmatchedCount})</h2>
          </div>
          <div className="overflow-x-auto max-h-[18rem] overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-amber-50 text-left text-gray-700 sticky top-0">
                <tr>
                  <th className="px-4 py-2 font-semibold">POS product</th>
                  <th className="px-4 py-2 font-semibold text-right">Qty sold</th>
                  <th className="px-4 py-2 font-semibold text-right">Sales (AED)</th>
                </tr>
              </thead>
              <tbody>
                {stats.unmatched.map((row) => (
                  <tr key={row.productName} className="border-t border-gray-100">
                    <td className="px-4 py-2">{row.productName}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{row.qty}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{row.sales.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({
  label,
  value,
  loading,
  money,
}: {
  label: string
  value?: number
  loading?: boolean
  money?: boolean
}) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white shadow-sm p-4">
      <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-bold tabular-nums text-nutrafi-dark">
        {loading && value == null ? '…' : money ? (value ?? 0).toFixed(2) : value ?? 0}
      </p>
    </div>
  )
}
