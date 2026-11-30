# 09: Review, edit and approve screen

**What to build:** A Doctor checks the Draft against the Transcript, edits anything in editable fields, and gives Approval.

**Blocked by:** 05, 08

**Status:** ready-for-agent

- [x] All Sections and both summaries are editable, and the Doctor can add anything missing
- [x] The Transcript is visible beside the Draft
- [x] Edits are saved only through the edit server function
- [x] Approve asks the PDF builder for the file, then calls the approval function
- [x] Editing an approved Prescription clearly shows that it needs Approval again
- [x] Drafting failures show a retry

## Comments

**2026-11-29, integrator.** Drafting changed (decision record 0004):
- Start it with `data.startDraft(appointmentId)`, not `data.call`. `ok` only means a run is under way.
- While `appointmentStatus()` is `drafting`, re-read the Appointment every few seconds and say it can take over a minute. This also covers reopening the screen mid-run.
- On `draft_failed`, show `draftFailure?.message` (it can be `null` if the run just stopped) and a retry that calls `startDraft` again. If `startDraft` itself returns a failure, show that.
- Label an unapproved Draft as written by AI and needing a check. Make the Patient summary easy to check: test runs left statements out of it.
- In sample mode, `clinscribeSample.failNext('create-draft', 'provider_unusable_output')` shows the failed state.

**2026-11-29, integrator.** A speaking test heard one medicine name wrong by a single letter. The Transcript then shows the same error and the audio is gone, so checking the Draft against the Transcript will not catch it. Tell the Doctor to check every medicine name and dose themselves.

**2026-11-29, session A.** Built on `lane-a` after fast-forwarding it to `main` (`b7c56ef`). The screen is `ReviewScreen.tsx` plus `src/screens/doctor/review/`. No shared file changed. The boxes are ticked on sample-data checks only; **nothing was run against Appwrite, Deepgram or Sarvam, and the PDF builder is still ticket 10's placeholder.**

How it was checked:
- `npm run check` (typecheck, 179 existing tests, both function bundles). A production build passed before the review fixes; it was not rerun after them.
- No automated test was added: the agreed test point is server requests, this ticket changes no function, and Vitest only includes `functions/**`.
- Temporary tests, not committed (8, on the sample client): save and approval call order, what the PDF builder receives, lost replies and stale versions.
- Temporary headless Chrome scripts on sample data (39 main checks, 4 edge, 13 failure checks): all draft states including reopening mid-run, retry, editing, adding a Section, approval, correction, conflicts, leaving with unsaved edits, lost and late replies, 1280 and 375 px widths. Replies, signed-out state and slow calls were simulated in the page.
- A two-part code review (standards; ticket and spec). Standards found no documented-rule breach. Fixed, with browser checks: an unanswered "leave?" question no longer lets "Save and approve" go on to approve; after an unclear failure the screen shows "Saved state not confirmed" with "Check what is saved" instead of claiming a state; the Doctor's own late save no longer forces them to discard typing; the leave warning during a save and the signed-out Approval message are now accurate. Two more were found and fixed before the review (leaving during a save still approved; an old start error could hide the run's own failure). The final fixes were not independently reviewed.

Untested on real services: background drafting and its start wait, the edit and approval functions from this screen, reading the Transcript and Letterhead, uploading the PDF, signed-out messages, and "a Patient cannot see the Transcript". Also untested: phones, Safari, Firefox, a long Transcript, a screen reader.

Behavior to know:
- Drafting from a saved Transcript starts when the Doctor presses "Write the Draft"; it does not start by itself.
- "Save and approve" saves first, then builds the PDF from the saved content.
- A Section can be added to one Prescription; it can be removed only before it is saved (after that its text can be blanked). Ticket 10 should decide how a blank Section prints.

Left as is:
- Below 960 px the Transcript is a short scrolling box above the Draft, not beside it, and scrolls out of view.
- If a request lands after "Check what is saved" showed it had not, the screen is out of date until the next save or approval finds out.
- Repeats of code in other tickets' files: Appointment re-reading (06), the signed-out text and leave warning (07). The status banner re-derives `appointmentStatus()` states.
- For the integrator, optional: `sameContent` could live beside `draftContentSchema`, so a new field cannot be missed.
