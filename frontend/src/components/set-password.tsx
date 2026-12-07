'use client'

import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, Field, PasswordInput } from './ui'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { User } from '@/lib/types'

/**
 * Shown instead of the app to someone signed in with a temporary password an organiser created
 * for them. Once they choose their own, the organiser no longer knows it.
 */
export function SetPasswordGate() {
  const { user, setUser } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) return toast.error('The two passwords don’t match')
    setBusy(true)
    try {
      await api('/auth/change-password', { body: { newPassword: password } })
      setUser(await api<User>('/auth/me'))
      toast.success('Password saved — welcome aboard!')
    } catch (err) {
      toast.error((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Card className="p-7">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-lime-glow/15 text-lime-glow"><KeyRound className="h-6 w-6" /></div>
        <h1 className="mt-4 font-display text-2xl font-bold">Choose your password</h1>
        <p className="mt-1.5 text-sm text-ink-300">
          Hi {user?.name.split(' ')[0]}, you signed in with a temporary password from your organiser. Pick your own to continue — you’ll use it from now on.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="New password" htmlFor="new-password" hint="At least 8 characters">
            <PasswordInput id="new-password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm-password">
            <PasswordInput id="confirm-password" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>Save and continue</Button>
        </form>
      </Card>
    </main>
  )
}
