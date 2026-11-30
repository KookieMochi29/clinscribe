# 07: Transcribe a Recording

**What to build:** A finished Recording becomes a speaker-labelled Transcript that only the Doctor can see.

**Blocked by:** 01, 02, 04

**Status:** ready-for-agent

- [x] A server function gives a signed-in Doctor a short-lived Deepgram token (or uses the alternative agreed after ticket 02)
- [x] Every transcription request opts out of model improvement and uses the Appointment's spoken language and speaker labels
- [ ] The Transcript is saved against the Appointment and only its own Doctor can read it
- [x] Audio is released only after the Transcript is saved successfully
- [x] On failure the Doctor can retry or delete the audio
- [x] Function tests cover who may get a token and that no long-lived key is returned
- [ ] Browser upload settings, retry and audio deletion are checked by hand

## Comments

**2026-11-29, integrator. Do not start yet:** ticket 02 has not passed (see its comments). When it does:
- In `RecordingScreen`, `onTranscriptSaved` navigates in the same tick as it clears the Recording, so a `useBlocker` that is still active would block that navigation. Let it through once the Transcript is saved, for example with a ref set before calling the callback. (From reading the code, not run.)
- `RecordingScreen` keeps its Recording if the route changes to another Appointment without unmounting. Check that audio is never shown or handled under the wrong Appointment.
- The user reports visits of 30–35 minutes; the spec says 15.

**2026-11-29, integrator.** Drafting now runs in the background. In "save-transcript", fail with `invalid_state` while `appointmentStatus()` is `drafting`, and when saving, set `draftRequestedAt` and `draftFailure` to `null` so an old failure is not shown for a new Transcript.

**2026-11-29, integrator.** In the user's speaking test, a medicine name ending in "D" was transcribed as ending in "B", and the user had to speak a little louder. The spec's proposed medicine-name hints (Deepgram keyterms) are untested; building Deepgram URLs stays in `shared/deepgram.ts`, so ask the integrator for any change there.

**2026-11-29, builder (lane-b): start of work.** Told that ticket 04 was unmerged and ticket 02 not recorded as passed, the user wrote: "You can build a 2 has passed." (read as "as 2 has passed"). It answered the offer to build 07 on top of the unreviewed recorder, so this branch contains ticket 04's two commits: **review and merge 04 first.** Integrator: please record ticket 02's gate as the user now states it, in its ticket and `AGENTS.md`.

**2026-11-29, builder (lane-b): result.** Server functions are in `functions/doctor-api/operations/`, the browser step in `src/transcription/`. `RecordingScreen` handles both integrator notes above. No shared file changed. `npm run check` passes (typecheck, 91 tests, both bundles).

Checked by a throwaway script (not committed) in headless Chrome on a Mac with Chrome's fake microphone. It ran the app's real upload code on sample data, with **`fetch` to Deepgram faked inside the page, so no audio reached Deepgram from this code**. 40 checks passed, with no console errors or warnings:
- The request: `nova-3`, `multi` or `en` by Appointment, `diarize_model=latest`, `mip_opt_out=true`, `utterances=true`, `Bearer` token, the recorded bytes with their own type. One upload under StrictMode.
- Retry after a failed upload, token or save. After a failed save, retry does not upload again. Stop, delete, and the refresh, leave and Back warnings. Leaving aborts the upload, and a late save reply does not move the Doctor.
- With the `key` removed from `RecordingScreen`, "Leave and delete audio" kept the audio under the next Appointment's address. With it, the next screen is empty.
- Nothing in browser storage. No sideways scroll at 360 px.
- Separately, ordinary sample mode reached review, contacting only the dev server.

The token and "only the Doctor may ask" behaviour rest on function tests with fakes (two use the real Deepgram adapter with its HTTP reply faked).

**Box 3 is not ticked:** saving is tested, and the operation passes the Doctor's ID to storage, but who can actually read the row depends on the Appwrite adapter and permissions, unproven on a real project. **Box 7 is not ticked:** the checks were scripted, with Deepgram faked.

Not tested:
- Real Deepgram with this code. The reply is read as `results.utterances[]` with `transcript`, `speaker`, `start`, `end`. Whether one utterance can hold two speakers' words was not checked; its single `speaker` label is used.
- **Risk:** whether the 30-second token is still accepted when the upload itself takes more than 30 seconds (likely for 30–35 minute visits on a slow connection). Check this early.
- Long audio, and a long Transcript passing through the function.
- A real microphone, phones, Safari, Firefox. Signed-out handling against real Appwrite, including whether signing in in another tab lets this one continue.

Added beyond the ticket: a Stop button during upload (so a stuck upload can be retried or deleted), a 15-minute upload timeout, and splitting any utterance too long to save. Keyterms were not added.

For the integrator:
- `src/data/sample-client.ts` "save-transcript" neither refuses while drafting nor clears `draftRequestedAt` and `draftFailure`.
- "save-transcript" cannot be made atomic through the current ports. A drafting run starting between its check and write loses its record (it ends in `version_conflict`, saving nothing). A Draft landing between its two writes would sit on a replaced Transcript; this needs a run to finish within that gap.
- `src/transcription/` calls Deepgram with `fetch` itself, and swaps in a made-up Transcript when `usingSampleData`, because `DataClient` has no transcription method. Move it behind `data` if preferred.
- Possible sharing: the "can a Transcript still be saved" rule (operation and screen) in `shared/domain/appointment.ts`; the question panel and CSS, which repeat the recorder's.
- `transcription-token.test.ts` depends on `createDeepgram` in `functions/_lib/adapters/`.
- If the Doctor chooses to leave while the save is in flight, the audio is dropped, but the save may still succeed or fail on the server.
- The screen's "already drafting" check uses the device clock. A clock more than about 210 s fast would let audio go to Deepgram before the save is refused; a slow one would delay a retry after a stopped run.

**2026-11-29, builder (lane-b): closing note.** The builder offered a short test against real Deepgram; the user declined and asked to finish the ticket with commits only. Nothing is merged, pushed or deployed.

One more throwaway check for box 3: the real Appwrite adapter, pointed at a local stand-in server, sent the Transcript upsert with exactly `read("user:<that Doctor>")`. `appwrite/schema.ts` gives the transcripts table no permissions and turns row security on. This shows what is sent, not that Appwrite enforces it.

To close the two open boxes:
- **Box 3 (needs a real project):** save a Transcript, then confirm its Doctor can read the row and that another Doctor, the Patient and a logged-out caller cannot.
- **Box 7 (needs a person, a real Appwrite project and Deepgram):** record with a real microphone and confirm in the browser's network panel the settings and that the upload succeeds with the token, including one upload that takes over 30 seconds. Force a failure, retry, then delete.

**2026-11-29, integrator review of lane-b (`89b46b0`): PASS, merged** on the user's decision that ticket 02 has passed (see ticket 02). Uploads use `deepgramListenUrl()`, so they opt out of model improvement; "save-transcript" checks ownership, refuses while drafting and clears the old drafting record; audio is released only after a successful save. Merged-branch checks are in ticket 03's review note. No box was changed.

Check early on a real project: an upload that takes longer than 30 seconds. The follow-ups listed above (sample client, the two non-atomic writes) are not done. See also the recording-screen follow-up in ticket 04.

**2026-11-29, integrator hardening: atomic Transcript save.** The two-write follow-up above is closed in code. Transcript upsert and Appointment state now share the existing Appwrite transaction in `updateAppointment`; the independent Transcript-write port is removed. Processing writes also compare the Transcript and drafting-run timestamps atomically. This refuses a save if drafting started after the initial check, and refuses a stale drafting result or failure after a replacement or newer run. Consecutive Transcript saves and run starts get distinct timestamps even within one millisecond.

The request regression failed first: the save returned `version_conflict`, but the stored Transcript had changed under a completed Draft. It now passes for both a running and a completed Draft. Added tests cover same-millisecond saves, overlapping drafting starts, late successful/failed runs and the real adapter's transaction arguments, Doctor-only Transcript permissions and rollback on write/commit failures. `npm run check` passed: typecheck, 218 tests, both function bundles. Ponytail review traced the connected writers; no unresolved findings.

**Real-project proof still required:** race Transcript replacement against drafting start/completion; verify that exactly one competing state transition commits, and a refused save leaves both Transcript and Appointment unchanged. Force a Transcript write or commit failure and confirm no partial data is visible. The SDK-mocked adapter test proves the transaction requests and rollback calls, not Appwrite's enforcement. Sample-client follow-up remains separate. No provisioning or deployment was run.
