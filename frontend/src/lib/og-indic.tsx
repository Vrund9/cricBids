import { Children, cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import * as hb from 'harfbuzzjs'

// The share-image renderer (next/og) has no Gujarati font, and even with one it can't join or reorder
// Indic letters (દિ, શ્રી come out misspelt). So Indic text is shaped with HarfBuzz and drawn as outlines.

const SCRIPTS: [RegExp, string][] = [
  [/\p{Script=Gujarati}/u, 'Noto Sans Gujarati'],
  [/\p{Script=Devanagari}/u, 'Noto Sans Devanagari'],
  [/\p{Script=Gurmukhi}/u, 'Noto Sans Gurmukhi'],
  [/\p{Script=Bengali}/u, 'Noto Sans Bengali'],
  [/\p{Script=Tamil}/u, 'Noto Sans Tamil'],
  [/\p{Script=Telugu}/u, 'Noto Sans Telugu'],
  [/\p{Script=Kannada}/u, 'Noto Sans Kannada'],
  [/\p{Script=Malayalam}/u, 'Noto Sans Malayalam'],
]
const familyOf = (text: string) => SCRIPTS.find(([re]) => re.test(text))?.[1]

interface Inherited {
  fontSize: number
  color: string
  bold: boolean
  nowrap: boolean
}

/** Replaces every piece of Indic text in an ImageResponse element with correctly shaped outlines. */
export async function withIndicText(element: ReactElement): Promise<ReactElement> {
  return (await walk(element, { fontSize: 16, color: 'white', bold: false, nowrap: false })) as ReactElement
}

async function walk(node: ReactNode, inherited: Inherited): Promise<ReactNode> {
  if (typeof node === 'string') return familyOf(node) ? drawText(node, inherited) : node
  if (Array.isArray(node)) return Promise.all(node.map((n) => walk(n, inherited)))
  if (!isValidElement<{ style?: CSSProperties; children?: ReactNode }>(node)) return node
  // Plain function components (no hooks): expand them so the text inside is reachable.
  if (typeof node.type === 'function') return walk((node.type as (props: unknown) => ReactNode)(node.props), inherited)

  const { style, children } = node.props
  if (children == null) return node
  const own: Inherited = {
    fontSize: typeof style?.fontSize === 'number' ? style.fontSize : inherited.fontSize,
    color: style?.color ?? inherited.color,
    bold: style?.fontWeight != null ? Number(style.fontWeight) >= 600 : inherited.bold,
    nowrap: style?.whiteSpace ? style.whiteSpace === 'nowrap' : inherited.nowrap,
  }
  const before = Children.toArray(children)
  const after = await Promise.all(before.map((c) => walk(c, own)))
  // The renderer only accepts a <div> with non-text children when it is a flex box.
  const replaced = after.some((c, i) => typeof before[i] === 'string' && c !== before[i])
  return cloneElement(node, replaced ? { style: { ...style, display: 'flex' } } : undefined, ...after)
}

/** One outline per word, so long names still wrap. Falls back to the plain text if the font can't be loaded. */
async function drawText(text: string, { fontSize, color, bold, nowrap }: Inherited): Promise<ReactNode> {
  const main = familyOf(text)!
  try {
    const words = await Promise.all(
      text.split(/\s+/).filter(Boolean).map(async (word) => ({ word, shaped: shapeWord(word, await loadFont(familyOf(word) ?? main, bold)) })),
    )
    // Vowel signs can overhang a word's edges, so each outline gets a margin that the word gap absorbs.
    // Whole pixels only: fractional widths can round past the box and wrap a line that fits.
    const pad = Math.ceil(fontSize * 0.1)
    const height = Math.ceil(fontSize * 1.36)
    return (
      <div style={{ display: 'flex', flexWrap: nowrap ? 'nowrap' : 'wrap', maxWidth: '100%', columnGap: Math.round(fontSize * 0.06), marginLeft: -pad }}>
        {words.map(({ word, shaped }, i) => {
          if (!shaped) return <div key={i} style={{ display: 'flex', alignItems: 'center', margin: `0 ${pad}px` }}>{word}</div>
          const width = Math.ceil(shaped.width * fontSize) + pad * 2
          return (
            <svg key={i} width={width} height={height} viewBox={`${-pad / fontSize} -1 ${width / fontSize} ${height / fontSize}`} style={{ flexShrink: 0 }}>
              {shaped.glyphs.map((g, j) => (
                <path key={j} d={g.d} fill={color} transform={`translate(${g.x} ${g.y}) scale(${shaped.scale} ${-shaped.scale})`} />
              ))}
            </svg>
          )
        })}
      </div>
    )
  } catch (e) {
    console.error('Could not shape text for share image', e)
    return text
  }
}

/** Glyph outlines in em units, or null when the font is missing a character (e.g. an emoji). */
function shapeWord(word: string, { font, upem }: LoadedFont) {
  const buffer = new hb.Buffer()
  buffer.addText(word)
  buffer.guessSegmentProperties()
  hb.shape(font, buffer)
  const infos = buffer.getGlyphInfos()
  const positions = buffer.getGlyphPositions()
  if (infos.some((g) => g.codepoint === 0)) return null
  const scale = 1 / upem
  let x = 0
  const glyphs = infos.map((g, i) => {
    const p = positions[i]
    const glyph = { d: font.glyphToPath(g.codepoint), x: (x + p.xOffset) * scale, y: -p.yOffset * scale }
    x += p.xAdvance
    return glyph
  })
  return { glyphs: glyphs.filter((g) => g.d), width: x * scale, scale }
}

interface LoadedFont {
  font: hb.Font
  upem: number
}
const fonts = new Map<string, Promise<LoadedFont>>()

/** Fetched from Google Fonts once per server; a failed download is retried on the next image. */
function loadFont(family: string, bold: boolean): Promise<LoadedFont> {
  const key = `${family}:${bold}`
  let font = fonts.get(key)
  if (!font) {
    font = fetchFont(family, bold ? 700 : 400)
    fonts.set(key, font)
    font.catch(() => fonts.delete(key))
  }
  return font
}

async function fetchFont(family: string, weight: number): Promise<LoadedFont> {
  // Without a browser user agent Google Fonts serves TTF, which HarfBuzz can read (it can't read WOFF2).
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}:wght@${weight}`, { signal: AbortSignal.timeout(6000) })).text()
  const url = css.match(/src: url\((.+?)\)/)?.[1]
  if (!url) throw new Error(`No font file for ${family}`)
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
  if (!res.ok) throw new Error(`Font download failed for ${family}: ${res.status}`)
  const face = new hb.Face(new hb.Blob(await res.arrayBuffer()))
  return { font: new hb.Font(face), upem: face.upem }
}
