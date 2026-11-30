import type { ReactNode } from 'react'

/** An empty screen. A ticket replaces its use of this with the real screen. */
export function Placeholder({ title, ticket, children }: { title: string; ticket: string; children?: ReactNode }) {
  return (
    <main>
      <h1>{title}</h1>
      <p>Not built yet (ticket {ticket}).</p>
      {children}
    </main>
  )
}
