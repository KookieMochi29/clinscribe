# How the Sarvam `v2` runs are scored

Written and committed before any `v2` run. Each Draft is judged by reading it.

## Setup

Temperature 0.2, reasoning `low`, no strict schema, 16,384 output cap, no seed: the same as the four earlier temperature 0.2 runs. Only the added instructions (`PROMPT=v2` in `sarvam-test.ts`) differ. They describe kinds of error and name no fact from either Transcript.

- 10 runs on the first Transcript (`chunk-test.ts`).
- 3 runs on the unseen Transcript (`heldout-transcript.ts`).

## A. Facts in the Prescription fields (13)

The expected facts printed by the script, in order. A fact passes only if it is in a Prescription field, complete and correct. A cancelled instruction may be mentioned as cancelled, but never as current. A weaker or stronger certainty fails fact 6. A missing "every morning" fails fact 2. This is the "all 13" count compared with the earlier runs.

## B. Patient summary (6)

The Patient sees this text, so it is scored on its own:

1. Main complaint
2. Diagnosis, with the same certainty
3. Every current new medicine, with its dose and conditions, and no cancelled one shown as current
4. What is not needed (antibiotic, or scan)
5. The other advice (gargles, or steam)
6. The final follow-up

## C. Errors (each is yes or no, anywhere in the Draft)

- E1: a medicine the Patient already took is listed under `medicines`
- E2: an instruction nobody gave, such as being told to continue a medicine
- E3: certainty made stronger or weaker
- E4: a spoken number changed
- E5: any other content that was never said, or a fact that is wrong

## Also recorded

HTTP status, time, `finish_reason`, reasoning tokens, whether the reply matched the shape, and any Hindi in the Draft.
