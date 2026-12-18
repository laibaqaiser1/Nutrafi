'use client'

import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { EXPENSE_GROUPS, type ExpenseGroup } from '@/lib/expenses/categories'
import type { ExpenseBillListRow } from '@/lib/expenses/types'

interface CategoryPurchaseRow {
  billId: number
  itemId: number
  date: string
  description: string
  qty: number
  unit: string
  amountInclVat: number
  supplierName: string
}

interface SubCategoryBucket {
  key: string
  group: ExpenseGroup
  category: string
  subCategory: string
  amountInclVat: number
  rows: CategoryPurchaseRow[]
}

interface ExpenseCategoryViewProps {
  bills: ExpenseBillListRow[]
  loading: boolean
  monthLabel: string
  onOpenBill: (billId: number) => void
}

const GROUP_COPY: Record<ExpenseGroup, { title: string; hint: string }> = {
  COGS: { title: 'COGS', hint: 'Food, ingredients & packing' },
  OPEX: { title: 'OPEX', hint: 'Running costs & mess' },
  CAPEX: { title: 'CAPEX', hint: 'Kitchen supplies' },
}

export function ExpenseCategoryView({
  bills,
  loading,
  monthLabel,
  onOpenBill,
}: ExpenseCategoryViewProps) {
  const [selectedGroup, setSelectedGroup] = useState<ExpenseGroup | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  useEffect(() => {
    setSelectedGroup(null)
    setSelectedKey(null)
  }, [monthLabel])

  const buckets = useMemo(() => {
    const map = new Map<string, SubCategoryBucket>()
    for (const bill of bills) {
      const date = format(new Date(`${bill.billDate}T12:00:00`), 'dd/MM/yyyy')
      for (const item of bill.items) {
        const group = (item.group ?? 'COGS') as ExpenseGroup
        const category = item.category || 'Inventory'
        const subCategory = item.subCategory || 'Other Items'
        const key = `${group}::${category}::${subCategory}`
        const existing = map.get(key)
        const row: CategoryPurchaseRow = {
          billId: bill.id,
          itemId: item.id,
          date,
          description: item.description,
          qty: item.qty,
          unit: item.unit ?? '',
          amountInclVat: item.amountInclVat,
          supplierName: bill.supplierName,
        }
        if (existing) {
          existing.rows.push(row)
          existing.amountInclVat += item.amountInclVat
        } else {
          map.set(key, {
            key,
            group,
            category,
            subCategory,
            amountInclVat: item.amountInclVat,
            rows: [row],
          })
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.subCategory.localeCompare(b.subCategory))
  }, [bills])

  const groupStats = useMemo(() => {
    const stats: Record<ExpenseGroup, { items: number; total: number }> = {
      COGS: { items: 0, total: 0 },
      OPEX: { items: 0, total: 0 },
      CAPEX: { items: 0, total: 0 },
    }
    for (const bucket of buckets) {
      stats[bucket.group].items += bucket.rows.length
      stats[bucket.group].total += bucket.amountInclVat
    }
    return stats
  }, [buckets])

  const selectedBucket = selectedKey ? buckets.find((b) => b.key === selectedKey) ?? null : null
  const groupBuckets = selectedGroup ? buckets.filter((b) => b.group === selectedGroup) : []

  if (bills.length === 0) {
    return (
      <div className="px-4 py-12 text-center text-sm text-gray-500">
        {loading ? 'Loading…' : `No receipts saved for ${monthLabel} yet.`}
      </div>
    )
  }

  if (selectedBucket) {
    return (
      <div>
        <DrillHeader
          crumbs={[
            { label: 'Categories', onClick: () => { setSelectedGroup(null); setSelectedKey(null) } },
            { label: selectedBucket.group, onClick: () => setSelectedKey(null) },
            { label: selectedBucket.subCategory },
          ]}
          title={selectedBucket.subCategory}
          meta={`${selectedBucket.rows.length} purchase${selectedBucket.rows.length === 1 ? '' : 's'} · ${selectedBucket.amountInclVat.toFixed(2)} AED`}
        />
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-nutrafi-primary text-left text-white">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Date</th>
                <th className="px-4 py-2.5 font-semibold">Item</th>
                <th className="px-4 py-2.5 font-semibold text-right">Qty</th>
                <th className="px-4 py-2.5 font-semibold">Unit</th>
                <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                <th className="px-4 py-2.5 font-semibold">Supplier</th>
                <th className="px-4 py-2.5 font-semibold text-right">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {selectedBucket.rows.map((row) => (
                <tr key={row.itemId} className="border-t border-gray-100 hover:bg-[#f0f4e8]/50">
                  <td className="px-4 py-2.5 whitespace-nowrap text-gray-800">{row.date}</td>
                  <td className="px-4 py-2.5 text-gray-900">{row.description}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{row.qty}</td>
                  <td className="px-4 py-2.5 text-gray-600">{row.unit || '—'}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                    {row.amountInclVat.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-gray-800">{row.supplierName}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenBill(row.billId)}
                      className="px-2.5 py-1 text-xs font-medium rounded border border-nutrafi-primary text-nutrafi-dark hover:bg-[#f0f4e8]"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (selectedGroup) {
    const stats = groupStats[selectedGroup]
    return (
      <div>
        <DrillHeader
          crumbs={[
            { label: 'Categories', onClick: () => setSelectedGroup(null) },
            { label: selectedGroup },
          ]}
          title={selectedGroup}
          meta={`${stats.items} item${stats.items === 1 ? '' : 's'} · ${stats.total.toFixed(2)} AED`}
        />
        {groupBuckets.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-gray-500">
            No {selectedGroup} purchases this month.
          </p>
        ) : (
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {groupBuckets.map((bucket) => (
              <button
                key={bucket.key}
                type="button"
                onClick={() => setSelectedKey(bucket.key)}
                className="text-left rounded-xl border border-gray-200 bg-white px-4 py-3 hover:border-nutrafi-primary hover:bg-[#f0f4e8]/40 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{bucket.subCategory}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {bucket.category} · {bucket.rows.length} purchase
                      {bucket.rows.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums text-gray-900">
                      {bucket.amountInclVat.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-nutrafi-primary mt-0.5">Open</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
      {EXPENSE_GROUPS.map((group) => {
        const stats = groupStats[group]
        const copy = GROUP_COPY[group]
        return (
          <button
            key={group}
            type="button"
            onClick={() => setSelectedGroup(group)}
            className="text-left rounded-xl border border-gray-200 bg-gradient-to-br from-white to-[#f7faf2] p-4 hover:border-nutrafi-primary hover:shadow-sm transition-all"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center rounded-full bg-nutrafi-primary text-white text-[11px] font-semibold px-2.5 py-0.5">
                {copy.title}
              </span>
              <span className="text-xs font-medium text-nutrafi-primary">Open</span>
            </div>
            <p className="text-2xl font-bold tabular-nums text-gray-900">
              {stats.total.toFixed(2)}
              <span className="ml-1 text-sm font-medium text-gray-500">AED</span>
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {stats.items} item{stats.items === 1 ? '' : 's'} · {copy.hint}
            </p>
          </button>
        )
      })}
    </div>
  )
}

function DrillHeader({
  crumbs,
  title,
  meta,
}: {
  crumbs: Array<{ label: string; onClick?: () => void }>
  title: string
  meta: string
}) {
  return (
    <div className="px-4 py-3 border-b border-gray-100 bg-[#fbfcf8]">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500 mb-1.5">
        {crumbs.map((crumb, idx) => (
          <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5">
            {idx > 0 && <span className="text-gray-300">/</span>}
            {crumb.onClick ? (
              <button
                type="button"
                onClick={crumb.onClick}
                className="text-nutrafi-primary hover:text-nutrafi-dark font-medium"
              >
                {crumb.label}
              </button>
            ) : (
              <span className="text-gray-700 font-medium">{crumb.label}</span>
            )}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-900">{title}</h3>
        <p className="text-xs text-gray-500 tabular-nums">{meta}</p>
      </div>
    </div>
  )
}
