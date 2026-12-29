'use client'

import { useId, useState, type ReactNode } from 'react'
import { Camera, ChevronDown, ClipboardList, Gavel, ImagePlus, Loader2, Maximize2, Plus, Save, Trash2, Trophy, User } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, Badge, Button, Field, Input, Modal, Select, StatusBadge, Textarea } from '@/components/ui'
import { useImageCrop } from '@/components/image-crop'
import { api, uploadImage } from '@/lib/api'
import { cn } from '@/lib/cn'
import { asLink, isUpload } from '@/lib/display'
import { money, roleMeta } from '@/lib/format'
import type { Player, RegField } from '@/lib/types'

const ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicket-keeper']
/** Player columns a standard question fills, in the order the editor shows them. */
const PERSONAL = ['phone', 'email', 'age', 'city'] as const
const CRICKET = ['battingStyle', 'bowlingStyle'] as const
type ColumnKey = (typeof PERSONAL)[number] | (typeof CRICKET)[number]
const COLUMN_LABEL: Record<ColumnKey, string> = { phone: 'Mobile', email: 'Email', age: 'Age', city: 'City', battingStyle: 'Batting style', bowlingStyle: 'Bowling style' }

interface Props {
  player: Player | 'new' | null
  onClose: () => void
  tournamentId: string
  /** The tournament's registration form: the editor asks exactly what it asks */
  fields: RegField[]
  /** Null for tournaments without categories */
  categories: string[] | null
  currency: string
  onSaved: () => void
}

/** Add or edit a player, laid out from the registration form: its enabled fields and questions, with the player's answers. */
export function PlayerEditor({ player, ...rest }: Props) {
  return (
    <Modal open={!!player} onClose={rest.onClose} bare className="sm:max-w-2xl">
      {player && <Editor key={player === 'new' ? 'new' : player.id} player={player === 'new' ? null : player} {...rest} />}
    </Modal>
  )
}

const columnValues = (p: Player | null) => ({
  name: p?.name ?? '', role: p?.role ?? 'Batsman', category: p?.category ?? '', phone: p?.phone ?? '', email: p?.email ?? '', city: p?.city ?? '',
  age: p?.age ? String(p.age) : '', battingStyle: p?.battingStyle ?? '', bowlingStyle: p?.bowlingStyle ?? '', basePrice: p?.basePrice ? String(p.basePrice) : '',
})

function Editor({ player: p, onClose, tournamentId, fields, categories, currency, onSaved }: Omit<Props, 'player'> & { player: Player | null }) {
  const [start] = useState(() => ({ form: columnValues(p), answers: (p?.extra ?? {}) as Record<string, string> }))
  const [form, setForm] = useState(start.form)
  const [answers, setAnswers] = useState(start.answers)
  const [photo, setPhoto] = useState(p?.photoUrl ?? '')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [uploads, setUploads] = useState(0)
  const [saving, setSaving] = useState(false)
  const crop = useImageCrop()
  const id = useId()

  const asked = fields.filter((f) => f.enabled && f.type !== 'image')
  const builtin = (key: string) => asked.find((f) => f.builtin && f.key === key)
  const questions = asked.filter((f) => !f.builtin)
  const personal = PERSONAL.filter(builtin)
  const cricket = CRICKET.filter(builtin)
  // What the player has that the form doesn't ask: extra Excel columns, or answers to questions since renamed, removed or turned off.
  const labels = new Set(questions.map((f) => f.label))
  const others: [string, string][] = [
    ...[...PERSONAL, ...CRICKET].filter((k) => !builtin(k) && start.form[k]).map((k): [string, string] => [COLUMN_LABEL[k], start.form[k]]),
    ...Object.entries(start.answers).filter(([k, v]) => !labels.has(k) && v),
  ]
  const answered = questions.filter((f) => answers[f.label]).length

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((x) => ({ ...x, [k]: e.target.value }))
  const answer = (label: string, v: string) => setAnswers((x) => ({ ...x, [label]: v }))

  const changePhoto = async (picked: File) => {
    const file = await crop(picked, { title: 'Adjust player photo' })
    if (!file) return
    setPhotoBusy(true)
    try {
      const url = await uploadImage(file)
      setPhoto(url)
      // Existing players get the new photo saved immediately; new players save it with the form.
      if (p) {
        await api(`/tournaments/${tournamentId}/players/${p.id}`, { method: 'PATCH', body: { photoUrl: url } })
        toast.success('Photo updated')
        onSaved()
      }
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setPhotoBusy(false)
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    // Only what changed is sent, so nothing the form doesn't show can be touched.
    const body: Record<string, unknown> = {}
    for (const k of Object.keys(form) as (keyof typeof form)[]) {
      const v = form[k].trim()
      if (p ? v === start.form[k] : !v) continue
      body[k] = k === 'age' || k === 'basePrice' ? (v ? Number(v) : null) : k === 'category' ? v || null : v
    }
    const changed = Object.entries(answers).filter(([k, v]) => v.trim() !== (start.answers[k] ?? ''))
    if (changed.length) body.extra = Object.fromEntries(changed.map(([k, v]) => [k, v.trim()]))
    if (!p && photo) body.photoUrl = photo
    if (!Object.keys(body).length) return onClose()
    setSaving(true)
    try {
      await api(`/tournaments/${tournamentId}/players${p ? `/${p.id}` : ''}`, { method: p ? 'PATCH' : 'POST', body })
      toast.success(p ? 'Player updated' : 'Player added')
      onClose()
      onSaved()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const column = (key: ColumnKey) => {
    const f = builtin(key)!
    const fid = `${id}-${key}`
    return (
      <Field key={key} label={f.label} htmlFor={fid}>
        {f.type === 'select' ? (
          <Choice id={fid} options={f.options ?? []} value={form[key]} onChange={(v) => set(key)({ target: { value: v } })} />
        ) : (
          <Input id={fid} type={f.type === 'tel' || f.type === 'email' || f.type === 'number' ? f.type : 'text'} {...(key === 'age' && { min: 5, max: 90 })} maxLength={key === 'phone' ? 30 : key === 'email' ? 120 : 80} placeholder="Not filled" value={form[key]} onChange={set(key)} />
        )}
      </Field>
    )
  }

  const rm = roleMeta(form.role)
  return (
    <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-4 border-b border-white/5 p-5 pr-14 sm:gap-5 sm:p-6 sm:pr-16" style={{ background: `linear-gradient(110deg, color-mix(in oklab, ${rm.color} 16%, transparent), transparent 65%)` }}>
        <label className="group relative shrink-0 cursor-pointer rounded-2xl focus-within:ring-2 focus-within:ring-lime-glow" title={photo ? 'Change photo' : 'Add photo'}>
          <Avatar src={photo} name={form.name || '?'} size={88} rounded="xl" />
          <span className="absolute -bottom-1.5 -right-1.5 grid h-8 w-8 place-items-center rounded-full border-2 border-ink-850 bg-lime-bright text-on-accent transition group-hover:scale-110">
            {photoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          </span>
          <input type="file" accept="image/*" className="sr-only" aria-label={photo ? 'Change photo' : 'Add photo'} disabled={photoBusy} onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void changePhoto(f)
          }} />
        </label>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-300">{p ? `Player #${p.serial}${p.source === 'FORM' ? ' · registered from the form' : ''}` : 'New player'}</p>
          <h2 className="mt-0.5 line-clamp-2 break-words font-display text-2xl font-bold leading-tight">{form.name || 'Add player'}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge color={rm.color}>{form.role}</Badge>
            {categories && form.category && <Badge color="#ffb020">{form.category}</Badge>}
            {p && (p.approved ? <StatusBadge status={p.status} /> : <Badge color="#ffb020">pending</Badge>)}
            {p?.status === 'SOLD' && p.soldPrice != null && <span className="text-sm font-semibold text-gold">{money(p.soldPrice, currency)}</span>}
          </div>
        </div>
      </header>

      <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
        <Section icon={<User className="h-4 w-4" />} title="Personal details">
          <Field label={builtin('name')?.label ?? 'Name'} htmlFor={`${id}-name`} className="sm:col-span-2">
            <Input id={`${id}-name`} required maxLength={80} value={form.name} onChange={set('name')} />
          </Field>
          {personal.map(column)}
        </Section>

        <Section icon={<Trophy className="h-4 w-4" />} title="Cricket">
          <Field label={builtin('role')?.label ?? 'Role'} className="sm:col-span-2">
            <div role="radiogroup" aria-label="Role" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ROLES.map((r) => {
                const on = form.role === r
                return (
                  <button key={r} type="button" role="radio" aria-checked={on} onClick={() => set('role')({ target: { value: r } })} className={cn('rounded-xl border px-2 py-2.5 text-sm font-semibold transition', on ? 'border-lime-glow bg-lime-glow/10 text-lime-glow' : 'border-white/10 text-ink-300 hover:border-white/25 hover:text-white')}>
                    {r}
                  </button>
                )
              })}
            </div>
          </Field>
          {cricket.map(column)}
        </Section>

        {questions.length > 0 && (
          <Section icon={<ClipboardList className="h-4 w-4" />} title="Your questions" note={`${answered} of ${questions.length} answered`}>
            {questions.map((f) => (
              <Answer key={f.key} field={f} value={answers[f.label] ?? ''} onChange={(v) => answer(f.label, v)} onUploading={(on) => setUploads((n) => n + (on ? 1 : -1))} />
            ))}
          </Section>
        )}

        <Section icon={<Gavel className="h-4 w-4" />} title="Auction">
          {categories && (
            <Field label="Category" htmlFor={`${id}-cat`}>
              <Choice id={`${id}-cat`} options={categories} value={form.category} empty="No category" onChange={(v) => set('category')({ target: { value: v } })} />
            </Field>
          )}
          <Field label="Own base price" htmlFor={`${id}-base`} hint={categories ? 'Leave empty to use the category or default price' : 'Leave empty to use the default price'}>
            <Input id={`${id}-base`} type="number" min={0} placeholder="Default" value={form.basePrice} onChange={set('basePrice')} />
          </Field>
        </Section>

        {others.length > 0 && (
          <details className="group rounded-2xl border border-white/5 bg-white/[0.02]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-semibold text-ink-300 hover:text-white [&::-webkit-details-marker]:hidden">
              <span>Not in your form <span className="font-normal text-ink-400">· {others.length} from Excel or older questions</span></span>
              <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
            </summary>
            <dl className="grid gap-x-6 gap-y-3 border-t border-white/5 p-4 sm:grid-cols-2">
              {others.map(([k, v]) => {
                const link = asLink(v)
                return (
                  <div key={k} className="min-w-0">
                    <dt className="text-xs text-ink-400">{k}</dt>
                    <dd className="mt-0.5 break-words text-sm text-white">
                      {isUpload(v) ? <UploadThumb url={v} label={k} large /> : link ? <a href={link} target="_blank" rel="noopener noreferrer" className="text-lime-glow hover:underline">{v}</a> : v}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </details>
        )}
      </div>

      <footer className="flex justify-end gap-2 border-t border-white/5 bg-ink-850 p-4 sm:px-6">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={photoBusy || uploads > 0}>{p ? <><Save className="h-4 w-4" /> Save changes</> : <><Plus className="h-4 w-4" /> Add player</>}</Button>
      </footer>
    </form>
  )
}

function Section({ icon, title, note, children }: { icon: ReactNode; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/5 bg-white/[0.02] p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-lime-glow/10 text-lime-glow">{icon}</span>
        <h3 className="font-semibold">{title}</h3>
        {note && <span className="ml-auto text-xs text-ink-400">{note}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  )
}

/** A dropdown that keeps an answer the options don't have (e.g. the Excel's own wording) instead of showing it as empty. */
function Choice({ id, options, value, onChange, empty = 'Not filled' }: { id: string; options: string[]; value: string; onChange: (v: string) => void; empty?: string }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn(!value && 'text-ink-400')}>
      <option value="">{empty}</option>
      {[...new Set([...options, ...(value ? [value] : [])])].map((o) => <option key={o} value={o}>{o}</option>)}
    </Select>
  )
}

/** Splits a saved checkbox answer ("A, B") into its options; an option may itself contain a comma. */
function tickedOptions(value: string, options: string[]) {
  const longestFirst = [...options].sort((a, b) => b.length - a.length)
  const out: string[] = []
  let rest = value.trim()
  while (rest) {
    const hit = longestFirst.find((o) => rest === o || rest.startsWith(`${o}, `)) ?? rest.split(', ')[0]
    out.push(hit)
    rest = rest.slice(hit.length).replace(/^,\s*/, '').trim()
  }
  return out.filter(Boolean)
}

/** One of the organiser's own questions, with the player's answer. */
function Answer({ field: f, value, onChange, onUploading }: { field: RegField; value: string; onChange: (v: string) => void; onUploading: (on: boolean) => void }) {
  const id = useId()
  if (f.type === 'upload') return <UploadAnswer label={f.label} value={value} onChange={onChange} onUploading={onUploading} />
  if (f.type === 'checkbox') {
    const ticked = tickedOptions(value, f.options ?? [])
    const all = [...new Set([...(f.options ?? []), ...ticked])]
    return (
      <Field label={f.label} className="sm:col-span-2">
        <div role="group" aria-label={f.label} className="flex flex-wrap gap-2">
          {all.map((o) => {
            const on = ticked.includes(o)
            return (
              <label key={o} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition', on ? 'border-lime-glow bg-lime-glow/10 text-white' : 'border-white/10 text-ink-300 hover:border-white/25')}>
                <input type="checkbox" className="accent-lime-glow" checked={on} onChange={() => onChange(all.filter((x) => (x === o ? !on : ticked.includes(x))).join(', '))} />
                <span className="min-w-0 break-words">{o}</span>
              </label>
            )
          })}
        </div>
      </Field>
    )
  }
  const long = f.type === 'textarea' || f.label.length > 45
  return (
    <Field label={f.label} htmlFor={id} className={cn(long && 'sm:col-span-2')}>
      {f.type === 'select' || f.type === 'radio' ? (
        <Choice id={id} options={f.options ?? []} value={value} onChange={onChange} />
      ) : f.type === 'textarea' ? (
        <Textarea id={id} maxLength={1000} placeholder="Not filled" value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input id={id} type={f.type === 'tel' || f.type === 'email' || f.type === 'number' ? f.type : 'text'} maxLength={200} placeholder="Not filled" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  )
}

/** A picture answer: shown whole, opens full size, and can be replaced or removed. */
function UploadAnswer({ label, value, onChange, onUploading }: { label: string; value: string; onChange: (v: string) => void; onUploading: (on: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const pick = async (file: File) => {
    setBusy(true)
    onUploading(true)
    try {
      // The mark keeps the picture private to the organiser (see isUpload).
      onChange(`${await uploadImage(file, '/uploads', 1600)}#upload`)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
      onUploading(false)
    }
  }
  const input = (
    <input type="file" accept="image/*" className="sr-only" aria-label={`Upload ${label}`} disabled={busy} onChange={(e) => {
      const f = e.target.files?.[0]
      e.target.value = ''
      if (f) void pick(f)
    }} />
  )
  const icon = busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />
  return (
    <Field label={label} className="sm:col-span-2">
      {value ? (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-ink-950/40">
          <a href={value} target="_blank" rel="noopener noreferrer" title="Open full size" className="group relative block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt={label} className="mx-auto max-h-56 w-auto max-w-full object-contain" />
            <span className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg bg-black/60 text-snow opacity-80 transition group-hover:opacity-100"><Maximize2 className="h-4 w-4" /></span>
          </a>
          <div className="flex items-center gap-1 border-t border-white/10 p-1.5 text-xs font-semibold">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-ink-200 focus-within:ring-2 focus-within:ring-lime-glow hover:bg-white/5">{icon} {busy ? 'Uploading…' : 'Replace'}{input}</label>
            <button type="button" disabled={busy} onClick={() => onChange('')} className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-rose-hot hover:bg-rose-hot/10"><Trash2 className="h-4 w-4" /> Remove</button>
          </div>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/15 px-4 py-3 text-sm text-ink-300 transition focus-within:border-lime-glow/60 hover:bg-white/[0.03] hover:text-white">
          {icon} {busy ? 'Uploading…' : 'No picture yet — upload one'}{input}
        </label>
      )}
    </Field>
  )
}

/** A picture the player uploaded in the form; opens full size in a new tab. */
export function UploadThumb({ url, label, large }: { url: string; label: string; large?: boolean }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title="Open picture" className="inline-block align-middle">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={label} loading="lazy" className={cn('rounded-lg border border-white/10 bg-white/5 object-cover hover:border-lime-glow/60', large ? 'h-24 w-24' : 'h-9 w-9')} />
    </a>
  )
}
