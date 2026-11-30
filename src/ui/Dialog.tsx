import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

export function Dialog({ open, title, children, onDismiss }: {
  open: boolean
  title: string
  children: ReactNode
  onDismiss: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss
  useEffect(() => {
    const dialog = ref.current!
    if (!open) return
    dialog.showModal()
    // A repeated Escape can force a dialog shut even when "cancel" is prevented, so stop it at the key.
    // Listen on the document: when the dialog's buttons are disabled, focus leaves the dialog.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      dismiss.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      dialog.close()
    }
  }, [open])

  return (
    <dialog ref={ref} className="ui-dialog" aria-labelledby={heading} onCancel={(event) => {
      event.preventDefault()
      onDismiss()
    }}>
      <h2 id={heading}>{title}</h2>
      {children}
    </dialog>
  )
}
