# Ticket 02 results

Date: 2026-11-29

**Gate: PENDING. The speaking test has not happened. Do not start tickets 05 or 07 yet.**

## Token blocker: cleared

With the first Deepgram key, `POST /v1/auth/grant` returned HTTP 403 `FORBIDDEN: Insufficient permissions`. The [token docs](https://developers.deepgram.com/guides/fundamentals/token-based-authentication) require at least Member permission. After the user updated the key in `.env`:

- The local server's token request returned HTTP 200, `expires_in` 30.
- A script sent 16 kHz synthetic English WAV to Nova-3 with that Bearer token and the spec settings, including `mip_opt_out=true`: HTTP 200 with the expected text.
- Deepgram's CORS preflight and reply allowed origin `http://localhost:4317` and the `authorization` header.

This was a script imitating browser headers. **A real browser upload is still unverified.** `/v1/auth/token` reported scope `account:write` for both keys, so that field does not show whether a key can grant tokens. The preflight table below was recorded with the first key.

If the token path fails in the browser, the proposed alternative is for the signed-in-Doctor transcription server function to receive the audio and call Deepgram itself, always with `mip_opt_out=true`. Ticket 07 would have to check that function's upload size and time limits against a 15-minute Recording.

**Added on request so the speaking test can run:** a test-only upload through the local server, used when the token path fails. The page records the token result as FAILED in that case. A speaking test done this way does not verify the browser token upload.

## Preflight (before the speaking test; not the gate result)

All inputs were made up by the agent. Speech was computer-generated English; Groq inputs were typed text. None of this tests a microphone, a browser, real Hindi-English speech or speaker separation.

| Check | Result |
| --- | --- |
| Local server over a real socket (Node 26.12.1) | `/`, `/style.css`, `/browser.js` return 200; served script parses as JavaScript; `/.env` 404; token POST without Origin 403; `localhost` was 403 then, allowed since on request |
| Keys from the existing `.env` labels | Both load (`/api/config`) |
| Nova-3, server-side upload, Deepgram key | HTTP 200 for 7.7 s synthetic WAV in 2.5 s, accepting `model=nova-3`, `language=multi`, `diarize_model=latest`, `mip_opt_out=true`, `smart_format`, `utterances`. Text matched what was synthesized. One voice, so speaker separation untested. Audio deleted. Opt-out not confirmed in Deepgram Usage logs |
| Temporary token | **Failed, HTTP 403** (above) |
| Groq `openai/gpt-oss-120b`, strict, low effort | All 5 live runs: HTTP 200 and the expected shape, 1.2–1.9 s |

### Fixed during preflight

1. **Draft was not English.** The first live call copied Hinglish sentences into the fields and summaries. The prompt said "Copy only explicitly stated information". The prompt now asks for translation. Re-run with Latin-script and Devanagari samples: English, no Devanagari.
2. **"Pass" verdict was impossible to select** (malformed `<option>` tag).
3. The token check accepted only `expires_in === 30`; it now accepts any positive value up to 300.

### Groq accuracy problems seen after the fix

Few runs, one per sample. They show errors the Doctor's review would have to catch; they are not an error rate.

- Devanagari sample: symptoms dropped "four days". The Doctor said a viral infection was possible and not certain; the prescription said "possible" but the Patient summary said "likely".
- "सिर्फ़ दर्द हो तब" (only when there is pain) became "as needed for pain" in the longer samples.
- Longer samples: "खांसी से आंख खुल जाती है" (the cough wakes me) became "cough sometimes wakes the eyes". Sleep, appetite and work stress were filed under history.
- The "return if no better in three days" instruction went to advice with follow-up left blank (5-minute size), and into both fields (15-minute size).
- In these samples, unspoken vitals and tests stayed blank, and no unspoken drug or dose appeared.

## 30–35 minute visits: Groq FAILS on the current account

The user says normal visits are **30–35 minutes**, longer than the spec's 15-minute target. Typed, mostly-Devanagari, repeated-filler transcripts at an assumed 150 words/min were sent in one request each:

| Size | Result |
| --- | --- |
| about 4,500 words (30 min) | **HTTP 413** `Request too large ... tokens per minute (TPM): Limit 8000, Requested 10287` |
| about 5,250 words (35 min) | **HTTP 413**, `Limit 8000, Requested 11828` |

The error's `retry-after` does not help: the single request is larger than the per-minute limit, on service tier `on_demand`. Slower or quieter visits produce fewer words and may fit; not tested. Options, none built or tested: a paid Groq tier with a higher limit (the error suggests Dev Tier; its limits for this account are unchecked); splitting the Transcript into several requests spread over time and merging the results; or another provider. **This needs a user decision before ticket 05.**

Deepgram for the same lengths ([pricing](https://deepgram.com/pricing), read 2026-11-29, pre-recorded pay as you go, under a heading marked promo pricing; speaker diarization and smart formatting listed as included): multilingual $0.0052/min = $0.156 to $0.182; English $0.0043/min = $0.129 to $0.151. At 64 kbit/s the file is about 14–17 MB (calculated) against a 2 GB limit; requests over 10 minutes of processing time out ([limits](https://developers.deepgram.com/docs/pre-recorded-audio)). No long audio has been uploaded. The spike page stops recording at 15 minutes.

## Split-Transcript test (one run): fits the limit, Draft NOT accurate enough

Run with the user's approval: `node spikes/ai-check/chunk-test.ts`. Typed, made-up, mostly-Devanagari Transcript of 5,222 words (35 minutes at an assumed 150 words/min), with varied but templated small talk and planted facts. Split between speaker turns into 4 parts of about 1,300 words; one notes call per part, then one combine call. Strict output, low effort, 2,000 completion cap, waits taken from rate-limit headers. No audio, no real speech.

**Limits:** all 5 calls returned 200 with no 429. 15,289 tokens (parts 3,234–3,499 each; combine 1,874). 88 s wall time, mostly three waits of about 27 s. With the published 200K tokens/day (unverified for this account) that is about 13 such Drafts a day.

**Accuracy, judged by reading the Draft against expectations written before the run:**

| Expected | Result |
| --- | --- |
| Sore throat and dry cough, five days | Pass |
| Amlodipine 5 mg every morning, for blood pressure | Partial: "once daily", morning lost; reason only in summaries |
| No fever | Pass in prescription; absent from summaries |
| Penicillin allergy, no asthma | Pass |
| Ibuprofen causes stomach burning (cut between question and answer) | Partial: kept, but filed as a symptom and summaries call it a recent complaint |
| Possibly viral, not certain | **FAIL: diagnosis blank** |
| Cetirizine changed 10 mg to 5 mg | Pass: only 5 mg shown |
| Paracetamol 650 mg only for pain, max three a day | Pass in prescription; summaries drop the maximum |
| No antibiotic needed | **FAIL: missing everywhere** |
| Warm salt-water gargles | Pass |
| Follow-up changed from five days to three | **FAIL: advice still says return after five days, follow-up says three** |
| Vitals and tests blank | Pass |
| English only | Pass |

Also wrong: symptoms includes small talk (sleep, tension, dust and screen exposure, partly worded as "impact"), history is mostly small talk, and a summary mentions the Jaipur trip.

**Where it went wrong:** the diagnosis and antibiotic exchanges were each wholly inside one part (parts 2 and 3), and that part's notes omitted them. So the cut did not cause those losses. Both follow-up instructions reached the combine call (five days in part 3 advice, three days in part 4 follow-up); `changesToEarlierInstructions` was empty in every part and combining did not reconcile them. The cut-point check was weak: the answer repeated the drug name, so it made sense without its question.

**Not established:** whether a single request would do better (it cannot fit on this tier), an error rate (one run), or behaviour on real Nova-3 output. The prompts were not tuned or re-run after seeing the result.

## User-reported Deepgram test

On 2026-11-29 the user reported: "I have tested with Deepgram, and it works fine." No result notes were shared, so browser token upload, Hindi script, medicine names, speaker labels, number of speakers and length remain unrecorded. No ticket box is ticked on this report alone.

## Groq limits and 15-minute estimate

Account values from response headers: **8,000 tokens per minute**, **1,000 requests per day**. Requests per minute and tokens per day are **unverified** (read them on the account Limits page).

Typed, mostly-Devanagari transcripts sent to Groq (filler turns repeated to reach length):

| Size | Prompt tokens | Completion | Total | Time | Result |
| --- | --- | --- | --- | --- | --- |
| about 750 words (5 min) | 2,194 | 576 | 2,770 | 1.9 s | 200 |
| about 2,300 words (15 min at about 150 words/min) | 5,243 | 477 | 5,720 | 1.7 s | 200 |

- About 2 tokens per word plus about 700 fixed. The 15-minute size fit in one request.
- Margin is limited: about 2,300 tokens left of 8,000, roughly 1,000 more words. A faster-spoken visit (about 200+ words/min) could exceed it. That ceiling is extrapolated, not tested.
- Prompt plus the 3,000 completion cap was 8,243, over 8,000, and the request was still accepted. One observation; do not rely on how Groq counts the cap.
- The limit is shared by everyone using the key. A second long Draft or an immediate retry in the same minute is likely to be refused. Ticket 05 needs a clear retryable failure.
- If tokens per day is the published 200K (unverified for this account), that is about 35 Drafts of this size a day.
- Repeated filler is not real speech. Real Nova-3 output may tokenize or reason differently.

### Audio file limits for 15 minutes

At the requested 64 kbit/s, about 7.2 MB plus container overhead (calculated; the page reports the real size after a run, and browsers may ignore the bitrate). The earlier session recorded Deepgram's [pre-recorded limits](https://developers.deepgram.com/docs/pre-recorded-audio) as 2 GB per file and a possible timeout when processing takes over 10 minutes (a processing-time limit, not an audio-length limit); not re-checked. Groq receives text only, so its audio limits do not apply. No 15-minute audio has been uploaded.

## Price effect of opting out

[Deepgram changelog, 5 March 2026](https://developers.deepgram.com/changelog/2026/3/5): "Pay as you Go and Growth customers can now opt in or out of the Model Improvement Program with no impact on the rates listed on deepgram.com/pricing." Other contract types are not covered. This account's billing was not checked. The [program page](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program) says to add `mip_opt_out=true` to every request to be excluded and says nothing about price; older third-party and community posts mention higher rates.

The earlier session recorded pre-recorded pay-as-you-go rates of $0.0052/min multilingual and $0.0043/min monolingual from [Deepgram pricing](https://deepgram.com/pricing) ($0.078 and $0.0645 per 15 minutes). Not re-checked.

## Still required: the speaking test

- Recording in a real browser, playback, retry, audio deletion.
- Temporary-token upload from the browser, including CORS.
- Real Hindi-English speech: medicine names, doses, instructions, Hindi script.
- Speaker labels and Doctor/Patient roles with two people (untested if only one speaks).
- Missing or invented details in the Draft.
- Actual time, tokens, audio size.
- Account requests per minute and tokens per day.
- `mip_opt_out` visible in Deepgram Usage logs.

## Checks run

- `node --test spikes/ai-check/server.test.ts`: 8 pass. Providers are faked, so these do not show that the services work or that the Draft is accurate or English.
- Strict TypeScript no-emit check (TypeScript 7.0.2): pass.
- No key or token was printed. No audio is in the project folder.

## Handoff

Only `spikes/ai-check/` and the ticket 02 file were edited. One read-only `git rev-parse` was run by mistake despite the no-Git rule (it reported no repository then); nothing was changed by it. No root package file change is needed. The spike's Draft shape is experimental: it takes Section titles (up to 16), while `shared/domain/sections.ts` uses IDs and titles (up to 30). Ticket 05 should follow the shared contract.

## Sarvam `sarvam-105b`: long Transcript in one request (integrator, 2026-11-29)

`sarvam-test.ts` reads the same typed, made-up 5,222-word Transcript, Sections, shared rules and 13 expected facts from `chunk-test.ts`, and sends everything in one request to `POST /v1/chat/completions`, temperature 0.2. The final-Draft instructions are new but close to the split run's combine prompt. The facts and wording of the instructions were not changed between settings, apart from describing the JSON shape when strict output was off. About 10,000 prompt tokens (Sarvam's count). All 15 requests returned HTTP 200.

| Setting | Runs | Time | Reasoning tokens | Result |
| --- | --- | --- | --- | --- |
| strict `json_schema`, low / medium / high, 4,096 cap | 3 / 2 / 2 | 0.9–6.5 s | 0 | **All 7 unusable** |
| no schema, low / high, 4,096 cap | 2 / 2 | 25–33 s | 4,095 | **No Draft**: stopped at the cap while still reasoning |
| no schema, low, 16,384 cap | 4 | **24, 28, 42, 59 s** | 5,704–8,340 | **3 runs had all 13 facts; 1 run had 12** |

**Strict output (7 runs):** "no antibiotic" was missing in all 7. One Draft was completely blank yet matched the shape. All 6 others listed the old 10 mg dose as a medicine and had a wrong or contradictory follow-up. 3 contained Hindi. Two invented content ("dulness in the heart"; "Past medical history: No known conditions. Family history: No known conditions."). The cause of the 0 reasoning tokens is inferred from this comparison, not documented. The `/v2` endpoint was not tried.

**No schema, 16,384 cap (4 runs, judged by reading each Draft):** all matched the shape (checked by the script, not enforced by Sarvam), all were English, vitals and tests stayed blank, and each had the current 5 mg dose, paracetamol only when in pain with the maximum of three, possible-not-certain viral wording, no antibiotic and the three-day follow-up in the Prescription fields. Problems:
- One run left out "no fever" everywhere.
- 2 of 4 Patient summaries left out both "no antibiotic" and the possible viral diagnosis.
- One run listed the Patient's existing Amlodipine under medicines beside the new ones, so it reads as part of this Prescription.
- History and some summaries are filled with small talk.

**Time:** 2 of 4 runs took more than 30 s, and 3 of 4 more than the adapter's 25 s. A call the browser waits on cannot rely on this.

**Cost, from list prices:** about ₹0.26–0.32 per Draft before GST at uncached input price (₹10 input and ₹25 output per million tokens). The whole test is estimated at under ₹3; the dashboard was not checked. The account accepted a 16,384 cap, above the 4,096 documented for the Starter plan.

**Not established:** real Nova-3 output or real speech, an error rate (4 runs of one typed Transcript), whether prompt changes would fix the omissions, and Sarvam's terms on medical use or training. This is not a like-for-like comparison with the split Groq run: both the model and the method differ.

Reproduce: `MAX_TOKENS=16384 node spikes/ai-check/sarvam-test.ts 4 low no-schema` (add `TEMPERATURE=0 SEED=7` for the temperature 0 runs). Strict runs: `node spikes/ai-check/sarvam-test.ts 2 low`.

### Follow-up: reasoning off, and temperature 0 (9 more runs)

The 15 runs above used temperature 0.2. Sarvam accepts `temperature` 0–2 and a beta `seed`, and its docs say output is not bit-reproducible even at 0. The script takes `TEMPERATURE` and `SEED`.

| Setting | Runs | Time | Result |
| --- | --- | --- | --- |
| no schema, reasoning off (`none`), temp 0.2 | 2 | 3.2–5.7 s | **Unusable**: wrong JSON shape, Hindi, old 10 mg dose, "no antibiotic" missing |
| no schema, low, 16,384 cap, **temp 0, seed 7** | 4 | **32, 43, 30, 45 s** | **4 different Drafts**; only 1 had all 13 facts cleanly |
| strict, low, **temp 0, seed 7** | 3 | 2.3–7.0 s | **3 different Drafts, all unusable** (old dose, "no antibiotic" missing) |

The 4 reasoning runs at temperature 0:
- One lost "no antibiotic" everywhere and turned "possibly" viral into "probably". Another also said "probably".
- One dropped "every morning" from the existing Amlodipine.
- Two said "two to three cups of tea"; the Transcript says two.
- One Patient summary told the Patient to "continue Amlodipine", which nobody said.
- 3 of 4 took more than 30 s, and all took more than 25 s.

**Conclusion:** temperature 0 did not make output identical, faster or fix strict mode. These small samples (4 runs each) do not show that it is more or less accurate than 0.2. Reasoning off was fast but unusable. The script's default stays 0.2.

**Appwrite, for a background design (docs read 2026-11-29, nothing tried):** a call the browser waits on is cut off at 30 s. [Asynchronous executions](https://appwrite.io/docs/products/functions/execute) are limited by the function's timeout, [at most 900 s](https://appwrite.io/docs/products/functions/functions). Their response body is not stored, so the Draft and any failure would have to be saved on a record the browser reads. The pages do not say whether the caller's JWT header arrives on an asynchronous run (our handler needs it) or whether the Free plan limits the timeout.

All 24 Sarvam requests returned HTTP 200. Estimated total cost at list prices: under ₹5 before GST; the dashboard was not checked.

### `v2` instructions: 10 runs, plus 3 on an unseen Transcript (temperature 0.2)

Setup and scoring are in `SCORING.md`, committed in `c6e1714` with the instructions, before these runs. Same settings as the earlier temperature 0.2 reasoning runs; only the added rules differ. Every reply is in `sarvam-runs/` (reasoning text not saved). Graded by the integrator by reading each Draft; the key points on the first Transcript and the unseen misses were cross-checked by text search.

| Run | Time | Reasoning tokens | Prescription facts (13) | Patient summary (6) | Errors E1–E5 |
| --- | --- | --- | --- | --- | --- |
| 1 | 72 s | 11,382 | 13 | 6 | none |
| 2 | 40 s | 6,327 | 13 | 6 | none |
| 3 | 42 s | 10,336 | 13 | 6 | none |
| 4 | 24 s | 10,019 | 13 | 6 | none |
| 5 | 20 s | 8,225 | 13 | 6 | none |
| 6 | 27 s | 7,575 | 13 | 6 | none |
| 7 | 28 s | 8,627 | 13 | 6 | none |
| 8 | 50 s | 16,383 | **no Draft** (hit the cap while reasoning) | | |
| 9 | 33 s | 13,021 | 13 | 6 | none |
| 10 | 49 s | 10,185 | 13 | 6 | E5: summary says the Patient "presented with" stomach burning |
| Unseen 1 | 49 s | 10,675 | 13 | **5: "no scan needed" missing** | none |
| Unseen 2 | 55 s | 9,474 | **12: "every morning" missing** | **5: "no scan needed" missing** | none |
| Unseen 3 | 38 s | 16,383 | **no Draft** (hit the cap) | | |

**First Transcript:** 9 of 10 runs gave a Draft; all 9 had 13/13 and 6/6. The earlier instructions, over 4 runs, gave 3 of 4 at 13/13, 2 of 4 complete Patient summaries and one E1; `v2` had no E1 to E4.

**Unseen Transcript:** 2 of 3 runs gave a Draft; 1 of 2 had 13/13, and neither Patient summary was complete. The first Transcript's result did not fully carry over. There is no `v1` run on the unseen Transcript, so how much `v2` helps there is unknown.

**Problems the scores do not capture:**
- 2 of 13 runs gave no Draft. With the earlier instructions, all 4 runs at this cap and temperature did, using 5,704–8,340 reasoning tokens; `v2` runs used 6,327 to 16,383.
- All 9 first-Transcript Prescriptions include "Do not take Cetirizine 10 mg" under medicines or advice, which a Patient could find confusing.
- History is still full of small talk. 3 of 9 first-Transcript Drafts list the past Ibuprofen reaction under symptoms, and unseen run 1 put travel, commute and diet under symptoms.

**Time:** 20–72 s; 9 of 13 runs took more than 30 s. **Cost at list prices:** about ₹0.37 per run on average on the first Transcript (up to about ₹0.51); under ₹5 for these 13 before GST, not checked on the dashboard.

**Not established:** behaviour on real Nova-3 output or real speech, an error rate (two typed Transcripts that share their small talk), and Sarvam's terms on medical use or training.
