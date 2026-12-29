'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Reorder, motion, AnimatePresence } from 'motion/react'
import { ArrowDown, ArrowUp, Download, GripVertical, ImagePlus, Loader2, Lock, Plus, RefreshCw, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTournament } from '@/components/tournament-context'
import { Button, Card, Field, Input, Select, Switch } from '@/components/ui'
import { ShareLink } from '@/components/share'
import { PlayersNav } from '@/components/players-nav'
import { api, SITE_URL, uploadImage } from '@/lib/api'
import { downloadTemplate } from '@/lib/excel'
import type { FieldType, RegField } from '@/lib/types'
import { cn } from '@/lib/cn'
import { useConfirm } from '@/components/confirm'

const TYPE_LABEL: Record<FieldType, string> = {
  text: 'Short text', textarea: 'Paragraph', number: 'Number', tel: 'Phone', email: 'Email', select: 'Dropdown', radio: 'Multiple choice', checkbox: 'Checkboxes', photo: 'Photo upload', image: 'Picture / QR', upload: 'Image upload',
}

export default function RegistrationPage() {
  const { t, update, reload } = useTournament()
  const confirm = useConfirm()
  const [fields, setFields] = useState<RegField[]>(t.registrationFields)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setFields(t.registrationFields)
    setDirty(false)
  }, [t.registrationFields])

  // Changes (like ticking "Required") only reach players after Save form, so warn before leaving with
  // them unsaved: closing or reloading the tab, and following any link inside the app.
  const router = useRouter()
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    const onClick = async (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const next = new URL(a.href, window.location.href)
      if (next.origin !== window.location.origin || next.pathname === window.location.pathname) return
      // Capture phase: stop the link before Next.js navigates, then ask.
      e.preventDefault()
      e.stopPropagation()
      const leave = await confirm({ title: 'Leave without saving?', message: 'Your form changes aren’t saved yet, so players won’t see them.', confirmLabel: 'Leave', danger: true })
      if (!leave) return
      setDirty(false)
      router.push(next.pathname + next.search + next.hash)
    }
    window.addEventListener('beforeunload', onUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty, confirm, router])

  const origin = typeof window !== 'undefined' ? window.location.origin : SITE_URL
  const url = `${origin}/register/${t.registrationToken}`
  const builtins = fields.filter((f) => f.builtin)
  const custom = fields.filter((f) => !f.builtin)

  const patch = (key: string, p: Partial<RegField>) => {
    setFields((fs) => fs.map((f) => (f.key === key ? { ...f, ...p } : f)))
    setDirty(true)
  }
  const setCustom = (next: RegField[]) => {
    setFields([...builtins, ...next])
    setDirty(true)
  }
  const addQuestion = () => setCustom([...custom, { key: `q_${Date.now().toString(36)}`, label: '', type: 'text', required: false, enabled: true }])
  const move = (i: number, d: -1 | 1) => {
    const next = [...custom]
    const j = i + d
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    setCustom(next)
  }

  const save = async () => {
    if (custom.some((f) => f.type !== 'image' && !f.label.trim())) return toast.error('Every custom question needs a label')
    if (custom.some((f) => f.type === 'image' && !f.imageUrl)) return toast.error('Upload a picture for every picture field')
    if (custom.some((f) => (f.type === 'select' || f.type === 'radio' || f.type === 'checkbox') && !f.options?.filter(Boolean).length)) return toast.error('Dropdown, multiple choice and checkbox questions need at least one option')
    setSaving(true)
    try {
      await update({ registrationFields: fields.map((f) => ({ ...f, options: f.options?.map((o) => o.trim()).filter(Boolean) })) })
      toast.success('Form saved')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const toggleSetting = async (patchBody: Record<string, unknown>, msg: string) => {
    try {
      await update(patchBody)
      toast.success(msg)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const resetLink = async () => {
    if (!(await confirm({ title: 'Reset the registration link?', message: 'The old link stops working straight away — anyone you already sent it to will need the new one.', confirmLabel: 'Reset link', danger: true }))) return
    await api(`/tournaments/${t.id}/rotate-token`, { body: { kind: 'registration' } })
    await reload()
    toast.success('New registration link created')
  }

  return (
    <div>
    <PlayersNav />
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold">Registration form</h2>
          <p className="text-sm text-ink-400">Players fill this in from your link. Every answer lands straight in your player list, next to anyone you upload from Excel.</p>
        </div>

        <Card className="divide-y divide-white/5">
          <div className="p-5">
            <h3 className="font-semibold">Standard fields</h3>
            <p className="text-xs text-ink-400">These map to player profile fields and show on the auction screen.</p>
          </div>
          {builtins.map((f) => (
            <div key={f.key} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-40 flex-1">
                <Input className="h-9" value={f.label} onChange={(e) => patch(f.key, { label: e.target.value })} aria-label="Field label" />
                <p className="mt-1 text-[11px] text-ink-400">
                  {f.key === 'category' ? `Dropdown · ${f.options?.join(', ')} · players pick their category (change the list in tournament details)` : `${TYPE_LABEL[f.type]}${f.options ? ` · ${f.options.length} options` : ''}`}
                </p>
              </div>
              {f.locked ? (
                <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Lock className="h-3 w-3" /> Always required</span>
              ) : (
                <div className="flex items-center gap-5">
                  <label className="flex items-center gap-2 text-xs text-ink-300">
                    <input type="checkbox" className="accent-lime-glow" disabled={!f.enabled} checked={f.required} onChange={(e) => patch(f.key, { required: e.target.checked })} /> Required
                  </label>
                  <Switch checked={f.enabled} onChange={(v) => patch(f.key, { enabled: v, required: v ? f.required : false })} />
                </div>
              )}
            </div>
          ))}
        </Card>

        <Card className="divide-y divide-white/5">
          <div className="flex items-center justify-between p-5">
            <div>
              <h3 className="font-semibold">Your questions</h3>
              <p className="text-xs text-ink-400">Jersey size, availability, fee paid, previous team… anything you need.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={addQuestion}><Plus className="h-4 w-4" /> Add question</Button>
          </div>
          {custom.length === 0 && <p className="p-5 text-sm text-ink-400">No custom questions yet.</p>}
          <Reorder.Group axis="y" values={custom} onReorder={setCustom} as="div">
            <AnimatePresence initial={false}>
              {custom.map((f, i) => (
                <Reorder.Item key={f.key} value={f} as="div" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="border-t border-white/5 bg-ink-850/40 first:border-t-0">
                  <div className="flex gap-3 p-4">
                    <div className="flex flex-col items-center gap-1 pt-2 text-ink-400">
                      <GripVertical className="h-4 w-4 cursor-grab active:cursor-grabbing" aria-hidden />
                      <button onClick={() => move(i, -1)} aria-label="Move up" className="hover:text-white"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button onClick={() => move(i, 1)} aria-label="Move down" className="hover:text-white"><ArrowDown className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_160px]">
                      <Input placeholder={f.type === 'image' ? 'Caption, e.g. Scan to pay the ₹500 entry fee' : f.type === 'upload' ? 'What to upload, e.g. Payment screenshot' : 'Question, e.g. Jersey size'} value={f.label} onChange={(e) => patch(f.key, { label: e.target.value })} />
                      <Select
                        value={f.type}
                        onChange={(e) => {
                          const type = e.target.value as FieldType
                          // A picture isn't answered, so it's never required.
                          patch(f.key, { type, options: type === 'select' || type === 'radio' || type === 'checkbox' ? f.options ?? ['', ''] : undefined, ...(type === 'image' ? { required: false } : { imageUrl: undefined }) })
                        }}
                      >
                        {(['text', 'textarea', 'number', 'tel', 'email', 'select', 'radio', 'checkbox', 'upload', 'image'] as FieldType[]).map((ty) => <option key={ty} value={ty}>{TYPE_LABEL[ty]}</option>)}
                      </Select>
                      {f.type === 'image' && <PictureUpload value={f.imageUrl} onChange={(imageUrl) => patch(f.key, { imageUrl })} />}
                      {(f.type === 'select' || f.type === 'radio' || f.type === 'checkbox') && (
                        <Field
                          className="sm:col-span-2"
                          hint={f.type === 'checkbox' ? 'One option per line — players can tick any of them. One option makes a single tick box, e.g. “I agree to the tournament rules”.' : f.type === 'radio' ? 'One option per line — every option is shown and players pick one.' : 'One option per line'}
                        >
                          <textarea
                            className="min-h-20 w-full rounded-xl border border-white/10 bg-ink-850/80 px-3.5 py-2 text-sm focus:border-lime-glow/60 focus:outline-none"
                            value={(f.options ?? []).join('\n')}
                            onChange={(e) => patch(f.key, { options: e.target.value.split('\n') })}
                          />
                        </Field>
                      )}
                      {f.type === 'upload' && <p className="text-xs text-ink-400 sm:col-span-2">Players upload a picture, e.g. a payment screenshot or ID card. Only you see it, in your player list — never team owners or the big screen.</p>}
                      <div className="flex items-center gap-4 sm:col-span-2">
                        {f.type === 'image' ? (
                          <span className="text-xs text-ink-400">Shown in the form for players to see — nothing to answer.</span>
                        ) : (
                          <label className="flex items-center gap-2 text-xs text-ink-300">
                            <input type="checkbox" className="accent-lime-glow" checked={f.required} onChange={(e) => patch(f.key, { required: e.target.checked })} /> Required
                          </label>
                        )}
                        <button className="ml-auto inline-flex items-center gap-1 text-xs text-rose-hot hover:underline" onClick={() => setCustom(custom.filter((x) => x.key !== f.key))}>
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </Reorder.Item>
              ))}
            </AnimatePresence>
          </Reorder.Group>
        </Card>

        <AnimatePresence>
          {dirty && (
            <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-lime-glow/30 bg-ink-800/95 p-3 pl-5 shadow-2xl backdrop-blur">
              <span className="text-sm">You have unsaved changes</span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => { setFields(t.registrationFields); setDirty(false) }}>Discard</Button>
                <Button size="sm" onClick={save} loading={saving}><Save className="h-4 w-4" /> Save form</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
        <Card className={cn('p-6 transition', t.registrationOpen && 'border-lime-glow/30')}>
          <Switch
            checked={t.registrationOpen}
            onChange={(v) => toggleSetting({ registrationOpen: v }, v ? 'Registrations are open' : 'Registrations closed')}
            label="Accept registrations"
            description={t.registrationOpen ? 'Anyone with the link can register.' : 'The link shows “registrations closed”.'}
          />
          <div className="my-5 h-px bg-white/5" />
          <Switch
            checked={t.requireApproval}
            onChange={(v) => toggleSetting({ requireApproval: v }, v ? 'New entries need approval' : 'New entries auto-approved')}
            label="Approve entries manually"
            description="Only approved players enter the auction."
          />
        </Card>
        <Card className="p-6">
          <h3 className="mb-3 font-semibold">Share with players</h3>
          {t.registrationOpen ? (
            <ShareLink url={url} title={`${t.name} registration`} message={`🏏 ${t.name} — register for the player auction here:`} />
          ) : (
            // Sharing while closed sends players to a "Registrations are closed" page, so open first.
            <div className="rounded-xl border border-gold/30 bg-gold/10 p-4">
              <p className="flex items-start gap-2 text-sm text-amber-100">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                Registrations are closed, so anyone opening the link would see “Registrations are closed”. Open them to get a link you can share.
              </p>
              <Button className="mt-3 w-full" onClick={() => toggleSetting({ registrationOpen: true }, 'Registrations are open — share the link')}>
                Open registrations
              </Button>
            </div>
          )}
          <button onClick={resetLink} className="mt-4 inline-flex items-center gap-1.5 text-xs text-ink-400 hover:text-white">
            <RefreshCw className="h-3 w-3" /> Reset link
          </button>
        </Card>
        <Card className="p-6">
          <h3 className="font-semibold">Collecting offline too?</h3>
          <p className="mt-1 text-sm text-ink-400">Download an Excel template with exactly these columns. Fill it in and upload it from the player list — both lists merge cleanly.</p>
          <Button className="mt-4" variant="secondary" size="sm" onClick={() => downloadTemplate(fields, t.name, t.useCategories ? t.categoryList : null)}>
            <Download className="h-4 w-4" /> Excel template
          </Button>
        </Card>
        <p className="text-center text-xs text-ink-400">{t.stats.fromForm} players registered via the form</p>
      </div>
    </div>
    </div>
  )
}

/**
 * The organiser's picture for a picture field (a payment QR code, a poster…): upload, preview, replace.
 * Not cropped, so a QR code keeps its quiet zone and stays scannable.
 */
function PictureUpload({ value, onChange }: { value?: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false)
  return (
    <label className={cn('flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed p-3 transition hover:bg-white/[0.02] sm:col-span-2', value ? 'border-white/15' : 'border-lime-glow/40')}>
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="h-24 w-24 shrink-0 rounded-xl bg-white object-contain p-1" />
      ) : (
        <span className="grid h-24 w-24 shrink-0 place-items-center rounded-xl bg-white/5">{uploading ? <Loader2 className="h-6 w-6 animate-spin text-ink-300" /> : <ImagePlus className="h-7 w-7 text-ink-300" />}</span>
      )}
      <span className="text-sm">
        <span className="block font-semibold">{uploading ? 'Uploading…' : value ? 'Change picture' : 'Upload a picture'}</span>
        <span className="text-xs text-ink-400">A Google Pay / UPI QR code, a poster… JPG or PNG, under 5 MB.</span>
      </span>
      <input
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setUploading(true)
          try {
            onChange(await uploadImage(file))
          } catch (err) {
            toast.error((err as Error).message)
          } finally {
            setUploading(false)
          }
        }}
      />
    </label>
  )
}
