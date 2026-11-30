import { Link, Navigate } from 'react-router'
import { Icon } from '../../ui/index.ts'
import '../profile-portal.css'
import { paths } from '../../routes.ts'
import { usePatient } from './PatientGate.tsx'
import { formatDateTime } from './access/format.ts'
import { needsSignIn, usePatientReply } from './access/use-patient-reply.ts'

export function PrescriptionListScreen() {
  const { email } = usePatient()
  const { reply, reload } = usePatientReply('patient-list-prescriptions', {})

  if (reply && needsSignIn(reply)) return <Navigate to={paths.patientSignIn} replace />

  return (
    <main className="patient portal-page portal-list-page">
      <header className="portal-heading">
        <h1>Your visits</h1>
        <p>Prescriptions approved by your doctor.</p>
      </header>
      {!reply && (
        <p role="status" className="portal-loading ui-loading">
          <Icon name="clock" />Loading your visits…
        </p>
      )}
      {reply && !reply.ok && (
        <p role="alert" className="patient-error ui-alert ui-error">
          Could not load your Prescriptions. {reply.error.message}{' '}
          <button type="button" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      {reply?.ok && reply.data.prescriptions.length === 0 && (
        <div className="portal-empty ui-empty">
          <Icon name="prescription" size={32} />
          <h2>No visits yet</h2>
          <p>
            There are no approved Prescriptions for {email}. One appears here after your Doctor approves it. If you
            expected one, check that this is the email you gave at your Appointment.
          </p>
        </div>
      )}
      {reply?.ok && (
        <ul className="patient-list portal-visits">
          {reply.data.prescriptions.map((prescription) => (
            <li key={prescription.appointmentId}>
              <Link to={paths.prescriptionDetails(prescription.appointmentId)}>
                <time dateTime={prescription.appointmentDate} className="portal-visit-date">
                  <strong>
                    {new Date(prescription.appointmentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                  </strong>
                  <span>{new Date(prescription.appointmentDate).getFullYear()}</span>
                </time>
                <span className="portal-visit-doctor">
                  <strong>{prescription.doctorName}</strong>
                  {prescription.clinic && <span>{prescription.clinic}</span>}
                  <span className="portal-visit-time">{formatDateTime(prescription.appointmentDate)}</span>
                </span>
                <Icon name="next" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="portal-list-note">
        <Icon name="lock" />Visits appear here after your doctor approves them.
      </p>
    </main>
  )
}
