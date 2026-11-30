import { useState } from 'react'
import { Link } from 'react-router'
import { appointmentStatus } from '../../../../shared/domain/appointment.ts'
import type { Appointment } from '../../../../shared/domain/appointment.ts'
import { data, usingSampleData } from '../../../data/index.ts'
import { paths } from '../../../routes.ts'
import { Icon, InkWave } from '../../../ui/index.ts'
import { failureText } from './actions.ts'

/** Everything before there is a Draft: starting one, waiting for it, and retrying a failure. */
export function DraftProgress({ appointment, reload }: { appointment: Appointment; reload: () => void }) {
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')
  const status = appointmentStatus(appointment)

  async function start() {
    setStarting(true)
    setStartError('')
    const reply = await data.startDraft(appointment.id)
    setStarting(false)
    if (!reply.ok) setStartError(failureText(reply.error))
    // `ok` only means a run is under way. The Appointment says what happened.
    reload()
  }

  if (status === 'awaiting_recording') {
    return (
      <section className="review-progress review-progress-empty">
        <span className="review-progress-icon"><Icon name="mic" size={30} /></span>
        <h2>Start with the conversation</h2>
        <p>This Appointment has no Transcript yet.</p>
        <Link className="ui-button" to={paths.recording(appointment.id)}><Icon name="mic" />Go to Recording</Link>
        <p className="account-hint">The patient cannot see a prescription until you approve it.</p>
      </section>
    )
  }
  if (status === 'drafting') {
    return (
      <section className="review-progress">
        <ProgressSteps writing />
        <div className="review-progress-stroke"><InkWave active /></div>
        <h2>Turning the visit into a draft</h2>
        <p role="status">AI is writing the Draft. This can take over a minute. You can come back to it later.</p>
        <p>Your Appointment and Transcript are saved. The Patient cannot see the Draft.</p>
        <Link className="ui-button ui-button-secondary" to={paths.appointmentList}><Icon name="back" />Back to Visits</Link>
        {usingSampleData && <p className="review-sample-note">Sample mode uses made-up visit data.</p>}
      </section>
    )
  }

  const failed = status === 'draft_failed'
  const problem = startError || (failed && (appointment.draftFailure?.message ?? 'Drafting stopped without a result.'))
  return (
    <section className="review-progress">
      <ProgressSteps writing={starting} failed={failed} />
      <span className={`review-progress-icon${failed ? ' review-progress-failed' : ''}`}>
        <Icon name={failed ? 'warning' : 'prescription'} size={30} />
      </span>
      {failed ? <h2>Drafting failed</h2> : <><h2>Ready to write the draft</h2><p>The Transcript is saved. There is no Draft yet.</p></>}
      <p>Your Appointment and Transcript are saved. The Patient cannot see the Draft until you approve it.</p>
      {problem && (
        <p role="alert" className="ui-alert ui-error">
          {problem}
        </p>
      )}
      {starting && <p role="status">Starting the Draft. This can take a minute.</p>}
      <div className="review-buttons">
        <button type="button" onClick={start} disabled={starting}>
          <Icon name={failed ? 'refresh' : 'prescription'} />{failed ? 'Try again' : 'Write the Draft'}
        </button>
        <Link className="ui-button ui-button-secondary" to={paths.appointmentList}>Back to Visits</Link>
      </div>
      {usingSampleData && <p className="review-sample-note">Sample mode uses made-up visit data.</p>}
    </section>
  )
}

function ProgressSteps({ writing = false, failed = false }: { writing?: boolean; failed?: boolean }) {
  return (
    <ol className="review-processing-steps" aria-label="Prescription progress">
      <li className="review-step-complete"><span><Icon name="check" size={16} /></span><div>Transcribing<small>Transcript saved</small></div></li>
      <li className={failed ? 'review-step-failed' : writing ? 'review-step-current' : ''} aria-current={writing ? 'step' : undefined}>
        <span>{failed ? <Icon name="warning" size={16} /> : '2'}</span><div>Writing draft<small>{failed ? 'Needs a retry' : writing ? 'In progress' : 'Not started'}</small></div>
      </li>
      <li><span>3</span><div>Ready<small>Review before Approval</small></div></li>
    </ol>
  )
}
