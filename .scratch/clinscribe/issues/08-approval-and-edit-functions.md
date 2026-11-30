# 08: Approval and edit server functions

**What to build:** The server controls all edits and Approval, so edited content can never be released as approved.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] Only the Appointment's own Doctor can edit or approve
- [x] An approval request carries the content version and the stored PDF's file ID; the server records both together
- [x] A request whose content version is not current, or that has no stored PDF, is rejected (the server does not inspect the PDF's contents)
- [x] Any edit after Approval removes the approved state
- [ ] A Patient cannot see the Prescription again until the correction is approved (tests show `isReleased()` stays false until then; no Patient request can check it until ticket 11, see Comments)
- [x] Function tests cover each rule (except what a Patient sees, which waits on ticket 11)

## Comments

**2026-11-29, session C.** Built on `lane-c`. Tests send requests through `createTestWorld()`. They check the reply, then the stored Appointment and PDF permissions through the fake ports. Breaking the ownership, version, file-name, permission or locking rules in the code made tests fail.

**Not checked:** anything against a real Appwrite project. "An edit can never be released as approved" relies on `updateAppointment` being atomic, which is still item 1 under "Not yet proven" in `AGENTS.md`. Approval also needs the function to read and re-permission a file the browser uploaded (item 2).

**The Patient box:** the three Patient operations are still stubs. Ticket 11 should test edit then Patient read (nothing), then Approval then Patient read (the corrected version).

Two rules beyond the written contract, for the integrator to check:
- Approving a version that is already released returns `invalid_state`, so a later request cannot swap the PDF behind a released Prescription. To replace that PDF, save an edit (unchanged content is enough), then approve the new version. This does not cover two Approvals of one version running at once: both can succeed, and the later write replaces the PDF, `approvedAt` and `approvedDoctor`, because `updateAppointment` compares only `contentVersion`. Code review reproduced this with the fakes. It takes two requests from the owning Doctor, each with its own valid PDF, and the content does not change. Closing it needs `updateAppointment` (port, adapter and fake) to also require an unchanged `approvedVersion`; no test covers it.
- The PDF is checked again after it is locked, because until then the Doctor can delete it and store another file under the same ID.

Shared files, not changed here (integrator):
- `shared/contracts/operations.ts` ("approve-prescription") and `shared/pdf.ts` step 5 could mention both rules.
- `src/data/sample-client.ts` differs from the server: it approves an already released version again, and does not check the PDF's permissions.

For tickets 09 and 10:
- If Approval fails, re-read the Appointment before retrying. If the reply was lost after a successful Approval, a retry returns `invalid_state` and the Appointment already shows as approved.
- A failed Approval can leave the PDF locked (Doctor can read it, not delete it). Retrying that version with the same file works. An unused locked file stays in storage, and Patients cannot reach it.

**2026-11-29, integrator review of lane-c (`c731b3f`): PASS, merged.** Read against the ticket and spec: both operations check ownership first; every edit raises the content version, which removes Approval; Approval refuses an outdated version or an unacceptable PDF, and leaves the PDF readable by its Doctor only, with no Patient permission. Merged-branch checks are in ticket 03's review note. No box was changed.

Open: safety still depends on the unproven Appwrite transaction (item 1 under "Not yet proven" in `AGENTS.md`). Two simultaneous Approvals of one version can both succeed; this was accepted for now because the content is the same and both requests need the owning Doctor. The shared-file points above are not done. Ticket 11 must test the Patient side.

**2026-11-29, Approval race fix (`fix-approval-race`).** The overlapping-Approval exception recorded above is now closed in the code. `updateAppointment` rejects a write setting a non-null `approvedVersion` when that version is already approved, inside the existing transaction check; the fake enforces the same rule. This needs no new argument or schema change. The early operation check still returns `invalid_state` for a later request; an overlapping loser returns `version_conflict`. The first saved PDF, Approval time and printed Doctor details stay unchanged.

The new request test failed before the fix (both requests returned success), then passed for both an initial Approval and Approval after an edit, using different PDFs, Doctor details and times. The existing test still proves that the same locked PDF can be retried after the Approval save fails. A losing request can leave an unused PDF locked, as already noted above.

Validation: `npm run check` passed (typecheck, 211 tests and both function bundles). Ponytail review checked the diff and connected callers for overlapping requests across function executions; no findings.

**Still needs a real Appwrite project:** run overlapping Approvals with different PDFs for the same version, both initially and after an edit. Confirm exactly one succeeds and the winning PDF, `approvedAt` and `approvedDoctor` cannot be replaced. This relies on Appwrite refusing a transaction commit if the row changed after staging; local fake tests do not prove that behavior. Also confirm retry after a failed save using the same locked PDF, and the storage permissions/function scopes. No live project was used for this fix.

**2026-11-29, integrator hardening update.** The branch's overlapping-Approval fix passed review and was merged. The one-bucket change supersedes the permission-lock procedure above: PDFs must now be uploaded with exactly Doctor-read-only permissions. Approval validates those immutable permissions, type, size and name; it never changes a file. Overlapping-Approval and failed-save retry tests still pass, now paused at the metadata-read boundary. See ticket 01's hardening comment and `docs/appwrite-storage.md` for validation and required live proof. No real-project box is closed by these local tests.
