# ClinScribe

ClinScribe reduces a doctor's typing. It records a visit, drafts the doctor's prescription from the conversation, and lets the doctor edit and approve it before the patient can see it. It is aimed at doctors in India and is being built for the "India Runs on Voice" hackathon (Scaler x Wispr Flow, on HackOS).

## Current state

The user approved the plan on 2026-11-29. Ticket 01 built the foundation and shared contracts. Tickets 03-11 are merged; open boxes and follow-ups are in each ticket's comments. Build only the ticket the user assigns you, from `.scratch/clinscribe/issues/`.

## Parallel work rules

Full runbook: `.scratch/clinscribe/parallel-plan.md`.

- Ticket 01 runs before any other app ticket. Ticket 02 may run beside it.
- Work only on your assigned ticket, in your own worktree. Do not pick or claim tickets.
- After ticket 01, only the integrator session changes shared definitions and contracts, Appwrite config, `package.json`, the lockfile, this file, and the shared Appwrite project. Otherwise, note the needed change under `## Comments` in your ticket.
- Only the integrator merges into `main` and deploys. Do not push unless the user asks.
- Never print or commit secret values or audio.

## Commands

Needs Node 22.18 or later, which runs `.ts` files directly; relative imports keep their `.ts` extension.

| Command | What it does |
| --- | --- |
| `npm install` | Once in each worktree |
| `VITE_USE_SAMPLE_DATA=true npm run dev` | The app on made-up data, no Appwrite project or keys |
| `npm run dev` | The app against the Appwrite project in `.env` |
| `npm test` | Server function tests. One file: `npx vitest run <path>` |
| `npm run typecheck` | App, functions and scripts |
| `npm run check` | Typecheck, tests and function bundles. Run before committing |
| `npm run appwrite:provision` | Integrator only: create or update the Appwrite project from `appwrite/schema.ts` |
| `npm run appwrite:deploy` | Integrator only, from `main`: build and upload the functions and their keys |

## Folders by ticket

Add new files inside your own folders. A screen's helpers and CSS go in a subfolder or file beside it.

| Ticket | Owns |
| --- | --- |
| 03 Doctor setup | `src/screens/doctor/`: `SignInScreen`, `SetupScreen`, `DoctorGate` |
| 04 Recorder | `src/recorder/` |
| 05 Draft function | `functions/doctor-api/operations/create-draft*` |
| 06 Appointments | `src/screens/doctor/`: `AppointmentListScreen`, `NewAppointmentScreen`; `functions/doctor-api/operations/create-appointment*` |
| 07 Transcription | `src/transcription/`; `src/screens/doctor/RecordingScreen.tsx`; `functions/doctor-api/operations/{transcription-token,save-transcript}*` |
| 08 Approval and edit | `functions/doctor-api/operations/{edit-prescription,approve-prescription}*` |
| 09 Review screen | `src/screens/doctor/ReviewScreen.tsx` |
| 10 PDF | `src/pdf/` |
| 11 Patient access | `src/screens/patient/`; `functions/patient-api/operations/` |
| Integrator | Everything else, including `shared/`, `appwrite/`, `scripts/`, `src/data/`, `src/router.tsx`, `src/routes.ts`, `functions/_lib/`, `functions/_testing/`, each function's `api.ts` and `main.ts`, and root config |

## How the parts connect

- `shared/` is the one definition of data, rules and contracts, used by the app and the functions. Start at `shared/contracts/operations.ts` for server calls and `shared/pdf.ts` for PDF and Approval.
- Screens reach everything through `data` from `src/data/index.ts` (interface in `types.ts`). Sample mode is an imitation in memory; it proves nothing about the real functions. `shared/sample/data.ts` holds the made-up records.
- "Approved" is never stored. `isReleased()` in `shared/domain/appointment.ts` derives it from `approvedVersion` and `contentVersion`. Use it for every Patient read.
- Change an Appointment only with `ports.tables.updateAppointment(id, expectedContentVersion, changes)`.
- Transcript saves pass `transcript` and `expectedProcessing` to that write: Transcript and Appointment commit together. Drafting also compares `expectedProcessing` when starting or finishing, so a stale run cannot write over a replaced Transcript or a newer run.
- Every Doctor operation on an Appointment starts with `requireOwnAppointment()`.
- Build Deepgram URLs only with `shared/deepgram.ts`.
- Patients see the Doctor details saved at Approval (`approvedDoctor`), never the current profile.
- Letterheads and PDFs share `STORAGE_BUCKET_ID` (`letterheads`, which already exists). The bucket grants signed-in users CREATE only and enables file security. Letterheads have owner-only read/update/delete; PDFs have exactly Doctor-read-only from upload onward. Approval rejects mutable PDFs and never changes file permissions. See `docs/appwrite-storage.md` for the live checks.
- Deepgram and Sarvam HTTP errors are already mapped to failure codes in `functions/_lib/adapters/`. Operations pass them on, and check what a successful reply contains.
- Warnings about losing audio: the recorder (04) covers recording; `TranscriptionStep` (07) covers handoff until release.
- Each operation is one file with a stub test beside it. Replace both. Test by sending requests through `createTestWorld()` in `functions/_testing/harness.ts`; set `world.fakes.drafting.reply` or `world.fakes.deepgram.reply` to fake a provider.
- Drafting runs in the background. Screens start it with `data.startDraft()` and read the result from the Appointment with `appointmentStatus()`; `data.call()` does not accept "create-draft". The operation wraps its work in `runDraft()` from `functions/_lib/draft-run.ts`.

## Not yet proven

The hardening handoff reports a Free Appwrite project with the `letterheads` bucket already created; adding a second bucket was refused with `403 additional_resource_not_allowed`. This hardening session made no live project calls. SDK-mocked tests check transaction requests, storage IDs and permissions; they do not prove Appwrite enforcement. Before relying on the project:

1. **Write safety (integrator):** `updateAppointment` relies on an Appwrite transaction failing its commit when the row changed after the write was staged. Race two edits with the same `baseVersion`, two Approvals with different PDFs for one version, and a Transcript save against drafting start/completion. Confirm only the winning state transition commits, the first Approval stays intact, and a failed save changes neither the Transcript nor the Appointment. Force a Transcript-write/commit failure and check rollback.
2. **Function and storage basics (integrator):** provisioning and deploy succeed; the JWT header and `APPWRITE_FUNCTION_*` variables arrive; the function's scopes cover transactions and reading the Doctor's account preferences (`users.read`); a Doctor profile saves from the browser and reads back unchanged in both the browser and `doctor-api` (it is kept in account preferences, not a table); browser calls and file downloads work. Apply the one-bucket configuration and prove file isolation using `docs/appwrite-storage.md`. No function needs `files.write` now.
3. **Email login (Doctors and Patients):** prove on the live project that email-code sign-in creates a verified session for both new and existing accounts, and that wrong or expired codes fail. Both APIs refuse unverified callers. Check resend, changing email, sign-out and deliberate switching between Doctor and Patient entry points.
4. **Size and time (tickets 05, 10, 11):** a PDF near 5 MB returned as base64 through a function. **Background drafting (integrator):** on a real project, confirm that an asynchronous "create-draft" receives the caller's JWT (Appwrite's open-source code says it does), that the 180-second timeout is allowed on the Free plan, and that `data.startDraft()` sees the run start. `startDraft` in `src/data/appwrite-client.ts` has only been typechecked.
5. **Providers:** on 2026-11-29 the user told the integrator that ticket 02 has passed. Its boxes stay unticked, so passing is not evidence for what they list. The merged "create-draft" has had no real Sarvam call, and its instructions differ from the tested ones. The app's own upload code has not reached real Deepgram, including an upload longer than the 30-second token lifetime. For earlier evidence, read ticket 02's comments, `spikes/ai-check/RESULTS.md` and `docs/adr/0004-draft-with-sarvam-in-the-background.md`. Proven once on 2026-11-29: `DEEPGRAM_GRANT_URL`, with `mip_opt_out=true`, returns a token, and the spike's browser upload with such a token works in headless Chrome. The app's Sarvam adapter made one successful short call.

Appwrite console steps before provisioning: add Web platforms for `localhost` and the deployed site hostname; enable email-code sign-in and disable Email/Password; create an API key that can manage databases, tables, rows, buckets, files and functions; put the `.env.example` names in `.env`.

Doctors and Patients use emailed one-time codes through the same account flow. The browser tab remembers which entry point the user chose; switching entry points requires an explicit Continue action and does not assign an account role. Before hosting or checking a deployed site, read `docs/appwrite-sites.md` for build settings, public variables and live sign-in checks.

## Stack

- Frontend: Vite + React, React Router
- Auth, data, file storage, server functions: Appwrite (TablesDB; two functions, `doctor-api` and `patient-api`)
- Speech-to-text: Deepgram Nova-3, run after recording
- Report writing: Sarvam `sarvam-105b`, run in the background (see `docs/adr/0004-draft-with-sarvam-in-the-background.md`)
- PDF: pdfmake in the browser, with `@fontsource/noto-sans-devanagari` for Hindi text. Tests: Vitest

## Rules that must always hold

- A patient sees nothing until the doctor approves it.
- Only the doctor can see the transcript.
- AI-written text is disclosed: an unapproved Draft is labelled for the doctor, and the PDF and patient view say it was drafted with AI and approved by the doctor.
- Recording starts only after the doctor confirms the patient agreed.
- Audio is deleted after successful transcription.
- All generated output is in English. Missing information stays blank; nothing is invented.
- Every Deepgram request sends `mip_opt_out=true`.
- Long-lived provider API keys stay server-side. Never commit them or paste them into chat.
- The demo uses made-up consultations only. Do not claim privacy-law compliance.

## Agent skills

### Issue tracker

Issues and specs are local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels, unchanged. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.
