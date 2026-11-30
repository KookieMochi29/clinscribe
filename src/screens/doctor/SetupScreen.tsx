import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { data } from '../../data/index.ts'
import {
  OTHER_SPECIALIZATION,
  SPECIALIZATIONS,
  SPOKEN_LANGUAGE_LABELS,
  SPOKEN_LANGUAGES,
} from '../../../shared/domain/doctor.ts'
import { paths } from '../../routes.ts'
import { Icon, PrescriptionPaper } from '../../ui/index.ts'
import '../profile-portal.css'
import { useDoctorContext } from './DoctorGate.tsx'
import { errorMessage } from './account/session.ts'
import { LetterheadField } from './setup/LetterheadField.tsx'
import { SectionsField } from './setup/SectionsField.tsx'
import { addCustomSection, formFromProfile, MAX_LENGTH, readDetails } from './setup/form.ts'
import type { DetailErrors, DetailField, SetupForm } from './setup/form.ts'

type Errors = DetailErrors & { letterhead?: string }

export function SetupScreen({ settings = false }: { settings?: boolean }) {
  const { user, profile, onProfileSaved } = useDoctorContext()
  const navigate = useNavigate()
  const [form, setForm] = useState(() => formFromProfile(profile))
  const [letterhead, setLetterhead] = useState<File | null>(null)
  const [customTitle, setCustomTitle] = useState('')
  const [checkingImage, setCheckingImage] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>('editing')
  const [saveError, setSaveError] = useState('')
  const [step, setStep] = useState<1 | 2 | 3 | 'review'>(1)
  const [letterheadUrl, setLetterheadUrl] = useState<string>()
  /** Kept so that retrying a failed save does not upload the same image twice. */
  const uploaded = useRef<{ file: File; id: string }>(null)
  const savedFileId = profile?.letterheadFileId ?? null
  const showAll = settings || Boolean(profile) || step === 'review'

  function goToStep(next: 1 | 2 | 3) {
    setStep(next)
    requestAnimationFrame(() => {
      const heading = ['profile-details-title', 'profile-language-title', 'profile-prescription-title'][next - 1]
      document.getElementById(heading)?.focus()
    })
  }

  /** Any change makes "Saved" and the last failure out of date. */
  function touched(...cleared: (keyof Errors)[]) {
    setStatus('editing')
    setSaveError('')
    setErrors((current) => {
      const next = { ...current }
      for (const key of cleared) delete next[key]
      return next
    })
  }

  function change(patch: Partial<SetupForm>, ...cleared: (keyof Errors)[]) {
    setForm((current) => ({ ...current, ...patch }))
    touched(...cleared)
  }

  function addCustom() {
    const added = addCustomSection(form.sections, customTitle)
    if (!added.ok) {
      setErrors((current) => ({ ...current, sections: added.error }))
      return
    }
    change({ sections: added.sections }, 'sections')
    setCustomTitle('')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (checkingImage) return
    const read = readDetails(form)
    const found: Errors = read.ok ? {} : { ...read.errors }
    if (!letterhead && !savedFileId) found.letterhead = 'Choose your Letterhead image.'
    if (customTitle.trim()) found.sections = 'Press Add to include your new Section, or clear the box.'
    setErrors(found)
    setSaveError('')
    if (!read.ok || Object.keys(found).length > 0) return

    setStatus('saving')
    try {
      // Saving writes to whoever is signed in now, which another tab can change.
      if ((await data.currentUser())?.userId !== user.userId) {
        throw new Error(`This browser is no longer signed in as ${user.email}. Reload the page.`)
      }
      let letterheadFileId = savedFileId
      if (letterhead) {
        if (uploaded.current?.file !== letterhead) {
          uploaded.current = { file: letterhead, id: await data.uploadLetterhead(letterhead) }
        }
        letterheadFileId = uploaded.current.id
      }
      const saved = { ...read.details, letterheadFileId: letterheadFileId! }
      await data.saveDoctorProfile(saved)
      setForm(formFromProfile(saved))
      setLetterhead(null)
      setStatus('saved')
      onProfileSaved(saved)
      if (!profile) navigate(paths.appointmentList)
    } catch (error) {
      setStatus('editing')
      setSaveError(`Not saved. ${errorMessage(error)}`)
    }
  }

  const fieldError = (field: DetailField) =>
    errors[field] && (
      <span id={`${field}-error`} className="account-error">
        {errors[field]}
      </span>
    )
  const describedBy = (field: DetailField) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${field}-error` : undefined,
  })

  const textField = (field: 'name' | 'clinic' | 'registrationNumber', label: string) => (
    <label className="ui-field" htmlFor={`profile-${field}`}>
      {label}
      <input
        type="text"
        id={`profile-${field}`}
        autoComplete={field === 'name' ? 'name' : field === 'clinic' ? 'organization' : 'off'}
        maxLength={MAX_LENGTH[field]}
        value={form[field]}
        onChange={(e) => change({ [field]: e.target.value }, field)}
        {...describedBy(field)}
      />
      {fieldError(field)}
    </label>
  )

  return (
    <main className="account profile-page ui-page">
      <header className="profile-heading">
        <h1>{settings ? 'Settings' : profile ? 'Your profile' : 'Set up your profile'}</h1>
        <p>{profile ? 'Your details, spoken language and prescription layout.' : 'A few details to make every prescription yours.'}</p>
      </header>
      {!settings && !profile && (
        <nav className="profile-step-nav" aria-label="Profile setup">
          <ol className="ui-steps profile-steps">
            {(['Profile', 'Spoken language', 'Prescription'] as const).map((title, index) => (
              <li key={title} aria-current={step === index + 1 ? 'step' : undefined}>
                <button
                  type="button"
                  className="ui-button-quiet"
                  disabled={status === 'saving'}
                  onClick={() => goToStep((index + 1) as 1 | 2 | 3)}
                >
                  <span className="profile-step-number" aria-hidden="true">{index + 1}</span>
                  <span>{title}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="profile-workspace">
        <form
          className="profile-form"
          onSubmit={(event) => {
            // Keep all validation messages visible together after a save attempt.
            setStep('review')
            void save(event)
          }}
          noValidate
        >
          {/* Locked while saving, so nothing typed then is silently left out. */}
          <fieldset className="profile-form-fields" disabled={status === 'saving'}>
            <section className="profile-group" hidden={!showAll && step !== 1} aria-labelledby="profile-details-title">
              <div className="profile-group-heading">
                <h2 id="profile-details-title" tabIndex={-1}>Profile</h2>
                <p className="account-hint">These details appear on your prescriptions.</p>
              </div>
              <div className="profile-account-email">
                <Icon name="lock" />
                <div>
                  <span>Doctor email</span>
                  <strong>{user.email}</strong>
                </div>
              </div>
              <p className="account-hint">
                Your sign-in email, {user.email}, is printed on Prescriptions as the Doctor email.
              </p>
              {textField('name', 'Your name')}
              <label className="ui-field" htmlFor="profile-specialization">
                Specialization
                <select
                  id="profile-specialization"
                  value={form.specializationChoice}
                  onChange={(e) => change({ specializationChoice: e.target.value }, 'specialization')}
                  {...describedBy('specialization')}
                >
                  <option value="" disabled>
                    Choose one
                  </option>
                  {SPECIALIZATIONS.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              {form.specializationChoice === OTHER_SPECIALIZATION && (
                <label className="ui-field" htmlFor="profile-custom-specialization">
                  Your specialization
                  <input
                    type="text"
                    id="profile-custom-specialization"
                    maxLength={MAX_LENGTH.specialization}
                    value={form.otherSpecialization}
                    onChange={(e) => change({ otherSpecialization: e.target.value }, 'specialization')}
                    {...describedBy('specialization')}
                  />
                </label>
              )}
              {fieldError('specialization')}
              {textField('clinic', 'Hospital or clinic')}
              {textField('registrationNumber', 'Medical registration number')}
            </section>

            <section className="profile-group" hidden={!showAll && step !== 2} aria-labelledby="profile-language-title">
              <div className="profile-group-heading">
                <h2 id="profile-language-title" tabIndex={-1}>Spoken language</h2>
                <p className="account-hint">Choose the language you usually speak during a visit.</p>
              </div>
              <fieldset className="profile-language">
                <legend>Usual spoken language</legend>
                <p className="account-hint">You can change it for each Appointment.</p>
                {SPOKEN_LANGUAGES.map((language) => (
                  <label key={language} className="account-radio ui-choice">
                    <input
                      type="radio"
                      name="spokenLanguage"
                      checked={form.spokenLanguage === language}
                      onChange={() => change({ spokenLanguage: language })}
                    />{' '}
                    <span>{SPOKEN_LANGUAGE_LABELS[language]}</span>
                  </label>
                ))}
              </fieldset>
              <p className="profile-language-note ui-alert ui-info"><Icon name="prescription" />Output is always in English.</p>
            </section>

            <section className="profile-group" hidden={!showAll && step !== 3} aria-labelledby="profile-prescription-title">
              <div className="profile-group-heading">
                <h2 id="profile-prescription-title" tabIndex={-1}>Prescription</h2>
                <p className="account-hint">Add your letterhead and choose what goes on the page.</p>
              </div>
              <LetterheadField
                savedFileId={savedFileId}
                chosen={letterhead}
                onChoose={(file) => {
                  setLetterhead(file)
                  touched('letterhead')
                }}
                onChecking={setCheckingImage}
                error={errors.letterhead}
                onPreview={setLetterheadUrl}
              />

              <SectionsField
                sections={form.sections}
                onChange={(sections) => change({ sections }, 'sections')}
                customTitle={customTitle}
                onCustomTitle={(title) => {
                  setCustomTitle(title)
                  touched('sections')
                }}
                onAddCustom={addCustom}
                error={errors.sections}
                doctorEmail={user.email}
              />
            </section>

            {Object.keys(errors).length > 0 && (
              <p role="alert" className="account-error ui-alert ui-error">
                Check the messages above.
              </p>
            )}
            {saveError && (
              <p role="alert" className="account-error ui-alert ui-error">
                {saveError}
              </p>
            )}
            <div className="profile-form-actions">
              {!showAll && step !== 1 && (
                <button type="button" className="ui-button-secondary" onClick={() => goToStep(step === 3 ? 2 : 1)}>
                  <Icon name="back" />Back
                </button>
              )}
              {/* The keys stop React reusing Continue's button as Save: the same click would then submit. */}
              {!showAll && step !== 3 ? (
                <button key="continue" type="button" onClick={() => goToStep(step === 1 ? 2 : 3)}>
                  Continue<Icon name="next" />
                </button>
              ) : (
                <button key="save" type="submit" disabled={checkingImage} aria-busy={status === 'saving'}>
                  {status === 'saving' ? 'Saving…' : profile ? 'Save changes' : 'Save and finish setup'}
                </button>
              )}
            </div>
            {status === 'saved' && (
              <p role="status" className="account-saved ui-alert ui-success">
                <Icon name="check" />Saved.
              </p>
            )}
          </fieldset>
        </form>
        <aside className="profile-preview" aria-label="Your prescription layout">
          <PrescriptionPaper
            state="template"
            doctor={{
              name: form.name,
              clinic: form.clinic,
              specialization: form.specializationChoice === OTHER_SPECIALIZATION ? form.otherSpecialization : form.specializationChoice,
              registrationNumber: form.registrationNumber,
            }}
            letterheadUrl={letterheadUrl}
            doctorEmail={user.email}
            sections={form.sections.map((section) => ({ ...section, body: '' }))}
          />
          <p className="profile-preview-note"><Icon name="lock" />Visit details are filled from each appointment. Blank sections stay blank until the visit is drafted and reviewed.</p>
        </aside>
      </div>
    </main>
  )
}
