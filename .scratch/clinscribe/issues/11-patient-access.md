# 11: Patient login and Prescriptions

**What to build:** A Patient logs in with an emailed one-time code and sees, opens and downloads only their own approved Prescriptions. Build against sample data; the real end-to-end check is in ticket 12.

**Blocked by:** 01, 08

**Status:** ready-for-agent

- [ ] Email one-time code login works for a first-time Patient
- [x] The list and details show the Doctor's name, Prescription and Patient summary
- [x] Access matches the verified email through a server function, and PDF download passes the same check
- [x] Function tests: logged-out, unverified and other-email callers get nothing, including by identifier
- [x] Function tests: Drafts, Transcripts, Doctor summaries and unapproved corrections are never returned
- [ ] With real Appwrite permissions, a Patient cannot read records or files directly

## Comments

**2026-11-29, integrator.** `listAppointmentsByPatientEmail` does not filter by Approval, and the database's string matching may be looser than an exact match (not verified). In every Patient operation, check `appointment.patientEmail === caller.email` and `isReleased()` yourself, and build the Doctor details from `approvedDoctor`. The Appwrite client cannot start a new session while one is active, so handle someone who is already signed in.

**2026-11-29, integrator.** The Patient's Prescription view must say it was drafted with AI and approved by the Doctor (spec, "AI disclosure").

**2026-11-29, session C.** Built on `lane-c` after merging `main` (`b7c56ef`). No Appwrite project is connected.

**Checked:** `npm run check` passes (209 tests, 33 of them for `patient-api`). They use fakes. Removing the email comparison, or the Approval check, makes them fail. In sample mode in Chrome: sign-in with a code for a new email, list, details, the empty and not-available views, download errors, sign out then Back, a Doctor session on the Patient pages, and a 360 px wide frame. The PDF link was intercepted, so no file was saved to disk. Also: nothing is saved after leaving or signing out during a download, and an open Prescription is re-read when the tab becomes visible again (simulated event).

**Unticked, needs a real project:**
- First-time email-code login, including that it marks the email verified.
- A Patient cannot read rows or files directly.
- A PDF near 5 MB returned as base64 (item 4 under "Not yet proven").

**Email-code integration, 2026-11-29:** the app now uses email codes for Doctors and Patients; the account owner will disable the old Email/Password method. The earlier credential-preclaim check was not run and no longer describes the app's sign-in flow. Both APIs reject unverified callers. Live checks are now in `docs/appwrite-sites.md` and AGENTS.md; mail delivery, verified sessions and Appwrite enforcement remain unproven.

**For the integrator:**
- Doctor and Patient share one Appwrite session per browser, so signing out on a Patient page signs the Doctor out too. For the demo, use two browser profiles.
- The Patient screens import `errorMessage` and `signOutIfSignedIn` from `src/screens/doctor/account/session.ts`, and `access/format.ts` repeats the date format in `AppointmentListScreen.tsx`. Both could move to a shared place.
- Sample mode names the Patient's PDF `prescription.pdf`; the function names it `prescription-<id>-v<n>.pdf`.
- The new tests cover the Patient box left open in ticket 08 (edit hides it, Approval shows the correction). Ticket 08 was not edited.

**Known limit:** if another tab changes the signed-in account, the header and empty-list message keep the old email until a reload. `patient-api` still decides what is returned from the current session.

