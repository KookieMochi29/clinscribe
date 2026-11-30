import { useEffect, useState } from 'react'
import type { Transcript } from '../../../../shared/domain/appointment.ts'
import { data } from '../../../data/index.ts'
import { Icon } from '../../../ui/index.ts'
import { errorMessage } from '../account/session.ts'

/** Only the Doctor reaches this: it sits behind DoctorGate, and storage checks the reader. */
export function TranscriptPanel({ appointmentId }: { appointmentId: string }) {
  const [transcript, setTranscript] = useState<Transcript | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    setError('')
    data.getTranscript(appointmentId).then(
      (found) => current && setTranscript(found),
      (failure) => current && setError(errorMessage(failure)),
    )
    return () => {
      current = false
    }
  }, [appointmentId, attempt])

  return (
    <aside className="review-transcript" aria-labelledby="review-transcript-title">
      <header className="review-transcript-heading">
        <span className="review-transcript-lock"><Icon name="lock" size={22} /></span>
        <div><h2 id="review-transcript-title">Transcript</h2><span className="account-hint">Doctor only</span></div>
      </header>
      <p className="account-hint">Only you can see this. Speaker numbers do not say who is the Doctor.</p>
      {error && (
        <p role="alert" className="ui-alert ui-error">
          Could not load the Transcript. {error}{' '}
          <button type="button" className="ui-button-secondary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      )}
      {transcript === undefined && !error && <p role="status" className="review-loading">Loading the Transcript…</p>}
      {transcript === null && <p className="ui-empty">No Transcript was found.</p>}
      {transcript && transcript.utterances.length === 0 && <p className="ui-empty">This Transcript has no spoken text.</p>}
      {transcript && (
        // Focusable, so the keyboard can scroll it.
        <ol tabIndex={0} aria-label="Transcript text">
          {transcript.utterances.map((utterance, index) => (
            <li key={index}>
              <div className="review-utterance-heading"><strong>Speaker {utterance.speaker + 1}</strong>
                <span className="review-timestamp" aria-label={`From ${utterance.startSeconds} to ${utterance.endSeconds} seconds`}>
                  {timestamp(utterance.startSeconds)}–{timestamp(utterance.endSeconds)}
                </span>
              </div>
              <p>{utterance.text}</p>
            </li>
          ))}
        </ol>
      )}
    </aside>
  )
}

function timestamp(seconds: number) {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}
