import type { KeyboardEvent } from 'react'
import { MAX_SECTIONS, REQUIRED_FIELDS, STANDARD_SECTIONS } from '../../../../shared/domain/sections.ts'
import type { SectionDef } from '../../../../shared/domain/sections.ts'
import { SECTION_TITLE_MAX, standardSection } from './form.ts'
import { Icon } from '../../../ui/index.ts'

interface Props {
  /** The chosen optional and custom Sections, in print order. */
  sections: SectionDef[]
  onChange(sections: SectionDef[]): void
  /** The custom title being typed. */
  customTitle: string
  onCustomTitle(title: string): void
  onAddCustom(): void
  error?: string
  doctorEmail?: string
}

export function SectionsField({ sections, onChange, customTitle, onCustomTitle, onAddCustom, error, doctorEmail }: Props) {
  const chosen = new Set(sections.map((s) => s.id))
  const available = STANDARD_SECTIONS.filter((s) => !chosen.has(s.id))
  const full = sections.length >= MAX_SECTIONS

  function move(index: number, direction: -1 | 1) {
    const destination = index + direction
    if (destination < 0 || destination >= sections.length) return
    const reordered = [...sections]
    const moved = reordered[index]
    reordered[index] = reordered[destination]
    reordered[destination] = moved
    onChange(reordered)
  }

  function addOnEnter(event: KeyboardEvent) {
    // With an input method, as used for Hindi, Enter can just finish the word being typed.
    // Safari reports that only as key code 229.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
    // Otherwise Enter would save the whole form.
    event.preventDefault()
    onAddCustom()
  }

  return (
    <fieldset className="profile-sections" aria-describedby={error ? 'sections-error' : undefined}>
      <legend>Prescription sections</legend>
      <p className="account-hint">Printed in this order. A Section you add goes to the end.</p>
      <dl className="profile-locked-fields">
        {REQUIRED_FIELDS.map((field) => (
          <div key={field.id}>
            <dt><Icon name="lock" size={16} />{field.title}<span className="profile-required">Always included</span></dt>
            <dd>{field.id === 'doctor-email' ? doctorEmail : 'From each appointment'}</dd>
          </div>
        ))}
      </dl>
      <ol className="account-sections">
        {sections.map((section, index) => (
          <li key={section.id}>
            <span className="profile-section-name"><span className="profile-section-position" aria-hidden="true">{index + 1}</span>{section.title}</span>
            <span className="profile-section-actions">
              <button
                type="button"
                className="ui-button-quiet profile-section-up"
                aria-label={`Move ${section.title} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <Icon name="back" size={18} />
              </button>
              <button
                type="button"
                className="ui-button-quiet profile-section-down"
                aria-label={`Move ${section.title} down`}
                disabled={index === sections.length - 1}
                onClick={() => move(index, 1)}
              >
                <Icon name="next" size={18} />
              </button>
              <button
                type="button"
                className="ui-button-quiet profile-section-remove"
                aria-label={`Remove ${section.title}`}
                onClick={() => onChange(sections.filter((s) => s.id !== section.id))}
              >
                <Icon name="close" size={18} />
              </button>
            </span>
          </li>
        ))}
      </ol>
      {sections.length === 0 && <p className="account-hint">No optional sections selected. Add a section below.</p>}
      {available.length > 0 && (
        <div className="account-add" role="group" aria-label="Add a standard Section">
          {available.map((section) => (
            <button
              type="button"
              className="ui-button-secondary"
              key={section.id}
              disabled={full}
              onClick={() => onChange([...sections, standardSection(section)])}
            >
              + {section.title}
            </button>
          ))}
        </div>
      )}
      <div className="account-custom">
        <label htmlFor="profile-custom-section">
          Your own Section
          <input
            type="text"
            id="profile-custom-section"
            maxLength={SECTION_TITLE_MAX}
            placeholder="For example, Diet plan"
            value={customTitle}
            onChange={(e) => onCustomTitle(e.target.value)}
            onKeyDown={addOnEnter}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'sections-error' : undefined}
          />
        </label>
        <button type="button" onClick={onAddCustom} disabled={full}>
          Add
        </button>
      </div>
      {error && (
        <p id="sections-error" role="alert" className="account-error ui-alert ui-error">
          {error}
        </p>
      )}
    </fieldset>
  )
}
