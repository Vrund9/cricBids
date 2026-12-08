'use client'

import { ScreenSettings } from '@/components/screen-settings'
import { SettingsTournament } from '@/components/settings-tournament'

/** What the big screen and projector show, per tournament: Settings → Screen display. */
export default function ScreenSettingsPage() {
  return (
    <SettingsTournament hint="Each auction has its own screen layout — switch parts on or off for each client." empty="Screen display is set per auction. Create one to choose what its big screen shows.">
      <ScreenSettings />
    </SettingsTournament>
  )
}
