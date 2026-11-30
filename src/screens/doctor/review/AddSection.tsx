import { useId, useState } from 'react'
import { MAX_SECTIONS, STANDARD_SECTIONS } from '../../../../shared/domain/sections.ts'
import type { PrescriptionSection } from '../../../../shared/domain/sections.ts'
import { addCustomSection, SECTION_TITLE_MAX } from '../setup/form.ts'

/** For information that belongs under a heading this Prescription does not have. */
export function AddSection({
  sections,
  onAdd,
}: {
  sections: PrescriptionSection[]
  onAdd: (section: PrescriptionSection) => void
}) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const errorId = useId()
  const chosen = new Set(sections.map((s) => s.id))
  const available = STANDARD_SECTIONS.filter((s) => !chosen.has(s.id))
  const full = sections.length >= MAX_SECTIONS

  function addOwn() {
    // The title rules are the setup screen's. They ignore `kind`.
    const result = addCustomSection(
      sections.map((s) => ({ id: s.id, title: s.title, kind: 'custom' as const })),
      title,
    )
    if (!result.ok) return setError(result.error)
    const added = result.sections.at(-1)!
    onAdd({ id: added.id, title: added.title, body: '' })
    setTitle('')
    setError('')
  }

  return (
    <details className="review-add">
      <summary>Add a Section to this Prescription</summary>
      {available.length > 0 && (
        <div className="review-buttons" role="group" aria-label="Add a standard Section">
          {available.map((section) => (
            <button
              type="button"
              className="ui-button-secondary"
              key={section.id}
              disabled={full}
              onClick={() => onAdd({ id: section.id, title: section.title, body: '' })}
            >
              + {section.title}
            </button>
          ))}
        </div>
      )}
      <div className="review-buttons">
        <label className="review-custom-title">
          Your own title{' '}
          <input type="text" maxLength={SECTION_TITLE_MAX} value={title} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <button type="button" onClick={addOwn} disabled={full}>
          Add
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="ui-alert ui-error">
          {error}
        </p>
      )}
      {full && <p className="account-hint" role="status">This prescription has the maximum of {MAX_SECTIONS} sections.</p>}
    </details>
  )
}
