import { Link } from 'react-router'
import { paths } from '../routes.ts'
import { Icon, InkWave, Logo } from '../ui/index.ts'
import './public.css'

/** Public examples are fictional and never use the signed-in account's data. */
function ExamplePaper({ editable = false }: { editable?: boolean }) {
  return (
    <figure className="public-paper">
      <figcaption>Example prescription preview</figcaption>
      <div className="public-paper-heading">
        <div><strong>Riverleaf Clinic</strong><span>Dr Mira Sen</span></div>
        <span className="public-check"><Icon name="warning" size={16} />Needs your check</span>
      </div>
      <h3>Prescription</h3>
      <dl className="public-paper-patient"><div><dt>Patient</dt><dd>Anaya Roy</dd></div><div><dt>Date</dt><dd>29 Nov 2026</dd></div></dl>
      <div className="public-paper-section"><strong>Symptoms</strong><p className={editable ? 'public-example-field' : undefined}>Symptom as described by the patient</p></div>
      <div className="public-paper-section"><strong>Diagnosis</strong><p className="public-blank">Left blank for your review</p></div>
      <div className="public-paper-section"><strong>Advice</strong><p>Advice discussed during the visit</p></div>
      <p className="public-paper-note">AI-written draft · Doctor review required</p>
    </figure>
  )
}

function RecordingSlip({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`public-recording-slip${compact ? ' public-recording-compact' : ''}`}>
      <div className="public-slip-bar"><span><Icon name="mic" size={16} />Example recording</span><span>02:14</span></div>
      {!compact && <div className="public-conversation"><p>“Aaj kaisa lag raha hai?”</p><p>“Can we go through it together?”</p></div>}
      <InkWave />
    </div>
  )
}

export function Home() {
  return (
    <div className="public-home">
      <a className="public-skip" href="#main-content">Skip to content</a>
      <header className="public-header">
        <Link className="public-brand" to={paths.home}><Logo /></Link>
        <nav className="public-section-nav" aria-label="About ClinScribe"><a href="#how-it-works">How it works</a><a href="#for-doctors">For doctors</a><a href="#for-patients">For patients</a></nav>
        <nav className="public-entry" aria-label="Sign in"><Link className="ui-button ui-button-secondary" to={paths.patientSignIn}>Patient Login</Link><Link className="ui-button" to={paths.doctorSignIn}>Doctor Sign Up</Link></nav>
      </header>
      <main id="main-content" className="public-main">
        <section className="public-hero" aria-labelledby="hero-heading">
          <div className="public-hero-copy">
            <h1 id="hero-heading"><span>Talk to your patient.</span><span>ClinScribe writes the draft.</span></h1>
            <p className="public-lead">You review and approve every draft before your patient sees it.</p>
            <div className="ui-actions public-hero-actions"><Link className="ui-button" to={paths.doctorSignIn}>Doctor Sign Up<Icon name="next" /></Link><Link className="ui-button ui-button-quiet" to={paths.doctorSignIn}>Sign in</Link></div>
            <p className="public-hero-note">Your conversation. Your words. Your approval.</p>
          </div>
          <div className="public-hero-art"><RecordingSlip /><ExamplePaper /></div>
        </section>
        <section id="how-it-works" className="public-section public-how" aria-labelledby="how-heading">
          <h2 id="how-heading">From conversation to prescription.</h2>
          <ol className="public-story">
            <li className="public-story-record"><div className="public-step-title"><span>1</span><h3>Record</h3></div><p>Ask for consent, then record the visit.</p><div className="public-fragment"><RecordingSlip compact /><p className="public-consent"><Icon name="check" />Patient agreed to recording</p></div></li>
            <li className="public-story-review"><div className="public-step-title"><span>2</span><h3>Review</h3></div><p>Check the draft. Add what is missing.</p><div className="public-fragment public-review-fragment"><strong>Symptoms</strong><p>Symptom as described by the patient</p><strong>Diagnosis</strong><p className="public-blank">Left blank for your review</p></div></li>
            <li className="public-story-share"><div className="public-step-title"><span>3</span><h3>Share</h3></div><p>Your patient can open the approved copy.</p><div className="public-fragment public-share-fragment"><span className="public-approved">Approved</span><strong>Riverleaf Clinic</strong><p>Dr Mira Sen</p><p className="public-share-patient">Anaya Roy</p><span className="public-download-example"><Icon name="download" />Download PDF</span><small>Drafted with AI and approved by the doctor.</small></div></li>
          </ol>
        </section>
        <section className="public-section public-typing" aria-labelledby="typing-heading"><h2 id="typing-heading">Typing takes time away from the visit.</h2><p className="public-lead">Capture the conversation, then edit the draft in your own words.</p><p>ClinScribe brings the visit into your usual prescription sections. Missing information stays blank for you to check.</p></section>
        <section id="for-doctors" className="public-section public-doctors" aria-labelledby="doctors-heading">
          <div className="public-benefit-copy"><h2 id="doctors-heading">For doctors</h2><p className="public-lead">Your letterhead.<br />Your way of working.</p><p>Keep your clinic letterhead and choose the sections you use. Speak in Hindi + English or English; the draft is always in English.</p><Link className="public-text-link" to={paths.doctorSignIn}>Set up your prescription<Icon name="next" /></Link></div>
          <div className="public-doctor-example"><ExamplePaper editable /><p className="public-doctor-reminder"><Icon name="warning" />Check medicine names and doses before approval.</p></div>
        </section>
        <section id="for-patients" className="public-section public-patients" aria-labelledby="patients-heading">
          <div className="public-benefit-copy"><h2 id="patients-heading">For patients</h2><p className="public-lead">What your doctor approved,<br />in one place.</p><p>Sign in with the email you gave at your appointment. Read your visit summary and download your prescription after your doctor approves it.</p><Link className="public-text-link" to={paths.patientSignIn}>Open your visits<Icon name="next" /></Link></div>
          <figure className="public-phone-example"><figcaption>Example patient view</figcaption><div className="public-phone"><div className="public-phone-speaker" aria-hidden="true" /><Logo /><h3>Your visits</h3><div className="public-phone-visit"><Icon name="prescription" size={24} /><div><strong>29 Nov 2026</strong><span>Dr Mira Sen</span><span>Riverleaf Clinic</span></div><Icon name="next" /></div><p className="public-phone-note"><Icon name="check" />Approved by your doctor</p><p>Open a visit to read your summary and prescription.</p></div></figure>
        </section>
        <section id="consent-and-privacy" className="public-section public-privacy" aria-labelledby="privacy-heading"><div><h2 id="privacy-heading">Consent and privacy</h2><p>A clear boundary at every step.</p></div><ul><li><Icon name="mic" /><span>Your doctor asks before recording.</span></li><li><Icon name="lock" /><span>Only the doctor can see the transcript.</span></li><li><Icon name="check" /><span>Audio is deleted after successful transcription.</span></li><li><Icon name="prescription" /><span>You see the prescription only after your doctor approves it.</span></li></ul></section>
        <section className="public-final-cta" aria-labelledby="ready-heading"><h2 id="ready-heading">Ready for your next visit?</h2><p>Bring the conversation back to the centre of care.</p><Link className="ui-button" to={paths.doctorSignIn}>Doctor Sign Up<Icon name="next" /></Link></section>
      </main>
      <footer className="public-footer"><Link className="public-brand" to={paths.home}><Logo inverse /></Link><p>Made for the conversation.</p><nav aria-label="Footer"><Link to={paths.doctorSignIn}>Sign in</Link><Link to={paths.patientSignIn}>Patient Login</Link><a href="#consent-and-privacy">Consent and privacy</a></nav></footer>
    </div>
  )
}
