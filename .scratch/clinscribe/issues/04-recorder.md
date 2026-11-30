# 04: Recorder

**What to build:** A Doctor can record with the microphone, pause and resume, and finish with audio ready for transcription. Audio stays only in the open browser tab.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Start, pause, resume and finish work on a laptop browser; try a phone browser and record the result
- [x] The finished audio is handed over in the form the shared contract defines
- [ ] Audio stays only in the tab until it is released after successful transcription or the Doctor deletes it
- [x] The Doctor is warned that closing or refreshing the tab loses the audio
- [x] A refused or missing microphone shows a clear message

## Comments

**2026-11-29, integrator.** The user reports normal visits of 30–35 minutes; this was written for 15. Do not cap recording at 15 minutes. Long Recordings are untested.

**2026-11-29, builder (lane-b).** The recorder is in `src/recorder/`. No shared file changed.

No automated test was added: the spec's one automated test point is server function requests, and it lists microphone, pause and resume as manual checks. `npm run check` passes (typecheck, 73 tests, both bundles).

Checked with a throwaway script (not committed): headless Chrome on a Mac, sample-mode dev server, Chrome's fake microphone.
- Start, pause, resume, finish: the timer froze while paused. The handed-over audio decoded to 7.02 s against a `durationMs` of 7069, from a run of about 12.8 s including a 4 s pause. Type `audio/webm;codecs=opus`, about 7.5 KB a second.
- After finish, delete and leaving the screen, the microphone tracks had ended. After one finished Recording, localStorage, sessionStorage, IndexedDB and Cache Storage were empty, and no network request was made from Start to the handover.
- Refresh asked first while recording, paused and interrupted, and not after delete. Browser Back inside the app asked first; "Stay" kept recording.
- Refused permission: real Chrome denial. Missing microphone, microphone in use, other start errors and a non-https page: **simulated**.
- Microphone lost mid-recording (**simulated** by ending the track): recording stops, the Doctor is told, and chooses to use or delete what was captured.
- Code review found that a "Finish recording" click landing just as the microphone dropped left the screen on "Finishing" with the captured audio out of reach. The script reproduced this without the fix and passes with it. A second review fix, closing the leave question when no audio is left, was checked by reading only.
- A 360 px wide screen had no sideways scroll. This is desktop Chrome resized, not a phone.

**The audio box is not ticked.** The recorder's part was checked: the audio is not stored or sent, and "Delete recording" turns the microphone off. Release after successful transcription belongs to ticket 07 and was not tested: its step is still a stub, with no leave or refresh warning.

"Missing microphone" in the ticked last box rests on the simulated error only.

**Box 1 is not ticked.** Not tested: a real microphone with a real voice on a laptop, any phone, Safari, Firefox, and a long Recording. At the measured rate, 35 minutes would be about 16 MB (an estimate). The recorder has no length limit.

Phone notes:
- Browsers allow the microphone only on `https://` or `localhost`, so `http://<laptop IP>:5173` will not work. Android Chrome can use USB port forwarding (`chrome://inspect`). An iPhone needs an https address.
- Untested risk: a locked screen or a switch to another app may stop or silence recording, which matters for 30–35 minute visits. The screen only asks the Doctor to keep the screen on. The app does not hold it on (the Screen Wake Lock API could; not added).
- From general browser knowledge, not tested: iPhone Safari does not show the close or refresh prompt, so there only the on-screen warning applies.

Not handled: a microphone that stays connected but sends silence (for example a hardware mute, and possibly a phone call; untested). The screen keeps saying "Recording". There is no sound-level indicator.

For ticket 07: the recorder uses React Router's `useBlocker` while it holds audio, and is removed at handoff. It adds a "Delete recording" button, and keeps the sample-mode "Use an empty sample Recording" button.

**2026-11-29, integrator review of lane-b (`89b46b0`): PASS, merged.** Merged-branch checks are in ticket 03's review note. Real microphone, phones, other browsers and long Recordings remain untested. No box was changed.

Follow-up (integrator, from reading the code, not run): `RecordingScreen` does not load the Appointment before showing the recorder. In the normal flow only a consented Appointment leads there, but a typed or outdated address would let recording start for a missing Appointment or one with a Draft. `TranscriptionStep` then refuses before sending audio. Loading the Appointment before offering "Start recording" would close this.

**2026-11-29, integrator: the follow-up above is fixed.** `RecordingScreen` now offers the recorder only after loading the Doctor's own Appointment, and only while "save-transcript" would accept a Transcript (`canSaveTranscript()` in `shared/domain/appointment.ts`, also used by `TranscriptionStep` and the operation). An Appointment with a saved Transcript and no Draft can still be recorded again, as the operation allows.

Checked with a throwaway script in headless Chrome, sample data, fake microphone: offered for an Appointment awaiting a Recording or with only a Transcript; refused for a missing one, one with a Draft (not approved, approved, edited) and one being drafted; nothing offered while loading or after a failed load, and "Try again" worked; record, delete at transcription, record again and save still reached Review; no console errors or warnings. Not tried on a real project, including another Doctor's Appointment.
