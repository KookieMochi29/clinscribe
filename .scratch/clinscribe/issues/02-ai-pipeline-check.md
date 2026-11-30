# 02: Check the AI services with a real recording

**What to build:** A throwaway local test page, kept in its own spikes folder, that proves (or disproves) that Nova-3 and Groq can handle a visit. The user speaks into it: record, stop, then see the Transcript and Draft. This is not live transcription. Uses real keys from `.env` and a made-up consultation. No app code depends on it.

**Blocked by:** None (can start immediately). The user does the speaking test when the page is ready.

**Status:** ready-for-agent

- [ ] The page records from the microphone, keeps the audio in the tab so a failed run can be retried without speaking again, and then shows the Transcript and Draft
- [ ] The user has spoken a made-up 3-5 minute Hindi-English consultation, with a second person as the Patient so speaker labels can be judged (if only one person speaks, speaker labels and roles are recorded as untested)
- [ ] No audio is committed
- [ ] Nova-3 runs with the settings in the spec, including the model-improvement opt-out; note any price effect found for opting out
- [ ] A short-lived Deepgram token works for an upload from a real browser, or the failure is recorded with a proposed alternative
- [ ] Groq returns the Draft structure with strict output
- [ ] Results record accuracy on medicine names, speaker roles, missing or invented details, Hindi output script, time taken and total tokens
- [ ] The account's Groq per-minute and daily limits are recorded, with an estimate for a 15-minute visit and the file limits for audio that long
- [ ] No key appears in output, logs or committed files
- [ ] If either service cannot do the job, stop and report to the user before tickets 05 or 07 begin

## Comments

**2026-11-29, session B (before the speaking test).** Full evidence: `spikes/ai-check/RESULTS.md`. No box is ticked yet; they wait for the user's speaking test. Tickets 05 and 07 stay blocked.

- **Open blocker:** creating a temporary Deepgram token fails with HTTP 403 `Insufficient permissions`. Needs a key with at least the Member role (not yet verified to fix it). If tokens cannot work, the proposed alternative is uploading through the transcription server function, always opting out.
- Preflight only (synthetic English speech, server-side): Nova-3 accepted the spec settings, including `mip_opt_out=true`. Browser upload and real Hindi-English speech are untested.
- Preflight only (typed text): Groq strict output works. The first prompt returned Hinglish instead of English; fixed in the spike. **Note for ticket 05:** tell the model explicitly to translate. Later samples still had a dropped duration, an overstated "likely", a weakened "only when in pain", a mistranslation and misfiled follow-up.
- Account limits from headers: 8,000 tokens per minute, 1,000 requests per day. A typed 15-minute-size transcript (about 2,300 words) used 5,720 tokens in 1.7 s. It fits one request with limited margin; a second long Draft in the same minute is likely to be refused. Requests per minute and tokens per day are unverified.
- Opt-out price: Deepgram's [5 March 2026 changelog](https://developers.deepgram.com/changelog/2026/3/5) says no impact on listed rates for Pay as you Go and Growth. This account's billing was not checked.
- No change to shared files is needed.

**2026-11-29, session B (update).** The token blocker above is cleared: after the user updated the Deepgram key, the token request and a token-authorized transcription of synthetic English speech both returned 200 from a script, and Deepgram's CORS headers allowed the local page. A real browser upload and the speaking test are still pending. The spike also has a test-only server upload that is used only if the token path fails.

**2026-11-29, session B: STOP before ticket 05.** The user says normal visits are 30–35 minutes. Typed transcripts of that size (about 4,500 and 5,250 words) were refused by Groq with HTTP 413: limit 8,000 tokens per minute, requested 10,287 and 11,828. A user decision is needed (higher Groq limit, splitting the Transcript, or another provider). For the integrator: the spec's 15-minute recording target also needs revisiting. Details in `spikes/ai-check/RESULTS.md`.

**2026-11-29, session B: split-Transcript test, one run.** A typed 35-minute-sized Transcript in 4 parts plus a combine call fit the limit (5 calls, 15,289 tokens, 88 s). The Draft is **not accurate enough**: the uncertain viral diagnosis and "no antibiotic" were dropped, and it said both return after five days and after three. Do not build ticket 05 on these prompts. Details in `spikes/ai-check/RESULTS.md`. The user also reported that their own Deepgram test works; no result notes were shared yet.

**2026-11-29, integrator review. GATE NOT PASSED. The spike is committed as evidence; tickets 05 and 07 stay blocked.** Being on `main` does not mean this ticket passed. No box is ticked.

Blocking:
- Groq on the current account refuses a 30–35 minute Transcript in one request (HTTP 413, 8,000 tokens per minute). The one split run gave an inaccurate Draft (diagnosis and "no antibiotic" lost, two conflicting follow-ups). A user decision is needed.
- The user's speaking test is not recorded: no notes on real Hindi-English speech, medicine names, speaker labels, time or tokens.
- Requests per minute and tokens per day are unverified, and `mip_opt_out` has not been seen in Deepgram's usage logs.

Integrator checks: 8 spike tests pass; `node --check` passes for all four scripts; the strict typecheck passes (the README command now also needs `--ignoreConfig`, because the repo has a root `tsconfig.json`); no `.env` value, Groq-key-shaped string or organisation ID in the committed files; no audio file in the project folder. `chunk-test.ts` was not re-run.

Integrator live run, once, in **headless Chrome with a fake microphone** playing 27.5 s of computer-generated, made-up Hindi and English speech in two voices (192,178 bytes, `audio/webm;codecs=opus`):
- **Browser upload with a temporary Deepgram token: worked** (HTTP 200, 2.2 s, CORS preflight 200, `Bearer`, spec settings with `mip_opt_out=true`). The server upload fallback was not needed.
- With both upload routes blocked first, the audio stayed in the tab; the retry succeeded, and the page then dropped its audio.
- 2 speakers, labelled correctly on every turn; Hindi in Devanagari. One Doctor sentence was split in two, and the dose came out as Hindi number words ("छह सौ पचास") instead of "650".
- Groq strict output: HTTP 200, 1.4 s, 1,215 tokens. The Draft was English, kept vitals, tests and history blank, and had the 650 mg dose, maximum of three, possible-viral wording, no antibiotic and three-day follow-up. The Patient summary weakened "only when there is pain" to "as needed" and left out the possible viral infection.
- The app's own adapter also got a 30 s token from `DEEPGRAM_GRANT_URL`, which includes `mip_opt_out=true`.

This does not show real microphone behaviour, other browsers or phones, real speech accuracy, or anything longer than half a minute.

**2026-11-29, integrator: Sarvam `sarvam-105b` tried on the 35-minute-sized typed Transcript, one request. Gate still not passed.** With strict output, 7 of 7 Drafts were unusable. Without it and with a 16,384 output cap, 3 of 4 Drafts had all 13 expected facts and 1 had 12, but they took 24–59 s, and 2 of 4 exceeded the 30 s function limit. Details in `spikes/ai-check/RESULTS.md`. No app code or project decision was changed.
Follow-up, 9 more runs: temperature 0 with a fixed seed gave a different Draft every time, and only 1 of 4 reasoning runs had all 13 facts cleanly. Strict mode stayed unusable, and so did reasoning off.

**2026-11-29, user:** a drafting wait of 30 seconds or more is acceptable if drafting works. Calls the browser waits on are still cut off at 30 s by Appwrite, so a longer Draft needs a background run. Appwrite docs, read the same day, do not say whether `x-appwrite-user-jwt` reaches a background run, and give 15 s as the default function timeout. No switch of provider has been approved yet.

**2026-11-29, integrator: Sarvam with the `v2` instructions, temperature 0.2.** First typed Transcript: 9 of 10 runs gave a Draft, all 9 with all 13 facts and a complete Patient summary. Unseen Transcript: 2 of 3 gave a Draft, one missed "every morning", and both Patient summaries missed "no scan needed". 2 of 13 runs gave no Draft (output cap), and 9 of 13 took more than 30 s. Details in `spikes/ai-check/RESULTS.md`. No app code changed.

**2026-11-29, user: switch drafting to Sarvam.** The shared code and documents were changed (decision record 0004). The boxes above that name Groq describe the replaced plan. **This ticket's gate is still not passed:** no results of a real-voice speaking test are recorded, and the user has not yet said whether the current evidence is enough.

**2026-11-29, user speaking test on the spike page (reported by the user, no result notes shared):** "Most of the time, it is true. I need to say it a little bit louder, but it caught \"pen top D\" as \"pen top B,\" so one issue." So one medicine name was heard wrong. Not reported: length, number of speakers, speaker labels and roles, Hindi script, timing. The page drafts with Groq, so this says nothing about Sarvam. The user has not yet said whether this is enough to pass the ticket.

**2026-11-29, integrator: the user's decision.** Asked during integration what to record, the user chose "Passed, merge all". **Ticket 02 is treated as passed, so 05 and 07 are unblocked.** This is the user's decision, not new testing. No box is ticked, and the gaps in the comments above remain: no result notes for a real-voice test beyond the one reported above, speaker labels and timing on real speech unreported, requests per minute and tokens per day unverified, and `mip_opt_out` not seen in Deepgram's usage logs.
