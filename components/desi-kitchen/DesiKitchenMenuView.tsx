'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useNotification } from '@/components/notifications/NotificationContext'
import {
  DESI_KITCHEN_CATEGORIES,
  formatDesiKitchenCategory,
  formatDesiKitchenPrices,
} from '@/lib/desi-kitchen/catalog'

interface DesiKitchenItem {
  id: number
  name: string
  description: string | null
  category: string
  status: string
  variants: Array<{ id: number; label: string; price: number }>
  addons: Array<{ id: number; name: string; price: number }>
}

export function DesiKitchenMenuView() {
  const toast = useNotification()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const [items, setItems] = useState<DesiKitchenItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [viewItem, setViewItem] = useState<DesiKitchenItem | null>(null)

  useEffect(() => {
    if (!viewItem) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setViewItem(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [viewItem])

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()

    const fetchItems = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (debouncedSearch) params.set('search', debouncedSearch)
        if (category) params.set('category', category)
        if (status) params.set('status', status)
        const response = await fetch(`/api/desi-kitchen?${params.toString()}`, {
          signal: controller.signal,
        })
        if (!response.ok) {
          const body = await response.json().catch(() => ({}))
          throw new Error(body.error || 'Failed to load Desi Kitchen menu')
        }
        const data = await response.json()
        setItems(data.items || [])
      } catch (error) {
        if (controller.signal.aborted) return
        toastRef.current.error(error instanceof Error ? error.message : 'Failed to load Desi Kitchen menu')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void fetchItems()
    return () => controller.abort()
  }, [debouncedSearch, category, status])

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this Desi Kitchen item?')) return
    try {
      const response = await fetch(`/api/desi-kitchen/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to delete item')
      }
      toastRef.current.success('Item deleted')
      setItems((prev) => prev.filter((item) => item.id !== id))
    } catch (error) {
      toastRef.current.error(error instanceof Error ? error.message : 'Failed to delete item')
    }
  }

  return (
    <div>
      <div className="bg-white p-2 lg:p-4 rounded shadow lg:rounded-lg mb-3 lg:mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 lg:gap-4">
          <input
            type="text"
            placeholder="Search by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-2 py-1.5 text-sm border border-gray-300 rounded"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-2 py-1.5 text-sm border border-gray-300 rounded"
          >
            <option value="">All Categories</option>
            {DESI_KITCHEN_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {formatDesiKitchenCategory(value)}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-2 py-1.5 text-sm border border-gray-300 rounded"
          >
            <option value="">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="text-center py-4 text-sm">Loading...</div>
      ) : (
        <div className="bg-white shadow overflow-hidden sm:rounded">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-nutrafi-primary">
                <tr>
                  <th className="px-2 lg:px-6 py-2 lg:py-3 text-left text-xs font-bold text-white uppercase tracking-wider whitespace-nowrap">Name</th>
                  <th className="px-2 lg:px-6 py-2 lg:py-3 text-left text-xs font-bold text-white uppercase tracking-wider whitespace-nowrap">Category</th>
                  <th className="px-2 lg:px-6 py-2 lg:py-3 text-left text-xs font-bold text-white uppercase tracking-wider whitespace-nowrap">Price</th>
                  <th className="px-2 lg:px-6 py-2 lg:py-3 text-left text-xs font-bold text-white uppercase tracking-wider whitespace-nowrap">Add-ons</th>
                  <th className="px-2 lg:px-6 py-2 lg:py-3 text-left text-xs font-bold text-white uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-2 lg:px-6 py-2 lg:py-3 text-left text-xs font-bold text-white uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setViewItem(item)}
                    className="cursor-pointer hover:bg-[#f0f4e8]/60"
                  >
                    <td className="px-2 py-2 lg:px-6 lg:py-4 whitespace-nowrap font-medium text-gray-900">{item.name}</td>
                    <td className="px-2 py-2 lg:px-6 lg:py-4 whitespace-nowrap text-gray-500">
                      {formatDesiKitchenCategory(item.category)}
                    </td>
                    <td className="px-2 py-2 lg:px-6 lg:py-4 text-gray-500 whitespace-nowrap">
                      {formatDesiKitchenPrices(item.variants).map((line) => (
                        <div key={line}>{line}</div>
                      ))}
                    </td>
                    <td className="px-2 py-2 lg:px-6 lg:py-4 text-gray-500 whitespace-nowrap">
                      {item.addons.length > 0
                        ? item.addons.map((addon) => `${addon.name} +AED ${addon.price}`).join(', ')
                        : '-'}
                    </td>
                    <td className="px-2 py-2 lg:px-6 lg:py-4 whitespace-nowrap">
                      <span
                        className={`px-1.5 inline-flex text-xs leading-4 font-semibold rounded ${
                          item.status === 'ACTIVE' ? 'bg-[#f0f4e8] text-nutrafi-dark' : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-2 py-2 lg:px-6 lg:py-4 whitespace-nowrap font-medium">
                      <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setViewItem(item)}
                          className="text-nutrafi-primary hover:text-nutrafi-dark"
                        >
                          View
                        </button>
                        <Link
                          href={`/menu/desi/${item.id}/edit`}
                          prefetch={false}
                          className="text-nutrafi-primary hover:text-nutrafi-dark"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          className="text-red-600 hover:text-red-800"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {items.length === 0 && (
            <div className="text-center py-4 text-sm text-gray-500">No Desi Kitchen items found</div>
          )}
        </div>
      )}

      {viewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 lg:p-6"
          onClick={() => setViewItem(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between bg-[#f0f4e8]">
              <div>
                <h2 className="text-base font-semibold text-gray-900">{viewItem.name}</h2>
                <p className="text-xs text-gray-500">{formatDesiKitchenCategory(viewItem.category)}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewItem(null)}
                className="px-2.5 py-1 text-gray-600 hover:text-gray-900 rounded-md hover:bg-white/60 text-lg leading-none"
              >
                ×
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`px-2 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${
                    viewItem.status === 'ACTIVE' ? 'bg-[#f0f4e8] text-nutrafi-dark' : 'bg-red-100 text-red-800'
                  }`}
                >
                  {viewItem.status}
                </span>
                <Link
                  href={`/menu/desi/${viewItem.id}/edit`}
                  prefetch={false}
                  className="text-sm text-nutrafi-primary hover:text-nutrafi-dark"
                >
                  Edit item
                </Link>
              </div>

              {viewItem.description && (
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Description</p>
                  <p className="text-sm text-gray-900">{viewItem.description}</p>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Sizes / prices</p>
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 text-left text-xs text-gray-600">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Size</th>
                        <th className="px-3 py-2 font-semibold text-right">Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewItem.variants.map((variant) => (
                        <tr key={variant.id} className="border-t border-gray-100">
                          <td className="px-3 py-2 text-gray-900">
                            {variant.label === 'Regular' ? 'Regular' : variant.label}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">AED {variant.price}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Add-ons</p>
                {viewItem.addons.length > 0 ? (
                  <ul className="text-sm text-gray-900 space-y-1">
                    {viewItem.addons.map((addon) => (
                      <li key={addon.id}>
                        {addon.name} +AED {addon.price}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500">No add-ons</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
