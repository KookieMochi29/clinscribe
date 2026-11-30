# Ticket 02: Check the AI services with a real recording

Local, throwaway spike. No app code imports this folder. It does not use or modify Appwrite.

## Open it

From the project root, with **Node 22.18+ (or Node 24/26)**:

```sh
node spikes/ai-check/server.ts
```

Open **http://127.0.0.1:4317** in current Chrome or Safari. `http://localhost:4317` works too. If the port is busy:

```sh
AI_CHECK_PORT=4318 node spikes/ai-check/server.ts
```

There are no runtime dependencies or package-install steps. The server reads the root `.env` relative to this file, accepting `DEEPGRAM_API_KEY` / `GROQ_API_KEY`. For the existing wave-0 file, it also accepts the legacy labels `Nova-3` / `groqcloud`. Process environment variables with the standard names take priority. The spike never rewrites `.env`, prints keys, or serves arbitrary files.

Do not expose this local server publicly. It deliberately has no app authentication: only loopback access (`127.0.0.1` or `localhost`), same-origin POSTs and a strict file allowlist. Ticket 07 must use signed-in Doctor authorization if it adopts a token function.

## Before the speaking test

The Deepgram key needs at least Member permission to create temporary tokens (otherwise HTTP 403). The server reads `.env` only at startup, so restart it after changing a key. Never paste a key into chat.

## Test-only server upload

If the temporary-token upload fails, the page records the failure and sends the same audio through the local server to Nova-3 (`/api/transcribe`), always with `mip_opt_out=true`. Audio passes through server memory only. This lets the speaking test run, but it does not make the token requirement pass, and it is not a decision about the app.

## Speaking test

1. Prepare a **made-up 3–5 minute Hindi-English consultation**. Use two people, one Doctor and one Patient, if possible. Choose a few medicine names and exact instructions, an explicit negative, and fields to deliberately leave unspoken. This is transcription/extraction testing, not medical advice.
2. Select the spoken language and actual number of people. Add the Doctor's Sections. The spike's Draft shape is experimental and is not an app contract.
3. Optionally enter reference facts. These stay in the tab and result download; they are never sent to the models, so the model cannot fill blanks from them.
4. Confirm recording consent, start, speak and stop. Listen to playback if useful. Nothing is transcribed while recording. The 15-minute automatic stop is a guard, not evidence that a full visit works.
5. Click **Transcribe & draft**. A token is minted just before the upload. The tab posts the finished audio directly to Deepgram with `Bearer` auth, `model=nova-3`, `language=multi` (or `en`), `diarize_model=latest`, `mip_opt_out=true`, `smart_format=true`, `utterances=true`. No medicine hints are used, to establish a baseline.
6. A failed transcription retains audio in memory for retry or explicit deletion. A nonempty Transcript deletes audio, its chunks and playback URL before Groq runs. If Groq fails, retry using the retained Transcript. Refreshing or closing loses all tab data. There is no audio download, browser storage or server audio storage.
7. Compare Transcript and Draft against what you said. Record medicine errors, swapped speaker labels/roles, missing/invented details, and Hindi script. Raw Transcript script is preserved for assessment; all Draft fields and summaries are instructed to be English. One actual speaker means speaker labels **and** roles remain untested, even if a second voice is acted.
8. Enter RPM and TPD from your Groq account Limits page; the returned headers establish only TPM and RPD. Select a verdict and download result notes. Share those notes back to finish the ticket. Do not include keys or audio.

No Patient receives anything. There is no Approval or sharing flow. The Draft is unapproved and requires Doctor review.

## Failure alternatives

- A token-grant 403 can mean the Deepgram key lacks Member permission. See the token-auth documentation linked in RESULTS.md. Do not put a long-lived key into the browser to bypass it.
- If a temporary-token browser upload fails, record the status and whether it was a network/CORS failure. Retry mints a new token. Proposed alternative: the authenticated transcription server function accepts the upload and calls Deepgram server-side, always opting out. Do not adopt or deploy this automatically; report the outcome before tickets 05 or 07.
- Groq 429 or a projected request exceeding the account limit is not solved by rapidly retrying. Record the limit and Retry-After, then assess the request budget before continuing.
- If either provider cannot handle this sample, stop and report it. Do not mark the AI gate passed from successful fake tests.

## Checks

```sh
node --test spikes/ai-check/server.test.ts
node --check spikes/ai-check/server.ts
node --check spikes/ai-check/groq.ts
node --check spikes/ai-check/browser.ts
```

The tests send standard Request objects through the server handler, with only external provider HTTP calls replaced by fakes. They check response behavior and provider request settings. They cannot prove real service compatibility, browser CORS/microphone behavior, medical accuracy or 15-minute capacity.

With TypeScript and current `@types/node` available, semantic checking is:

```sh
npx tsc --noEmit --strict --target ES2023 --module NodeNext --moduleResolution NodeNext --allowImportingTsExtensions --lib ES2023,DOM --skipLibCheck --types node spikes/ai-check/server.ts spikes/ai-check/groq.ts spikes/ai-check/server.test.ts spikes/ai-check/browser.ts
```

The server has been started and checked over a real local socket. No browser or microphone test has been run yet.

## Split-Transcript check

`node spikes/ai-check/chunk-test.ts` sends one typed, made-up 35-minute-sized Transcript to Groq in parts and combines the notes. It uses about 15,000 tokens of the account limit and takes about 90 seconds. It is not part of the page. See RESULTS.md.

## Sarvam single-request check

Scoring rules and saved replies: `SCORING.md`, `sarvam-runs/`. Add `PROMPT=v2`, `TRANSCRIPT=heldout` or `OUT_DIR=` as needed.

`node spikes/ai-check/sarvam-test.ts [runs] [low|medium|high|none] [no-schema]` sends the same Transcript to Sarvam `sarvam-105b` in one request. It needs `SARVAM_API_KEY` in `.env` and spends Sarvam credit. The latest setting tried: `PROMPT=v2 MAX_TOKENS=16384 node spikes/ai-check/sarvam-test.ts 10 low no-schema`. See RESULTS.md.

## Handoff

Follow `.scratch/clinscribe/parallel-plan.md`: wave-0 builder B edits only this folder and runs no further Git commands. The integrator commits it after ticket 01, excluding audio. `RESULTS.md` contains the evidence and a ticket-comment handoff; the live speaking result is still pending. Evidence from the typed and synthetic-speech preflight is there too.
