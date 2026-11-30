# ClinScribe UI

## Ink and paper

Use one focal object per page. The landing page pairs a recording slip with a prescription. The dashboard opens a folder awaiting review. Review places the editable text beside its sheet. Use a white header, white navigation and paper-white workspace. Fine rules divide rows. Reserve short shadows for physical sheets and the modal.

| CSS token | Value | Use |
| --- | --- | --- |
| `--page`, `--surface` | #F5F6F4, #FFFFFF | Desk, sheet and controls |
| `--ink`, `--muted`, `--rule` | #1C2230, #545E70, #D8DCE4 | Primary text, secondary text, ruled dividers |
| `--blue`, `--blue-wash` | #23418A, #E9EDF7 | Action, ink stroke, active navigation and processing |
| `--night` | #18233D | Recording backdrop, landing CTA and footer |
| `--check-wash`, `--check-ink`, `--check-mark` | #FFEFC9, #724800, #E3A21A | Missing information, draft check, folder tab |
| `--approved`, `--approved-wash` | #27603F, #E5F1E8 | Approval and successful completion |
| `--red`, `--red-wash` | #9E2B22, #FBE9E6 | Recording live, errors |
| `--sans`, `--serif` | IBM Plex Sans 400/500/600, Source Serif 4 600–700 | Sans for all UI and paper text. Serif for headings and the paper title |
| `--gutter`, `--target`, `--radius` | 16–44px, 44px, 5px | Page inset, control height, control corners |
| `--paper-shadow` | Two short neutral shadows | Square sheet with a 2–4px second edge |

Local Latin fonts. Body 16px/1.5, small text 14–15px, h1 32–48px, h2 24–34px, h3 22px. Use 4, 8, 12, 16, 24, 32 and 48px spacing. Set the whole headline in ink. Exclude gradients, glow, glass, blurred blobs, teal/mint, cream/terracotta, purple, pastel section backgrounds, decorative badges, tracked uppercase labels, decorative handwriting, testimonials, marketing statistics, registration marks and compliance claims.

Desktop starts at 1024px, tablet at 640px. At smaller widths use a single column. Verify at 320px, 390px, 768px and 1440px, with long names/emails, keyboard navigation, zoom and reduced motion. Let controls and headings wrap. Give body paragraphs a readable measure of roughly 65 characters.

## Shared components

Named imports from `src/ui/index.ts` using a relative path with the extension. CSS is already loaded by `src/main.tsx` through `src/styles.css`. Each screen supplies its own single `main` and h1. Use `main.ui-page` for the wide workspace (88rem max), ordinary main for forms (52rem max).

| Export | Props and behavior |
| --- | --- |
| `Logo` | `inverse?: boolean`. Inline SVG pen and wordmark. Use inverse on navy. Wrap in a router link on public pages. On Recording it stands alone. |
| `Icon` | `name: IconName, size?: number` (20px default). Decorative inline stroke. Names: dashboard, visits, patients, prescription, settings, logout, menu, plus, back, next, search, lock, check, warning, clock, refresh, download, share, mic, pause, play, close. Give icon-only buttons an accessible name. |
| `InkWave` | `active?: boolean`. Elastic-width blue pen stroke for the hero recording slip, recording strip and processing. Set active only while recording or processing. Pause and reduced motion leave it still. It represents activity, never measured volume or consent. Keep every paper preview free of waveforms. |
| `StatusChip` | `status: AppointmentStatus`. Supply `appointmentStatus(appointment)`. Not recorded for awaiting_recording, Processing · Transcript saved for transcript_saved, Processing for drafting, Draft for draft_ready, Draft · Needs approval again for edited_after_approval, Approved for approved, Failed for draft_failed. Icons and text carry meaning together. |
| `PrescriptionPaper` | `state: 'draft' / 'approved' / 'template'`, `doctor: Partial<PrintedDoctor>`, `sections: readonly PrescriptionSection[]`. Optional strings `date` (already formatted), `patientName`, `patientEmail`, `doctorEmail`, `letterheadUrl`. Renders a visible “Prescription preview” caption, letterhead when available, Doctor details, state mark, required visit details and ordered sections. Blank bodies retain a line. Template has no state mark. Use at most one rotated Approved stamp per screen. |
| `Dialog` | `open: boolean, title: string, onDismiss: () => void, children: ReactNode`. Controlled native modal with labelled heading, browser focus containment and Escape dismissal. Caller closes via state and supplies both action buttons. Put the safer action first. Let the original trigger regain focus. |
| `Tabs` | `label: string, tabs: {id: string, label: string, panel: ReactNode}[], selected: string, onSelect: (id: string) => void`. Use stable IDs and a valid selected ID. Panels stay mounted. Arrow keys, Home and End move selection and focus. Mount Doctor-only data inside the Doctor gate. |
| `DoctorShell` | `email, signOutError: string`, optional `doctorName`, `onSignOut: () => void`, children. Gate owns it. Desktop 64px top bar, initials and identity, 216px sidebar, bottom Sign out. Tablet and phone use a labelled Menu disclosure. First setup shows identity and Sign out. Recording occupies the whole viewport. |
| `PatientShell` | Same required props as DoctorShell. Mobile-first white column up to 52rem, logo and Sign out at the top, account email beneath. PatientGate supplies it. |

**HTML and CSS contracts**

| Element / class | Usage |
| --- | --- |
| `button`, `a.ui-button` | Primary. Add `ui-button-secondary` for outline, `ui-button-quiet` for text. Wrap actions in `ui-actions`. Use links for destinations, buttons for operations. Use native disabled on busy or unavailable actions. |
| `ui-field`, `ui-hint`, `ui-missing` | Group a visible label, native input/select/textarea, hint and field error. Connect IDs with htmlFor and aria-describedby. Set aria-invalid on validation failure. Highlight only truly blank editable content and explain “Left blank for your review”. Required prescription metadata uses dt/dd. |
| `label.ui-choice` | Native checkbox or radio inside the full clickable label. Use fieldset and legend for groups. Touch controls at least 44px high, adjacent actions 8px apart. |
| `ui-card`, `ui-list`, `ui-table`, `ui-table-wrap` | Flat grouped form/surface, ruled list, semantic table with scoped headers, overflow wrapper. At phone widths prefer labelled stacked rows with a real link and visible status. |
| `ui-alert` + `ui-info / ui-warning / ui-error / ui-success` | Message with a coloured rule. Use role=alert for actionable failures and role=status for progress/saved feedback. Include a retry or return action where available. |
| `ui-empty`, `ui-loading` | Empty region with reason and next action. A short named loading message with role=status. Retain the last successful list on refresh failure. |
| `ol.ui-steps` | Ordered list of named steps. Set aria-current=step on the active li, mark completed steps with a check and accessible text. Progress reflects actual state. |
| `ui-tabs`, `ui-dialog`, `ui-chip`, `ui-paper-preview` | Applied by the respective components. Scope part-specific layout to the page root. Shared focus is a 3px blue outline with white separation. |

## Pages and states

**Public landing** · White nav with Logo, How it works, For doctors, For patients, Patient Login and Doctor Sign Up. On desktop give the headline an uninterrupted measure and two lines, “Talk to your patient.” / “ClinScribe writes the draft.” Size type to the available column. If the text and art compete, place art below. Subhead “You review and approve every draft before your patient sees it.” Doctor Sign Up and Sign in open Doctor email-code sign-in. Patient Login opens Patient sign-in. Beside the text, offset a recording slip with two neutral speech bubbles and InkWave behind a readable paper marked “Needs your check”. Use fictional Dr Mira Sen, Riverleaf Clinic and Anaya Roy only in public examples. Keep examples separate from account data.

Below, give each section 64–96px desktop or 32–48px phone vertical breathing room. Use three unequal Record, Review, Share fragments (consent, blank field, approved download), “Typing takes time away from the visit”, doctor benefits with letterhead and section detail, patient benefits with a phone-sized visit list, then Consent and privacy. State that the Doctor asks before recording, only the Doctor sees the Transcript, and audio is deleted after successful transcription. Finish with a solid navy “Ready for your next visit?” CTA and footer links. Tablet moves the art below the heading and wraps navigation. Phone keeps both entry points visible, allows natural line breaks and stacks the story.

**Sign-in and missing route** · Desktop/tablet center a form up to 28rem below the logo. Phone uses full width with 16px inset. Doctor and Patient share the email and six-digit-code flow. Patient uses the email given at the Appointment. Preserve the current verified-session Continue decision and Sign out, code sent/resent, loading, wrong/expired code, change email, resend, sample notice, disabled and error states. Keep “Page not found” with “Go to the start” on the same simple layout.

**Setup and Settings** · Desktop shows a 3-step form beside a template preview. Tablet puts the preview below its fields. Phone uses a compact step indicator and stacked actions. Step 1 takes name, specialization including a custom choice, clinic/hospital and required medical registration number. Display signed-in email. Step 2 offers Hindi + English or English and “Output is always in English.” Step 3 takes a PNG/JPEG letterhead and ordered optional/custom sections. Preview Date, Patient name, Patient email and Doctor email as locked labels and values. Support image checking, invalid file, upload/save failures, saving and saved confirmation. Keep entries when stepping back. Settings opens on the saved profile, groups the same fields under Profile, Spoken language and Prescription, and preserves the existing save flow.

**Dashboard** · Date and greeting from the clock and Doctor profile, “+ New Appointment” aligned right. Put the newest Draft needing review in a folder with blue spine, patient and time, Review draft and a layered sheet. If none need review, say so and link to Visits. Below, “Today’s visits”, Search visits, initials, patient, time, clinic when available and chip. Desktop places folder and preview side by side. Tablet stacks the header/actions if needed. Phone puts review action before preview and uses visit rows. Counts and optional notifications must derive from real list results.

**Visits, Patients and Prescriptions** · Compute all three from the signed-in Doctor’s data.listAppointments(). Visits is newest first with date/time and search. Preserve refresh during drafting. Open Recording for awaiting_recording and Review otherwise. Patients groups visits by normalized patient email and links to the relevant visit. Prescriptions lists visits with prescription content and a link to review the current version. Use the same heading/search/table on desktop, reduced columns on tablet, stacked rows on phone. Show list loading, error and retry, first-use empty with New Appointment, and filtered empty with Clear search. The approved Doctor snapshot supplies historical clinic when available. Avoid guessing a historical clinic from a changed profile.

**New Appointment** · Desktop/tablet single form (36rem reading width), phone full width. Patient name, patient email, spoken language, existing email confirmation and recording consent. Keep both checkboxes and their exact wording. Editing email resets both. Start Session creates the appointment using the existing handler. Starting capture remains a separate deliberate action. Keep disabled, creating, invalid name/email, changed-account and uncertain-save recovery.

**Recording** · Full navy viewport, standalone inverse Logo, patient/date when available from the loaded appointment. One live Recording indicator, large tabular timer in Plex Sans, a long white ruled slip holding the blue InkWave, then Pause/Resume, End Session and Cancel. The slip ends in a straight stroke. Keep patient names in ordinary type. Desktop puts actions on one row. Tablet lets actions wrap. Phone shrinks the timer and uses stacked or wrapped 44px controls. Keep the tab-only audio and phone warnings verbatim. Show idle, requesting permission, live, paused, interrupted, permission denied with Retry and Cancel, and existing discard/leave choices. Retain missing, closed and load-failed appointment exits.

**Transcription and drafting** · Desktop/tablet center a readable progress sheet. Phone uses full width with the next action below the message. Show Transcribing → Writing draft → Ready, advancing only on confirmed transitions. C owns the audio and transcript handoff. B owns the saved transcript, Write the Draft, background wait, failed/stale run, Retry and Ready. Explain that the appointment is saved and the patient cannot see the Draft. Distinguish retained audio on failed transcription from a successfully saved Transcript. Preserve stopping, deletion confirmation, navigation blockers and the sample-mode notice. Never imply that a saved Transcript already has a running Draft.

**Review and transcript** · Breadcrumb Visits / patient, “Review visit”, status chip, Save Draft and Approve. Keep the AI disclosure and complete medicine-name/dose warning above the editable content. Tabs “Visit summary” and “Transcript · Doctor only”. Desktop uses two roughly equal columns, form then live HTML preview with the same unsaved text. Tablet stacks at widths that cannot comfortably fit two 22rem columns. Phone shows actions, form, summaries and preview in reading order. Keep locked metadata, ordered editable sections, existing add/remove conditions, distinct Patient and Doctor summaries, blank highlighting and multiline text. Speaker numbers come from the Transcript. Preserve timestamps and speaker labels without inferring roles. Include transcript loading, empty, failure and retry, and existing saving, conflict, dirty leave, unknown-save and recheck states. Keep stale-state warnings ahead of claims about release.

**Approval and approved visit** · Approve opens Dialog. State that Approval makes this prescription and patient summary visible to the named patient at their email. “Go back and review” dismisses. “Approve and share” calls the existing save/build/upload/approve sequence once. Keep pending/error and retry behavior. Only after confirmed release show “Approved · Shared with patient”, visit date, compact details, approved PDF preview, Download PDF and Share. Desktop gives the PDF the wider column. Tablet puts actions above preview. Phone stacks details, preview and full-width actions. Use the stored PDF and approvedDoctor snapshot. When embedding is unavailable provide download. Share uses file-capable Web Share with download fallback. User cancellation ends the share attempt. ClinScribe sends no message. Preserve editing after Approval and the warning that a saved edit hides the prescription until Approval again.

**Patient visits and details** · At phone width follow the white single column, “Your visits”, dated rows, Doctor and chevron. Tablet and desktop center the column with more whitespace. Only patient-list-prescriptions supplies the list. Its current rows provide date and Doctor name. Clinic and patient name are available on the approved detail response. Display those where available. Empty explains “Visits appear here after your doctor approves them” and how to check the sign-in email. Keep loading, failed/retry and verified-session redirects.

Details begin with a back link, “Visit details”, date, approved Doctor and clinic. Use “What happened” for patientSummary, “Problems discussed” for Symptoms and Diagnosis, “Next steps” for Tests, Advice and Follow-up. Copy approved bodies verbatim by section ID and retain blanks. Show all approved sections, including Medicines and custom sections, on PrescriptionPaper. Use only the approved detail fields for the header when the patient lacks a letterhead image. Follow with Download PDF and “Drafted with AI and approved by the doctor.” Keep unavailable/correction, preparing, error and reload states. Only patient-get-prescription-pdf supplies the file.

## Page-builder ownership

Paths below are relative to the repo root. Brace lists expand to the named files only. Each part imports its single stylesheet from its own screen modules and scopes rules to its page classes. Reuse existing handlers, effects, guards, blockers, live regions, disabled conditions and safety copy. Shared UI, routes, gates, data, contracts, PDF generation, capture and provider code are frozen.

| Part | Editable TSX files | Sole CSS file |
| --- | --- | --- |
| A · Landing, both sign-ins, missing route | `src/screens/{Home,NotFound,EmailSignInScreen}.tsx`, `src/screens/doctor/SignInScreen.tsx`, `src/screens/patient/SignInScreen.tsx` | `src/screens/public.css` (new) |
| B · Review, Approval dialog, approved visit, drafting progress, transcript, download/share | `src/screens/doctor/ReviewScreen.tsx`, `src/screens/doctor/review/{PrescriptionEditor,AddSection,DraftProgress,TranscriptPanel,ApprovalDialog,ApprovedVisit}.tsx` (last two may be created), `src/pdf/PrescriptionDownload.tsx` (markup only, wrap share in ApprovedVisit) | `src/screens/doctor/review/review.css` |
| C · Dashboard, visits, new appointment, recording, transcription, patients, prescriptions | `src/screens/doctor/{DashboardScreen,AppointmentListScreen,NewAppointmentScreen,RecordingScreen,PatientsScreen,PrescriptionsScreen}.tsx`, `src/recorder/Recorder.tsx`, `src/transcription/TranscriptionStep.tsx` | `src/screens/doctor/visits.css` (new) |
| D · Setup, settings, patient visits and details | `src/screens/doctor/{SetupScreen,SettingsScreen}.tsx`, `src/screens/doctor/setup/{LetterheadField,SectionsField}.tsx`, `src/screens/patient/{PrescriptionListScreen,PrescriptionDetailsScreen}.tsx` | `src/screens/profile-portal.css` (new) |
