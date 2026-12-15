import type { Group } from './db'
import { inviteLink } from './Onboarding'
import { Btn, toast } from './ui'

export function InviteButton({ group }: { group: Group }) {
  return (
    <Btn onClick={async () => {
      const url = inviteLink(group.invite_code)
      if (navigator.share) {
        try { await navigator.share({ text: `Komm in unsere Straße bei good stuff (${group.name}):`, url }) } catch { /* abgebrochen */ }
      } else {
        await navigator.clipboard.writeText(url)
        toast('Link kopiert')
      }
    }}>Leute einladen</Btn>
  )
}
