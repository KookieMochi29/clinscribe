import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { data } from '../../data/index.ts'
import { appointmentStatus, normalizeEmail } from '../../../shared/domain/appointment.ts'
import type { Appointment, AppointmentStatus } from '../../../shared/domain/appointment.ts'
import { paths } from '../../routes.ts'
import { errorMessage } from './account/session.ts'
import { Icon, PrescriptionPaper, StatusChip } from '../../ui/index.ts'
import { useDoctorContext } from './DoctorGate.tsx'
import './visits.css'

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  awaiting_recording: 'Needs a Recording',
  transcript_saved: 'Transcript saved, no Draft yet',
  drafting: 'Writing the Draft…',
  draft_failed: 'Drafting failed. Open to retry.',
  draft_ready: 'AI-written Draft, not approved. Needs your check.',
  approved: 'Approved',
  edited_after_approval: 'AI-written Draft, edited after Approval. Needs Approval again.',
}

/** How often to re-read the list while a Draft is being written. */
const REFRESH_MS = 5000

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

type VisitView = 'dashboard' | 'visits' | 'patients' | 'prescriptions'

const initials = (name: string) => name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('')
const appointmentPath = (appointment: Appointment) =>
  appointmentStatus(appointment) === 'awaiting_recording' ? paths.recording(appointment.id) : paths.review(appointment.id)

/** All Doctor list views share the same read and refresh behavior. No additional patient data is fetched. */
export function AppointmentListScreen({ view = 'visits' }: { view?: VisitView }) {
  const { profile } = useDoctorContext()
  const [search, setSearch] = useState('')
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [error, setError] = useState('')
  /** Goes up when the Doctor presses "Try again". */
  const [attempt, setAttempt] = useState(0)
  /** As of the last read that worked. Kept across attempts, so any failed refresh is tried again. */
  const drafting = useRef(false)

  useEffect(() => {
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    // Each read is scheduled after the last one ends, so a slow one is never overtaken and dropped.
    async function read() {
      try {
        const found = await data.listAppointments()
        if (!current) return
        drafting.current = found.some((a) => appointmentStatus(a) === 'drafting')
        setAppointments(found)
        setError('')
      } catch (failure) {
        if (!current) return
        setError(errorMessage(failure))
      }
      if (drafting.current) timer = setTimeout(read, REFRESH_MS)
    }
    read()
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [attempt])

  const now = new Date()
  const sorted = [...(appointments ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const query = search.trim().toLocaleLowerCase()
  const matches = (appointment: Appointment) =>
    [appointment.patientName, appointment.patientEmail, appointment.approvedDoctor?.clinic ?? '', formatDateTime(appointment.createdAt)]
      .some((value) => value.toLocaleLowerCase().includes(query))
  const today = sorted.filter((appointment) => new Date(appointment.createdAt).toDateString() === now.toDateString())
  const review = sorted.find((appointment) => ['draft_ready', 'edited_after_approval'].includes(appointmentStatus(appointment)))
  const source = view === 'dashboard' ? today : view === 'prescriptions' ? sorted.filter((appointment) => appointment.content !== null) : sorted
  const visible = source.filter(matches)
  const groups = new Map<string, Appointment[]>()
  for (const appointment of sorted) {
    const email = normalizeEmail(appointment.patientEmail)
    const visits = groups.get(email) ?? []
    visits.push(appointment)
    groups.set(email, visits)
  }
  const patients = [...groups.entries()].filter(([, visits]) => visits.some(matches))
  const hour = now.getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const title = view === 'dashboard' ? `${greeting}${profile?.name ? `, ${profile.name}` : ''}`
    : view === 'patients' ? 'Patients' : view === 'prescriptions' ? 'Prescriptions' : 'Visits'
  const description = view === 'patients' ? 'Your patients, with their most recent visit.'
    : view === 'prescriptions' ? 'Drafts and approved prescriptions, ready to open and review.'
    : view === 'visits' ? 'Every appointment, from recording to approval.' : ''
  const noResults = view === 'patients' ? patients.length === 0 : visible.length === 0
  const emptyDestination = appointments?.length && (view === 'prescriptions' || view === 'dashboard')
    ? paths.appointmentList : paths.newAppointment

  return (
    <main className={`ui-page visits-page visits-${view}`}>
      <header className="visits-heading">
        <div>
          {view === 'dashboard' && <p className="visits-date">{now.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
          <h1>{title}</h1>
          {description && <p className="visits-description">{description}</p>}
        </div>
        <Link className="ui-button" to={paths.newAppointment}><Icon name="plus" />New Appointment</Link>
      </header>

      {error && (
        <div role="alert" className="ui-alert ui-error visits-load-error">
          <p>Could not {appointments ? 'refresh' : 'load'} your Appointments. {error}</p>
          {appointments && <p>Your last loaded visits are shown below.</p>}
          <button type="button" className="ui-button-secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      )}
      {!appointments && !error && (
        <div role="status" className="ui-loading visits-loading"><Icon name="clock" /><p>Loading your {view === 'patients' ? 'patients' : 'visits'}…</p></div>
      )}

      {view === 'dashboard' && appointments && (
        review ? (
          <section className="visits-folder" aria-labelledby="waiting-heading">
            <div className="visits-folder-content">
              <span className="visits-folder-tab">Needs your check</span>
              <h2 id="waiting-heading">Waiting for your review</h2>
              <div className="visits-feature-patient">
                <span className="ui-avatar" aria-hidden="true">{initials(review.patientName)}</span>
                <div><h3>{review.patientName}</h3><p>{formatDateTime(review.createdAt)}</p></div>
              </div>
              <StatusChip status={appointmentStatus(review)} />
              <p className="visits-folder-note">{STATUS_LABELS[appointmentStatus(review)]}</p>
              <p className="visits-folder-note">Your patient cannot see this draft until you approve it.</p>
              <Link className="ui-button" to={paths.review(review.id)}>Review draft<Icon name="next" /></Link>
            </div>
            <div className="visits-folder-paper">
              <PrescriptionPaper state="draft" doctor={profile ?? {}} patientName={review.patientName}
                patientEmail={review.patientEmail} doctorEmail={review.doctorEmail}
                date={new Date(review.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                sections={review.content?.sections.slice(0, 2) ?? []} />
              <Link className="visits-paper-link" to={paths.review(review.id)}>Open the complete draft<Icon name="next" size={16} /></Link>
            </div>
          </section>
        ) : (
          <section className="visits-all-reviewed" aria-labelledby="waiting-heading">
            <span className="visits-empty-icon"><Icon name="prescription" size={28} /></span>
            <div><h2 id="waiting-heading">No drafts waiting for review</h2><p>Open your visits to continue an appointment or start a new one.</p><Link to={paths.appointmentList}>Open visits</Link></div>
          </section>
        )
      )}

      {appointments && (
        <section className="visits-results" aria-labelledby="visits-results-heading">
          <div className="visits-results-bar">
            <h2 id="visits-results-heading">{view === 'dashboard' ? 'Today’s visits' : view === 'patients' ? 'Patient list' : view === 'prescriptions' ? 'Prescription list' : 'All visits'}
              <span className="visits-result-count">{view === 'patients' ? groups.size : source.length}</span>
            </h2>
            <label className="visits-search">
              <Icon name="search" /><span className="visits-sr-only">Search {view === 'patients' ? 'patients' : 'visits'}</span>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder={view === 'patients' ? 'Search patients' : 'Search visits'} />
            </label>
          </div>
          {noResults ? (
            <div className="ui-empty visits-empty">
              <Icon name={view === 'patients' ? 'patients' : 'visits'} size={32} />
              <h3>{query ? 'No matches found' : view === 'patients' ? 'No patients yet' : view === 'prescriptions' ? 'No prescriptions yet' : view === 'dashboard' ? 'No visits today' : 'No Appointments yet.'}</h3>
              <p>{query ? 'Try another name, email or date.' : view === 'prescriptions' ? 'Prescriptions appear here once an appointment has a draft.' : 'Start a new appointment when your next patient is ready.'}</p>
              {query ? <button type="button" className="ui-button-secondary" onClick={() => setSearch('')}>Clear search</button>
                : <Link className="ui-button ui-button-secondary" to={emptyDestination}>{emptyDestination === paths.appointmentList ? 'Open visits' : 'New Appointment'}</Link>}
            </div>
          ) : (
            <div className="visits-table-wrap">
              <table className="ui-table visits-table">
                <thead><tr><th scope="col">Patient</th><th scope="col">{view === 'patients' ? 'Last visit' : view === 'dashboard' ? 'Time' : 'Date and time'}</th>
                  <th scope="col" className="visits-clinic">{view === 'patients' ? 'Visits' : 'Clinic'}</th><th scope="col">Status</th><th scope="col"><span className="visits-sr-only">Open visit</span></th></tr></thead>
                <tbody>
                  {(view === 'patients' ? patients.map(([, visits]) => ({ appointment: visits[0], count: visits.length })) : visible.map((appointment) => ({ appointment, count: 1 }))).map(({ appointment, count }) => {
                    const status = appointmentStatus(appointment)
                    return (
                      <tr key={appointment.id}>
                        <td><div className="visits-person"><span className="ui-avatar" aria-hidden="true">{initials(appointment.patientName)}</span>
                          <div><Link className="visits-patient-link" to={appointmentPath(appointment)}>{appointment.patientName}</Link><span className="visits-email">{appointment.patientEmail}</span></div></div></td>
                        <td data-label={view === 'patients' ? 'Last visit' : 'Date and time'}><time dateTime={appointment.createdAt}>{view === 'dashboard' ? new Date(appointment.createdAt).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : formatDateTime(appointment.createdAt)}</time></td>
                        <td className="visits-clinic" data-label={view === 'patients' ? 'Visits' : 'Clinic'}>{view === 'patients' ? `${count} ${count === 1 ? 'visit' : 'visits'}` : appointment.approvedDoctor?.clinic || <span className="visits-unavailable" aria-label="Clinic not saved with this visit">—</span>}</td>
                        <td className="visits-status" data-label="Status"><StatusChip status={status} /><span className="visits-status-help">{STATUS_LABELS[status] === 'Approved' ? '' : STATUS_LABELS[status]}</span></td>
                        <td className="visits-open"><Link to={appointmentPath(appointment)} aria-label={`Open visit for ${appointment.patientName}`}><Icon name="next" /></Link></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {view === 'dashboard' && <Link className="visits-all-link" to={paths.appointmentList}>View all visits<Icon name="next" size={18} /></Link>}
        </section>
      )}
    </main>
  )
}
