import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useBlocker } from 'react-router'
import type { BlockerFunction } from 'react-router'
import { appointmentStatus, draftContentSchema, isReleased } from '../../../../shared/domain/appointment.ts'
import type { Appointment, DraftContent } from '../../../../shared/domain/appointment.ts'
import { prescriptionSectionSchema, REQUIRED_FIELDS } from '../../../../shared/domain/sections.ts'
import type { PrescriptionSection } from '../../../../shared/domain/sections.ts'
import { data } from '../../../data/index.ts'
import { buildPrescriptionPdf } from '../../../pdf/build-prescription-pdf.ts'
import { Icon, PrescriptionPaper, StatusChip, Tabs } from '../../../ui/index.ts'
import { useDoctorContext } from '../DoctorGate.tsx'
import { approveSaved, sameContent, saveContent } from './actions.ts'
import type { Outcome } from './actions.ts'
import { AddSection } from './AddSection.tsx'
import { ApprovalDialog } from './ApprovalDialog.tsx'
import { ApprovedVisit } from './ApprovedVisit.tsx'
import { formatDate } from './format.ts'

const BODY_MAX = prescriptionSectionSchema.shape.body.maxLength!
const SUMMARY_MAX = draftContentSchema.shape.patientSummary.maxLength!

interface FieldProps {
  label: string
  hint?: string
  value: string
  maxLength: number
  onChange: (value: string) => void
}

/** A text box that grows with its text, so nothing to be checked is hidden by scrolling. */
function Field({ label, hint, value, maxLength, onChange }: FieldProps) {
  const id = useId()
  return (
    <div className={value.trim() ? 'review-field' : 'review-field review-blank'}>
      <div className="review-field-heading">
        <label htmlFor={id}>{label}</label>
        {!value.trim() && <span id={`${id}-blank`} className="review-blank-hint">Left blank for your review</span>}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="account-hint">
          {hint}
        </p>
      )}
      <div className="review-grow" data-value={value}>
        <textarea
          id={id}
          aria-describedby={[hint && `${id}-hint`, !value.trim() && `${id}-blank`].filter(Boolean).join(' ') || undefined}
          rows={2}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}

function ApprovalStatus(props: { appointment: Appointment; dirty: boolean; unknown: boolean }) {
  const { appointment, dirty, unknown } = props
  if (unknown) {
    return (
      <div className="review-status" role="status">
        <strong>Saved state not confirmed</strong>
        <p>This screen may be out of date about what is saved and whether the Patient can see the Prescription.</p>
      </div>
    )
  }
  const released = isReleased(appointment)
  const [heading, text] =
    released && !dirty
      ? [
          `Approved on ${formatDate(appointment.approvedAt!)}`,
          'Drafted with AI and approved by you. The Patient can see this Prescription and the Patient summary. If you edit it, it needs Approval again.',
        ]
      : released
        ? [
            'Needs Approval again',
            'You are changing an approved Prescription. The Patient still sees the approved version until you save. Saving hides it from the Patient until you approve again.',
          ]
        : appointment.approvedVersion !== null
          ? [
              'AI-written Draft, edited after Approval. Needs Approval again.',
              'The Patient cannot see this Prescription until you approve it.',
            ]
          : ['AI-written Draft, not approved', 'It needs your check. The Patient cannot see it until you approve it.']
  return (
    <div className={released && !dirty ? 'review-status review-approved' : 'review-status'} role="status">
      <strong>{heading}</strong>
      <p>{text}</p>
    </div>
  )
}

/** The Draft in editable fields, with Save and Approval. The Appointment must have content. */
export function PrescriptionEditor({
  appointment,
  onAppointment,
  transcript,
}: {
  appointment: Appointment
  onAppointment: (appointment: Appointment) => void
  transcript?: ReactNode
}) {
  const saved = appointment.content!
  /** What the Doctor has typed over the saved content, or null if nothing. */
  const [edits, setEdits] = useState<DraftContent | null>(null)
  const content = edits ?? saved
  const dirty = !sameContent(content, saved)
  const [busy, setBusy] = useState<'save' | 'approve' | 'check' | null>(null)
  const running = useRef(false)
  /** So a Doctor who left while edits were saving is not then taken on to Approval. */
  const onScreen = useRef(true)
  useEffect(() => {
    onScreen.current = true
    return () => {
      onScreen.current = false
    }
  }, [])
  const [problem, setProblem] = useState('')
  /** After a failure that may still have taken effect, until the Appointment is read again. */
  const [unsure, setUnsure] = useState(false)
  /** What was sent by a save that may have gone through, and the version it would have made. */
  const maybeSaved = useRef<{ version: number; content: DraftContent } | null>(null)
  /** Set when the Doctor tries to leave during a save and has not chosen to stay. */
  const leaveAsked = useRef(false)
  /** The stored Appointment, once it no longer matches the version being worked on here. */
  const [newer, setNewer] = useState<Appointment | null>(null)
  const [approvalOpen, setApprovalOpen] = useState(false)
  const [tab, setTab] = useState('summary')

  const released = isReleased(appointment)
  const approvedBefore = appointment.approvedVersion !== null
  const approvable = !released || dirty

  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) => {
        const block = dirty && currentLocation.pathname !== nextLocation.pathname
        if (block && running.current) leaveAsked.current = true
        return block
      },
      [dirty],
    ),
  )

  // A save can finish while the question is open. There is then nothing left to lose.
  useEffect(() => {
    if (!dirty && blocker.state === 'blocked') blocker.reset()
  }, [dirty, blocker])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true // Needed by older browsers.
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function show(latest: Appointment) {
    onAppointment(latest)
    setEdits(null)
  }

  /**
   * Takes in the stored Appointment, keeping the typing. Another version is taken only if it is
   * this screen's own earlier save. Anything else is never swapped in by itself: that would throw
   * away typing, or change what is about to be approved.
   */
  function takeIn(latest: Appointment, version: number) {
    const sent = maybeSaved.current
    const ownSave =
      sent !== null &&
      latest.contentVersion === sent.version &&
      latest.content !== null &&
      sameContent(latest.content, sent.content)
    if (latest.contentVersion === version || ownSave) onAppointment(latest)
    else setNewer(latest)
    if (ownSave) maybeSaved.current = null
  }

  function fail(outcome: Extract<Outcome, { ok: false }>, version: number, what: { failed: string; unsure: string }) {
    setProblem(`${outcome.unsure ? what.unsure : what.failed} ${outcome.message}`)
    setUnsure(outcome.unsure)
    if (outcome.latest) takeIn(outcome.latest, version)
  }

  /** Approval saves any edits first, so what is approved is what is on screen. */
  async function run(action: 'save' | 'approve') {
    if (running.current || newer || unsure) return
    running.current = true
    leaveAsked.current = false
    setBusy(action)
    setProblem('')
    let current = appointment
    let failed = false
    if (dirty) {
      const outcome = await saveContent(data, current, content)
      if (outcome.ok) {
        maybeSaved.current = null
        current = outcome.appointment
        show(current)
      } else {
        failed = true
        fail(outcome, current.contentVersion, {
          failed: 'Your changes were not saved.',
          unsure: 'Could not confirm the save.',
        })
        if (outcome.unsure) maybeSaved.current = { version: current.contentVersion + 1, content }
      }
    }
    if (action === 'approve' && !failed && onScreen.current) {
      if (leaveAsked.current) {
        setProblem('Saved, but not approved, because you tried to leave. Approve when you are ready.')
      } else {
        const outcome = await approveSaved(data, buildPrescriptionPdf, current)
        if (outcome.ok) show(outcome.appointment)
        else fail(outcome, current.contentVersion, { failed: 'Not approved.', unsure: 'Could not confirm Approval.' })
      }
    }
    running.current = false
    setBusy(null)
  }

  async function checkSaved() {
    if (running.current) return
    running.current = true
    setBusy('check')
    const latest = await data.getAppointment(appointment.id).catch(() => null)
    if (latest) {
      setUnsure(false)
      setProblem('')
      takeIn(latest, appointment.contentVersion)
    } else {
      setProblem('Still could not read what is saved. Check your connection and sign-in (use a new tab), then check again.')
    }
    running.current = false
    setBusy(null)
  }

  function loadNewer() {
    show(newer!)
    setNewer(null)
    setProblem('')
  }

  const change = (patch: Partial<DraftContent>) => setEdits({ ...content, ...patch })
  const changeSections = (sections: PrescriptionSection[]) => change({ sections })

  const details: Record<(typeof REQUIRED_FIELDS)[number]['id'], string> = {
    date: formatDate(appointment.createdAt),
    'patient-name': appointment.patientName,
    'patient-email': appointment.patientEmail,
    'doctor-email': appointment.doctorEmail,
  }

  return (
    <form
      onSubmit={(event) => {
        // Enter in a text input must never save or approve.
        event.preventDefault()
      }}
    >
      <header className="review-heading">
        <div>
          <div className="review-title-line">
            <h1>Review visit</h1>
            {!unsure && !newer && !dirty && <StatusChip status={appointmentStatus(appointment)} />}
          </div>
          <p className="review-patient"><strong>{appointment.patientName}</strong><span>{formatDate(appointment.createdAt)}</span></p>
        </div>
        {!unsure && approvable && (
          <div className="review-buttons">
              <button type="button" className="ui-button-secondary" disabled={!dirty || busy !== null || newer !== null} onClick={() => run('save')}>
                Save Draft
              </button>
              <button type="button" disabled={busy !== null || newer !== null} onClick={() => setApprovalOpen(true)}>
                {`${dirty ? 'Save and approve' : 'Approve'}${approvedBefore ? ' again' : ''}`}
              </button>
          </div>
        )}
      </header>
      <div className="review-guidance">
        <ApprovalStatus appointment={appointment} dirty={dirty} unknown={unsure || newer !== null} />
        {approvable && (
          <p className="review-warning">
            AI wrote this Draft. It can be wrong or leave things out.{' '}
            <strong>Check every medicine name and dose yourself, from your own knowledge of the visit.</strong> A name that
            was heard wrong is wrong in the Transcript too, and the audio is deleted, so comparing the two will not catch
            it.
          </p>
        )}
      </div>

      <div className="review-actions">
        {problem && (
          <p role="alert" className="account-error">
            {problem}
          </p>
        )}
        {newer && (
          <div role="alert">
            <p>
              The saved Prescription has changed since you loaded it, for example in another tab. Copy anything you need
              from here, then load the latest version and check it.
            </p>
            <button type="button" onClick={loadNewer}>
              {dirty ? 'Load the latest version and discard my changes here' : 'Load the latest version'}
            </button>
          </div>
        )}
        {blocker.state === 'blocked' && (
          <div role="alert">
            <p>
              {busy === 'save' || busy === 'approve'
                ? 'A save is still running and may still go through if you leave. Saving an approved Prescription hides it from the Patient until you approve it again. Leaving will not go on to Approval.'
                : unsure
                  ? 'Your changes may not be saved. Leaving this screen loses any that are not.'
                  : 'Your changes are not saved. Leaving this screen loses them.'}
            </p>
            <div className="review-buttons">
              {/* Focusing it also brings the question into view. */}
              <button
                type="button"
                autoFocus
                onClick={() => {
                  leaveAsked.current = false
                  blocker.reset()
                }}
              >
                Stay on this screen
              </button>
              <button type="button" onClick={() => blocker.proceed()}>
                {busy ? 'Leave anyway' : 'Leave and lose changes'}
              </button>
            </div>
          </div>
        )}
        {busy && <p role="status">{{ save: 'Saving…', approve: 'Approving…', check: 'Checking…' }[busy]}</p>}
        {unsure ? (
          <button type="button" disabled={busy !== null} onClick={checkSaved}>
            Check what is saved
          </button>
        ) : approvable ? (
          <>
            <p className="account-hint">
              {approvedBefore && 'This Prescription needs Approval again. '}
              Approval lets the Patient ({appointment.patientEmail}) see the Prescription and Patient summary.
              {dirty && ' You have unsaved changes.'}
            </p>
          </>
        ) : (
          !newer && <p className="review-sr-only">Approved.</p>
        )}
        {!busy && !unsure && !newer && approvable && (
          <p className="review-save-state" role="status">{dirty ? 'Unsaved changes' : 'All changes saved'}</p>
        )}
      </div>
      <Tabs label="Visit information" selected={tab} onSelect={setTab} tabs={[
        { id: 'summary', label: 'Visit summary', panel: (
          <>
            {released && !dirty && !unsure && !newer && <ApprovedVisit appointment={appointment} />}
            <details className={released && !dirty ? 'review-edit-approved' : 'review-edit-draft'} open={!released || dirty || unsure || newer !== null}>
              <summary><Icon name="prescription" /> Edit prescription and summaries</summary>
              <div className="review-edit-grid">
                <fieldset disabled={busy !== null}>
                  <legend className="review-sr-only">Edit prescription and summaries</legend>
                  <dl className="review-details">
                    {REQUIRED_FIELDS.map(({ id, title }) => (
                      <div key={id}>
                        <dt>{title}<Icon name="lock" size={14} /></dt>
                        <dd>{details[id]}</dd>
                      </div>
                    ))}
                  </dl>
                  {content.sections.map((section) => (
                    <div key={section.id}>
                      <Field
                        label={section.title}
                        value={section.body}
                        maxLength={BODY_MAX}
                        onChange={(body) =>
                          changeSections(content.sections.map((s) => (s.id === section.id ? { ...s, body } : s)))
                        }
                      />
                      {/* Only a Section added here and not yet saved can be taken off again. */}
                      {!saved.sections.some((s) => s.id === section.id) && (
                        <button type="button" className="ui-button-quiet" onClick={() => changeSections(content.sections.filter((s) => s.id !== section.id))}>
                          Remove {section.title}
                        </button>
                      )}
                    </div>
                  ))}
                  <AddSection sections={content.sections} onAdd={(section) => changeSections([...content.sections, section])} />

                  <div className="review-summary-heading"><h2>Visit summaries</h2><p className="account-hint">Check each summary separately before Approval.</p></div>
                  <div className="review-patient-summary">
                    <Field
                      label="Patient summary"
                      hint="The Patient will read this. Check it against the Transcript and the Prescription: in tests, the AI left statements out of it."
                      value={content.patientSummary}
                      maxLength={SUMMARY_MAX}
                      onChange={(patientSummary) => change({ patientSummary })}
                    />
                  </div>
                  <Field
                    label="Doctor summary"
                    hint="Only you see this."
                    value={content.doctorSummary}
                    maxLength={SUMMARY_MAX}
                    onChange={(doctorSummary) => change({ doctorSummary })}
                  />
                </fieldset>

              <LivePreview appointment={appointment} sections={content.sections} draft={!released || dirty} />
              </div>
            </details>
          </>
        ) },
        { id: 'transcript', label: 'Transcript · Doctor only', panel: transcript ?? (
          <div className="ui-empty"><h2>No Transcript found</h2><p>Only the Doctor can see a saved Transcript for this visit.</p></div>
        ) },
      ]} />
      <ApprovalDialog open={approvalOpen} patientName={appointment.patientName} patientEmail={appointment.patientEmail}
        busy={busy === 'approve'} disabled={busy !== null || newer !== null || unsure}
        onDismiss={() => { if (busy === null) setApprovalOpen(false) }}
        onConfirm={() => { void run('approve').then(() => setApprovalOpen(false)) }} />
    </form>
  )
}

/** HTML only: the PDF is built by the existing Approval sequence, never while typing. */
function LivePreview({ appointment, sections, draft }: {
  appointment: Appointment
  sections: PrescriptionSection[]
  draft: boolean
}) {
  const { profile } = useDoctorContext()
  const [letterhead, setLetterhead] = useState<{ fileId: string; url: string } | null>(null)
  const [letterheadError, setLetterheadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const fileId = profile?.letterheadFileId

  useEffect(() => {
    let current = true
    let url: string | undefined
    setLetterhead(null)
    setLetterheadError(false)
    if (fileId) {
      data.getLetterhead(fileId).then((image) => {
        if (!current) return
        url = URL.createObjectURL(new Blob([new Uint8Array(image.bytes)], { type: image.mimeType }))
        setLetterhead({ fileId, url })
      }, () => { if (current) setLetterheadError(true) })
    }
    return () => {
      current = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [fileId, attempt])

  return (
    <aside className="review-preview" aria-label="Live prescription preview">
      <PrescriptionPaper state={draft ? 'draft' : 'template'} doctor={profile ?? {}}
        date={formatDate(appointment.createdAt)} patientName={appointment.patientName}
        patientEmail={appointment.patientEmail} doctorEmail={appointment.doctorEmail}
        letterheadUrl={letterhead?.fileId === fileId ? letterhead?.url : undefined} sections={sections} />
      <p className="review-preview-caption">Preview of your current edits. The final PDF is created when you approve.</p>
      {fileId && !letterhead && !letterheadError && <p role="status" className="account-hint">Loading your letterhead…</p>}
      {letterheadError && <div role="alert" className="ui-alert ui-error">
        <p>The letterhead could not be shown in this preview. Your text is still here.</p>
        <button type="button" className="ui-button-secondary" onClick={() => setAttempt((n) => n + 1)}>Retry letterhead</button>
      </div>}
    </aside>
  )
}
