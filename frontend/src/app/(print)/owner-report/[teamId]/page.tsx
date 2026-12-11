'use client'

import { use, useEffect, useMemo, useRef, useState } from 'react'
import { normRole } from '@/components/squad'
import { basePriceOf } from '@/components/team-squad'
import { Photo, PrintShell } from '@/components/print-shell'
import { api } from '@/lib/api'
import { asLink, briefValue, linkLabel } from '@/lib/display'
import { money, roleMeta } from '@/lib/format'
import { columnValue, filterPlayers, ownerColumns, savedColumns, type StatusFilter } from '@/lib/owner-columns'
import type { OwnerPlayer, OwnerView } from '@/lib/types'

const STATUS: Record<string, string> = { SOLD: 'Sold', UNSOLD: 'Unsold', LIVE: 'On the block', AVAILABLE: 'Available' }

/**
 * Print-ready list for a team owner: the player list (with the filters they had on) or their shortlist,
 * showing the columns they chose. The browser's "Save as PDF" makes the PDF.
 */
export default function OwnerReportPage({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = use(params)
  const [view, setView] = useState<OwnerView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState<URLSearchParams | null>(null)
  const [chosen, setChosen] = useState<string[]>([])
  const printed = useRef(false)

  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search))
    setChosen(savedColumns(teamId))
    api<OwnerView>(`/owner/teams/${teamId}`).then(setView).catch((e) => setError((e as Error).message))
  }, [teamId])

  const shortlist = query?.get('list') === 'shortlist'
  const players = useMemo<OwnerPlayer[]>(() => {
    if (!view || !query) return []
    if (shortlist) {
      const byId = new Map(view.players.map((p) => [p.id, p]))
      return view.shortlist.map((id) => byId.get(id)).filter(Boolean) as OwnerPlayer[]
    }
    const status = (query.get('status') as StatusFilter) || 'all'
    return filterPlayers(view.players, { q: query.get('q') ?? '', role: query.get('role') || null, status }, normRole)
  }, [view, query, shortlist])
  const columns = useMemo(() => (view ? ownerColumns(view.players).filter((c) => chosen.includes(c.key)) : []), [view, chosen])
  const team = view?.teams.find((x) => x.id === view.teamId)

  // Open the print dialog once everything (including photos) has had a moment to load.
  useEffect(() => {
    if (!view || !team || printed.current) return
    printed.current = true
    document.title = `${team.name} — ${shortlist ? 'Shortlist' : 'Players'}`
    const id = setTimeout(() => window.print(), 900)
    return () => clearTimeout(id)
  }, [view, team, shortlist])

  if (error) return <PrintShell><p className="msg">{error}. Open this list from your team page while signed in.</p></PrintShell>
  if (!view || !team) return <PrintShell><p className="msg">Preparing your list…</p></PrintShell>

  const t = view.tournament
  const cur = t.currency
  const teamName = new Map(view.teams.map((x) => [x.id, x.shortName]))
  const filters = !shortlist && query ? [query.get('q') && `“${query.get('q')}”`, query.get('role') && `${query.get('role')}s`, query.get('status') && query.get('status') !== 'all' && query.get('status')].filter(Boolean) : []

  // A detail as it fits on paper: links by their site, long answers without the note in brackets.
  const short = (p: OwnerPlayer, key: string) => {
    const v = columnValue(p, key)
    const link = v && asLink(v)
    return link ? linkLabel(link) : briefValue(v)
  }
  const target = (p: OwnerPlayer) => {
    const range = view.ranges?.[p.id]
    return range && (range.min != null || range.max != null) ? [range.min != null ? money(range.min, cur) : '', range.max != null ? money(range.max, cur) : ''].join(' – ') : '—'
  }
  const status = (p: OwnerPlayer) => (p.status === 'SOLD' ? `Sold · ${teamName.get(p.soldTeamId ?? '') ?? ''}` : STATUS[p.status] ?? p.status)
  const price = (p: OwnerPlayer) => (shortlist ? target(p) : money(p.status === 'SOLD' ? p.soldPrice : basePriceOf(p, t), cur))
  const role = (p: OwnerPlayer) => <span className="role" style={{ color: `color-mix(in oklab, ${roleMeta(p.role).color} 58%, black)`, borderColor: roleMeta(p.role).color }}>{p.roleLabel || p.role}</span>
  // A few columns fit a table; more would squeeze every cell, so each player gets a card instead.
  const cards = columns.length > 4
  return (
    <PrintShell>
      <style>{`
        .rpt .tbl tr, .rpt .pcard { break-inside: avoid; page-break-inside: avoid; }
        .rpt .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .rpt .pcard { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; }
        .rpt .pcard .top { display: flex; align-items: center; gap: 10px; padding-bottom: 8px; margin-bottom: 8px; border-bottom: 1px solid var(--line); }
        .rpt .pcard .nm { font-weight: 700; font-size: 13px; line-height: 1.2; }
        .rpt .pcard .sub { display: flex; gap: 6px; align-items: center; margin-top: 3px; }
        .rpt .pcard .right { margin-left: auto; text-align: right; font-size: 11px; color: var(--mute); white-space: nowrap; }
        .rpt .pcard .right b { display: block; font-size: 13px; color: var(--ink); }
        .rpt .pcard dl { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; }
        .rpt .pcard dt { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--mute); }
        .rpt .pcard dd { font-size: 11.5px; font-weight: 600; overflow-wrap: anywhere; }
        @media screen and (max-width: 640px) { .rpt .cards { grid-template-columns: 1fr; } }
      `}</style>
      <div className="toolbar">
        <span>Use <b>Save as PDF</b> as the destination in the print dialog.</span>
        <button onClick={() => window.print()}>Download PDF</button>
      </div>
      <section className="page">
        <header className="teamhead" style={{ background: `linear-gradient(100deg, ${team.color}, ${team.color}cc)` }}>
          {team.logoUrl ? <img src={team.logoUrl} alt="" className="tlogo" /> : <div className="tlogo tlogo-fallback">{team.shortName}</div>}
          <div>
            <p className="eyebrow light">{t.name}</p>
            <h2>{team.name} · {shortlist ? 'Shortlist' : 'Players'}</h2>
            <p className="meta light">
              {players.length} player{players.length === 1 ? '' : 's'}{filters.length ? ` · ${filters.join(' · ')}` : ''} · purse left {money(team.purse, cur)}
            </p>
          </div>
        </header>
        {!players.length ? (
          <p className="msg">No players in this list.</p>
        ) : cards ? (
          <div className="cards">
            {players.map((p) => {
              const facts = columns.map((c) => ({ c, v: short(p, c.key) })).filter((x) => x.v)
              return (
                <article key={p.id} className="pcard">
                  <div className="top">
                    <Photo src={p.photoUrl} name={p.name} size={34} />
                    <div>
                      <div className="nm"><span className="muted">#{p.serial}</span> {p.name}</div>
                      <div className="sub">{role(p)}</div>
                    </div>
                    <div className="right">{status(p)}<b>{price(p)}</b></div>
                  </div>
                  {facts.length ? (
                    <dl>
                      {facts.map(({ c, v }) => (
                        <div key={c.key}><dt>{c.label}</dt><dd>{v}</dd></div>
                      ))}
                    </dl>
                  ) : (
                    <p className="small">No details</p>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <table className="tbl squad">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Role</th>
                {columns.map((c) => <th key={c.key}>{c.label}</th>)}
                <th>Status</th>
                <th className="num">{shortlist ? 'Target' : 'Price'}</th>
              </tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id}>
                  <td className="muted">{p.serial}</td>
                  <td><div className="pl"><Photo src={p.photoUrl} name={p.name} size={28} /><span>{p.name}</span></div></td>
                  <td>{role(p)}</td>
                  {columns.map((c) => <td key={c.key}>{short(p, c.key) || '—'}</td>)}
                  <td>{status(p)}</td>
                  <td className="num strong">{price(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <p className="foot">Private to {team.name} · Generated by BidWicket · {new Date().toLocaleString()}</p>
    </PrintShell>
  )
}
