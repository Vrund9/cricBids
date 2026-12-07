'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ChevronRight, Shield, Star } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, Card, EmptyState, PageLoader, StatusBadge } from '@/components/ui'
import { LocalDate } from '@/components/local-date'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { moneyShort } from '@/lib/format'
import type { OwnedTeamSummary } from '@/lib/types'

/** Teams this account owns. An owner of a single team goes straight to it. */
export default function MyTeamsPage() {
  const { user } = useAuth()
  const router = useRouter()
  const [teams, setTeams] = useState<OwnedTeamSummary[] | null>(null)
  const ownsTournaments = (user?.auctionsCreated ?? 0) > 0

  useEffect(() => {
    api<OwnedTeamSummary[]>('/owner/teams')
      .then((list) => {
        if (list.length === 1 && !ownsTournaments) router.replace(`/owner/${list[0].id}`)
        else setTeams(list)
      })
      .catch((e) => {
        toast.error((e as Error).message)
        setTeams([])
      })
  }, [router, ownsTournaments])

  if (!teams) return <PageLoader />

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <p className="text-sm text-ink-300">Hey {user?.name.split(' ')[0]} 👋</p>
      <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">My teams</h1>
      {teams.length === 0 ? (
        <div className="mt-10">
          <EmptyState icon={<Shield className="h-6 w-6" />} title="No teams yet">
            When an organiser invites you as a team owner, open the link in their email and your team will appear here.
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {teams.map((team) => (
            <li key={team.id}>
              <Link href={`/owner/${team.id}`} className="block">
                <Card className="group overflow-hidden transition hover:border-white/20">
                  <div className="flex items-center gap-4 p-5" style={{ background: `linear-gradient(90deg, ${team.color}30, transparent)` }}>
                    <Avatar src={team.logoUrl} name={team.shortName} size={56} rounded="xl" color={team.color} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-xl font-bold">{team.name}</p>
                      <p className="truncate text-sm text-ink-400">{team.tournament.name}</p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-ink-400 transition group-hover:translate-x-0.5 group-hover:text-white" />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/5 px-5 py-3 text-xs text-ink-300">
                    <StatusBadge status={team.tournament.status} />
                    {team.tournament.auctionDate && <LocalDate value={team.tournament.auctionDate} options={{ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }} />}
                    <span>{team.squadSize}/{team.tournament.maxSquad} players</span>
                    <span>{moneyShort(team.purse, team.tournament.currency)} left</span>
                    {team.shortlisted > 0 && <span className="inline-flex items-center gap-1 text-gold"><Star className="h-3 w-3 fill-current" /> {team.shortlisted}</span>}
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
