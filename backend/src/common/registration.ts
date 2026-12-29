import { BadRequestException } from '@nestjs/common'
import { isStoredUpload } from '../uploads/uploads'
import { cleanCategory, cleanStr, normalizePhotoUrl, normalizeRole, ROLES, toInt, UPLOAD_MARK } from './util'

/**
 * `checkbox` lets the player tick any of its options; `radio` shows every option and allows one. `image` is not a question: a picture the organiser puts in
 * the form (e.g. a payment QR code), with its label as the caption. `upload` is a picture the player sends (e.g. a payment
 * screenshot); only the organiser ever sees it.
 */
export type FieldType = 'text' | 'textarea' | 'number' | 'tel' | 'email' | 'select' | 'radio' | 'checkbox' | 'photo' | 'image' | 'upload'

export interface RegField {
  key: string
  label: string
  type: FieldType
  required: boolean
  enabled: boolean
  options?: string[]
  /** Built-in fields map onto Player columns; custom ones go into Player.extra */
  builtin?: boolean
  /** Locked fields can't be disabled (name, role) */
  locked?: boolean
  /** For an `image` field: the organiser's picture */
  imageUrl?: string
}

/** Player columns a built-in field writes to. */
export const BUILTIN_KEYS = ['name', 'phone', 'role', 'category', 'photoUrl', 'battingStyle', 'bowlingStyle', 'age', 'city', 'email'] as const

export const DEFAULT_REG_FIELDS: RegField[] = [
  { key: 'name', label: 'Full name', type: 'text', required: true, enabled: true, builtin: true, locked: true },
  { key: 'phone', label: 'Mobile number', type: 'tel', required: true, enabled: true, builtin: true },
  { key: 'role', label: 'Playing role', type: 'select', required: true, enabled: true, builtin: true, locked: true, options: [...ROLES] },
  // Only shown for category-wise tournaments; its options always come from the tournament's category list.
  { key: 'category', label: 'Category', type: 'select', required: false, enabled: true, builtin: true, options: [] },
  { key: 'photoUrl', label: 'Photo', type: 'photo', required: false, enabled: true, builtin: true },
  { key: 'battingStyle', label: 'Batting style', type: 'select', required: false, enabled: true, builtin: true, options: ['Right-hand bat', 'Left-hand bat'] },
  {
    key: 'bowlingStyle', label: 'Bowling style', type: 'select', required: false, enabled: true, builtin: true,
    options: ['Right-arm fast', 'Right-arm medium', 'Right-arm off-spin', 'Right-arm leg-spin', 'Left-arm fast', 'Left-arm medium', 'Left-arm orthodox', 'Left-arm wrist-spin', 'Does not bowl'],
  },
  { key: 'age', label: 'Age', type: 'number', required: false, enabled: true, builtin: true },
  { key: 'city', label: 'City / Area', type: 'text', required: false, enabled: false, builtin: true },
  { key: 'email', label: 'Email', type: 'email', required: false, enabled: false, builtin: true },
]

const TYPES: FieldType[] = ['text', 'textarea', 'number', 'tel', 'email', 'select', 'radio', 'checkbox', 'photo', 'image', 'upload']

/** Validate and normalise an organiser-supplied field list. Built-ins are always present. */
export function sanitizeFields(input: unknown): RegField[] {
  if (!Array.isArray(input)) throw new BadRequestException('registrationFields must be an array')
  const byKey = new Map<string, any>(input.filter((f) => f && typeof f.key === 'string').map((f) => [f.key, f]))
  const builtins = DEFAULT_REG_FIELDS.map((def) => {
    const f = byKey.get(def.key) || {}
    return {
      ...def,
      label: cleanStr(f.label, 80) || def.label,
      enabled: def.locked ? true : f.enabled !== undefined ? !!f.enabled : def.enabled,
      required: def.locked ? true : !!(f.required ?? def.required),
      options: def.type === 'select' && Array.isArray(f.options) && f.options.length ? f.options.map((o: unknown) => cleanStr(o, 60)).filter(Boolean) : def.options,
    }
  })
  const custom: RegField[] = input
    .filter((f: any) => f && !(BUILTIN_KEYS as readonly string[]).includes(f.key))
    .slice(0, 20)
    .map((f: any, i: number) => {
      const type: FieldType = TYPES.includes(f.type) && f.type !== 'photo' ? f.type : 'text'
      const choices = type === 'select' || type === 'radio' || type === 'checkbox'
      const options = choices ? (Array.isArray(f.options) ? f.options : []).map((o: unknown) => cleanStr(o, 60)).filter(Boolean).slice(0, 30) : undefined
      if (choices && !options?.length) throw new BadRequestException(`Question "${f.label}" needs at least one option`)
      const key = typeof f.key === 'string' && /^q_[a-z0-9_]{1,40}$/i.test(f.key) ? f.key : `q_${Date.now().toString(36)}${i}`
      // A picture: the caption is optional and nothing is asked, so it's never required.
      if (type === 'image') {
        const imageUrl = normalizePhotoUrl(cleanStr(f.imageUrl, 1000))
        if (!imageUrl) throw new BadRequestException('Upload a picture for every picture field')
        return { key, label: cleanStr(f.label, 120) || '', type, required: false, enabled: f.enabled !== false, imageUrl }
      }
      const label = cleanStr(f.label, 120)
      if (!label) throw new BadRequestException('Every custom question needs a label')
      return { key, label, type, required: !!f.required, enabled: f.enabled !== false, options }
    })
  return [...builtins, ...custom]
}

/**
 * The form as it applies right now: the category question appears only for category-wise
 * tournaments (with their current categories as options). Forms saved before categories
 * existed get the question slotted in after the playing role.
 */
export function fieldsFor(t: { registrationFields: unknown; useCategories: boolean; categoryList: string[] }): RegField[] {
  const stored = (Array.isArray(t.registrationFields) ? t.registrationFields : DEFAULT_REG_FIELDS) as RegField[]
  const fields = [...stored]
  if (!fields.some((f) => f.key === 'category')) {
    const at = fields.findIndex((f) => f.key === 'role') + 1
    fields.splice(at, 0, DEFAULT_REG_FIELDS.find((f) => f.key === 'category')!)
  }
  return fields
    .filter((f) => f.key !== 'category' || (t.useCategories && t.categoryList.length > 0))
    .map((f) => (f.key === 'category' ? { ...f, options: t.categoryList } : f))
}

/**
 * Validate a registration submission against the form config and split it into
 * Player columns + `extra` answers.
 */
export function parseSubmission(fields: RegField[], body: Record<string, unknown>) {
  const out: Record<string, any> = {}
  const extra: Record<string, string> = {}
  for (const f of fields) {
    // Pictures are shown, not answered.
    if (!f.enabled || f.type === 'image') continue
    const raw = body[f.key]
    const str = cleanStr(raw, f.type === 'textarea' || f.type === 'checkbox' ? 2000 : f.type === 'upload' ? 1000 : 200)
    if (!str) {
      if (f.required) throw new BadRequestException(`${f.label} is required`)
      continue
    }
    let value: string | number | undefined = str
    if (f.type === 'number') {
      value = toInt(str)
      if (value === undefined) throw new BadRequestException(`${f.label} must be a number`)
    }
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) throw new BadRequestException(`${f.label} must be a valid email`)
    if (f.type === 'tel' && str.replace(/\D/g, '').length < 7) throw new BadRequestException(`${f.label} must be a valid phone number`)
    if ((f.type === 'select' || f.type === 'radio') && f.options?.length && !f.options.includes(str)) throw new BadRequestException(`Choose a valid option for ${f.label}`)
    // Ticked boxes arrive one per line; each must be one of the options. Kept in the form's order, as "A, B".
    if (f.type === 'checkbox') {
      const ticked = new Set(str.split('\n').map((s) => s.trim()).filter(Boolean))
      if ([...ticked].some((o) => !f.options?.includes(o))) throw new BadRequestException(`Choose valid options for ${f.label}`)
      const chosen = (f.options ?? []).filter((o) => ticked.has(o))
      if (!chosen.length) {
        if (f.required) throw new BadRequestException(`${f.label} is required`)
        continue
      }
      value = chosen.join(', ')
    }
    // Only a file that came through our own upload, never a link someone typed in for the organiser to open.
    if (f.type === 'upload') {
      if (!isStoredUpload(str)) throw new BadRequestException(`Upload the picture for ${f.label} again`)
      value = str + UPLOAD_MARK
    }
    if (f.type === 'photo') {
      value = normalizePhotoUrl(str)
      if (!value) {
        if (f.required) throw new BadRequestException(`${f.label} is required`)
        continue
      }
    }
    if ((BUILTIN_KEYS as readonly string[]).includes(f.key)) out[f.key] = value
    else extra[f.label] = String(value)
  }
  if (out.age !== undefined && (out.age < 5 || out.age > 90)) throw new BadRequestException('Please enter a valid age')
  out.role = normalizeRole(out.role)
  if (out.category !== undefined) out.category = cleanCategory(out.category)
  return { ...out, extra: Object.keys(extra).length ? extra : undefined } as {
    name: string
    role: string
    category?: string | null
    phone?: string
    photoUrl?: string
    battingStyle?: string
    bowlingStyle?: string
    age?: number
    city?: string
    email?: string
    extra?: Record<string, string>
  }
}
