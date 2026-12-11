'use client'

import { useState } from 'react'

/** A player's photo for printed reports, with initials when there's none (or it fails to load). */
export function Photo({ src, name, size }: { src?: string | null; name: string; size: number }) {
  const [broken, setBroken] = useState(false)
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return src && !broken ? (
    <img src={src} alt="" width={size} height={size} className="ph" style={{ width: size, height: size }} onError={() => setBroken(true)} />
  ) : (
    <span className="ph ph-fallback" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials}</span>
  )
}

/** Fixed light palette: the report must look the same whatever theme the app is in. */
export function PrintShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="rpt">
      <style>{`
        @page { size: A4; margin: 12mm; }
        html, body { background: #e9edf3 !important; }
        .rpt { --ink: #0f172a; --mute: #64748b; --line: #e2e8f0; color: var(--ink); font-family: var(--font-geist), system-ui, sans-serif; padding: 24px 12px 40px; }
        .rpt * { border-color: var(--line); }
        .rpt .toolbar { max-width: 794px; margin: 0 auto 16px; display: flex; gap: 12px; align-items: center; justify-content: space-between; font-size: 13px; color: var(--mute); }
        .rpt .toolbar button { background: #15803d; color: #fff; font-weight: 700; border-radius: 10px; padding: 8px 16px; }
        .rpt .page { background: #fff; max-width: 794px; margin: 0 auto 18px; padding: 36px 40px; border-radius: 14px; box-shadow: 0 10px 30px -18px rgba(15,23,42,.35); }
        .rpt .hero { display: flex; gap: 20px; align-items: center; padding-bottom: 22px; border-bottom: 3px solid #15803d; }
        .rpt .logo { width: 84px; height: 84px; border-radius: 18px; object-fit: cover; flex-shrink: 0; }
        .rpt .logo-fallback, .rpt .tlogo-fallback { display: grid; place-items: center; background: #0f172a; color: #fff; font-weight: 800; font-size: 26px; }
        .rpt h1 { font-family: var(--font-bricolage), sans-serif; font-size: 34px; font-weight: 800; line-height: 1.05; letter-spacing: -.02em; }
        .rpt .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: .22em; text-transform: uppercase; color: #15803d; }
        .rpt .eyebrow.light, .rpt .meta.light { color: rgba(255,255,255,.88); }
        .rpt .meta { margin-top: 4px; font-size: 13px; color: var(--mute); }
        .rpt .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 22px 0 6px; }
        .rpt .stat { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px; }
        .rpt .stat b { font-size: 20px; font-family: var(--font-bricolage), sans-serif; }
        .rpt .small { font-size: 11px; color: var(--mute); }
        .rpt .section { margin: 26px 0 12px; font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: .12em; }
        .rpt .top { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
        .rpt .top li { border: 1px solid var(--line); border-top-width: 4px; border-radius: 12px; padding: 12px 8px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 4px; position: relative; }
        .rpt .top .rank { position: absolute; left: 8px; top: 6px; font-size: 11px; font-weight: 800; color: #cbd5e1; }
        .rpt .top .tname { font-size: 12px; line-height: 1.2; }
        .rpt .top .price { font-weight: 800; color: #b45309; font-size: 14px; }
        .rpt .tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        .rpt .tbl th { text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--mute); padding: 8px 10px; border-bottom: 2px solid var(--line); }
        .rpt .tbl td { padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: middle; }
        .rpt .tbl tbody tr:nth-child(even) td { background: #f8fafc; }
        .rpt .tbl tfoot td { font-weight: 800; border-bottom: 0; border-top: 2px solid var(--ink); }
        .rpt .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .rpt .strong { font-weight: 700; }
        .rpt .muted { color: var(--mute); }
        .rpt .dot { display: inline-block; width: 9px; height: 9px; border-radius: 99px; margin-right: 8px; vertical-align: middle; }
        .rpt .teamhead { display: flex; gap: 16px; align-items: center; color: #fff; border-radius: 14px; padding: 18px 20px; margin-bottom: 16px; }
        .rpt .teamhead h2 { font-family: var(--font-bricolage), sans-serif; font-size: 26px; font-weight: 800; line-height: 1.1; }
        .rpt .tlogo { width: 60px; height: 60px; border-radius: 14px; object-fit: cover; background: rgba(255,255,255,.2); flex-shrink: 0; }
        .rpt .pl { display: flex; align-items: center; gap: 10px; }
        .rpt .ph { border-radius: 10px; object-fit: cover; flex-shrink: 0; }
        .rpt .ph-fallback { display: inline-grid; place-items: center; background: #e2e8f0; color: #334155; font-weight: 700; }
        .rpt .role { display: inline-block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; border: 1px solid; border-radius: 99px; padding: 1px 8px; filter: brightness(.7) saturate(1.4); }
        .rpt .chips { display: flex; flex-wrap: wrap; gap: 6px; }
        .rpt .chips span { border: 1px solid var(--line); border-radius: 99px; padding: 3px 10px; font-size: 12px; }
        .rpt .msg { max-width: 794px; margin: 40px auto; text-align: center; color: var(--mute); }
        .rpt .foot { max-width: 794px; margin: 0 auto; text-align: center; font-size: 11px; color: var(--mute); }
        /* Phones: the A4 sheet keeps its content but drops the least useful columns to fit the screen. */
        @media screen and (max-width: 640px) {
          .rpt { padding: 12px 8px 32px; }
          .rpt .toolbar { padding: 0 4px; }
          .rpt .page { padding: 22px 14px; border-radius: 12px; }
          .rpt .hero { gap: 14px; }
          .rpt .logo { width: 60px; height: 60px; border-radius: 14px; }
          .rpt h1 { font-size: 26px; }
          .rpt .stats { grid-template-columns: repeat(2, 1fr); }
          .rpt .top { grid-template-columns: repeat(3, 1fr); }
          .rpt .teamhead { padding: 14px; }
          .rpt .teamhead h2 { font-size: 21px; }
          .rpt .tlogo { width: 48px; height: 48px; }
          .rpt .tbl { font-size: 12px; }
          .rpt .tbl th, .rpt .tbl td { padding: 7px 5px; }
          .rpt .tbl:not(.squad) tr > :nth-child(2), .rpt .tbl.squad :is(thead, tbody) tr > :nth-child(4), .rpt .tbl.squad tfoot td:nth-child(2) { display: none; }
          .rpt .pl { gap: 8px; }
        }
        @media print {
          html, body { background: #fff !important; }
          .rpt { padding: 0; }
          .rpt .toolbar { display: none; }
          .rpt .page { box-shadow: none; border-radius: 0; padding: 0; margin: 0; max-width: none; }
          .rpt .page + .page { break-before: page; }
          .rpt .tbl tr, .rpt .top li { break-inside: avoid; }
          .rpt * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      {children}
    </div>
  )
}
