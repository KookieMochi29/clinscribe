import { Link, useParams } from 'react-router'
import { paths } from '../../routes.ts'
import { Icon } from '../../ui/index.ts'
import { DraftProgress } from './review/DraftProgress.tsx'
import { formatDate } from './review/format.ts'
import { PrescriptionEditor } from './review/PrescriptionEditor.tsx'
import { TranscriptPanel } from './review/TranscriptPanel.tsx'
import { useAppointment } from './review/useAppointment.ts'
import './review/review.css'

export function ReviewScreen() {
  const appointmentId = useParams().appointmentId!
  // Each Appointment gets a fresh screen, so one Appointment's edits are never saved to another.
  return <AppointmentReview key={appointmentId} appointmentId={appointmentId} />
}

function AppointmentReview({ appointmentId }: { appointmentId: string }) {
  const { appointment, setAppointment, loadError, reload } = useAppointment(appointmentId)
  const hasTranscript = Boolean(appointment?.transcriptSavedAt)

  return (
    <main className="ui-page review">
      <nav className="review-breadcrumb" aria-label="Breadcrumb">
        <Link to={paths.appointmentList}>Visits</Link>
        <Icon name="next" size={16} />
        <span>{appointment?.patientName ?? 'Review visit'}</span>
      </nav>
      {!appointment?.content && <h1>Review visit</h1>}
      {loadError && (
        <p role="alert" className="ui-alert ui-error">
          Could not {appointment ? 'refresh' : 'load'} this Appointment. {loadError}{' '}
          <button type="button" className="ui-button-secondary" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      {appointment === undefined && !loadError && <p role="status" className="review-loading">Loading your visit…</p>}
      {appointment === null && (
        <p className="ui-empty">
          This Appointment was not found. <Link to={paths.appointmentList}>Back to Appointments</Link>
        </p>
      )}
      {appointment && (
        <>
          {!appointment.content && <p className="review-patient">
            <strong>{appointment.patientName}</strong> · {appointment.patientEmail} ·{' '}
            {formatDate(appointment.createdAt)}
          </p>}
          <div className="review-columns">
            <div className="review-work">
              {appointment.content ? (
                <PrescriptionEditor appointment={appointment} onAppointment={setAppointment}
                  transcript={hasTranscript ? <TranscriptPanel appointmentId={appointmentId} /> : undefined} />
              ) : (
                // A newly recorded run starts afresh, so an older start error cannot hide its result.
                <DraftProgress key={appointment.draftRequestedAt} appointment={appointment} reload={reload} />
              )}
              {!appointment.content && hasTranscript && (
                <details className="review-progress-transcript">
                  <summary><Icon name="lock" size={16} /> Transcript · Doctor only</summary>
                  <TranscriptPanel appointmentId={appointmentId} />
                </details>
              )}
            </div>
          </div>
        </>
      )}
    </main>
  )
}
