# ClinScribe MVP spec

Status: ready-for-agent

**Approval:** the user approved the plan on 2026-11-29 and asked for it to be split for parallel sessions. Build through the tickets in `issues/`, following `parallel-plan.md`.

## Problem Statement

Doctors in bigger Indian cities who see many patients type their prescriptions by hand. It takes time during each visit and is hard to sustain at high patient volume. Patients, in turn, need an easy way to get back to what their doctor wrote.

## Solution

ClinScribe records the conversation between a Doctor and a Patient during an Appointment. After recording, it produces a Draft: a Prescription in the Doctor's own layout, a Doctor summary and a Patient summary. The Doctor edits the Draft in editable fields and gives Approval. Only then can the Patient see the Prescription and Patient summary, after logging in with a one-time code sent to the email they gave at the Appointment. The Doctor can download the PDF and share it themselves.

## User Stories

### Doctor: account and setup

1. As a new Doctor, I want to sign in with a one-time code emailed to me and continue to setup, so that I can start using ClinScribe.
2. As a returning Doctor, I want the same email-and-code screen to take me to my Appointments when I have a saved profile.
3. As a Doctor, I want to enter my name during first-time setup, so that it appears with my Prescriptions.
4. As a Doctor, I want to pick my specialization from a list, so that setup is quick.
5. As a Doctor, I want to type my own specialization under "Other", so that I am not limited to the list.
6. As a Doctor, I want to enter my hospital or clinic, so that Patients know where they were seen.
7. As a Doctor, I want to enter my medical registration number, so that it is part of my profile.
8. As a Doctor, I want to upload my Letterhead image, so that Prescriptions look like mine.
9. As a Doctor, I want to choose my usual spoken language ("Hindi + English" or "English"), so that transcription suits my Appointments.

### Doctor: Prescription sections

10. As a Doctor, I want the date, patient name, patient email and doctor email always included, so that no Prescription lacks the essentials.
11. As a Doctor, I want to choose among symptoms, history, vitals, diagnosis, medicines, tests, advice and follow-up, so that the Prescription matches how I write.
12. As a Doctor, I want to add custom Sections, so that I can record things the standard list lacks.
13. As a Doctor, I want to remove Sections that are not required, so that my Prescriptions stay relevant.

### Doctor: Appointment and Recording

14. As a Doctor, I want to see a list of my Appointments, so that I can find one again.
15. As a Doctor, I want to press "+" and choose "Create New Appointment", so that I can start quickly.
16. As a Doctor, I want to enter the Patient's name and email, so that the Prescription reaches the right person.
17. As a Doctor, I want to confirm the email is correct before starting, so that a typo does not expose a Prescription to someone else.
18. As a Doctor, I want to confirm that the Patient agreed to recording, so that I never record without that confirmation.
19. As a Doctor, I want to record with my laptop or phone microphone, so that I need no extra equipment.
20. As a Doctor, I want to pause and resume a Recording, so that I can leave out interruptions.
21. As a Doctor, I want to speak in Hindi with some English, or only English, so that I can talk as I normally do.

### Doctor: processing and review

22. As a Doctor, I want the Transcript split by speaker, so that I can follow who said what.
23. As a Doctor, I want a Draft Prescription filled into my Sections, so that I do not type it from scratch.
24. As a Doctor, I want all output in English even when the Appointment was mostly in Hindi, so that my documents are consistent.
25. As a Doctor, I want information that was never said left blank, so that nothing is invented.
26. As a Doctor, I want a Doctor summary of what happened and what problems the Patient had, so that I can recall the Appointment quickly.
27. As a Doctor, I want a Patient summary, so that the Patient has a short account of the Appointment.
28. As a Doctor, I want to retry if processing fails, so that I do not lose the Appointment.
29. As a Doctor, I want to delete the audio of a failed attempt, so that I control what is kept.
30. As a Doctor, I want audio deleted after successful transcription, so that ClinScribe does not hold it longer than needed.
31. As a Doctor, I want to change or add anything in editable fields, so that the Prescription says what I intend.
32. As a Doctor, I want to check the Transcript while reviewing, so that I can verify medicine names, doses and instructions.
33. As a Doctor, I want only myself to see the Transcript, so that the raw conversation is not released.

### Doctor: Approval and sharing

34. As a Doctor, I want to give Approval explicitly, so that nothing reaches the Patient unchecked.
35. As a Doctor, I want a PDF created from the approved Prescription with my Letterhead on top, so that I have a document to hand over.
36. As a Doctor, I want to download the PDF, so that I can share it myself.
37. As a Doctor, I want corrections to need Approval again, so that changed content is never released unchecked.

### Patient

38. As a Patient, I want to log in with the email I gave at my Appointment, so that I can find my Prescriptions.
39. As a Patient, I want a one-time code sent to that email, so that I need no password and no SMS.
40. As a first-time Patient, I want that code login to work without signing up beforehand, so that access is easy.
41. As a Patient, I want a list of my approved Prescriptions, so that I can find the Appointment I need.
42. As a Patient, I want to see the Doctor's name with each Prescription, so that I know who wrote it.
43. As a Patient, I want to open a Prescription and read it with the Patient summary, so that I understand what happened and what to do.
44. As a Patient, I want to download the Prescription PDF, so that I can keep it or show it to someone.
45. As a Patient, I want nobody logged in with a different email to read my Prescriptions, so that my health information is not exposed.
46. As a Patient, I want unapproved Drafts hidden, so that I never act on unchecked content.

## Implementation Decisions

### Platform

- Vite and React for the frontend.
- Appwrite for authentication, data, file storage and server functions.
- Doctors and Patients sign in with Appwrite email one-time codes.

### Screens

- Doctor: sign-in, setup, Appointment list, new Appointment, Recording, and review and Approval.
- Patient: sign-in, Prescription list, Prescription details.
- Hosting: Appwrite Sites, static build with an `index.html` SPA fallback; see `docs/appwrite-sites.md`.

### Transcription

- Deepgram Nova-3 on the finished Recording. No live transcript.
- Model `nova-3`, with language `multi` for "Hindi + English" and `en` for "English".
- Speaker labels use the latest diarization model.
- Every request opts out of Deepgram's model improvement program (`mip_opt_out=true`).

### Draft writing

- Sarvam `sarvam-105b`, in one request, with reasoning on low and temperature 0.2. The output follows the Doctor's Sections.
- No strict structured output: with it, Sarvam's Drafts were unusable. The server checks the shape instead.
- It produces the Prescription fields, the Doctor summary and the Patient summary.
- It writes in English, leaves missing information blank, and infers which numbered speaker is the Doctor.
- A correct shape does not make the medical content correct. Tests showed omissions, including from the Patient summary, so the Doctor's review is required.
- Drafting can take over a minute, so it runs in the background. The Appointment records that it is running, finished or failed, and the Doctor can retry. Some runs return no Draft.
- Chosen over Groq on 2026-11-29. See decision record 0004.

### AI disclosure

- The Doctor sees an unapproved Draft labelled as written by AI and needing a check.
- The Prescription PDF and the Patient's view say that the Prescription was drafted with AI and approved by the Doctor. Sarvam's terms ask for a clear AI disclosure.

### Email sign-in and session entry

- New and returning Doctors share one email-and-code screen; a missing profile leads to setup, otherwise to Appointments. Patients use the same two-step flow.
- Sending a code creates an account when needed. Wrong or expired codes show an error; users can resend or change email. There is no separate sign-up form.
- When someone is already signed in, show their email and require an explicit Continue as Doctor/Patient or Sign out. Protected routes require that entry choice for the current user in this tab, so a Patient cannot drift into Doctor setup and a Doctor cannot drift into Patient screens. This is navigation intent, not an account role. Whether one email may have both roles remains undecided.
- Enable only Appwrite email-code authentication for the app.

### Server-side rules

- Every Doctor and Patient operation refuses a caller whose email is not verified.
- The server functions are the main boundary for drafting and for Patient access.
- A Patient's reads go through a function that matches the logged-in, verified email. It returns only approved Prescriptions and Patient summaries. PDF downloads pass the same check.
- Patients get no direct read access to stored records or files. They never receive the Transcript, Doctor summary or Draft.
- Approval goes through a server function. A Doctor can approve only their own Appointments.
- Any edit after Approval removes the approved state, and the edited content needs Approval again. Edits must go through a path where the server enforces this, so edited content is never released as approved.
- Long-lived provider API keys stay server-side.
- Sarvam is called from a server function through its chat completions API, with the key in the `api-subscription-key` header.

### Approval and PDF

- The PDF is generated in the browser with the Letterhead on top and the Sections below, then stored in Appwrite Storage on Approval.
- A correction needs Approval again (see Server-side rules).
- Sharing means the Doctor downloads the PDF and sends it. ClinScribe does not send it.

### Choices settled with the tickets

- The Doctor enters the patient name when creating the Appointment.
- During a correction the Patient cannot see the Prescription until it is approved again.
- Audio from a failed attempt stays only in the open browser tab until a retry succeeds or the Doctor deletes it. Closing or refreshing the tab loses it.
- Spoken language starts as the Doctor's usual choice and can be changed per Appointment.
- The medical registration number is printed on the Prescription.

### Proposed, to confirm before or during the first technical test

- A server function issues a short-lived Deepgram token, and the browser sends audio straight to Deepgram. Browser upload with this token is not verified.
- Medicine-name hints (Deepgram keyterms) may be added. Their source is undecided.

## Testing Decisions

The user chose one automated test point: **requests to the server functions**, with Deepgram, Sarvam and Appwrite data and storage replaced by fakes.

A good test sends a request as a particular caller and checks what comes back and what visibly changed. It does not check how the function works inside.

Behaviour to cover:

- A Patient gets only approved Prescriptions and Patient summaries matching their verified email.
- An unverified or logged-out caller gets nothing.
- Another Patient's email gets nothing, including when asking for a specific Prescription or PDF by its identifier.
- Drafts, Transcripts and Doctor summaries never appear in a Patient response.
- A corrected, not yet re-approved version is never returned as approved.
- Drafting follows the Doctor's Sections, keeps blank fields blank, and returns a clear retryable failure when the AI service errors, hits its limit or returns unusable output.
- No response exposes a long-lived provider key.
- Only the Appointment's own Doctor can give Approval or edit its Prescription.
- Editing after Approval removes the approved state.
- If the proposed token function is adopted: only a signed-in Doctor gets a transcription token.

Fakes cannot show whether the AI writes accurate content. A test that a fake's blank stays blank only checks that our code adds nothing.

**Manual checks (outside the automated test point):** screens and setup; consent and email confirmation; microphone, pause and resume; browser upload to Deepgram, including the `mip_opt_out` setting and language choice; audio deletion and retry; PDF layout and Letterhead; Appwrite email login; and the real Appwrite permissions, confirming a Patient cannot read records or files directly.

**Prior art:** none. The project has no code or tests yet.

### First technical test, before building around the AI services

(Run in ticket 02. It led to replacing Groq; see decision record 0004.)

Run a made-up 3-5 minute Hindi-English visit through Nova-3 and then Groq. Check medicine names, speaker roles, missing or invented details, Hindi output script, time taken, total tokens used and browser upload to Deepgram. A short pass does not prove 15-minute Appointments work. Also check file size and length limits for a full Appointment.

## Out of Scope

- Wispr Flow, both API voice editing and the desktop-app demo. The user calls it a nice extra, not a core feature.
- Sending Prescriptions by email or messaging
- SMS codes
- Copying the layout of an uploaded PDF
- Live transcription
- Output in languages other than English
- Verifying a Doctor's medical registration
- Any claim of privacy-law compliance. The demo uses made-up consultations only.

## Further Notes

- Built for the "India Runs on Voice" hackathon (Scaler x Wispr Flow, on HackOS). The recording target was 15 minutes. On 2026-11-29 the user said normal visits are 30–35 minutes; no long Recording has been tested.
- Deleting ClinScribe's copy of audio does not by itself delete copies held by AI providers.
- Some providers restrict clinical use. Check provider terms before any real-world use.
- Decision records 0001 (Letterhead plus Sections), 0002 (Patient access through a function) 0003 (transcribe after recording) and 0004 (draft with Sarvam in the background) apply.

### Open items

- [ ] Exact submission deadline from HackOS. The public page, read 29 Nov 2026, showed the build due 29 Nov with no hour (registration closed 27 Nov). A search summary showed 30 Nov.
- [ ] Round 2 problem statement, whether ClinScribe fits it, and its deliverables and any Wispr requirement.
- [ ] In the Sarvam dashboard: opt out of model training and set data retention to zero (the account owner).
- [ ] How often a real Draft fails or omits something. Only typed, made-up Transcripts have been tried.
- [ ] Deepgram and Sarvam API keys, kept in a local environment file only.
- [ ] Amount of any Deepgram price effect from opting out of model improvement.

### Details not yet decided

- Whether one email can be both a Doctor and a Patient
- How long Transcripts are kept
