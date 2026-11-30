import { useEffect, useState } from 'react'
import { isReleased } from '../../../../shared/domain/appointment.ts'
import type { Appointment } from '../../../../shared/domain/appointment.ts'
import { prescriptionPdfFileName } from '../../../../shared/pdf.ts'
import { data } from '../../../data/index.ts'
import { PrescriptionDownload } from '../../../pdf/PrescriptionDownload.tsx'
import { Icon } from '../../../ui/index.ts'
import { formatDate } from './format.ts'

/** Only a confirmed release can show the file and Doctor snapshot recorded at Approval. */
export function ApprovedVisit({ appointment }: { appointment: Appointment }) {
  if (!isReleased(appointment)) return null
  return <StoredApprovedVisit key={`${appointment.id}:${appointment.pdfFileId}`} appointment={appointment} />
}

function StoredApprovedVisit({ appointment }: { appointment: Appointment }) {
  const [pdf, setPdf] = useState<{ blob: Blob; url: string } | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [shareError, setShareError] = useState('')
  const doctor = appointment.approvedDoctor!
  const fileName = prescriptionPdfFileName(appointment.id, appointment.contentVersion)

  useEffect(() => {
    let current = true
    let url: string | undefined
    setPdf(null)
    setError(false)
    data.downloadPrescriptionPdf(appointment.pdfFileId!).then((blob) => {
      if (!current) return
      url = URL.createObjectURL(blob)
      setPdf({ blob, url })
    }, () => { if (current) setError(true) })
    return () => {
      current = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [appointment.pdfFileId, attempt])

  async function share() {
    if (!pdf || sharing) return
    setShareError('')
    const file = new File([pdf.blob], fileName, { type: 'application/pdf' })
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        setSharing(true)
        await navigator.share({ files: [file], title: 'Prescription' })
      } else {
        const url = URL.createObjectURL(pdf.blob)
        const link = document.createElement('a')
        link.href = url
        link.download = fileName
        link.click()
        // Keep the download alive even if the Doctor immediately starts editing the visit.
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      }
    } catch (failure) {
      const cancelled = typeof failure === 'object' && failure !== null && 'name' in failure && failure.name === 'AbortError'
      if (!cancelled) {
        setShareError('Could not share the PDF. Try again or use Download PDF.')
      }
    } finally {
      setSharing(false)
    }
  }

  return (
    <section className="review-approved-visit" aria-labelledby="review-approved-title">
      <header className="review-approved-heading">
        <span className="review-success-icon"><Icon name="check" size={24} /></span>
        <div><h2 id="review-approved-title">Approved · Shared with patient</h2>
          <p>The prescription and Patient summary are available to {appointment.patientName}.</p>
        </div>
      </header>
      <div className="review-approved-layout">
        <div className="review-stored-pdf">
          <h3>Approved PDF</h3>
          {pdf ? (
            <>
              <object className="review-pdf-frame" data={pdf.url} type="application/pdf" aria-label="Stored approved prescription PDF">
                <div className="ui-empty"><p>This browser cannot display the PDF here.</p>
                  <a className="ui-button" href={pdf.url} download={fileName}><Icon name="download" />Download PDF</a>
                </div>
              </object>
              <p className="account-hint">Preview unavailable in your browser? <a href={pdf.url} download={fileName}>Download the approved PDF.</a></p>
            </>
          ) : error ? (
            <div className="ui-alert ui-error review-pdf-message" role="alert">
              <h3>Could not load the PDF preview</h3>
              <p>The approved visit is still saved. Check your connection and try again, or use Download PDF.</p>
              <button className="ui-button-secondary" type="button" onClick={() => setAttempt((n) => n + 1)}>
                <Icon name="refresh" />Retry preview
              </button>
            </div>
          ) : <div role="status" className="review-pdf-message"><Icon name="prescription" size={32} /><p>Loading the approved PDF…</p></div>}
        </div>
        <aside className="review-approved-details" aria-label="Approved visit details">
          <h3>Visit details</h3>
          <dl>
            <div><dt>Date</dt><dd>{formatDate(appointment.createdAt)}</dd></div>
            <div><dt>Patient</dt><dd>{appointment.patientName}<span>{appointment.patientEmail}</span></dd></div>
            <div><dt>Doctor at Approval</dt><dd>{doctor.name}<span>{doctor.specialization}</span></dd></div>
            <div><dt>Clinic</dt><dd>{doctor.clinic}</dd></div>
          </dl>
          <div className="review-approved-actions">
            <PrescriptionDownload appointment={appointment} />
            <button className="ui-button-secondary" type="button" onClick={share} disabled={!pdf || sharing}>
              <Icon name="share" />{sharing ? 'Sharing…' : 'Share'}
            </button>
          </div>
          <p className="account-hint">Share opens your device’s sharing options, or downloads the PDF if sharing is unavailable. ClinScribe sends no message.</p>
          {sharing && <p role="status">Opening sharing options…</p>}
          {shareError && <p role="alert" className="ui-alert ui-error">{shareError}</p>}
          <div className="review-approved-summary">
            <h3>Patient summary</h3>
            <p className={!appointment.content!.patientSummary.trim() ? 'review-empty-text' : undefined}>
              {appointment.content!.patientSummary || 'Left blank at Approval'}
            </p>
          </div>
          <p className="review-ai-note">Drafted with AI and approved by the doctor.</p>
        </aside>
      </div>
    </section>
  )
}
