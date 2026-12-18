'use client'

import {
  CATEGORY_TREE,
  categoriesForGroup,
  defaultCategoryForGroup,
  EXPENSE_GROUPS,
  subCategoriesFor,
  type ExpenseGroup,
} from '@/lib/expenses/categories'
import {
  recalculateBillTotals,
  round2,
  type ExpenseBillInput,
  type ExpenseBillItemInput,
} from '@/lib/expenses/types'

interface BillItemsEditorProps {
  value: ExpenseBillInput
  onChange: (next: ExpenseBillInput) => void
  disabled?: boolean
}

export function BillItemsEditor({ value, onChange, disabled }: BillItemsEditorProps) {
  const updateField = <K extends keyof ExpenseBillInput>(key: K, fieldVal: ExpenseBillInput[K]) => {
    onChange({ ...value, [key]: fieldVal })
  }

  const updateItem = (index: number, patch: Partial<ExpenseBillItemInput>, recalcFrom?: 'qtyPrice' | 'netVat' | 'incl') => {
    const nextItems = value.items.map((item, i) => {
      if (i !== index) return item
      const updated = { ...item, ...patch }
      if (recalcFrom === 'qtyPrice') {
        const net = round2((Number(updated.qty) || 0) * (Number(updated.unitPrice) || 0))
        const vat = round2((net * (Number(updated.vatPercent) || 0)) / 100)
        updated.netAmount = net
        updated.vatAmount = vat
        updated.amountInclVat = round2(net + vat)
      } else if (recalcFrom === 'netVat') {
        const net = round2(Number(updated.netAmount) || 0)
        const vat = round2((net * (Number(updated.vatPercent) || 0)) / 100)
        updated.vatAmount = vat
        updated.amountInclVat = round2(net + vat)
      } else if (recalcFrom === 'incl') {
        const incl = round2(Number(updated.amountInclVat) || 0)
        const pct = Number(updated.vatPercent) || 0
        const net = pct > 0 ? round2(incl / (1 + pct / 100)) : incl
        updated.netAmount = net
        updated.vatAmount = round2(incl - net)
        if ((Number(updated.qty) || 0) > 0) {
          updated.unitPrice = round2(net / Number(updated.qty))
        }
      }
      return updated
    })
    const totals = recalculateBillTotals(nextItems)
    onChange({ ...value, items: nextItems, ...totals })
  }

  const addItem = () => {
    const nextItems: ExpenseBillItemInput[] = [
      ...value.items,
      {
        description: '',
        unit: null,
        qty: 1,
        unitPrice: 0,
        netAmount: 0,
        vatPercent: 5,
        vatAmount: 0,
        amountInclVat: 0,
        group: 'COGS',
        category: 'Inventory',
        subCategory: 'Other Items',
      },
    ]
    onChange({ ...value, items: nextItems })
  }

  const removeItem = (index: number) => {
    if (value.items.length <= 1) return
    const nextItems = value.items.filter((_, i) => i !== index)
    const totals = recalculateBillTotals(nextItems)
    onChange({ ...value, items: nextItems, ...totals })
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Date</label>
          <input
            type="date"
            disabled={disabled}
            value={value.billDate}
            onChange={(e) => updateField('billDate', e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Supplier Name</label>
          <input
            type="text"
            disabled={disabled}
            value={value.supplierName}
            onChange={(e) => updateField('supplierName', e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Invoice No</label>
          <input
            type="text"
            disabled={disabled}
            value={value.invoiceNo ?? ''}
            onChange={(e) => updateField('invoiceNo', e.target.value || null)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Supplier TRN</label>
          <input
            type="text"
            disabled={disabled}
            value={value.supplierTrn ?? ''}
            onChange={(e) => updateField('supplierTrn', e.target.value || null)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Payment</label>
          <input
            type="text"
            disabled={disabled}
            placeholder="Cash / Credit / Card"
            value={value.paymentMethod ?? ''}
            onChange={(e) => updateField('paymentMethod', e.target.value || null)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
          <input
            type="text"
            disabled={disabled}
            value={value.notes ?? ''}
            onChange={(e) => updateField('notes', e.target.value || null)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
      </div>

      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-nutrafi-primary text-white">
              <tr>
                <th className="px-2 py-2 text-left font-semibold min-w-[180px]">Item description</th>
                <th className="px-2 py-2 text-left font-semibold w-24">Group</th>
                <th className="px-2 py-2 text-left font-semibold min-w-[140px]">Sub-category</th>
                <th className="px-2 py-2 text-left font-semibold w-20">Unit</th>
                <th className="px-2 py-2 text-right font-semibold w-16">Qty</th>
                <th className="px-2 py-2 text-right font-semibold w-20">Unit price</th>
                <th className="px-2 py-2 text-right font-semibold w-24">Net amt</th>
                <th className="px-2 py-2 text-right font-semibold w-16">VAT %</th>
                <th className="px-2 py-2 text-right font-semibold w-20">VAT amt</th>
                <th className="px-2 py-2 text-right font-semibold w-24">Incl. VAT</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {value.items.map((item, idx) => {
                const group = (item.group ?? 'COGS') as ExpenseGroup
                const category = item.category || categoriesForGroup(group)[0]
                const subOptions = subCategoriesFor(group, category)
                const subValue = item.subCategory || subOptions[0] || ''
                const subChoices =
                  category === 'Inventory' && subValue && !subOptions.includes(subValue)
                    ? [...subOptions, subValue]
                    : subOptions
                return (
                <tr key={idx} className="border-t border-gray-100">
                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={disabled}
                      value={item.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                      className="w-full px-2 py-1 border border-gray-200 rounded text-xs"
                    />
                  </td>
                  <td className="p-1.5">
                    <select
                      disabled={disabled}
                      value={group}
                      onChange={(e) => {
                        const nextGroup = e.target.value as ExpenseGroup
                        updateItem(idx, defaultCategoryForGroup(nextGroup))
                      }}
                      className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs"
                    >
                      {EXPENSE_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-1.5">
                    <div className="flex flex-col gap-1">
                      {group === 'COGS' && (
                        <select
                          disabled={disabled}
                          value={category}
                          onChange={(e) => {
                            const nextCategory = e.target.value
                            const firstSub = subCategoriesFor(group, nextCategory)[0] ?? ''
                            updateItem(idx, {
                              group,
                              category: nextCategory,
                              subCategory: firstSub,
                            })
                          }}
                          className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs"
                        >
                          {CATEGORY_TREE.COGS.map((c) => (
                            <option key={c.category} value={c.category}>
                              {c.category}
                            </option>
                          ))}
                        </select>
                      )}
                      {group === 'CAPEX' ? (
                        <span className="px-1 text-[11px] text-gray-600">Kitchen Supplies</span>
                      ) : (
                        <select
                          disabled={disabled}
                          value={group === 'OPEX' ? category : subValue}
                          onChange={(e) => {
                            const next = e.target.value
                            if (group === 'OPEX') {
                              updateItem(idx, { group, category: next, subCategory: next })
                            } else {
                              updateItem(idx, { group, category, subCategory: next })
                            }
                          }}
                          className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs"
                        >
                          {(group === 'OPEX' ? ['OPEX', 'Mess'] : subChoices).map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      )}
                      {group === 'COGS' && category === 'Inventory' && (
                        <input
                          type="text"
                          disabled={disabled}
                          placeholder="Or type item name"
                          value={subValue}
                          onChange={(e) =>
                            updateItem(idx, {
                              group,
                              category: 'Inventory',
                              subCategory: e.target.value,
                            })
                          }
                          className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs"
                        />
                      )}
                    </div>
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={disabled}
                      value={item.unit ?? ''}
                      onChange={(e) => updateItem(idx, { unit: e.target.value || null })}
                      className="w-full px-2 py-1 border border-gray-200 rounded text-xs"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      disabled={disabled}
                      value={item.qty}
                      onChange={(e) => updateItem(idx, { qty: Number(e.target.value) }, 'qtyPrice')}
                      className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs text-right tabular-nums"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      disabled={disabled}
                      value={item.unitPrice}
                      onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) }, 'qtyPrice')}
                      className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs text-right tabular-nums"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      disabled={disabled}
                      value={item.netAmount}
                      onChange={(e) => updateItem(idx, { netAmount: Number(e.target.value) }, 'netVat')}
                      className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs text-right tabular-nums"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.5"
                      disabled={disabled}
                      value={item.vatPercent}
                      onChange={(e) => updateItem(idx, { vatPercent: Number(e.target.value) }, 'netVat')}
                      className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs text-right tabular-nums"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      disabled={disabled}
                      value={item.vatAmount}
                      onChange={(e) => {
                        const vatAmount = Number(e.target.value)
                        updateItem(idx, {
                          vatAmount,
                          amountInclVat: round2((Number(item.netAmount) || 0) + (vatAmount || 0)),
                        })
                      }}
                      className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs text-right tabular-nums"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      disabled={disabled}
                      value={item.amountInclVat}
                      onChange={(e) => updateItem(idx, { amountInclVat: Number(e.target.value) }, 'incl')}
                      className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs text-right tabular-nums font-medium"
                    />
                  </td>
                  <td className="p-1 text-center">
                    {value.items.length > 1 && !disabled && (
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        title="Remove line"
                        className="text-red-500 hover:text-red-700 px-1"
                      >
                        ×
                      </button>
                    )}
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 bg-gray-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={disabled}
            onClick={addItem}
            className="text-nutrafi-primary hover:text-nutrafi-dark font-medium disabled:opacity-50"
          >
            + Add line item
          </button>
          <div className="flex flex-wrap gap-4 tabular-nums">
            <span className="text-gray-600">
              Net: <strong className="text-gray-900">{value.netTotal.toFixed(2)}</strong>
            </span>
            <span className="text-gray-600">
              VAT: <strong className="text-gray-900">{value.vatTotal.toFixed(2)}</strong>
            </span>
            <span className="text-gray-600">
              Total: <strong className="text-nutrafi-dark">{value.grandTotal.toFixed(2)} AED</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
