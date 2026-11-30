# 03: Doctor sign-in and setup

**What to build:** A new or returning Doctor can sign in with an emailed one-time code, complete first-time setup, choose their Prescription Sections and upload a Letterhead, and can return to find it all saved.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Email-code sign-in works for new and returning Doctors
- [ ] Setup saves name, specialization (list plus "Other" free text), hospital or clinic, medical registration number, Letterhead image and usual spoken language
- [x] Date, patient name, patient email and doctor email cannot be removed
- [x] The Doctor can pick optional Sections, add custom ones and remove non-required ones
- [ ] A Doctor cannot read or change another Doctor's profile or Letterhead

## Comments

**2026-11-29, session A.** Built on `lane-a`. The first, second and last boxes stay unticked because they need a real Appwrite project.

How it was checked:
- `npm run check` (typecheck, 73 tests, both function bundles) and a production build.
- A temporary script over the form rules in `src/screens/doctor/setup/form.ts`: "Other" specialization, custom Section IDs and refused titles, and Letterhead type and size.
- A temporary headless Chrome script on sample data: sign-out, the logged-out redirect, sign-up leading to setup, refused input and images, Section changes, a forced save failure and retry, saved values and Letterhead coming back, later edits, and 375px width. A forced sign-in refusal showed its message.
- With blank connection settings, the gate and sign-in screen showed the configuration error.
- A two-part code review (repo standards, and this ticket with the spec) found no blocking fault. Its findings on saving during the Letterhead check, saving after another tab changes account, Enter from an input method, and unreadable files were reproduced in headless Chrome, fixed and rechecked. The account switch and the input-method Enter were simulated.
- No automated tests were added. The agreed test point is requests to server functions, and this ticket has no operation.

Untested, all needing a real project:
- Email-code sign-in on the live project: new and returning addresses, wrong/expired codes, resend and changing email. Sample mode uses 123456 and sends no email.
- Saving the profile (first save, then update), uploading the Letterhead, and showing it again after a reload. Sample data resets on reload.
- One Doctor trying to read and change another's profile row and Letterhead file. Checked in code only: the row ID is the caller's user ID, the row and file get `ownerOnly` permissions, and row and file security are on (`src/data/appwrite-client.ts`, `appwrite/schema.ts`).

Behavior other tickets may care about:
- `useDoctorContext()` in `DoctorGate.tsx` gives Doctor screens the signed-in user and saved profile (ticket 06 can take the usual spoken language from it).
- The gate loads the account once, and hides its links and Sign out button on the Recording screen. That does not stop browser Back or other navigation.
- A custom Section cannot reuse the title of a required, standard or already chosen Section. Sections cannot be reordered or renamed.
- A Doctor can save with no optional or custom Sections, which the shared schema allows. Drafting (ticket 05) may receive an empty Section list.
- Updated by the email-code integration below: the gate now requires verified email and an explicit Doctor entry choice before loading setup. Whether one email can be both is still undecided in the spec.

For the integrator (shared files, not changed here):
1. `getDoctorProfile` in `src/data/appwrite-client.ts` does not apply the `isOnlyUser(row.$permissions, userId)` check that the server adapter does. Someone who knows a Doctor's user ID could, before that Doctor saves, create the profile row at that ID. If they share read access with it, the browser would show it as the Doctor's own. The server would still refuse it.
2. The same early row would also stop the real Doctor finishing setup: they cannot create their own, and the server does not accept the other one. The app-side check in point 1 does not fix this. It needs a design decision, such as creating profiles through a function. Patient responses do not include the Doctor's user ID.
3. `DataClient` cannot delete a file, so replaced Letterheads (and an upload whose profile save never succeeds) stay in storage.
4. Vitest only includes `functions/**`. To keep tests for the form rules, the `include` in `vite.config.ts` would need widening.

**2026-11-29, integrator review of lane-a (`be64e65`): PASS, merged.** Checked together on the merged branch: `npm run check` (typecheck, 179 tests, both function bundles); a sample-mode production build; one headless Chrome run with a fake microphone (create an Appointment, record, pause, resume, finish, sample transcription and save, list update, sign out, sign up to setup) with no console errors or warnings and only the local server contacted; new Git history searched for the long values in one worktree's `.env`, common key shapes and audio files, with none found. Nothing was checked against real Appwrite, Deepgram or Sarvam. The code review was one pass by the integrator session. No box was changed.

Open for the integrator: the four shared-file points above are not done. Points 1 and 2 (someone else creating a Doctor's profile row first) should be settled before real use.

**2026-11-29, integrator: points 1 and 2 above are fixed.** The Doctor profile moved from the `doctor_profiles` table, now removed, to the Doctor's Appwrite account preferences. A client can write only its own, so there is nothing for someone else to create first. `DataClient` and the function ports are unchanged. `doctor-api` gained the `users.read` scope, which lets its key read any user account.

Checked: in Appwrite's source at release 2.7.4, `PATCH /v1/account/prefs` takes no user ID and updates the request's user, and `GET /v1/users/:userId/prefs` needs `users.read`. A throwaway script ran both real adapters against a local stand-in server: saving sent no user ID, the function read the given user's preferences, and empty, malformed and missing-user replies counted as no profile. The largest allowed Section list was about 10 kB; Appwrite's documented limit for preferences is 64 kB. `npm run check` passes (179 tests).

Untested, needing a real project: that the deployed function may read preferences with `users.read`, and that a saved profile reads back unchanged. The Letterhead half of box 5 still rests on file permissions. Points 3 and 4 are still open.


**2026-11-29, integrator: emailed codes replace the original sign-up/sign-in flow.** Doctors and Patients now share the two-step email-code form and the `sendEmailCode` / `signInWithEmailCode` data methods. A verified Doctor continues to setup or Appointments according to their saved profile. Resend, changing email, wrong/expired codes, sign-out and existing sessions are handled. The browser tab records an explicit entry choice for the current user; crossing between Doctor and Patient routes asks for confirmation on the destination sign-in screen before showing its content. This is navigation intent, not a stored account role.

Every Doctor operation now rejects unverified email before loading a profile or validating the body. Six request-level cases failed before the fix (the unverified Doctor could obtain a transcription token) and passed afterward. Doctor fixtures now represent verified code sign-ins; the unverified-email cases set that condition explicitly.

Checked: `npm run check` (234 tests and both function bundles), `npm run build`, and a temporary headless Chrome check on sample data for new/returning Doctors, wrong/expired codes, resend, changing email, both cross-entry directions, deliberate continuation, an account signing in in another tab, unverified sessions and 375px layout. No runtime exceptions. A temporary check through the real SDK with mocked HTTP replies verified email normalization, returned user ID, code trimming, verified-state mapping and failed-code propagation. Sample checks verified returning profiles and wrong/expired/used-code rejection. Review of the diff and connected callers found no remaining password sign-in methods or inputs. Historical sign-up checks above describe the superseded implementation.

Not checked: live Appwrite sign-in, delivery, permissions or the deployed site. No live project settings were changed. The owner must disable Email/Password, enable Email OTP, deploy the changed functions and follow `docs/appwrite-sites.md` for Sites hosting and live checks. Existing unticked boxes stay open pending that evidence.
