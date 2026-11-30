# Write the Draft with Sarvam, in the background

Replaces the report-writing model in 0003; transcription is unchanged. The user chose this on 2026-11-29. A Draft is written by Sarvam `sarvam-105b` in one request, with reasoning on `low`, temperature 0.2, a 16,384 output limit and **no strict structured output**. The server checks the reply's shape itself. The call can take over a minute, so "create-draft" runs as a background (asynchronous) function execution and records success or failure on the Appointment.

## Why

Evidence is in `spikes/ai-check/RESULTS.md`. All Transcripts were typed and made up, about 5,200 words (a 30–35 minute visit).

- **Groq** (the earlier choice): on the account's 8,000 tokens per minute, one request was refused. Splitting it gave an inaccurate Draft in the one run tried.
- **Sarvam with strict output** did no reasoning and gave unusable Drafts in all 10 runs, at temperature 0.2 and 0. With reasoning off it was also unusable.
- **Sarvam as chosen, with the `v2` instructions:** on the first Transcript, 9 of 10 runs gave a Draft with all 13 expected facts and a complete Patient summary. On a second, unseen Transcript, none of 3 runs was fully right. 2 of all 13 runs hit the output limit with no Draft. They took 20–72 seconds.

## Consequences

- The Doctor's review is essential. A Draft can omit something spoken, including from the Patient summary.
- The same input can give a different Draft each time, even at temperature 0.
- A run can fail with no Draft, so retry is a normal path.
- Appwrite cuts off a call the browser waits on after 30 seconds and does not store a background run's reply. The browser reads the result from the Appointment.
- Appwrite's open-source code (`main` branch, read 2026-11-29) passes the Doctor's token to a background run, valid for the function timeout plus 60 seconds. This is not yet tested on a real project.
- Sarvam's documented output cap for its Starter plan is 4,096. This account accepted 16,384.
- Sarvam's terms (version 2.0, effective 29 July 2026) showed no ban on a demo or on clinical use. Section 10.1 bars licensed professional advice without a qualified professional and a clear AI disclosure, and bars automating high-stakes medical decisions without meaningful human review. Approval gives the review; the app must also show the disclosure. Section 17.6 says the services are not designed for high-risk activities where failure could lead to injury. Part of section 10.5 was not read. This is not legal advice, and real clinical use needs a fresh check.
- Sarvam's documents disagree on whether API content trains its models (opt-out in the privacy policy, opt-in in the licence) and on default retention (30 days or indefinite). The account owner should opt out of training and set retention to zero. Only made-up consultations may be sent.
