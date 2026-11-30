import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { canSaveTranscript } from '../../../shared/domain/appointment.ts'
import type { Appointment } from '../../../shared/domain/appointment.ts'
import type { FinishedRecording, RecorderProps } from '../../../shared/recording.ts'
import { data } from '../../data/index.ts'
import { Recorder } from '../../recorder/Recorder.tsx'
import { paths } from '../../routes.ts'
import { TranscriptionStep } from '../../transcription/TranscriptionStep.tsx'
import { Icon, Logo } from '../../ui/index.ts'
import './visits.css'

export function RecordingScreen() {
  const appointmentId = useParams().appointmentId!
  // Each Appointment gets a fresh screen, so one Appointment's audio is never shown or handled under another.
  return <AppointmentRecording key={appointmentId} appointmentId={appointmentId} />
}

/**
 * Joins the recorder (ticket 04) to transcription (ticket 07), so neither needs to edit the
 * other's files. This state is the only reference the screen keeps to the audio.
 */
function AppointmentRecording({ appointmentId }: { appointmentId: string }) {
  const navigate = useNavigate()
  const [recording, setRecording] = useState<FinishedRecording | null>(null)

  return (
    <main className={recording ? 'visits-recording visits-handoff' : 'visits-recording'}>
      <header className="visits-recording-header"><Logo inverse={!recording} /></header>
      <h1 className={recording ? 'visits-handoff-title' : 'visits-sr-only'}>{recording ? 'Transcribing your visit' : 'Record visit'}</h1>
      {recording ? (
        <TranscriptionStep
          recording={recording}
          onTranscriptSaved={() => {
            setRecording(null)
            navigate(paths.review(appointmentId))
          }}
          onDeleteAudio={() => setRecording(null)}
        />
      ) : (
        <CheckedRecorder appointmentId={appointmentId} onFinished={setRecording} />
      )}
    </main>
  )
}

/**
 * Offers the recorder only after loading the Doctor's own Appointment, which exists only if the
 * Patient's consent was confirmed. Once offered, it is not checked again, so audio is never dropped.
 */
function CheckedRecorder({ appointmentId, onFinished }: RecorderProps) {
  const [check, setCheck] = useState<'loading' | 'ready' | 'missing' | 'closed' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [appointment, setAppointment] = useState<Appointment | null>(null)

  useEffect(() => {
    let current = true
    setCheck('loading')
    data.getAppointment(appointmentId).then(
      (found) => {
        if (!current) return
        setAppointment(found)
        setCheck(!found ? 'missing' : canSaveTranscript(found) ? 'ready' : 'closed')
      },
      () => current && setCheck('failed'),
    )
    return () => {
      current = false
    }
  }, [appointmentId, attempt])

  if (check === 'ready') return (
    <>
      {appointment && <div className="visits-recording-identity"><span>{appointment.patientName}</span><time dateTime={appointment.createdAt}>{new Date(appointment.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</time></div>}
      <Recorder appointmentId={appointmentId} onFinished={onFinished} />
    </>
  )
  if (check === 'loading') return <p role="status" className="visits-recording-loading">Loading the Appointment…</p>

  // The Doctor bar is hidden on this screen, so every refusal needs its own way out.
  return (
    <div className="visits-recording-refusal">
      <Icon name="warning" size={32} />
      <h2>{check === 'missing' ? 'Appointment not found' : check === 'closed' ? 'Recording is unavailable' : 'Could not open this visit'}</h2>
      <p role="alert">
        {check === 'missing' && 'This Appointment was not found, so it cannot be recorded.'}
        {check === 'closed' && 'This Appointment already has a Draft, or one is being written, so it cannot be recorded.'}
        {check === 'failed' && 'Could not load the Appointment. Check your connection.'}
      </p>
      {check === 'failed' && (
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      )}
      {check === 'closed' && (
        <p>
          <Link to={paths.review(appointmentId)}>Open the Appointment</Link>
        </p>
      )}
      <p>
        <Link to={paths.appointmentList}>Back to Appointments</Link>
      </p>
    </div>
  )
}
