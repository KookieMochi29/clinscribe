import { useId, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

interface Tab {
  id: string
  label: string
  panel: ReactNode
}

/** Controlled tabs keep panel state mounted across keyboard and pointer navigation. */
export function Tabs({ label, tabs, selected, onSelect }: {
  label: string
  tabs: readonly Tab[]
  selected: string
  onSelect: (id: string) => void
}) {
  const group = useId()
  const list = useRef<HTMLDivElement>(null)

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % tabs.length; break
      case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      default: return
    }
    event.preventDefault()
    list.current?.querySelectorAll('button')[next]?.focus()
    onSelect(tabs[next].id)
  }

  return (
    <>
      <div ref={list} role="tablist" aria-label={label} className="ui-tabs">
        {tabs.map(({ id, label: title }, index) => (
          <button type="button" key={id} role="tab" id={`${group}-tab-${id}`}
            aria-controls={`${group}-panel-${id}`} aria-selected={id === selected}
            tabIndex={id === selected ? 0 : -1} onClick={() => onSelect(id)} onKeyDown={(event) => navigate(event, index)}>
            {title}
          </button>
        ))}
      </div>
      {tabs.map(({ id, panel }) => (
        <div key={id} role="tabpanel" id={`${group}-panel-${id}`} aria-labelledby={`${group}-tab-${id}`}
          tabIndex={0} hidden={id !== selected}>{panel}</div>
      ))}
    </>
  )
}
