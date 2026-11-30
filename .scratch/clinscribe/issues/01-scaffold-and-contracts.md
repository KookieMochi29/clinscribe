# 01: Project foundation and shared contracts

**What to build:** A runnable, empty ClinScribe that other sessions can build on in parallel without editing the same files. It fixes how the parts connect: data, server functions, screens and tests. Run this alone, before any other app ticket.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] No existing file is removed or overwritten: scaffold into a temporary folder and move the app files in, merging `.gitignore`; leave `spikes/` alone
- [x] With the user's go-ahead, the folder is a Git repository created with `git init -b main`, with a first commit that excludes `.env`, `spikes/` and any audio
- [x] A Vite + React app starts, with empty Doctor and Patient routes for every screen in the spec, so later tickets do not edit the router
- [x] All dependencies later tickets need (including Appwrite, PDF creation and the test runner) are installed
- [x] Appwrite collections, file buckets, permissions and an empty stub for every server function are defined as code; connection settings come from environment variables
- [ ] Doctors and Patients cannot write Approval state or Prescriptions directly, and Patients have no direct read access to records or files (defined in `appwrite/schema.ts` and `shared/permissions.ts`; not yet checked against a real project, see Comments)
- [x] Shared definitions cover the Doctor profile, Sections, Appointment states (including edited after Approval) and the Draft structure
- [x] Every server function has an agreed request and response contract, including failures; the caller's identity comes from Appwrite, never from the request body
- [x] The PDF builder has an agreed interface, so review and PDF work can proceed separately, including how Approval receives the stored PDF
- [x] Sample data lets each later ticket run before the tickets around it are finished
- [x] A server function test harness runs, with fakes for Deepgram, Groq and Appwrite data and storage
- [x] `AGENTS.md` records which folders belong to which kind of work, and the commands to run and test the app

## Comments

**2026-11-29, session A.** Built and reviewed. `npm run check` passes (typecheck, 54 tests, both function bundles).

How the boxes were checked:
- Original files: compared with a snapshot taken before the first change. `.gitignore` and `.env.example` only gained lines. `.env` changed during the day, but not by this ticket's sessions.
- App: production build, and every route loaded in headless Chrome on sample data. Home and Recording were also loaded without sample mode.
- Sample data: a script ran create, Transcript, Draft, Approval, Patient view and edit through the browser's sample client.
- Appwrite permissions: **checked in code only.** No Appwrite project exists yet, so nothing here proves Appwrite enforces them. See "Not yet proven" in `AGENTS.md`.

Decisions added after review, for the integrator to check:
- Approval now saves the Doctor's printed details on the Appointment (`approvedDoctor`). Patients see those, so a later profile change cannot alter an approved Prescription. Ticket 08 writes it and ticket 11 reads it.
- A Section in a Prescription must use a standard ID or a `custom-` ID, so an edit cannot add a second "patient-email" field.
- `updateAppointment` is a compare-and-set, so two edits cannot both succeed. Its Appwrite version is unproven (item 1 under "Not yet proven").

Left as they are from review: the browser and server Appwrite code repeat a few small helpers because they use different SDKs; `DraftContent` also types approved content.

Who fixes a failed check: if the Patient email-login attack (item 3) works, the fix is probably to refuse sessions that did not come from an email code. `IdentityPort` and the handler do not expose session details today, and both belong to the integrator. If Deepgram rejects `mip_opt_out=true` on the token URL (item 5), the change is in `shared/deepgram.ts`, also the integrator's. A builder who finds either records it in their ticket.


**2026-11-29, integrator review of commits `db099cd`, `c7494bb`, `fe21090`: PASS.** The permissions box stays unticked until a real Appwrite project exists.

Checked: `npm run check` (54 tests, typecheck, both bundles); a sample-mode production build, with 13 routes (including an unknown one) loaded in headless Chrome; both built functions answer a logged-out request with 401 (given dummy Appwrite settings); no `.env` value in Git history up to `fe21090`, no tracked audio or `.env`; `npm audit --omit=dev` found 0 vulnerabilities; shared contracts, permissions and adapters read against the spec. A clean install of the committed files was checked separately in the builder worktrees.

Not checked: anything against a real Appwrite project.

Integrator follow-ups (no builder action):
- `functions/_lib/adapters/groq.ts` reports HTTP 413 as `provider_rate_limited`, which is marked retryable. Ticket 02 showed that an over-limit Transcript can never succeed on retry. Fix with the drafting decision.
- `create-draft` is one call the browser waits on, cut off at 30 s. Splitting a long Transcript took 88 s in ticket 02, so that option needs a contract or design change.
- When provisioning, confirm the Free plan allows two buckets. Appwrite's Free plan docs page mentions 3 buckets only in its downgrade rules, and third-party pages disagree (1 or 3).

**2026-11-29, integrator hardening: one bucket.** The deployment handoff reports `403 additional_resource_not_allowed` for the second bucket. The app now uses only the existing `letterheads` bucket for both Letterheads and PDFs, preserving existing Letterhead IDs. `appwrite/schema.ts` updates that bucket to accept PNG/JPEG/PDF up to 5,000,000 bytes, with file security enabled and CREATE as its only bucket permission. No plan upgrade is needed or attempted.

Letterheads remain owner-readable/editable/deletable. PDFs are Doctor-read-only from creation; Approval rejects mutable, shared, wrong-owner, wrong-name, non-PDF, empty or oversized files. It no longer rewrites file permissions, closing the check-then-lock replacement window, and `doctor-api` no longer requests `files.write`. Patients still receive bytes only through the verified-email and Approval checks in `patient-api`. Unused PDFs require administrator cleanup.

Validation: `npm run check` passed (typecheck, 228 tests, both function bundles). SDK-intercepted tests cover the one-bucket schema, browser uploads/downloads, immutable PDF permissions, server reads and Approval followed by the matching Patient download; request tests reject invalid/mutable PDFs and preserve overlapping-Approval protection. New metadata and mutable-permission tests failed before their fixes. Ponytail review traced the changed callers and security boundaries for concurrent function executions and multiple signed-in users; no unresolved code findings.

**No live provisioning/deployment or permission enforcement was tested.** The exact real-project checklist, including cross-user read/update/delete/replacement attempts, existing Letterheads, immutable PDFs before/after Approval, matching-email function downloads and a near-5-MB PDF, is in `docs/appwrite-storage.md`. The schema and all callers must be applied together. No push, provisioning script, deployment, plan change or `.env` inspection was performed.
- Appwrite's transaction docs describe conflicts for rows changed "since they were staged", which matches the adapter's stage-then-check order. Item 1 under "Not yet proven" still needs the real test.
- `updateAppointment` compares only `contentVersion`, so `create-draft` cannot atomically require an unchanged Transcript (see ticket 05). A full fix would change that port; the race is narrow.

Notes for builders were added to tickets 05, 07, 10 and 11.

**2026-11-29, integrator.** The switch to Sarvam (decision record 0004) closes the two Groq follow-ups above: the Groq adapter is gone, and drafting now runs in the background. The unchanged-Transcript check is now in `functions/_lib/draft-run.ts`; its narrow race remains. Added to the shared contract: `draftRequestedAt`, `draftFailure`, the `drafting` and `draft_failed` states, and `data.startDraft()`.

Open integrator follow-up: the Sarvam adapter reports used-up credit, a refused key and a rejected request as `provider_error`, which is marked retryable, although retrying alone cannot fix them. The messages say what is wrong. A fix needs a new failure code that is not retryable.
