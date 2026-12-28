'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Crown, Maximize2, Minimize2, MonitorPlay, Pause, Projector, Trophy, Users, Volume2, VolumeX } from 'lucide-react'
import { LogoMark } from '@/components/brand'
import { Avatar, Card } from '@/components/ui'
import { BidDisplay, BidHistory, ConnIndicator, HammerOverlay, LiveDot, PlayerInfo, PlayerLinks, PlayerSpotlight, PurseBoard, RecentSales, TeamPurses } from '@/components/auction'
import { screenParts, splitDetails } from '@/lib/display'
import { RoleAura, RoleIntro, useAuctionAudio } from '@/components/effects'
import { unlock } from '@/lib/sound'
import { themeStyle } from '@/lib/themes'
import { api } from '@/lib/api'
import { money, moneyShort, roleMeta } from '@/lib/format'
import { useLiveAuction } from '@/lib/live'
import type { PublicPlayer, Snapshot } from '@/lib/types'
import { cn } from '@/lib/cn'

type Tab = 'live' | 'teams' | 'squads'

/** Projector view lays the screen out on this canvas, then zooms it to fill the display. */
const CANVAS = { w: 1600, h: 900 }

/**
 * Zoom for projector view: 1.2× on 1080p, 2.4× on 4K, never below 0.8× so 720p / 4:3 projectors
 * stay readable (they get a narrower canvas instead). With `fit`, the screen must not scroll, so if
 * a long name pushes the bid card off the bottom it shrinks just enough instead of clipping.
 */
function useStageZoom(on: boolean, fit: boolean, fitKey: string) {
  const ref = useRef<HTMLDivElement>(null)
  // `settle`: the zoom was just reset to the base size and still has to be shrunk to fit. That second step runs in a
  // layout effect, before the browser paints, so the screen never shows the in-between size (no flicker).
  const [st, setSt] = useState({ zoom: 1, settle: false, n: 0 })
  useLayoutEffect(() => {
    if (!on) {
      setSt({ zoom: 1, settle: false, n: 0 })
      return
    }
    const measure = () => setSt((s) => ({ zoom: Math.max(0.8, Math.min(window.innerWidth / CANVAS.w, window.innerHeight / CANVAS.h)), settle: fit, n: s.n + 1 }))
    measure()
    void document.fonts?.ready.then(measure)
    // Photos and the player card's fitted photo settle a moment after the first paint: check once more then.
    const late = setTimeout(measure, 700)
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure)
      clearTimeout(late)
    }
  }, [on, fit, fitKey])
  useLayoutEffect(() => {
    if (!st.settle) return
    const el = ref.current
    const zoom = el && el.scrollHeight > el.clientHeight + 1 ? st.zoom * (el.clientHeight / el.scrollHeight) : st.zoom
    setSt((s) => ({ ...s, zoom, settle: false }))
  }, [st.settle, st.n, st.zoom])
  return { ref, zoom: st.zoom }
}

export function LiveView({ token, initial, projector: startProjector = false }: { token: string; initial: Snapshot; projector?: boolean }) {
  const { state, conn, viewers, skew } = useLiveAuction({ liveToken: token, initial })
  const snap = state ?? initial
  const [tab, setTab] = useState<Tab>('live')
  const [sound, setSound] = useState(false)
  const [full, setFull] = useState(false)
  const [wide, setWide] = useState(true)
  const [projector, setProjector] = useState(startProjector)
  const [idle, setIdle] = useState(false)
  // Saved choice per view; without one, projector view shows the large photo and the normal view the regular one.
  const [bigPhotoPref, setBigPhotoPref] = useState<Partial<Record<'projector' | 'live', boolean>>>({})
  useAuctionAudio(sound, snap, skew)

  // Phones get a compact card so the live bid stays above the fold.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const on = () => setWide(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  useEffect(() => {
    try {
      setSound(localStorage.getItem('cricbid.sound') === '1')
      const saved = (view: string) => ({ '1': true, '0': false })[localStorage.getItem(`cricbid.bigPhoto.${view}`) ?? '']
      setBigPhotoPref({ projector: saved('projector'), live: saved('live') })
    } catch {}
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  const toggleSound = () => {
    unlock() // must happen inside the click for browsers to allow audio
    setSound((s) => {
      try {
        localStorage.setItem('cricbid.sound', s ? '0' : '1')
      } catch {}
      return !s
    })
  }
  // Remembered per screen and per view, so the operator sets it once on the venue laptop.
  const photoView = projector ? 'projector' : 'live'
  const bigPhoto = bigPhotoPref[photoView] ?? projector
  const toggleBigPhoto = () => {
    try {
      localStorage.setItem(`cricbid.bigPhoto.${photoView}`, bigPhoto ? '0' : '1')
    } catch {}
    setBigPhotoPref((p) => ({ ...p, [photoView]: !bigPhoto }))
  }
  const toggleFull = useCallback(() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()), [])

  // Keep ?view=projector in the address bar so a reload (or a copied link) opens the same view.
  const toggleProjector = () => {
    const next = !projector
    setProjector(next)
    const url = new URL(window.location.href)
    if (next) url.searchParams.set('view', 'projector')
    else url.searchParams.delete('view')
    window.history.replaceState(window.history.state, '', url)
  }

  // F toggles full screen — the operator is usually across the room from the laptop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) toggleFull()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleFull])

  // On a projector, hide the mouse pointer once it stops moving.
  useEffect(() => {
    if (!projector) return
    let timer = setTimeout(() => setIdle(true), 3000)
    const wake = () => {
      setIdle(false)
      clearTimeout(timer)
      timer = setTimeout(() => setIdle(true), 3000)
    }
    window.addEventListener('mousemove', wake)
    return () => {
      window.removeEventListener('mousemove', wake)
      clearTimeout(timer)
      setIdle(false)
    }
  }, [projector])

  const t = snap.tournament
  const running = t.status === 'LIVE' || t.status === 'PAUSED'
  // What the organiser has switched on for this screen (Settings → Screen display); changes arrive live.
  const parts = screenParts(t.screen)
  const desk = projector || wide
  // The player's extra details go in a Player info panel under the player card (phones too, under the bidding).
  const extra = snap.current ? splitDetails(snap.current.player.details ?? []) : null
  const hasInfo = !!extra && (extra.info.length > 0 || extra.links.length > 0)
  // Narrow layouts: bidding and recent buys get a side column when either is on.
  const sideColumn = (!!snap.current && parts.bids) || parts.recentBuys
  // Results and squads are long lists, so they scroll; everything else has to fit the screen.
  const fit = projector && tab !== 'squads' && t.status !== 'COMPLETED'
  const { ref: stageRef, zoom } = useStageZoom(projector, fit, `${t.status}|${snap.current?.player.id ?? ''}|${tab}`)
  const playerCard = snap.current && (
    <Card className={cn('@container relative overflow-hidden', desk && 'flex flex-1 flex-col', projector ? 'min-h-[430px] p-7' : 'p-5 sm:p-8')}>
      <RoleAura role={snap.current.player.role} />
      <AnimatePresence mode="wait">
        <PlayerSpotlight key={snap.current.player.id} player={snap.current.player} basePrice={snap.current.basePrice} currency={t.currency} size={desk ? 'xl' : 'md'} big={desk && bigPhoto} onToggleBig={desk && parts.photo ? toggleBigPhoto : undefined} parts={parts} infoOutside priceOutside fillPhoto={desk} />
      </AnimatePresence>
    </Card>
  )
  // Projector: when the column runs short, the bidding list gives up its oldest rows (fading out) — the current
  // bid above it never shrinks.
  const bidsCard = parts.bids && (
    <Card className={cn('p-5', projector && 'min-h-0 overflow-hidden')}>
      <h3 className="mb-3 section-label">Bidding</h3>
      <div className={cn(projector && 'h-full [mask-image:linear-gradient(to_bottom,black_calc(100%-5rem),transparent_calc(100%-2.5rem))]')}>
        <BidHistory snap={snap} limit={projector ? 4 : 6} size={projector ? 'xl' : 'md'} />
      </div>
    </Card>
  )
  // On the projector it takes whatever height is left and hides the oldest buys that don't fit.
  const recentCard = parts.recentBuys && (
    <Card className={cn('p-5', projector && 'min-h-0 flex-1 overflow-hidden')}>
      <h3 className="mb-3 section-label">Recent buys</h3>
      {/* Projector: the row that doesn't fit fades out instead of being cut in half. */}
      <div className={cn(projector && 'h-full [mask-image:linear-gradient(to_bottom,black_calc(100%-5rem),transparent_calc(100%-2.5rem))]')}>
        <RecentSales snap={snap} size={projector ? 'xl' : 'md'} />
      </div>
    </Card>
  )
  const sideCards = (parts.bids || parts.recentBuys) && <>{bidsCard}{recentCard}</>

  return (
    <div
      ref={stageRef}
      className={cn('screen-perf relative', projector && 'projector-stage', projector ? cn('flex flex-col', fit ? 'overflow-hidden' : 'overflow-y-auto', idle && 'cursor-none') : 'min-h-dvh overflow-hidden')}
      style={{ ...themeStyle(t.theme), ...(projector && { zoom, height: `calc(100dvh / ${zoom})` }) }}
    >
      {(t.theme?.background ?? 'glow') === 'glow' && <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" />}
      <header className="relative z-10 border-b border-white/5 bg-ink-900/70 backdrop-blur-xl">
        {/* The tournament's name and logo, big enough to read across the hall. */}
        <div className={cn('mx-auto flex items-center px-4 sm:px-6', projector ? 'h-24 gap-4' : 'h-16 gap-3 sm:h-20', !projector && 'max-w-[1600px]')}>
          {t.logoUrl ? <Avatar src={t.logoUrl} name={t.name} size={projector ? 68 : 48} rounded="xl" className="shadow-lg ring-1 ring-white/10" /> : <LogoMark className={projector ? 'h-14 w-14' : 'h-10 w-10'} />}
          <div className="min-w-0 flex-1">
            {/* Phones: up to two lines, so a long tournament name isn't cut to "Corporate Cri…". */}
            <h1 className={cn('font-display font-black leading-tight', projector ? 'truncate text-4xl' : 'line-clamp-2 text-lg sm:truncate sm:text-3xl')}>{t.name}</h1>
            <p className={cn('hidden truncate text-ink-300 sm:block', projector ? 'mt-0.5 text-lg font-semibold' : 'text-sm')}>
              {snap.counts.sold} sold · {snap.counts.unsold} unsold · {snap.counts.available + snap.counts.live} to go{snap.round > 1 ? ` · Round ${snap.round}` : ''}
            </p>
          </div>
          <AuctionProgress counts={snap.counts} big={projector} />
          {/* The big pill from tablets up; phones get the compact one so the name keeps its room. */}
          {t.status === 'LIVE' && (projector ? <LiveDot big /> : <><span className="sm:hidden"><LiveDot /></span><span className="hidden sm:inline-flex"><LiveDot big /></span></>)}
          {t.status === 'PAUSED' && (projector ? <LiveDot label="PAUSED" color="#ffb020" big /> : <><span className="sm:hidden"><LiveDot label="PAUSED" color="#ffb020" /></span><span className="hidden sm:inline-flex"><LiveDot label="PAUSED" color="#ffb020" big /></span></>)}
          <div className="hidden sm:block"><ConnIndicator conn={conn} viewers={parts.viewers ? viewers : undefined} big /></div>
          <button onClick={toggleSound} className="rounded-xl p-2 text-ink-300 hover:bg-white/5 hover:text-white" aria-label={sound ? 'Mute sounds' : 'Turn on sounds'}>
            {sound ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}
          </button>
          <button
            onClick={toggleProjector}
            className={cn('items-center gap-2 rounded-xl border px-3.5 py-2 text-base font-semibold hover:bg-white/5', projector ? 'flex border-white/10 text-ink-200 hover:text-white' : 'hidden border-lime-glow/30 text-lime-glow sm:flex')}
            title={projector ? 'Switch to the normal view' : 'Fill a projector or TV — everything scales up to the screen'}
          >
            {projector ? <MonitorPlay className="h-6 w-6" /> : <Projector className="h-6 w-6" />}
            <span className="hidden md:inline">{projector ? 'Normal view' : 'Projector view'}</span>
          </button>
          <button onClick={toggleFull} className={cn('items-center gap-2 rounded-xl text-ink-200 hover:bg-white/5 hover:text-white', projector ? 'flex border border-white/10 px-3.5 py-2' : 'hidden p-2 sm:flex')} aria-label="Toggle full screen" title="Full screen (F)">
            {full ? <Minimize2 className="h-6 w-6" /> : <Maximize2 className="h-6 w-6" />}
            {projector && !full && <span className="text-base font-semibold">Full screen <kbd className="ml-1 rounded border border-white/15 px-1.5 text-sm">F</kbd></span>}
          </button>
        </div>
        <div className={cn('flex border-t border-white/5 lg:hidden', projector && 'hidden')}>
          {(['live', 'teams', 'squads'] as Tab[]).map((x) => (
            <button key={x} onClick={() => setTab(x)} className={cn('relative flex-1 py-2.5 text-sm font-semibold capitalize', tab === x ? 'text-white' : 'text-ink-400')}>
              {x}
              {tab === x && <motion.span layoutId="live-tab" className="absolute inset-x-6 bottom-0 h-0.5 rounded-full bg-lime-bright" />}
            </button>
          ))}
        </div>
      </header>
      <div className="sm:hidden">{conn !== 'live' && <div className="flex justify-center py-2"><ConnIndicator conn={conn} viewers={viewers} /></div>}</div>

      <main className={cn('relative z-10', projector ? 'flex min-h-0 w-full flex-1 flex-col px-6 py-5' : 'mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:py-6')}>
        {tab === 'squads' ? (
          <Squads token={token} snap={snap} />
        ) : !running && t.status !== 'COMPLETED' ? (
          <WaitingRoom snap={snap} />
        ) : t.status === 'COMPLETED' ? (
          <Finished snap={snap} token={token} />
        ) : (
          <>
          {/* Wide screens: every purse in a couple of rows above the auction, never in a scrolling list. */}
          {/* Projector view: same layout at any OS scaling, so no breakpoint can drop it to the phone tabs. */}
          {parts.purses && (
            <div className={projector ? 'mb-5' : 'mb-6 hidden lg:block'}>
              <PurseBoard snap={snap} highlightId={snap.current?.leadingTeamId} size="xl" />
            </div>
          )}
          {desk && snap.current ? (
            /*
              Wide screens and the projector: two columns. Left, the player card — the focus of the screen — with
              the player info under it; right, the bid, then bidding and recent buys. The player card stretches to
              the bottom of the right column, so there's never a blank gap, and its photo grows to fill it.
            */
            // Projector: the columns get exactly the height left on screen. The right column clips its extra recent
            // buys instead of growing, so the stage never has to shrink — and every font stays projector-sized.
            <div className={projector ? 'flex min-h-0 flex-1 flex-col gap-5' : 'space-y-6'}>
              {t.status === 'PAUSED' && <PausedBanner />}
              <div className={cn('grid grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] items-stretch', projector ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-5' : 'gap-6')}>
                <div className={cn('flex min-h-0 min-w-0 flex-col', projector ? 'gap-5' : 'gap-6')}>
                  {playerCard}
                  {hasInfo && <div><InfoRow player={snap.current.player} qr={parts.qr} links={extra!.links.length > 0} info={extra!.info.length > 0} projector={projector} /></div>}
                </div>
                <div className={cn('flex min-w-0 flex-col', projector ? 'min-h-0 gap-5 overflow-hidden' : 'gap-6')}>
                  {/* Never squeezed: its card clips its content, so as a flex item it would otherwise shrink and cut the amount. */}
                  <div className="shrink-0">
                    <BidDisplay snap={snap} skew={skew} size="xl" timer={parts.timer} showBase={parts.basePrice} />
                  </div>
                  {sideCards}
                </div>
              </div>
            </div>
          ) : (
          /*
            Phones and tablets: the Live tab has everything about the player up now — card, bid, bidding and the
            player's details; the Teams tab has the purses and recent buys.
          */
          <div className={cn('grid', projector ? cn('gap-5', sideColumn && 'grid-cols-[minmax(0,2.3fr)_minmax(320px,1fr)]') : cn('gap-6', sideColumn && 'lg:grid-cols-[minmax(0,2.3fr)_minmax(320px,1fr)]'))}>
            <section className={cn(projector ? 'space-y-5' : 'space-y-6', !projector && tab !== 'live' && 'hidden lg:block')}>
              {t.status === 'PAUSED' && <PausedBanner />}
              {snap.current ? (
                <>
                  {playerCard}
                  <BidDisplay snap={snap} skew={skew} size="md" timer={parts.timer} showBase={parts.basePrice} />
                  {bidsCard}
                  {hasInfo && <InfoRow player={snap.current.player} qr={parts.qr} links={extra!.links.length > 0} info={extra!.info.length > 0} projector={false} />}
                </>
              ) : (
                <RoundBreak snap={snap} />
              )}
            </section>
            <aside className={cn(projector ? 'space-y-5' : 'space-y-6', !projector && tab === 'live' && 'hidden lg:block')}>
              {parts.purses && (
                <Card className={cn('p-5', projector ? 'hidden' : 'lg:hidden')}>
                  <h3 className="mb-3 section-label">Team purses</h3>
                  <TeamPurses snap={snap} compact highlightId={snap.current?.leadingTeamId} />
                </Card>
              )}
              {recentCard}
            </aside>
          </div>
          )}
          </>
        )}
      </main>

      {parts.ticker && running && snap.sold.length > 0 && tab !== 'squads' && <SalesTicker snap={snap} docked={projector} />}
      {parts.intro && <RoleIntro snap={snap} sound={sound} compact={!desk} />}
      {parts.soldOverlay && <HammerOverlay snap={snap} />}
      <footer className={cn('relative z-10 pb-20 pt-4 text-center text-xs text-ink-500', projector && 'hidden')}>
        {!t.theme?.hideBranding && (
          <>
            Powered by <Link href="/" className="font-semibold text-ink-300 hover:text-lime-glow">BidWicket</Link>
          </>
        )}
      </footer>
    </div>
  )
}

function PausedBanner() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-5 py-3 text-gold">
      <Pause className="h-5 w-5" /> The auctioneer has paused bidding. Back shortly.
    </div>
  )
}

/** Player info with the player's links: a small Scan square beside it (QR codes), or a Links list below it. */
function InfoRow({ player, qr, info, links, projector }: { player: PublicPlayer; qr: boolean; info: boolean; links: boolean; projector: boolean }) {
  return (
    <div className={cn(info && links && qr ? 'grid grid-cols-[minmax(0,1fr)_auto] items-start' : 'flex flex-col', projector ? 'gap-5' : 'gap-6')}>
      <PlayerInfo player={player} size={projector ? 'xl' : 'md'} tiles />
      <PlayerLinks player={player} qr={qr} size={projector ? 'xl' : 'md'} />
    </div>
  )
}

/** Players done (sold or unsold) and still in the queue, as big numbers anyone in the hall can read. */
function AuctionProgress({ counts, big }: { counts: Snapshot['counts']; big?: boolean }) {
  const done = counts.sold + counts.unsold
  const queue = counts.available
  const stat = (n: number, label: string, tone: string) => (
    <span className="flex items-baseline gap-1.5">
      <b className={cn('font-display font-black tabular leading-none', tone, big ? 'text-3xl' : 'text-2xl')}>{n}</b>
      <span className={cn('font-semibold uppercase tracking-wider text-ink-400', big ? 'text-xs' : 'text-[10px]')}>{label}</span>
    </span>
  )
  return (
    <div className="hidden items-center gap-4 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-1.5 md:flex" aria-label={`${done} players done, ${queue} in the queue`}>
      {stat(done, 'Done', 'text-lime-glow')}
      <span className="h-6 w-px bg-white/10" />
      {stat(queue, 'In queue', 'text-white')}
    </div>
  )
}

/**
 * The sold players scrolling right to left without a break. `docked` puts it in the page flow (projector view)
 * instead of floating over the bottom edge.
 */
function SalesTicker({ snap, docked }: { snap: Snapshot; docked?: boolean }) {
  const items = snap.sold.slice(0, 12)
  const teams = new Map(snap.teams.map((t) => [t.id, t]))
  // Repeat the sales until one copy is wider than the screen, then run two copies: the strip is never empty
  // and the loop has no visible jump, even with a single sale.
  const copy = Array.from({ length: Math.max(1, Math.ceil(8 / items.length)) }, () => items).flat()
  return (
    <div className={cn('z-20 flex items-stretch overflow-hidden border-t border-white/10 bg-ink-950/95 backdrop-blur', docked ? 'relative shrink-0' : 'fixed inset-x-0 bottom-0 hidden lg:flex')}>
      <span className="relative z-10 flex shrink-0 items-center bg-gold px-5 font-display text-sm font-black uppercase tracking-[0.2em] text-ink-950">Sold</span>
      <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_3%,#000_97%,transparent)]">
        <div className="flex w-max animate-marquee py-3.5" style={{ animationDuration: `${Math.max(24, copy.length * 5)}s` }}>
          {[...copy, ...copy].map((p, i) => {
            const tm = teams.get(p.soldTeamId!)
            return (
              // Spacing is padding, not a gap, so the two copies are exactly half the strip each.
              <span key={`${p.id}-${i}`} className="inline-flex shrink-0 items-center gap-3 pr-14 text-lg text-ink-300">
                <span className="rounded-md px-2 py-0.5 text-sm font-bold text-white" style={{ background: tm?.color ?? '#334155' }}>{tm?.shortName}</span>
                <b className="text-white">{p.name}</b>
                <b className="font-display text-xl font-black text-gold">{moneyShort(p.soldPrice, snap.tournament.currency)}</b>
              </span>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function RoundBreak({ snap }: { snap: Snapshot }) {
  // Chit mode: between players the auctioneer is drawing the next chit, not ending the round.
  if (snap.tournament.playerOrder === 'CHIT' && snap.chits?.length && snap.lastEvent?.type !== 'ROUND_END') {
    return (
      <Card className="flex min-h-[420px] flex-col items-center justify-center gap-4 p-10 text-center">
        <motion.div animate={{ rotate: [0, -4, 4, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}>
          <Image src="/modes/chit.png" alt="" width={640} height={400} className="w-72 rounded-3xl" priority />
        </motion.div>
        <h2 className="font-display text-4xl font-extrabold">Drawing the next chit…</h2>
        <p className="max-w-md text-ink-300">{snap.chits.length} chit{snap.chits.length === 1 ? '' : 's'} left in the bowl.</p>
      </Card>
    )
  }
  const unsold = snap.lastEvent?.type === 'ROUND_END' ? snap.lastEvent.unsold ?? snap.counts.unsold : snap.counts.unsold
  return (
    <Card className="flex min-h-[420px] flex-col items-center justify-center gap-4 p-10 text-center">
      <motion.div animate={{ rotate: [0, -12, 12, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}><Trophy className="h-14 w-14 text-gold" /></motion.div>
      <h2 className="font-display text-4xl font-extrabold">Round {snap.round} complete</h2>
      <p className="max-w-md text-ink-300">
        {snap.counts.sold} players sold for {money(snap.totalSpent, snap.tournament.currency)}.{unsold ? ` ${unsold} unsold — they may come back in a re-auction.` : ''}
      </p>
    </Card>
  )
}

function WaitingRoom({ snap }: { snap: Snapshot }) {
  const t = snap.tournament
  // null until mounted: the countdown depends on the viewer's clock, not the server's.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const when = t.auctionDate ? new Date(t.auctionDate).getTime() : null
  const diff = when && now !== null ? Math.max(0, when - now) : 0
  const parts = [Math.floor(diff / 86400000), Math.floor((diff / 3600000) % 24), Math.floor((diff / 60000) % 60), Math.floor((diff / 1000) % 60)]
  return (
    <div className="mx-auto max-w-4xl py-10 text-center">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        {t.logoUrl && <Avatar src={t.logoUrl} name={t.name} size={110} rounded="xl" className="mx-auto mb-6 rounded-3xl" />}
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-lime-glow">Player auction</p>
        <h2 className="mt-3 font-display text-5xl font-extrabold sm:text-7xl">{t.name}</h2>
        {t.venue && <p className="mt-3 text-ink-300">{t.venue}</p>}
      </motion.div>
      {now === null ? (
        <div className="mt-12 h-[104px]" />
      ) : when && diff > 0 ? (
        <div className="mt-12 flex justify-center gap-3 sm:gap-5">
          {['days', 'hrs', 'min', 'sec'].map((l, i) => (
            <div key={l} className="card w-20 py-4 sm:w-28">
              <p className="font-display text-4xl font-black tabular sm:text-5xl">{String(parts[i]).padStart(2, '0')}</p>
              <p className="text-xs uppercase tracking-widest text-ink-400">{l}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-12 inline-flex items-center gap-2 rounded-full border border-white/10 px-5 py-2 text-ink-200">
          <CalendarDays className="h-4 w-4" /> Starting soon — keep this page open, it updates by itself.
        </p>
      )}
      <div className="mt-14 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="p-5"><p className="font-display text-4xl font-black">{snap.counts.total}</p><p className="text-sm text-ink-400">players</p></Card>
        <Card className="p-5"><p className="font-display text-4xl font-black">{snap.teams.length}</p><p className="text-sm text-ink-400">teams</p></Card>
        <Card className="col-span-2 p-5 sm:col-span-1"><p className="font-display text-4xl font-black">{moneyShort(t.teamPurse, t.currency)}</p><p className="text-sm text-ink-400">purse per team</p></Card>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {snap.teams.map((tm, i) => (
          <motion.div key={tm.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.02] py-1.5 pl-1.5 pr-4">
            <Avatar src={tm.logoUrl} name={tm.shortName} size={32} rounded="xl" color={tm.color} />
            <span className="text-sm font-semibold">{tm.name}</span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function Finished({ snap, token }: { snap: Snapshot; token: string }) {
  const t = snap.tournament
  return (
    <div className="space-y-8">
      <div className="text-center">
        <Trophy className="mx-auto h-12 w-12 text-gold" />
        <h2 className="mt-3 font-display text-4xl font-extrabold sm:text-6xl">Auction complete</h2>
        <p className="mt-3 text-ink-300">{snap.counts.sold} players sold for {money(snap.totalSpent, t.currency)}</p>
      </div>
      {snap.topBuys.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {snap.topBuys.map((p, i) => {
            const tm = snap.teams.find((x) => x.id === p.soldTeamId)
            return (
              <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
                <Card className="relative h-full p-5 text-center">
                  {i === 0 && <Crown className="absolute right-4 top-4 h-5 w-5 text-gold" />}
                  <Avatar src={p.photoUrl} name={p.name} size={84} rounded="xl" className="mx-auto" />
                  <p className="mt-3 font-semibold">{p.name}</p>
                  <p className="text-xs" style={{ color: tm?.color }}>{tm?.name}</p>
                  <p className="mt-2 font-display text-2xl font-black text-gold">{moneyShort(p.soldPrice, t.currency)}</p>
                </Card>
              </motion.div>
            )
          })}
        </div>
      )}
      <Squads token={token} snap={snap} />
    </div>
  )
}

interface SquadsData {
  teams: { id: string; name: string; shortName: string; color: string; logoUrl?: string | null; purse: number; players: PublicPlayer[] }[]
  unsold: PublicPlayer[]
}

function Squads({ token, snap }: { token: string; snap: Snapshot }) {
  const [data, setData] = useState<SquadsData | null>(null)
  const load = useCallback(() => api<SquadsData>(`/public/live/${token}/squads`, { auth: false }).then(setData).catch(() => undefined), [token])
  useEffect(() => {
    void load()
  }, [load, snap.counts.sold, snap.counts.unsold])
  if (!data) return <p className="py-10 text-center text-ink-400">Loading squads…</p>
  const cur = snap.tournament.currency
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {data.teams.map((tm) => (
        <Card key={tm.id} className="overflow-hidden">
          <div className="flex items-center gap-3 p-4" style={{ background: `linear-gradient(90deg, ${tm.color}26, transparent)` }}>
            <Avatar src={tm.logoUrl} name={tm.shortName} size={40} rounded="xl" color={tm.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{tm.name}</p>
              <p className="text-xs text-ink-400">{tm.players.length} players · {moneyShort(tm.purse, cur)} left</p>
            </div>
          </div>
          <ul className="divide-y divide-white/5">
            {tm.players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2">
                <Avatar src={p.photoUrl} name={p.name} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                <span className="text-[10px] font-bold" style={{ color: roleMeta(p.role).color }}>{roleMeta(p.role).short}</span>
                <span className="w-16 text-right font-mono text-xs text-gold">{moneyShort(p.soldPrice, cur)}</span>
              </li>
            ))}
            {tm.players.length === 0 && <li className="px-4 py-4 text-sm text-ink-400">No players yet</li>}
          </ul>
        </Card>
      ))}
      {data.unsold.length > 0 && (
        <Card className="p-4 md:col-span-2 xl:col-span-3">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-rose-hot"><Users className="h-4 w-4" /> Unsold ({data.unsold.length})</p>
          <div className="flex flex-wrap gap-2">
            {data.unsold.map((p) => <span key={p.id} className="rounded-full border border-white/10 px-3 py-1 text-xs text-ink-300">{p.name}</span>)}
          </div>
        </Card>
      )}
    </div>
  )
}
