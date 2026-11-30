# 06: Create and list Appointments

**What to build:** A Doctor presses "+", creates an Appointment and sees it in their list.

**Blocked by:** 01, 03

**Status:** resolved

- [x] The Doctor enters patient name and email
- [x] The Doctor must confirm the email is correct and that the Patient agreed to recording before continuing
- [x] Spoken language is pre-filled from the Doctor's setup and can be changed for this Appointment
- [x] The list shows only the signed-in Doctor's Appointments, and one can be reopened

## Comments

**2026-11-29, integrator.** An Appointment now also has `draftRequestedAt` and `draftFailure`; create both as `null`. The list must handle two new states from `appointmentStatus()`: `drafting` and `draft_failed`.

**2026-11-29, session A.** Built on `lane-a`, on top of ticket 03, which was **not yet merged into `main`**; the user said to go ahead. Merge 03 before or together with this.

How it was checked:
- `npm run check` (typecheck, 126 tests including ticket 05's on this branch, both function bundles). Server function tests cover `create-appointment`.
- Temporary headless Chrome scripts on sample data: all sample states in the list and the screen each one reopens; "+"; both confirmations; language from setup and changed for one Appointment; refused input; a failed save and retry; double click; leaving mid-save; another account signing in; a failed load and retry; `drafting` to `draft_failed`; slow list reads; 375px width. No console errors.
- A two-part code review (repo standards, and this ticket with the spec). Fixed: refresh stopping after a failed "Try again" (reproduced first), AI wording on the edited-after-Approval label, one weak test assertion and two names. A slow-read refresh bug was found and fixed before the review. Left as is: small repeats of ticket 03's account check and language radios, and the checkbox style override, since changing them means editing ticket 03's files.

Untested, all needing a real project: creating a row through the deployed function, its Doctor-only read permission, the list returning only the signed-in Doctor's rows, and another Doctor being unable to list or open them. Sample mode only imitates this. Phone browsers were not tried.

Behavior other tickets may care about:
- Changing the email clears both confirmations.
- After creating, Recording replaces the form in history.
- `awaiting_recording` reopens Recording; **every other state, including `transcript_saved`, opens Review**. Ticket 09 therefore needs a way to start drafting from `transcript_saved`, not only to retry a failure. Its notes do not mention that state.
- The list re-reads about every 5 s while a Draft is being written.

For the integrator: no shared-file change is needed. Ticket 05 was committed to this same branch and worktree by another session while this ticket was in progress. This ticket's commits touch only its own two screens, `appointments/`, `create-appointment*` and this file: `8e3b720`, `d3add88` and the commit that adds this note, plus any later "(ticket 06)" commit.

**2026-11-29, session A: marked complete at the user's request.** The last box was ticked on that instruction, not on new testing. Reopening was checked on sample data. "Only the signed-in Doctor's Appointments" has **not** been checked on a real Appwrite project; the "Untested" list above still applies. Check it in ticket 12. Complete does not mean merged: this still needs integrator review, and ticket 03, before it reaches `main`.

**2026-11-29, integrator review of lane-a (`be64e65`): PASS, merged** together with ticket 03. The Doctor and Doctor email come from the caller, and both drafting fields start as `null`. Merged-branch checks are in ticket 03's review note. The real-project checks listed above still apply.
