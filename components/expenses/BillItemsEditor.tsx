'use client'

import { Fragment } from 'react'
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

  const updateItem = (index: number, patch: Partial<ExpenseBillItemInput>) => {
    const nextItems = value.items.map((item, i) => (i === index ? { ...item, ...patch } : item))
    onChange({ ...value, items: nextItems })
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
        vatPercent: 0,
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
    onChange({ ...value, items: nextItems })
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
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
        <div className="lg:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Supplier Name</label>
          <input
            type="text"
            disabled={disabled}
            value={value.supplierName}
            onChange={(e) => updateField('supplierName', e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Invoice No</label>
          <input
            type="text"
            disabled={disabled}
            value={value.invoiceNo ?? ''}
            onChange={(e) => updateField('invoiceNo', e.target.value || null)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-nutrafi-primary focus:border-transparent"
          />
        </div>
        <div className="lg:col-span-2">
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
        <div className="lg:col-span-3">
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
          <table className="min-w-[860px] w-full text-sm">
            <thead className="bg-nutrafi-primary text-white">
              <tr>
                <th className="px-2 py-2 text-center font-semibold w-10">#</th>
                <th className="px-2 py-2 text-left font-semibold">Item</th>
                <th className="px-2 py-2 text-right font-semibold w-[72px]">Qty</th>
                <th className="px-2 py-2 text-left font-semibold w-[72px]">Unit</th>
                <th className="px-2 py-2 text-right font-semibold w-[88px]">Price</th>
                <th className="px-2 py-2 text-right font-semibold w-[88px]">Net</th>
                <th className="px-2 py-2 text-right font-semibold w-[68px]">VAT %</th>
                <th className="px-2 py-2 text-right font-semibold w-[80px]">VAT</th>
                <th className="px-2 py-2 text-right font-semibold w-[88px]">Total</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {value.items.map((item, idx) => {
                const group = (item.group ?? 'COGS') as ExpenseGroup
                const category = item.category || categoriesForGroup(group)[0]
                const subOptions = subCategoriesFor(group, category)
                const subValue = item.subCategory || subOptions[0] || ''
                const isCustomInventory =
                  group === 'COGS' &&
                  category === 'Inventory' &&
                  (!subValue || !subOptions.includes(subValue))
                const subChoices = subOptions
                const stripe = idx % 2 === 0 ? 'bg-white' : 'bg-[#f4f7ee]'
                return (
                  <Fragment key={idx}>
                    <tr className={`border-t-2 border-nutrafi-primary/25 align-top ${stripe}`}>
                      <td className="p-1.5 text-center align-middle">
                        <span className="inline-flex h-6 w-6 items-center justify-center text-[13px] font-semibold text-black">
                          {idx + 1}
                        </span>
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          disabled={disabled}
                          value={item.description}
                          onChange={(e) => updateItem(idx, { description: e.target.value })}
                          className="w-full min-w-[180px] px-2 py-1.5 border border-gray-200 rounded text-sm"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={disabled}
                          value={item.qty}
                          onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                          className="w-full px-1.5 py-1.5 border border-gray-200 rounded text-sm text-right tabular-nums"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          disabled={disabled}
                          value={item.unit ?? ''}
                          onChange={(e) => updateItem(idx, { unit: e.target.value || null })}
                          className="w-full px-1.5 py-1.5 border border-gray-200 rounded text-sm"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={disabled}
                          value={item.unitPrice}
                          onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                          className="w-full px-1.5 py-1.5 border border-gray-200 rounded text-sm text-right tabular-nums"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={disabled}
                          value={item.netAmount}
                          onChange={(e) => updateItem(idx, { netAmount: Number(e.target.value) })}
                          className="w-full px-1.5 py-1.5 border border-gray-200 rounded text-sm text-right tabular-nums"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.5"
                          disabled={disabled}
                          value={item.vatPercent}
                          onChange={(e) => updateItem(idx, { vatPercent: Number(e.target.value) })}
                          className="w-full px-1.5 py-1.5 border border-gray-200 rounded text-sm text-right tabular-nums"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={disabled}
                          value={item.vatAmount}
                          onChange={(e) => updateItem(idx, { vatAmount: Number(e.target.value) })}
                          className="w-full px-1.5 py-1.5 border border-gray-200 rounded text-sm text-right tabular-nums"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="0.01"
                          disabled={disabled}
                          value={item.amountInclVat}
                          onChange={(e) => updateItem(idx, { amountInclVat: Number(e.target.value) })}
                          className="w-full px-1.5 py-1.5 border border-gray-200 rounded text-sm text-right tabular-nums font-medium"
                        />
                      </td>
                      <td className="p-1.5 text-center">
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
                    <tr className={stripe}>
                      <td></td>
                      <td colSpan={9} className="px-1.5 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            disabled={disabled}
                            value={group}
                            onChange={(e) => {
                              const nextGroup = e.target.value as ExpenseGroup
                              updateItem(idx, defaultCategoryForGroup(nextGroup))
                            }}
                            className="px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                          >
                            {EXPENSE_GROUPS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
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
                              className="px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                            >
                              {CATEGORY_TREE.COGS.map((c) => (
                                <option key={c.category} value={c.category}>
                                  {c.category}
                                </option>
                              ))}
                            </select>
                          )}
                          {group === 'CAPEX' ? (
                            <span className="text-xs text-gray-600">Kitchen Supplies</span>
                          ) : (
                            <select
                              disabled={disabled}
                              value={group === 'OPEX' ? category : isCustomInventory ? '__custom__' : subValue}
                              onChange={(e) => {
                                const next = e.target.value
                                if (next === '__custom__') {
                                  updateItem(idx, {
                                    group,
                                    category: 'Inventory',
                                    subCategory: '',
                                  })
                                  return
                                }
                                if (group === 'OPEX') {
                                  updateItem(idx, { group, category: next, subCategory: next })
                                } else {
                                  updateItem(idx, { group, category, subCategory: next })
                                }
                              }}
                              className="px-2 py-1 border border-gray-200 rounded text-xs bg-white min-w-[140px]"
                            >
                              {(group === 'OPEX' ? ['OPEX', 'Mess'] : subChoices).map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                              {group === 'COGS' && category === 'Inventory' && (
                                <option value="__custom__">New item…</option>
                              )}
                            </select>
                          )}
                          {isCustomInventory && (
                            <input
                              type="text"
                              disabled={disabled}
                              placeholder="New item name"
                              value={subValue}
                              onChange={(e) =>
                                updateItem(idx, {
                                  group,
                                  category: 'Inventory',
                                  subCategory: e.target.value,
                                })
                              }
                              className="px-2 py-1 border border-gray-200 rounded text-xs bg-white min-w-[140px]"
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  </Fragment>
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
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <label className="text-gray-600 flex items-center gap-1">
              Net
              <input
                type="number"
                step="0.01"
                disabled={disabled}
                value={value.netTotal}
                onChange={(e) => updateField('netTotal', Number(e.target.value))}
                className="w-20 px-1.5 py-1 border border-gray-200 rounded text-sm text-right"
              />
            </label>
            <label className="text-gray-600 flex items-center gap-1">
              VAT
              <input
                type="number"
                step="0.01"
                disabled={disabled}
                value={value.vatTotal}
                onChange={(e) => updateField('vatTotal', Number(e.target.value))}
                className="w-20 px-1.5 py-1 border border-gray-200 rounded text-sm text-right"
              />
            </label>
            <label className="text-gray-600 flex items-center gap-1">
              Receipt total
              <input
                type="number"
                step="0.01"
                disabled={disabled}
                value={value.grandTotal}
                onChange={(e) => updateField('grandTotal', Number(e.target.value))}
                className="w-24 px-1.5 py-1 border border-gray-200 rounded text-sm text-right font-semibold text-nutrafi-dark"
              />
              AED
            </label>
            {Math.abs(recalculateBillTotals(value.items).vatTotal - value.vatTotal) > 0.05 && (
              <span className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                Line VAT sums to {recalculateBillTotals(value.items).vatTotal.toFixed(2)}. Receipt VAT is kept.
              </span>
            )}
            {Math.abs(recalculateBillTotals(value.items).grandTotal - value.grandTotal) > 0.05 && (
              <span className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                Line items sum to {recalculateBillTotals(value.items).grandTotal.toFixed(2)}. Receipt total is kept.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
