import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { data } from '../../data/index.ts'
import { OPERATIONS } from '../../../shared/contracts/operations.ts'
import { SPOKEN_LANGUAGE_LABELS, SPOKEN_LANGUAGES } from '../../../shared/domain/doctor.ts'
import { normalizeEmail } from '../../../shared/domain/appointment.ts'
import { paths } from '../../routes.ts'
import { useDoctorContext } from './DoctorGate.tsx'
import { errorMessage } from './account/session.ts'
import { Icon } from '../../ui/index.ts'
import './visits.css'

const { patientName: nameRule, patientEmail: emailRule } = OPERATIONS['create-appointment'].request.shape

export function NewAppointmentScreen() {
  const { user, profile } = useDoctorContext()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [language, setLanguage] = useState(profile?.spokenLanguage ?? SPOKEN_LANGUAGES[0])
  const [emailConfirmed, setEmailConfirmed] = useState(false)
  const [consent, setConsent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  /** So a reply that arrives after the Doctor has left does not pull them to another screen. */
  const onScreen = useRef(true)
  useEffect(() => {
    onScreen.current = true
    return () => {
      onScreen.current = false
    }
  }, [])

  async function create(event: FormEvent) {
    event.preventDefault()
    if (saving || !emailConfirmed || !consent) return
    if (!nameRule.safeParse(name).success) return setError("Enter the Patient's name.")
    if (!emailRule.safeParse(email).success) return setError("Enter the Patient's email address.")

    setError('')
    setSaving(true)
    try {
      // The Appointment goes to whoever is signed in now, which another tab can change.
      if ((await data.currentUser())?.userId !== user.userId) {
        throw new Error(`This browser is no longer signed in as ${user.email}. Reload the page.`)
      }
      const reply = await data.call('create-appointment', {
        patientName: name,
        patientEmail: email,
        spokenLanguage: language,
        emailConfirmed: true,
        recordingConsentConfirmed: true,
      })
      if (!reply.ok) {
        // After an "internal" failure the browser cannot tell whether the Appointment was saved.
        const unsure =
          reply.error.code === 'internal' ? ' Check your Appointments before trying again.' : ''
        throw new Error(reply.error.message + unsure)
      }
      // Replace, so Back from Recording does not return to this form and create a second one.
      if (onScreen.current) navigate(paths.recording(reply.data.appointment.id), { replace: true })
    } catch (failure) {
      setSaving(false)
      setError(errorMessage(failure))
    }
  }

  return (
    <main className="visits-new">
      <Link className="visits-back" to={paths.appointmentList}><Icon name="back" size={18} />Back to visits</Link>
      <header className="visits-new-heading"><h1>New Appointment</h1><p>Confirm your patient’s details before you record.</p></header>
      <ol className="ui-steps visits-new-steps" aria-label="Appointment progress">
        <li aria-current="step">Patient details</li><li>Recording</li><li>Review</li>
      </ol>
      <form className="visits-new-form" onSubmit={create} noValidate>
        <fieldset className="visits-new-fields" disabled={saving}>
          <h2>Who is the appointment for?</h2>
          <label className="ui-field" htmlFor="visit-patient-name">
            Patient name
            <input
              id="visit-patient-name"
              type="text"
              aria-invalid={!!error && !nameRule.safeParse(name).success}
              aria-describedby={error ? 'visit-create-error' : undefined}
              autoComplete="off"
              maxLength={nameRule.maxLength!}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="ui-field" htmlFor="visit-patient-email">
            Patient email
            <input
              id="visit-patient-email"
              type="email"
              aria-invalid={!!error && !emailRule.safeParse(email).success}
              aria-describedby={error ? 'visit-email-hint visit-create-error' : 'visit-email-hint'}
              autoComplete="off"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                // The email identifies the Patient, so both confirmations were about the old one.
                setEmailConfirmed(false)
                setConsent(false)
              }}
            />
          </label>
          <p id="visit-email-hint" className="ui-hint visits-email-hint">Use the email your patient will sign in with to see the approved prescription.</p>
          <fieldset className="visits-language">
            <legend>Spoken language</legend>
            {SPOKEN_LANGUAGES.map((option) => (
              <label key={option} className="ui-choice visits-language-option">
                <input
                  type="radio"
                  name="spokenLanguage"
                  checked={language === option}
                  onChange={() => setLanguage(option)}
                />{' '}
                {SPOKEN_LANGUAGE_LABELS[option]}
              </label>
            ))}
            <p className="ui-hint">Output is always in English.</p>
          </fieldset>
          <div className="visits-confirmations">
            <h2>Check before recording</h2>
            <label className="appointment-confirm">
              <input type="checkbox" checked={emailConfirmed} onChange={(e) => setEmailConfirmed(e.target.checked)} />{' '}
              <span>I have checked that {email.trim() ? <strong>{normalizeEmail(email)}</strong> : 'the email above'} is the
              Patient's correct email.</span>
            </label>
            <label className="appointment-confirm">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> <span>The Patient has
              agreed to this Appointment being recorded.</span>
            </label>
          </div>
          {error && (
            <p id="visit-create-error" role="alert" className="ui-alert ui-error">
              {error}
            </p>
          )}
          <div className="visits-new-footer">
            <p className="ui-hint">The microphone starts only when you choose Start recording on the next screen.</p>
            <button type="submit" disabled={!emailConfirmed || !consent}>
              {saving ? 'Creating…' : 'Start Session'}<Icon name="next" size={18} />
            </button>
          </div>
        </fieldset>
      </form>
      <p className="visits-new-privacy"><Icon name="lock" size={16} />Your patient sees the prescription only after your approval.</p>
    </main>
  )
}
