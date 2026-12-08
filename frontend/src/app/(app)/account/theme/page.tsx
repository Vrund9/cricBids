'use client'

import { ThemeEditor } from '@/components/theme-editor'
import { SettingsTournament } from '@/components/settings-tournament'

/** Screen themes are per tournament, so Settings → Theme starts with a tournament picker. */
export default function ThemeSettingsPage() {
  return (
    <SettingsTournament hint="Each auction has its own look on the big screen, registration form and team paddles." empty="Screen themes are set per auction. Create one to pick its colours and background.">
      <ThemeEditor />
    </SettingsTournament>
  )
}
