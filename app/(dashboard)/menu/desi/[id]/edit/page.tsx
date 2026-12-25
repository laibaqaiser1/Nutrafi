'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useNotification } from '@/components/notifications/NotificationContext'
import {
  DesiKitchenItemForm,
  toDesiKitchenPayload,
  type DesiKitchenFormValue,
} from '@/components/desi-kitchen/DesiKitchenItemForm'

export default function EditDesiKitchenItemPage() {
  const router = useRouter()
  const params = useParams()
  const toast = useNotification()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [addons, setAddons] = useState<Array<{ id: number; name: string; price: number }>>([])
  const [initialValue, setInitialValue] = useState<DesiKitchenFormValue | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const response = await fetch(`/api/desi-kitchen/${params.id}`)
        if (!response.ok) throw new Error('Failed to load item')
        const data = await response.json()
        if (cancelled) return
        setAddons(data.addons || [])
        setInitialValue({
          name: data.item.name,
          description: data.item.description || '',
          category: data.item.category,
          status: data.item.status,
          variants: data.item.variants.map((variant: { label: string; price: number }) => ({
            label: variant.label,
            price: String(variant.price),
          })),
          addonIds: data.item.addons.map((addon: { id: number }) => addon.id),
        })
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : 'Failed to load item')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
    // toast.error is stable; the toast object identity changes whenever a notification is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id])

  const handleSubmit = async (value: DesiKitchenFormValue) => {
    setSaving(true)
    try {
      const response = await fetch(`/api/desi-kitchen/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toDesiKitchenPayload(value)),
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(typeof error.error === 'string' ? error.error : 'Failed to update item')
      }
      router.push('/menu?tab=desi')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update item')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="text-sm text-gray-500">Loading...</div>
  if (!initialValue) return <div className="text-sm text-gray-500">Item not found</div>

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-lg font-bold text-gray-900 mb-3">Edit Desi Kitchen Item</h1>
      <DesiKitchenItemForm
        initialValue={initialValue}
        addons={addons}
        submitLabel="Save Changes"
        saving={saving}
        onSubmit={handleSubmit}
      />
    </div>
  )
}
