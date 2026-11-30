import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { data } from '../../data/index.ts'
import type { PatientPrescription } from '../../../shared/contracts/operations.ts'
import { Icon, PrescriptionPaper } from '../../ui/index.ts'
import '../profile-portal.css'
import { paths } from '../../routes.ts'
import { formatDateTime } from './access/format.ts'
import { saveBase64File } from './access/save-file.ts'
import { needsSignIn, usePatientReply } from './access/use-patient-reply.ts'

export function PrescriptionDetailsScreen() {
  const { appointmentId } = useParams()
  // The key gives each Prescription its own state, so nothing carries over to the next one.
  return <Prescription key={appointmentId} appointmentId={appointmentId!} />
}

const backToList = (
  <p className="portal-back">
    <Link to={paths.prescriptionList}><Icon name="back" />Your visits</Link>
  </p>
)

function Prescription({ appointmentId }: { appointmentId: string }) {
  const { reply, reload } = usePatientReply('patient-get-prescription', { appointmentId })
  // Kept here so it is still shown after the Prescription is read again.
  const [downloadError, setDownloadError] = useState('')
  const [downloading, setDownloading] = useState(false)
  /** False once the Patient has left this screen, for example by signing out. */
  const onScreen = useRef(false)

  useEffect(() => {
    onScreen.current = true
    return () => {
      onScreen.current = false
    }
  }, [])

  async function download() {
    setDownloading(true)
    setDownloadError('')
    const file = await data.call('patient-get-prescription-pdf', { appointmentId })
    // Never save a file after the Patient has left, perhaps on a shared device.
    if (!onScreen.current) return
    setDownloading(false)
    if (file.ok) saveBase64File(file.data.fileName, file.data.mimeType, file.data.base64)
    else setDownloadError(`Could not download the PDF. ${file.error.message}`)
    // The Doctor may have approved a correction or started one, or the session may have ended.
    // Reading again keeps the screen in step with what the server will now give.
    reload()
  }

  if (reply && needsSignIn(reply)) return <Navigate to={paths.patientSignIn} replace />

  if (reply?.ok) {
    return (
      <main className="patient portal-page portal-details-page">
        {backToList}
        <PrescriptionView
          prescription={reply.data.prescription}
          onDownload={download}
          downloading={downloading}
          downloadError={downloadError}
        />
      </main>
    )
  }

  return (
    <main className="patient portal-page portal-details-page">
      {backToList}
      <h1>Visit details</h1>
      {!reply && (
        <p role="status" className="portal-loading ui-loading"><Icon name="clock" />Loading visit details…</p>
      )}
      {reply?.error.code === 'not_found' && (
        <div role="alert" className="ui-alert ui-warning">
          <p>
            This Prescription is not available to you. If your Doctor is correcting it, it will return once they approve
            it again.
          </p>
          <button type="button" className="ui-button-secondary" onClick={reload}>
            <Icon name="refresh" />Check again
          </button>
        </div>
      )}
      {reply && reply.error.code !== 'not_found' && (
        <p role="alert" className="patient-error ui-alert ui-error">
          Could not load this Prescription. {reply.error.message}{' '}
          <button type="button" onClick={reload}>
            Try again
          </button>
        </p>
      )}
    </main>
  )
}

function PrescriptionView({
  prescription,
  onDownload,
  downloading,
  downloadError,
}: {
  prescription: PatientPrescription
  onDownload(): void
  downloading: boolean
  downloadError: string
}) {
  return (
    <>
      <header className="portal-heading portal-visit-heading">
        <h1>Visit details</h1>
        <p>
          <time dateTime={prescription.appointmentDate}>{formatDateTime(prescription.appointmentDate)}</time><br />
          <strong>{prescription.doctorName}</strong>{prescription.clinic && <> / {prescription.clinic}</>}
        </p>
        <p className="portal-doctor-meta">
          {prescription.doctorSpecialization}<br />Registration number: {prescription.registrationNumber}
        </p>
        <p className="portal-approval-note">
          This Prescription and Patient summary were drafted with AI and approved by {prescription.doctorName}.
        </p>
      </header>
      <section className="portal-summary">
        <h2>What happened</h2>
        <p className="patient-text">{prescription.patientSummary}</p>
      </section>
      {[
        { title: 'Problems discussed', ids: ['symptoms', 'diagnosis'] },
        { title: 'Next steps', ids: ['tests', 'advice', 'follow-up'] },
      ].map((group) => (
        <section className="portal-summary" key={group.title}>
          <h2>{group.title}</h2>
          {prescription.sections.filter((section) => group.ids.includes(section.id)).map((section) => (
            <div className="portal-summary-section" key={section.id}>
              <h3>{section.title}</h3>
              <p className="patient-text">{section.body}</p>
            </div>
          ))}
        </section>
      ))}
      <div className="portal-prescription">
        <PrescriptionPaper
          state="approved"
          doctor={{
            name: prescription.doctorName,
            clinic: prescription.clinic,
            specialization: prescription.doctorSpecialization,
            registrationNumber: prescription.registrationNumber,
          }}
          date={formatDateTime(prescription.appointmentDate)}
          patientName={prescription.patientName}
          patientEmail={prescription.patientEmail}
          doctorEmail={prescription.doctorEmail}
          sections={prescription.sections}
        />
      </div>
      <div className="portal-download">
        <button type="button" onClick={onDownload} disabled={downloading} aria-busy={downloading}>
          <Icon name="download" />{downloading ? 'Preparing the PDF…' : 'Download PDF'}
        </button>
        {downloading && <p role="status">Preparing your approved prescription…</p>}
        {downloadError && <p role="alert" className="patient-error ui-alert ui-error">{downloadError}</p>}
        <p className="patient-disclosure">Drafted with AI and approved by the doctor.</p>
      </div>
    </>
  )
}
