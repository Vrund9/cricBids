'use client'

import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { TournamentProvider } from './tournament-context'
import { UpgradeProvider } from './upgrade'
import { Card, EmptyState, Field, PageLoader, Select } from './ui'
import { api } from '@/lib/api'
import type { TournamentSummary } from '@/lib/types'

/**
 * Settings pages that apply per tournament start with a tournament picker (preselected from ?t=,
 * e.g. when coming from a tournament page), then render `children` inside that tournament's context.
 * Completed auctions are final, so they aren't offered.
 */
export function SettingsTournament({ hint, empty, children }: { hint: string; empty: string; children: React.ReactNode }) {
  return (
    <Suspense fallback={<PageLoader />}>
      <Picker hint={hint} empty={empty}>{children}</Picker>
    </Suspense>
  )
}

function Picker({ hint, empty, children }: { hint: string; empty: string; children: React.ReactNode }) {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const [items, setItems] = useState<TournamentSummary[] | null>(null)

  useEffect(() => {
    api<TournamentSummary[]>('/tournaments')
      .then((all) => setItems(all.filter((t) => t.status !== 'COMPLETED')))
      .catch((e) => toast.error(e.message))
  }, [])

  if (!items) return <PageLoader />
  if (!items.length) {
    return (
      <EmptyState title="No upcoming auctions" action={<Link href="/dashboard" className="text-sm font-semibold text-lime-glow">Create an auction</Link>}>
        {empty}
      </EmptyState>
    )
  }

  const wanted = params.get('t')
  const selected = items.find((t) => t.id === wanted) ?? items[0]

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <Field label="Tournament" hint={hint}>
          <Select value={selected.id} onChange={(e) => router.replace(`${pathname}?t=${e.target.value}`, { scroll: false })}>
            {items.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
      </Card>
      <TournamentProvider key={selected.id} id={selected.id} fallback={<PageLoader />} onError={(e) => <EmptyState title="Can’t open this tournament">{e.message}</EmptyState>}>
        <UpgradeProvider>{children}</UpgradeProvider>
      </TournamentProvider>
    </div>
  )
}
