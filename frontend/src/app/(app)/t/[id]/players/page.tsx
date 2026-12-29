'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, Check, Columns3, Download, FileSpreadsheet, ImagePlus, List, MonitorPlay, Pencil, Plus, RefreshCw, Search, Tag, Trash2, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { useTournament } from '@/components/tournament-context'
import { ImportWizard } from '@/components/import-wizard'
import { ShareLink } from '@/components/share'
import { PlayersNav } from '@/components/players-nav'
import { CricketScene } from '@/components/cricket-scene'
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Modal, PageLoader, PlayerName, Select, StatusBadge } from '@/components/ui'
import { api, SITE_URL, uploadImage } from '@/lib/api'
import { useImageCrop } from '@/components/image-crop'
import { downloadTemplate, exportPlayers } from '@/lib/excel'
import { money, roleMeta } from '@/lib/format'
import { useLiveAuction } from '@/lib/live'
import type { DisplaySettings, Player } from '@/lib/types'
import { BUILTIN_COLUMNS, columnHeading, columnLabel, extraHeadings, extraKey, isExtra, isUpload, playerCategory, profileUrlOf, uploadColumns } from '@/lib/display'
import { cn } from '@/lib/cn'
import { useConfirm } from '@/components/confirm'

const ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicket-keeper']

export default function PlayersPage() {
  const { t, reload: reloadT } = useTournament()
  const confirm = useConfirm()
  const [players, setPlayers] = useState<Player[] | null>(null)
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [cat, setCat] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [importing, setImporting] = useState(false)
  const [editing, setEditing] = useState<Player | 'new' | null>(null)
  const [catOpen, setCatOpen] = useState(false)
  const [photoLinkOpen, setPhotoLinkOpen] = useState(false)
  const started = ['LIVE', 'PAUSED', 'COMPLETED'].includes(t.status)
  // After the auction the list is a record: view and export only.
  const readOnly = t.status === 'COMPLETED'

  // The overview's "Upload Excel" link lands here with #import.
  useEffect(() => {
    if (!readOnly && window.location.hash === '#import') {
      setImporting(true)
      history.replaceState(null, '', window.location.pathname)
    }
  }, [readOnly])

  const load = useCallback(async () => {
    try {
      setPlayers(await api<Player[]>(`/tournaments/${t.id}/players`))
    } catch (e) {
      toast.error((e as Error).message)
    }
  }, [t.id])

  useEffect(() => {
    void load()
  }, [load])

  // New self-registrations pop in live while the organiser is on this page.
  const { state: live } = useLiveAuction({
    ownerTournamentId: t.id,
    onRegistration: (p) => {
      toast.success(`${p.name} just registered`, { description: p.role })
      void load()
      void reloadT()
    },
  })

  // Changes made on another device (a photo or details edited on a phone, approvals) rebroadcast the
  // auction state, so reload the list when one arrives. The first state is the one sent on joining, which
  // the initial load already covers. Bids rebroadcast too, so a burst is collapsed into one reload.
  const joined = useRef(false)
  useEffect(() => {
    if (!live) return
    if (!joined.current) {
      joined.current = true
      return
    }
    const timer = setTimeout(() => {
      void load()
      void reloadT()
    }, 600)
    return () => clearTimeout(timer)
  }, [live, load, reloadT])

  const refresh = () => {
    void load()
    void reloadT()
  }

  // Which columns the list shows and which details the big screen shows. Saved per tournament; screens update live.
  const [display, setDisplay] = useState<DisplaySettings>(t.display)
  useEffect(() => setDisplay(t.display), [t.display])
  const saveDisplay = async (next: DisplaySettings) => {
    const prev = display
    setDisplay(next)
    try {
      // Only the two lists this menu controls, so it never undoes screen switches changed in Settings.
      await api(`/tournaments/${t.id}/display`, { method: 'PUT', body: { listColumns: next.listColumns, screenFields: next.screenFields } })
    } catch (e) {
      setDisplay(prev)
      toast.error((e as Error).message)
    }
  }
  const extras = useMemo(() => extraHeadings(players ?? []), [players])
  const columns = useMemo(
    () => [...BUILTIN_COLUMNS.filter((c) => c.key !== 'category' || t.useCategories).map((c) => c.key as string), ...extras.map(extraKey)],
    [extras, t.useCategories],
  )
  const uploads = useMemo(() => uploadColumns(players ?? []), [players])
  const shown = columns.filter((k) => display.listColumns.includes(k))

  // Every category to filter by: the tournament's list, plus any the players' sheet uses that isn't on it.
  const categories = useMemo(() => {
    const out = t.useCategories ? [...t.categoryList] : []
    for (const p of players ?? []) {
      const c = playerCategory(p)
      if (c && !out.some((x) => x.toLowerCase() === c.toLowerCase())) out.push(c)
    }
    return out
  }, [players, t.useCategories, t.categoryList])

  const filtered = useMemo(() => {
    if (!players) return []
    const term = q.trim().toLowerCase()
    const extraCols = shown.filter(isExtra).map(columnHeading)
    return players.filter((p) => {
      if (role && p.role !== role) return false
      if (status === 'PENDING' ? p.approved : status && p.status !== status) return false
      // The player's category, or their sheet's "Category" answer; "a" and "A" are the same category.
      const pc = playerCategory(p)?.toLowerCase() ?? ''
      if (cat && (cat === '-' ? pc : pc !== cat.toLowerCase())) return false
      if (!term) return true
      return [p.name, p.phone, p.email, p.city, playerCategory(p), String(p.serial), ...extraCols.map((h) => (isUpload(p.extra?.[h]) ? null : p.extra?.[h]))].some((v) => v?.toLowerCase().includes(term))
    })
    // `shown` is derived from display settings each render; its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, q, role, status, cat, shown.join('|')])

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const allSelected = filtered.length > 0 && filtered.every((p) => selected.has(p.id))

  const bulk = async (approved: boolean) => {
    try {
      const r = await api<{ updated: number }>(`/tournaments/${t.id}/players/approve`, { body: { ids: [...selected], approved } })
      toast.success(`${r.updated} players ${approved ? 'approved' : 'moved to pending'}`)
      setSelected(new Set())
      refresh()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const [deleting, setDeleting] = useState(false)
  const bulkRemove = async () => {
    const ids = [...selected]
    // Live and sold players can't be deleted, so say up front how many will actually go.
    const locked = players?.filter((p) => selected.has(p.id) && (p.status === 'LIVE' || p.status === 'SOLD')).length ?? 0
    const n = ids.length - locked
    if (!n) return toast.error('Live or sold players can’t be deleted')
    const ok = await confirm({
      title: `Delete ${n} player${n === 1 ? '' : 's'}?`,
      message: `They’re taken off the player list and won’t come up in the auction. This can’t be undone.${locked ? ` ${locked} live or sold player${locked === 1 ? ' is' : 's are'} kept.` : ''}`,
      confirmLabel: `Delete ${n} player${n === 1 ? '' : 's'}`,
      danger: true,
    })
    if (!ok) return
    setDeleting(true)
    try {
      const r = await api<{ deleted: number; skipped: number }>(`/tournaments/${t.id}/players/delete`, { body: { ids } })
      toast.success(`${r.deleted} player${r.deleted === 1 ? '' : 's'} deleted${r.skipped ? ` · ${r.skipped} kept` : ''}`)
      setSelected(new Set())
      refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDeleting(false)
    }
  }

  const remove = async (p: Player) => {
    if (!(await confirm({ title: `Remove ${p.name}?`, message: 'They’re taken off the player list and won’t come up in the auction.', confirmLabel: 'Remove player', danger: true }))) return
    try {
      await api(`/tournaments/${t.id}/players/${p.id}`, { method: 'DELETE' })
      toast.success('Player removed')
      refresh()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  if (!players) return <PageLoader />

  return (
    <div>
      <PlayersNav />
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Players</h2>
          <p className="text-sm text-ink-400">
            {readOnly
              ? `${players.length} total · ${players.filter((p) => p.status === 'SOLD').length} sold · auction complete, view only`
              : `${players.length} total · ${players.filter((p) => p.source === 'FORM').length} from registration form${t.stats.pendingApproval ? ` · ${t.stats.pendingApproval} awaiting approval` : ''}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!readOnly && (
            <Button variant="ghost" size="sm" onClick={() => downloadTemplate(t.registrationFields, t.name, t.useCategories ? t.categoryList : null)}>
              <Download className="h-4 w-4" /> Excel template
            </Button>
          )}
          {players.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => exportPlayers(players, t.teams, t)}>
              <FileSpreadsheet className="h-4 w-4" /> Export
            </Button>
          )}
          {!readOnly && (
            <>
              {players.length > 0 && (
                <Button variant="secondary" size="sm" onClick={() => setPhotoLinkOpen(true)}>
                  <Camera className="h-4 w-4" /> Photo upload link
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => setEditing('new')}>
                <UserPlus className="h-4 w-4" /> Add player
              </Button>
              <Button size="sm" onClick={() => setImporting(true)}>
                <FileSpreadsheet className="h-4 w-4" /> Upload Excel
              </Button>
            </>
          )}
        </div>
      </div>

      {players.length === 0 ? (
        <EmptyState
          art={<CricketScene variant="bowled" />}
          title="No players yet"
          action={
            readOnly ? undefined : (
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => setImporting(true)}><FileSpreadsheet className="h-4 w-4" /> Upload Excel</Button>
                <Button variant="secondary" onClick={() => (window.location.href = `/t/${t.id}/registration`)}>Share registration link</Button>
              </div>
            )
          }
        >
          {readOnly ? 'This auction finished without any players.' : 'Two ways in: upload the Excel you already have (Google Forms exports work), or share the registration link and players add themselves.'}
        </EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/5 p-3">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <Input placeholder="Search name, mobile, city, #" className="h-10 pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Select className="h-10 w-auto" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">All roles</option>
              {ROLES.map((r) => <option key={r}>{r}</option>)}
            </Select>
            <Select className="h-10 w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Any status</option>
              <option value="PENDING">Awaiting approval</option>
              <option value="AVAILABLE">Available</option>
              <option value="SOLD">Sold</option>
              <option value="UNSOLD">Unsold</option>
            </Select>
            {categories.length > 0 && (
              <Select className="h-10 w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by category">
                <option value="">All categories</option>
                {categories.map((c) => <option key={c} value={c}>Category {c}</option>)}
                <option value="-">No category</option>
              </Select>
            )}
            <ColumnsMenu columns={columns} uploads={uploads} display={display} onChange={saveDisplay} tournamentId={t.id} />
          </div>

          <AnimatePresence>
            {selected.size > 0 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-white/5 bg-lime-glow/5">
                <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                  <b>{selected.size} selected</b>
                  <Button size="sm" variant="secondary" onClick={() => bulk(true)}><Check className="h-3.5 w-3.5" /> Approve</Button>
                  <Button size="sm" variant="ghost" onClick={() => bulk(false)}>Mark pending</Button>
                  {t.useCategories && <Button size="sm" variant="ghost" onClick={() => setCatOpen(true)}><Tag className="h-3.5 w-3.5" /> Set category</Button>}
                  <Button size="sm" variant="danger" loading={deleting} onClick={bulkRemove}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
                  <button className="ml-auto text-ink-400 hover:text-white" onClick={() => setSelected(new Set())} aria-label="Clear selection"><X className="h-4 w-4" /></button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="scroll-thin overflow-x-auto">
            <table className="w-full text-sm md:min-w-[760px]">
              <thead className="text-left text-xs text-ink-400">
                <tr className="border-b border-white/5">
                  <th className={cn('px-4 py-3', readOnly ? 'w-2 px-1' : 'w-10')}>
                    {!readOnly && <input type="checkbox" className="accent-lime-glow" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(filtered.map((p) => p.id)))} aria-label="Select all" />}
                  </th>
                  <th className="px-2 py-3 font-medium">Player</th>
                  {/* Phones fold role and status under the name, so the chosen columns are tablet-up only. */}
                  {shown.map((k) => <th key={k} className="hidden whitespace-nowrap px-2 py-3 font-medium md:table-cell" title={columnHeading(k)}>{columnLabel(k, display.labels)}</th>)}
                  <th className="px-2 py-3 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((p) => {
                  const rm = roleMeta(p.role)
                  const team = p.soldTeamId ? t.teams.find((x) => x.id === p.soldTeamId) : null
                  const status = !p.approved ? (
                    <Badge color="#ffb020">pending</Badge>
                  ) : p.status === 'SOLD' ? (
                    <span className="text-xs"><b className="text-gold">{money(p.soldPrice, t.currency)}</b> <span className="text-ink-400">· {team?.shortName}{p.retained ? ' · retained' : ''}</span></span>
                  ) : (
                    <StatusBadge status={p.status} />
                  )
                  return (
                    <tr key={p.id} className={cn('transition hover:bg-white/[0.02]', selected.has(p.id) && 'bg-lime-glow/[0.03]')}>
                      <td className={cn('py-2.5', readOnly ? 'px-1' : 'px-4')}>
                        {!readOnly && <input type="checkbox" className="accent-lime-glow" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Select ${p.name}`} />}
                      </td>
                      {/* max-w-0 + w-full lets the name truncate on phones instead of widening the table. */}
                      <td className="w-full max-w-0 px-2 py-2.5 md:w-auto md:max-w-none">
                        <div className="flex items-center gap-3">
                          <Avatar src={p.photoUrl} name={p.name} size={36} />
                          <div className="min-w-0">
                            <p className="truncate font-medium"><PlayerName name={p.name} url={profileUrlOf(p, t.display.nameLink)} /></p>
                            <p className="truncate text-[13px] text-ink-300">#{p.serial}{p.city ? ` · ${p.city}` : ''}{p.source === 'FORM' ? ' · via form' : ''}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 md:hidden">
                              <Badge color={rm.color}>{p.roleLabel || rm.short}</Badge>
                              {playerCategory(p) && <Badge color="#ffb020">{playerCategory(p)}</Badge>}
                              {status}
                            </div>
                          </div>
                        </div>
                      </td>
                      {shown.map((k) => {
                        const cell =
                          k === 'role' ? <Badge color={rm.color}>{p.roleLabel || rm.short}</Badge>
                          : k === 'category' ? (playerCategory(p) ? <Badge color="#ffb020">{playerCategory(p)}</Badge> : null)
                          : k === 'status' ? status
                          : k === 'age' ? p.age
                          : isExtra(k) ? p.extra?.[columnHeading(k)]
                          : p[k as 'phone' | 'email' | 'city' | 'battingStyle' | 'bowlingStyle']
                        return (
                          <td key={k} className="hidden max-w-56 truncate px-2 py-2.5 text-ink-300 md:table-cell" title={typeof cell === 'string' && !isUpload(cell) ? cell : undefined}>
                            {cell === null || cell === undefined || cell === '' ? <span className="text-ink-400">—</span> : isUpload(cell) ? <UploadThumb url={cell} label={`${columnHeading(k)} — ${p.name}`} /> : cell}
                          </td>
                        )
                      })}
                      <td className="px-2 py-2.5 text-right">
                        {!readOnly && <div className="flex justify-end gap-0.5 sm:gap-1">
                          <button className="rounded-lg p-2.5 sm:p-2 text-ink-400 hover:bg-white/5 hover:text-white" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}><Pencil className="h-4 w-4" /></button>
                          {p.status !== 'SOLD' && p.status !== 'LIVE' && (
                            <button className="rounded-lg p-2.5 text-ink-400 hover:bg-rose-hot/10 sm:p-2 hover:text-rose-hot" onClick={() => remove(p)} aria-label={`Remove ${p.name}`}><Trash2 className="h-4 w-4" /></button>
                          )}
                        </div>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {filtered.length === 0 && <p className="p-8 text-center text-sm text-ink-400">No players match these filters.</p>}
          </div>
        </Card>
      )}

      {!readOnly && <>
      <ImportWizard open={importing} onClose={() => setImporting(false)} tournamentId={t.id} hasPlayers={players.length > 0} locked={started} useCategories={t.useCategories} onImported={refresh} />
      <PlayerModal player={editing} onClose={() => setEditing(null)} tournamentId={t.id} categories={t.useCategories ? t.categoryList : null} onSaved={refresh} />
      <CategoryModal open={catOpen} onClose={() => setCatOpen(false)} ids={[...selected]} tournamentId={t.id} existing={t.categoryList} onSaved={() => { setSelected(new Set()); refresh() }} />
      <PhotoLinkModal open={photoLinkOpen} onClose={() => setPhotoLinkOpen(false)} />
      </>}
    </div>
    </div>
  )
}

/** A link players open to pick their name and upload a photo; it's created the first time it's opened here. */
function PhotoLinkModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, reload } = useTournament()
  const confirm = useConfirm()
  const [token, setToken] = useState(t.photoToken)
  useEffect(() => setToken(t.photoToken), [t.photoToken])

  useEffect(() => {
    if (!open || token) return
    api<{ photoToken: string }>(`/tournaments/${t.id}/photo-link`, { method: 'POST' })
      .then((r) => {
        setToken(r.photoToken)
        void reload()
      })
      .catch((e) => toast.error((e as Error).message))
  }, [open, token, t.id, reload])

  const resetLink = async () => {
    if (!(await confirm({ title: 'Reset the photo link?', message: 'The old link stops working straight away — anyone you already sent it to will need the new one.', confirmLabel: 'Reset link', danger: true }))) return
    try {
      const r = await api<{ photoToken: string }>(`/tournaments/${t.id}/rotate-token`, { body: { kind: 'photo' } })
      setToken(r.photoToken)
      void reload()
      toast.success('New photo link created')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : SITE_URL
  return (
    <Modal open={open} onClose={onClose} title="Photo upload link">
      <p className="text-sm text-ink-300">
        Share this link with your players. Each player picks their name from your player list and uploads a photo — it shows up here and on the auction screen straight away.
      </p>
      <div className="mt-5">
        {token ? (
          <ShareLink url={`${origin}/photos/${token}`} title={`${t.name} player photos`} message={`📸 ${t.name} — pick your name and upload your photo here:`} />
        ) : (
          <p className="text-sm text-ink-400">Creating your link…</p>
        )}
      </div>
      <p className="mt-4 text-xs text-ink-400">Anyone with this link can change any player’s photo, so share it only with your players.</p>
      {token && (
        <button onClick={resetLink} className="mt-3 inline-flex items-center gap-1.5 text-xs text-ink-400 hover:text-white">
          <RefreshCw className="h-3 w-3" /> Reset link
        </button>
      )}
    </Modal>
  )
}

function CategoryModal({ open, onClose, ids, tournamentId, existing, onSaved }: { open: boolean; onClose: () => void; ids: string[]; tournamentId: string; existing: string[]; onSaved: () => void }) {
  const [value, setValue] = useState('')
  const save = async (category: string | null) => {
    try {
      await api(`/tournaments/${tournamentId}/players/category`, { body: { ids, category } })
      toast.success(category ? `Set category ${category.toUpperCase()}` : 'Category cleared')
      onClose()
      onSaved()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={`Set category for ${ids.length} players`}>
      <p className="text-sm text-ink-300">Categories let you set different base prices and auction players group by group.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {existing.map((c) => (
          <Button key={c} size="sm" variant="secondary" onClick={() => save(c)}>{c}</Button>
        ))}
      </div>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim()) void save(value.trim()) }}>
        <Input placeholder="New category (added to the list)" value={value} onChange={(e) => setValue(e.target.value)} maxLength={30} />
        <Button type="submit">Set</Button>
      </form>
      <button className="mt-4 text-sm text-ink-400 hover:text-white" onClick={() => save(null)}>Clear category</button>
    </Modal>
  )
}

/** `categories` is null for tournaments without categories: the field is hidden. */
function PlayerModal({ player, onClose, tournamentId, categories, onSaved }: { player: Player | 'new' | null; onClose: () => void; tournamentId: string; categories: string[] | null; onSaved: () => void }) {
  const isNew = player === 'new'
  const p = player && player !== 'new' ? player : null
  const empty = { name: '', role: 'Batsman', category: '', phone: '', email: '', city: '', age: '', battingStyle: '', bowlingStyle: '', photoUrl: '', basePrice: '' }
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const crop = useImageCrop()

  useEffect(() => {
    if (p) {
      setForm({
        name: p.name, role: p.role, category: p.category ?? '', phone: p.phone ?? '', email: p.email ?? '', city: p.city ?? '', age: p.age ? String(p.age) : '',
        battingStyle: p.battingStyle ?? '', bowlingStyle: p.bowlingStyle ?? '', photoUrl: p.photoUrl ?? '', basePrice: p.basePrice ? String(p.basePrice) : '',
      })
    } else if (isNew) setForm(empty)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const body: Record<string, unknown> = {
      name: form.name,
      role: form.role,
      ...(categories ? { category: form.category || null } : {}),
      phone: form.phone,
      email: form.email,
      city: form.city,
      age: form.age ? Number(form.age) : null,
      battingStyle: form.battingStyle,
      bowlingStyle: form.bowlingStyle,
      photoUrl: form.photoUrl || null,
      basePrice: form.basePrice ? Number(form.basePrice) : null,
    }
    try {
      if (isNew) await api(`/tournaments/${tournamentId}/players`, { body })
      else await api(`/tournaments/${tournamentId}/players/${p!.id}`, { method: 'PATCH', body: { ...body, approved: p?.approved } })
      toast.success(isNew ? 'Player added' : 'Player updated')
      onClose()
      onSaved()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })

  return (
    <Modal open={!!player} onClose={onClose} title={isNew ? 'Add player' : `Edit ${p?.name ?? ''}`}>
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center gap-4">
          <Avatar src={form.photoUrl} name={form.name || '?'} size={64} />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/5">
            <ImagePlus className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Photo'}
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const file = await crop(f, { title: 'Adjust player photo' })
              if (!file) return
              setUploading(true)
              try {
                const url = await uploadImage(file)
                setForm((x) => ({ ...x, photoUrl: url }))
                // Existing players get the new photo saved immediately; new players save it with the form.
                if (!isNew && p) {
                  await api(`/tournaments/${tournamentId}/players/${p.id}`, { method: 'PATCH', body: { name: p.name, photoUrl: url } })
                  toast.success('Photo updated')
                  onSaved()
                }
              } catch (err) {
                toast.error((err as Error).message)
              } finally {
                setUploading(false)
              }
            }} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2"><Input required value={form.name} onChange={set('name')} /></Field>
          <Field label="Role">
            <Select value={form.role} onChange={set('role')}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select>
          </Field>
          {categories && (
            <Field label="Category">
              <Select value={form.category} onChange={set('category')}>
                <option value="">No category</option>
                {[...new Set([...categories, ...(form.category ? [form.category] : [])])].map((c) => <option key={c} value={c}>Category {c}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Mobile"><Input type="tel" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="Age"><Input type="number" min={5} max={90} value={form.age} onChange={set('age')} /></Field>
          <Field label="Batting style"><Input value={form.battingStyle} onChange={set('battingStyle')} /></Field>
          <Field label="Bowling style"><Input value={form.bowlingStyle} onChange={set('bowlingStyle')} /></Field>
          <Field label="City"><Input value={form.city} onChange={set('city')} /></Field>
          <Field label="Own base price" hint={categories ? 'Overrides category/default' : 'Overrides the default'}><Input type="number" min={0} value={form.basePrice} onChange={set('basePrice')} /></Field>
        </div>
        {p?.extra && Object.keys(p.extra).length > 0 && (
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-xs">
            <p className="mb-2 font-semibold text-ink-300">Extra info</p>
            <dl className="grid gap-1 sm:grid-cols-2">
              {Object.entries(p.extra).map(([k, v]) => (
                <div key={k} className="flex gap-2"><dt className="text-ink-400">{k}:</dt><dd className="truncate">{isUpload(v) ? <UploadThumb url={v} label={k} large /> : v}</dd></div>
              ))}
            </dl>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving} disabled={uploading}><Plus className="h-4 w-4" /> {isNew ? 'Add player' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  )
}

/** A picture the player uploaded in the form; opens full size in a new tab. */
function UploadThumb({ url, label, large }: { url: string; label: string; large?: boolean }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title="Open picture" className="inline-block align-middle">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={label} loading="lazy" className={cn('rounded-lg border border-white/10 bg-white/5 object-cover hover:border-lime-glow/60', large ? 'h-24 w-24' : 'h-9 w-9')} />
    </a>
  )
}

/**
 * Pick the columns for the player list and the details for the big screen. Extra columns from the Excel
 * upload or registration form appear here too, so things like batting or bowling skill can be shown.
 */
function ColumnsMenu({ columns, uploads, display, onChange, tournamentId }: { columns: string[]; uploads: string[]; display: DisplaySettings; onChange: (d: DisplaySettings) => void; tournamentId: string }) {
  // The menu is portalled to <body> and pinned under the button, so the table card can't clip it.
  // Opens downwards, or upwards when there isn't room below; `max` is the height left for the list.
  const [at, setAt] = useState<{ top?: number; bottom?: number; right: number; max: number } | null>(null)
  const open = !!at
  const button = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const toggleOpen = () => {
    const r = button.current?.getBoundingClientRect()
    if (open || !r) return setAt(null)
    const below = window.innerHeight - r.bottom
    const right = window.innerWidth - r.right
    setAt(below >= 420 || below >= r.top ? { top: r.bottom + 8, right, max: below - 120 } : { bottom: window.innerHeight - r.top + 8, right, max: r.top - 120 })
  }
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !button.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node) && setAt(null)
    const dismiss = () => setAt(null)
    // The page scrolling moves the button away from the menu, so close then; scrolling the menu's own list is fine.
    const onScroll = (e: Event) => !panel.current?.contains(e.target as Node) && dismiss()
    document.addEventListener('mousedown', close)
    window.addEventListener('resize', dismiss)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', close)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])
  // Saved in the menu's order, so the big screen reads the same way as this menu.
  const toggle = (list: 'listColumns' | 'screenFields', key: string) => {
    const on = new Set(display[list])
    if (on.has(key)) on.delete(key)
    else on.add(key)
    // Keep choices for columns not in this upload (e.g. a re-upload without them) rather than dropping them.
    const kept = display[list].filter((k) => !columns.includes(k))
    onChange({ ...display, [list]: [...menuOrder.filter((k) => on.has(k)), ...kept] })
  }
  const screenable = (k: string) => (isExtra(k) && !uploads.includes(k)) || BUILTIN_COLUMNS.some((c) => c.key === k && c.screen)
  const builtins = columns.filter((k) => !isExtra(k))
  const extras = columns.filter(isExtra)
  // Excel/form columns come first: they're usually what the organiser opened this for.
  const menuOrder = [...extras, ...builtins]
  const row = (k: string) => (
    <li key={k} className="grid grid-cols-[minmax(0,1fr)_44px_52px] items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-white/[0.04]">
      <span className="truncate text-sm" title={columnHeading(k)}>{columnLabel(k, display.labels)}</span>
      <input type="checkbox" className="mx-auto accent-lime-glow" checked={display.listColumns.includes(k)} onChange={() => toggle('listColumns', k)} aria-label={`Show ${columnLabel(k, display.labels)} in the player list`} />
      {screenable(k) ? (
        <input type="checkbox" className="mx-auto accent-lime-glow" checked={display.screenFields.includes(k)} onChange={() => toggle('screenFields', k)} aria-label={`Show ${columnLabel(k, display.labels)} on the big screen`} />
      ) : (
        <span className="text-center text-ink-500" title={uploads.includes(k) ? 'Pictures players upload are only for you' : k === 'phone' || k === 'email' ? 'Contact details are never shown on public screens' : 'Already shown on the big screen'}>—</span>
      )}
    </li>
  )
  return (
    <div ref={button}>
      <Button variant="secondary" className="h-10" onClick={toggleOpen} aria-expanded={open} aria-haspopup="dialog">
        <Columns3 className="h-4 w-4" /> Columns
      </Button>
      {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {at && (
          <motion.div ref={panel} role="dialog" aria-label="Choose columns" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} style={{ top: at.top, bottom: at.bottom, right: Math.max(16, at.right) }} className="fixed z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-ink-800 p-2 shadow-2xl">
            <div className="grid grid-cols-[minmax(0,1fr)_44px_52px] items-end gap-1 px-2 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-ink-400">
              <span>Column</span>
              <span className="flex flex-col items-center gap-0.5"><List className="h-3.5 w-3.5" />List</span>
              <span className="flex flex-col items-center gap-0.5"><MonitorPlay className="h-3.5 w-3.5" />Screen</span>
            </div>
            <div className="scroll-thin overflow-y-auto overscroll-contain" style={{ maxHeight: Math.max(200, at.max) }}>
              {extras.length > 0 && (
                <>
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-400">From your Excel / form</p>
                  <ul>{extras.map(row)}</ul>
                  <p className="mt-2 border-t border-white/5 px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-ink-400">Player details</p>
                </>
              )}
              <ul>{builtins.map(row)}</ul>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/5 px-2 pt-2.5 text-xs text-ink-400">
              <span>“Screen” shows on the big screen and projector, live.</span>
              <a href={`/account/screen?t=${tournamentId}`} className="shrink-0 font-semibold text-lime-glow hover:underline">More screen settings</a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </div>
  )
}
