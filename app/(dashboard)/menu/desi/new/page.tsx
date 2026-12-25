'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useNotification } from '@/components/notifications/NotificationContext'
import {
  DesiKitchenItemForm,
  toDesiKitchenPayload,
  type DesiKitchenFormValue,
} from '@/components/desi-kitchen/DesiKitchenItemForm'

export default function NewDesiKitchenItemPage() {
  const router = useRouter()
  const toast = useNotification()
  const [saving, setSaving] = useState(false)
  const [addons, setAddons] = useState<Array<{ id: number; name: string; price: number }>>([])

  useEffect(() => {
    const controller = new AbortController()
    void fetch('/api/desi-kitchen', { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => setAddons(data.addons || []))
      .catch(() => {
        if (!controller.signal.aborted) setAddons([])
      })
    return () => controller.abort()
  }, [])

  const handleSubmit = async (value: DesiKitchenFormValue) => {
    setSaving(true)
    try {
      const response = await fetch('/api/desi-kitchen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toDesiKitchenPayload(value)),
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(typeof error.error === 'string' ? error.error : 'Failed to create item')
      }
      router.push('/menu?tab=desi')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create item')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-lg font-bold text-gray-900 mb-3">Add Desi Kitchen Item</h1>
      <DesiKitchenItemForm
        initialValue={{
          name: '',
          description: '',
          category: 'TEA',
          status: 'ACTIVE',
          variants: [{ label: 'Regular', price: '' }],
          addonIds: [],
        }}
        addons={addons}
        submitLabel="Create Item"
        saving={saving}
        onSubmit={handleSubmit}
      />
    </div>
  )
}
