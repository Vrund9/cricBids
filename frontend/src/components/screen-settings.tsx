'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Link2, MonitorPlay, Projector } from 'lucide-react'
import { toast } from 'sonner'
import { useTournament } from './tournament-context'
import { Card, Input, Select, Switch } from './ui'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useLiveAuction } from '@/lib/live'
import { BUILTIN_COLUMNS, SCREEN_PART_GROUPS, columnHeading, columnLabel, extraHeadings, extraKey, isExtra, linkColumns, profileUrlOf, screenParts, uploadColumns } from '@/lib/display'
import type { DisplaySettings, Player, ScreenPart } from '@/lib/types'

/**
 * What the big screen and projector show for the tournament in the surrounding TournamentProvider
 * (Settings → Screen display). Every switch saves at once and reaches open screens live.
 */
export function ScreenSettings() {
  const { t } = useTournament()
  const [display, setDisplay] = useState<DisplaySettings>(t.display)
  const [players, setPlayers] = useState<Player[]>([])
  useEffect(() => setDisplay(t.display), [t.display])
  useEffect(() => {
    api<Player[]>(`/tournaments/${t.id}/players`).then(setPlayers).catch(() => setPlayers([]))
  }, [t.id])
  const parts = screenParts(display.screen)

  // Optimistic: the switch flips at once. Only the newest save's answer is applied, so flipping several
  // switches quickly never lets an older reply undo a newer flip; a failure reloads what's really saved.
  const latest = useRef(0)
  const save = async (patch: Partial<DisplaySettings>, next: DisplaySettings) => {
    const n = ++latest.current
    setDisplay(next)
    try {
      const saved = await api<DisplaySettings>(`/tournaments/${t.id}/display`, { method: 'PUT', body: patch })
      if (n === latest.current) setDisplay(saved)
    } catch (e) {
      toast.error((e as Error).message)
      if (n === latest.current) setDisplay(await api<{ display: DisplaySettings }>(`/tournaments/${t.id}`).then((r) => r.display).catch(() => display))
    }
  }
  const setPart = (key: ScreenPart, on: boolean) => save({ screen: { [key]: on } as DisplaySettings['screen'] }, { ...display, screen: { ...parts, [key]: on } })

  // Player details: the Excel/form columns first, then the standard public fields — same order as the Columns menu.
  // Pictures players upload in the form are only for the organiser, so they're not offered here.
  const fields = useMemo(() => [...extraHeadings(players).map(extraKey).filter((k) => !uploadColumns(players).includes(k)), ...BUILTIN_COLUMNS.filter((c) => c.screen).map((c) => c.key as string)], [players])
  const setField = (key: string, on: boolean) => {
    const chosen = new Set(display.screenFields)
    if (on) chosen.add(key)
    else chosen.delete(key)
    const kept = display.screenFields.filter((k) => !fields.includes(k))
    const screenFields = [...fields.filter((k) => chosen.has(k)), ...kept]
    void save({ screenFields }, { ...display, screenFields })
  }

  // Rename a field for the screen; an empty name goes back to the automatic short label.
  const rename = (key: string, name: string) => {
    const clean = name.trim()
    if (clean === (display.labels[key] ?? '')) return
    const labels = { ...display.labels }
    if (clean) labels[key] = clean
    else delete labels[key]
    void save({ labels: { [key]: clean } }, { ...display, labels })
  }

  // Columns holding web links (a CricHeroes profile…): any of them can become the link behind every player's name.
  const links = useMemo(() => linkColumns(players), [players])
  const nameLinked = display.nameLink ? players.filter((p) => profileUrlOf(p, display.nameLink)).length : 0

  // The player on screen right now, so a switched-on detail they left empty can say why the preview didn't change.
  const { state: snap } = useLiveAuction({ liveToken: t.liveToken })
  const onScreen = players.find((p) => p.id === snap?.current?.player.id)
  const valueOf = (p: Player, key: string) => String((isExtra(key) ? p.extra?.[columnHeading(key)] : (p as unknown as Record<string, unknown>)[key]) ?? '').trim()

  const [view, setView] = useState<'projector' | 'screen'>('projector')
  const live = `/live/${t.liveToken}`
  return (
    <div className="pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Screen display</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-400">Choose what the big screen and projector show for this auction. Each switch saves at once and open screens update live.</p>
        </div>
        <div className="flex gap-2">
          <a href={live} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-sm font-semibold hover:bg-white/5"><MonitorPlay className="h-4 w-4" /> Big screen</a>
          <a href={`${live}?view=projector`} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-lime-glow/30 px-3 text-sm font-semibold text-lime-glow hover:bg-lime-glow/10"><Projector className="h-4 w-4" /> Projector</a>
        </div>
      </div>

      {/* Container query: the page sits beside the Settings menu, so the window width says little. */}
      <div className="@container mt-6">
        <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="min-w-0 space-y-6">
            {SCREEN_PART_GROUPS.map((group) => (
              <Card key={group.title} className="p-5 sm:p-6">
                <h3 className="font-semibold">{group.title}</h3>
                <div className="mt-4 divide-y divide-white/5">
                  {group.parts.map((p) => (
                    <div key={p.key} className="py-3 first:pt-0 last:pb-0">
                      {p.key === 'qr' ? (
                        // Not on/off: links always show (under Player info); this picks how.
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="block text-sm font-medium text-white">{p.label}</span>
                            <span className="block text-xs text-ink-300">{p.hint}</span>
                          </span>
                          <div role="radiogroup" aria-label="Show links as" className="inline-flex shrink-0 rounded-lg border border-white/10 p-0.5 text-xs font-semibold">
                            {([[true, 'QR code'], [false, 'Link']] as const).map(([v, name]) => (
                              <button key={name} type="button" role="radio" aria-checked={parts.qr === v} onClick={() => setPart('qr', v)} className={cn('rounded-md px-3 py-1.5', parts.qr === v ? 'bg-lime-bright text-on-accent' : 'text-ink-300 hover:text-white')}>
                                {name}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <Switch checked={parts[p.key]} onChange={(v) => setPart(p.key, v)} label={p.label} description={p.hint} />
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            ))}

            <Card className="p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lime-glow/10 text-lime-glow"><Link2 className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">Link player names to a profile</h3>
                  <p className="mt-1 text-sm text-ink-400">Pick the column with each player’s profile link (e.g. CricHeroes). Their name then opens that profile in a new tab wherever it’s listed — your player list, teams and results, and every team owner’s pages.</p>
                </div>
              </div>
              {links.length ? (
                <div className="mt-4 space-y-2">
                  <Select aria-label="Profile link column" value={display.nameLink ?? ''} onChange={(e) => void save({ nameLink: e.target.value || null }, { ...display, nameLink: e.target.value || null })}>
                    <option value="">Don’t link names</option>
                    {links.map((k) => <option key={k} value={k}>{columnLabel(k, display.labels) === columnHeading(k) ? columnHeading(k) : `${columnLabel(k, display.labels)} — ${columnHeading(k)}`}</option>)}
                  </Select>
                  {display.nameLink && <p className="text-xs text-ink-300">{nameLinked} of {players.length} players have a link in this column; the rest show their name as plain text.</p>}
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-dashed border-white/10 px-4 py-3 text-sm text-ink-300">None of your player columns has web links yet. Add a column like “CricHeroes profile” to your Excel or registration form and it shows up here.</p>
              )}
            </Card>

            <Card className="p-5 sm:p-6">
              <h3 className="font-semibold">Player details</h3>
              <p className="mt-1 text-sm text-ink-400">Batting and bowling types and scores (like skill ratings) sit on the player card; links go under Player info; everything else goes in the Player info panel beside the bidding. Long questions get a short label automatically — rename any of them below.</p>
              <div className="mt-4 divide-y divide-white/5">
                {fields.map((k) => {
                  const heading = columnHeading(k)
                  const auto = columnLabel(k)
                  const empty = onScreen && display.screenFields.includes(k) && !valueOf(onScreen, k)
                  return (
                    <div key={k} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <Switch
                          checked={display.screenFields.includes(k)}
                          onChange={(v) => setField(k, v)}
                          label={columnLabel(k, display.labels)}
                          description={
                            <>
                              {k.startsWith('x:') ? (heading !== auto || display.labels[k] ? `From your sheet: “${heading}”` : 'From your Excel / form') : null}
                              {empty && <span className="block text-gold">Empty for {onScreen.name} (on screen now), so the preview won’t show it</span>}
                            </>
                          }
                        />
                      </div>
                      <RenameInput value={display.labels[k] ?? ''} placeholder={auto} onSave={(v) => rename(k, v)} label={`Screen name for ${heading}`} />
                    </div>
                  )
                })}
              </div>
              <p className="mt-4 text-xs text-ink-400">Mobile numbers and emails are never shown on public screens.</p>
            </Card>
          </div>

          {/* The real projector page, scaled down: it follows the auction and these switches live. */}
          <div className="@3xl:sticky @3xl:top-24 @3xl:self-start">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
                <p className="section-label">Live preview</p>
                <div className="flex items-center gap-3">
                  <div className="inline-flex rounded-lg border border-white/10 p-0.5 text-xs font-semibold">
                    {(['projector', 'screen'] as const).map((v) => (
                      <button key={v} type="button" onClick={() => setView(v)} className={cn('rounded-md px-2.5 py-1', view === v ? 'bg-white/10 text-white' : 'text-ink-400 hover:text-white')}>
                        {v === 'projector' ? 'Projector' : 'Big screen'}
                      </button>
                    ))}
                  </div>
                  <a href={view === 'projector' ? `${live}?view=projector` : live} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-lime-glow hover:underline">Open <ExternalLink className="h-3 w-3" /></a>
                </div>
              </div>
              {view === 'projector' ? <Preview key="p" src={`${live}?view=projector`} w={1920} h={1080} /> : <Preview key="s" src={live} w={1440} h={900} />}
            </Card>
            <p className="mt-2 text-xs text-ink-400">
              {onScreen ? <>Showing <span className="text-white">{onScreen.name}</span>, the player on screen now. Changes appear here within a second.</> : 'Before the auction starts, screens show the waiting room. Start the auction to see a player card here.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

/** A screen-sized page shrunk to fit the column, so the preview matches the real projector or big screen. */
function Preview({ src, w, h }: { src: string; w: number; h: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(420)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} className="relative w-full overflow-hidden bg-ink-950" style={{ height: (width * h) / w }}>
      <iframe
        src={src}
        title="Screen preview"
        className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
        style={{ width: w, height: h, transform: `scale(${width / w})` }}
        tabIndex={-1}
      />
    </div>
  )
}

/** The screen name for one detail: saves a moment after typing stops (and on Enter or leaving the box). */
function RenameInput({ value, placeholder, onSave, label }: { value: string; placeholder: string; onSave: (v: string) => void; label: string }) {
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Follow the saved name unless the organiser is typing in this box.
  useEffect(() => {
    if (!focused.current) setDraft(value)
  }, [value])
  useEffect(() => () => clearTimeout(timer.current), [])
  const flush = (v: string) => {
    clearTimeout(timer.current)
    onSave(v)
  }
  return (
    <Input
      className="h-9 w-full text-xs"
      maxLength={40}
      placeholder={placeholder}
      value={draft}
      onFocus={() => (focused.current = true)}
      onChange={(e) => {
        const v = e.target.value
        setDraft(v)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => onSave(v), 600)
      }}
      onBlur={(e) => {
        focused.current = false
        flush(e.target.value)
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      aria-label={label}
      title="Name on screen — leave empty for the automatic one"
    />
  )
}
