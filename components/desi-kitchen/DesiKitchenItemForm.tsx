'use client'

import { FormEvent, useState } from 'react'
import { DESI_KITCHEN_CATEGORIES, formatDesiKitchenCategory } from '@/lib/desi-kitchen/catalog'

export interface DesiKitchenFormValue {
  name: string
  description: string
  category: string
  status: string
  variants: Array<{ label: string; price: string }>
  addonIds: number[]
}

interface AddonOption {
  id: number
  name: string
  price: number
}

interface DesiKitchenItemFormProps {
  initialValue: DesiKitchenFormValue
  addons: AddonOption[]
  submitLabel: string
  saving: boolean
  onSubmit: (value: DesiKitchenFormValue) => Promise<void>
}

export function DesiKitchenItemForm({
  initialValue,
  addons,
  submitLabel,
  saving,
  onSubmit,
}: DesiKitchenItemFormProps) {
  const [formData, setFormData] = useState<DesiKitchenFormValue>(initialValue)

  const updateVariant = (index: number, patch: Partial<{ label: string; price: string }>) => {
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)),
    }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await onSubmit(formData)
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="bg-white shadow rounded-lg p-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Name *</label>
          <input
            type="text"
            required
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Category *</label>
          <select
            required
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
          >
            {DESI_KITCHEN_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {formatDesiKitchenCategory(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
          <textarea
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            rows={3}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
          <select
            value={formData.status}
            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-medium text-gray-700">Sizes / prices *</label>
          <button
            type="button"
            onClick={() =>
              setFormData((prev) => ({
                ...prev,
                variants: [...prev.variants, { label: '', price: '' }],
              }))
            }
            className="text-sm text-nutrafi-primary hover:text-nutrafi-dark"
          >
            + Add size
          </button>
        </div>
        <div className="space-y-2">
          {formData.variants.map((variant, index) => (
            <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_140px_auto] gap-2">
              <input
                type="text"
                required
                placeholder="Size label, e.g. Medium"
                value={variant.label}
                onChange={(e) => updateVariant(index, { label: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
              <input
                type="number"
                required
                min="0"
                step="0.01"
                placeholder="AED"
                value={variant.price}
                onChange={(e) => updateVariant(index, { price: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
              {formData.variants.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      variants: prev.variants.filter((_, i) => i !== index),
                    }))
                  }
                  className="text-sm text-red-600"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Add-ons</label>
        <div className="flex flex-wrap gap-3">
          {addons.map((addon) => {
            const checked = formData.addonIds.includes(addon.id)
            return (
              <label key={addon.id} className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setFormData((prev) => ({
                      ...prev,
                      addonIds: checked
                        ? prev.addonIds.filter((id) => id !== addon.id)
                        : [...prev.addonIds, addon.id],
                    }))
                  }
                />
                {addon.name} +AED {addon.price}
              </label>
            )
          })}
          {addons.length === 0 && <span className="text-sm text-gray-500">No add-ons yet</span>}
        </div>
      </div>

      <div className="mt-6">
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 text-sm bg-nutrafi-primary text-white rounded hover:bg-nutrafi-dark disabled:opacity-50"
        >
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  )
}

export function toDesiKitchenPayload(value: DesiKitchenFormValue) {
  return {
    name: value.name,
    description: value.description,
    category: value.category,
    status: value.status,
    variants: value.variants.map((variant) => ({
      label: variant.label,
      price: parseFloat(variant.price),
    })),
    addonIds: value.addonIds,
  }
}
