'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Columns3, FileDown, FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui'
import type { OwnerColumn } from '@/lib/owner-columns'
import { cn } from '@/lib/cn'

/** Pick which details show for each player in the owner's lists (and in their PDF). */
export function ColumnsMenu({ all, chosen, onToggle, onShowAll, onReset }: { all: OwnerColumn[]; chosen: string[]; onToggle: (key: string) => void; onShowAll: () => void; onReset: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const count = all.filter((c) => chosen.includes(c.key)).length
  return (
    <div className="relative" ref={ref}>
      <Button variant="secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        <Columns3 className="h-4 w-4" /> Columns <span className="rounded-full bg-white/10 px-1.5 text-[11px]">{count}</span>
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-white/10 bg-ink-800 p-1.5 shadow-2xl">
            <p className="px-3 pb-1 pt-2 text-xs text-ink-400">Details shown for each player</p>
            {/* Scrolling the list keeps the menu open and doesn't scroll the page behind it. */}
            <div className="scroll-thin max-h-80 overflow-y-auto overscroll-contain">
              {all.map((c) => {
                const on = chosen.includes(c.key)
                return (
                  <button key={c.key} role="menuitemcheckbox" aria-checked={on} onClick={() => onToggle(c.key)} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-white/5">
                    <span className={cn('grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-lime-bright bg-lime-bright text-on-accent' : 'border-white/25')}>{on && <Check className="h-3 w-3" />}</span>
                    <span className="truncate">{c.label}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-1 flex justify-between border-t border-white/5 px-2 pt-1.5">
              <button onClick={onShowAll} className="rounded-lg px-2 py-1 text-xs font-semibold text-lime-glow hover:bg-white/5">Show all</button>
              <button onClick={onReset} className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-300 hover:bg-white/5">Reset</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Excel (every detail) and PDF (the chosen columns) of the list the owner is looking at. */
export function ExportButtons({ onExcel, pdfHref, disabled }: { onExcel: () => void; pdfHref: string; disabled?: boolean }) {
  return (
    <div className="flex gap-2">
      <Button variant="secondary" onClick={onExcel} disabled={disabled}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
      <a href={pdfHref} target="_blank" rel="noopener" aria-disabled={disabled} className={cn('inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold hover:bg-white/5', disabled && 'pointer-events-none opacity-40')}>
        <FileDown className="h-4 w-4" /> PDF
      </a>
    </div>
  )
}
