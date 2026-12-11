'use client'

import { use, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { money, roleMeta } from '@/lib/format'
import { Photo, PrintShell as Shell } from '@/components/print-shell'
import type { Player, Team, Tournament } from '@/lib/types'

interface Results {
  tournament: Tournament
  teams: Team[]
  players: Player[]
  bidCount: number
}

/**
 * Print-ready auction report. The browser's "Save as PDF" turns this HTML into the PDF, so the
 * design is real layout (A4 pages, team colours, photos) rather than a screenshot of the app.
 * `?team=<id>` limits it to one squad.
 */
export default function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [r, setR] = useState<Results | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [teamId, setTeamId] = useState<string | null>(null)
  const printed = useRef(false)

  useEffect(() => {
    setTeamId(new URLSearchParams(window.location.search).get('team'))
    api<Results>(`/tournaments/${id}/auction/results`).then(setR).catch((e) => setError((e as Error).message))
  }, [id])

  const sold = useMemo(() => (r?.players ?? []).filter((p) => p.status === 'SOLD'), [r])
  const teams = useMemo(() => (r ? (teamId ? r.teams.filter((t) => t.id === teamId) : r.teams) : []), [r, teamId])

  // Open the print dialog once everything (including photos) has had a moment to load.
  useEffect(() => {
    if (!r || printed.current) return
    printed.current = true
    document.title = `${r.tournament.name} — ${teamId ? teams[0]?.name ?? 'Team' : 'Auction'} report`
    const id = setTimeout(() => window.print(), 900)
    return () => clearTimeout(id)
  }, [r, teamId, teams])

  if (error) return <Shell><p className="msg">{error}. Open this report from the Results page while signed in.</p></Shell>
  if (!r) return <Shell><p className="msg">Preparing your report…</p></Shell>

  const t = r.tournament
  const cur = t.currency
  const total = sold.reduce((a, p) => a + (p.soldPrice ?? 0), 0)
  const top = [...sold].sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)).slice(0, 5)
  const unsold = r.players.filter((p) => p.status !== 'SOLD' && p.approved)
  const date = t.auctionDate ? new Date(t.auctionDate).toLocaleDateString(undefined, { dateStyle: 'long' }) : null

  return (
    <Shell>
      <div className="toolbar">
        <span>Use <b>Save as PDF</b> as the destination in the print dialog.</span>
        <button onClick={() => window.print()}>Download PDF</button>
      </div>

      {!teamId && (
        <section className="page cover">
          <header className="hero">
            {t.logoUrl ? <img src={t.logoUrl} alt="" className="logo" /> : <div className="logo logo-fallback">{t.name.slice(0, 2).toUpperCase()}</div>}
            <div>
              <p className="eyebrow">Player auction report</p>
              <h1>{t.name}</h1>
              <p className="meta">{[date, t.venue].filter(Boolean).join(' · ')}</p>
            </div>
          </header>
          <div className="stats">
            <Stat label="Players sold" value={String(sold.length)} />
            <Stat label="Total spent" value={money(total, cur)} />
            <Stat label="Teams" value={String(r.teams.length)} />
            <Stat label="Bids placed" value={String(r.bidCount)} />
          </div>

          {top.length > 0 && (
            <>
              <h2 className="section">Top buys</h2>
              <ol className="top">
                {top.map((p, i) => {
                  const tm = r.teams.find((x) => x.id === p.soldTeamId)
                  return (
                    <li key={p.id} style={{ borderTopColor: tm?.color }}>
                      <span className="rank">#{i + 1}</span>
                      <Photo src={p.photoUrl} name={p.name} size={64} />
                      <b className="tname">{p.name}</b>
                      <span className="small" style={{ color: tm?.color && `color-mix(in oklab, ${tm.color} 58%, black)` }}>{tm?.name}</span>
                      <span className="price">{money(p.soldPrice, cur)}</span>
                    </li>
                  )
                })}
              </ol>
            </>
          )}

          <h2 className="section">Team summary</h2>
          <table className="tbl">
            <thead><tr><th>Team</th><th>Owner</th><th className="num">Players</th><th className="num">Spent</th><th className="num">Purse left</th></tr></thead>
            <tbody>
              {r.teams.map((tm) => {
                const squad = sold.filter((p) => p.soldTeamId === tm.id)
                return (
                  <tr key={tm.id}>
                    <td><span className="dot" style={{ background: tm.color }} />{tm.name}</td>
                    <td>{tm.ownerName || '—'}</td>
                    <td className="num">{squad.length}</td>
                    <td className="num">{money(squad.reduce((a, p) => a + (p.soldPrice ?? 0), 0), cur)}</td>
                    <td className="num">{money(tm.purse, cur)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}

      {teams.map((tm) => {
        const squad = sold.filter((p) => p.soldTeamId === tm.id).sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0))
        const spent = squad.reduce((a, p) => a + (p.soldPrice ?? 0), 0)
        return (
          <section key={tm.id} className="page team">
            <header className="teamhead" style={{ background: `linear-gradient(100deg, ${tm.color}, ${tm.color}cc)` }}>
              {tm.logoUrl ? <img src={tm.logoUrl} alt="" className="tlogo" /> : <div className="tlogo tlogo-fallback">{tm.shortName}</div>}
              <div>
                <p className="eyebrow light">{t.name}</p>
                <h2>{tm.name}</h2>
                <p className="meta light">{tm.ownerName ? `Owner: ${tm.ownerName} · ` : ''}{squad.length} players · spent {money(spent, cur)} · left {money(tm.purse, cur)}</p>
              </div>
            </header>
            {squad.length ? (
              <table className="tbl squad">
                <thead><tr><th>#</th><th>Player</th><th>Role</th><th>Category</th><th className="num">Price</th></tr></thead>
                <tbody>
                  {squad.map((p, i) => (
                    <tr key={p.id}>
                      <td className="muted">{i + 1}</td>
                      <td><div className="pl"><Photo src={p.photoUrl} name={p.name} size={30} /><span>{p.name}{p.retained && <em className="small"> · retained</em>}</span></div></td>
                      <td><span className="role" style={{ color: `color-mix(in oklab, ${roleMeta(p.role).color} 58%, black)`, borderColor: roleMeta(p.role).color }}>{p.role}</span></td>
                      <td>{p.category || '—'}</td>
                      <td className="num strong">{money(p.soldPrice, cur)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td colSpan={3}>Total</td><td /><td className="num strong">{money(spent, cur)}</td></tr></tfoot>
              </table>
            ) : (
              <p className="msg">No players bought.</p>
            )}
          </section>
        )
      })}

      {!teamId && unsold.length > 0 && (
        <section className="page">
          <h2 className="section">Unsold players ({unsold.length})</h2>
          <div className="chips">{unsold.map((p) => <span key={p.id}>{p.name}</span>)}</div>
        </section>
      )}
      <p className="foot">Generated by BidWicket · {new Date().toLocaleString()}</p>
    </Shell>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="small">{label}</span>
      <b>{value}</b>
    </div>
  )
}
