import type { PrintedDoctor } from '../../shared/domain/doctor.ts'
import type { PrescriptionSection } from '../../shared/domain/sections.ts'

export interface PrescriptionPaperProps {
  state: 'draft' | 'approved' | 'template'
  doctor: Partial<PrintedDoctor>
  letterheadUrl?: string
  date?: string
  patientName?: string
  patientEmail?: string
  doctorEmail?: string
  sections: readonly PrescriptionSection[]
}

/** Presentation only. The caller selects the approved snapshot or the Doctor's current edits. */
export function PrescriptionPaper({
  state, doctor, letterheadUrl, date, patientName, patientEmail, doctorEmail, sections,
}: PrescriptionPaperProps) {
  return (
    <figure className="ui-paper-preview">
      <figcaption>Prescription preview</figcaption>
      <div className="ui-paper">
        {letterheadUrl && <img className="ui-letterhead" src={letterheadUrl} alt="Clinic letterhead" />}
        <div className="ui-paper-head">
          <div>
            <strong>{doctor.clinic}</strong>
            <div>{doctor.name}</div>
            {doctor.specialization && <div>{doctor.specialization}</div>}
            {doctor.registrationNumber && <div>Medical registration no. {doctor.registrationNumber}</div>}
          </div>
          {state !== 'template' && <span className={`ui-paper-mark ui-mark-${state}`}>{state === 'draft' ? 'Draft' : 'Approved'}</span>}
        </div>
        <h3>Prescription</h3>
        <dl className="ui-paper-details">
          {Object.entries({ 'Patient name': patientName, Date: date, 'Patient email': patientEmail, 'Doctor email': doctorEmail }).map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {sections.map(({ id, title, body }) => (
          <div className="ui-paper-section" key={id}><strong>{title}</strong><p>{body}</p></div>
        ))}
      </div>
    </figure>
  )
}
