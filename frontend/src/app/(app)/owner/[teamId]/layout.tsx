import type { Metadata } from 'next'
import { OwnerFrame } from './frame'

export const metadata: Metadata = { title: 'My team' }

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ teamId: string }> }) {
  const { teamId } = await params
  return <OwnerFrame teamId={teamId}>{children}</OwnerFrame>
}
