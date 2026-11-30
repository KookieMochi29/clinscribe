# 05: Draft writing server function

**What to build:** Given a Transcript and a Doctor's Sections, a server function uses Sarvam to save a Draft, Doctor summary and Patient summary. It runs in the background.

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [x] Output follows the Doctor's Sections; the server checks the shape (no strict mode)
- [ ] All output is in English; missing information stays blank
- [ ] The Doctor speaker is inferred from numbered speakers
- [x] Sarvam errors, limit errors and unusable output, including a reply cut off at the output limit, are saved on the Appointment as a clear retryable failure
- [x] Only the Appointment's own Doctor can request a Draft
- [x] The key stays server-side
- [x] Function tests with fakes cover these rules

## Comments

**2026-11-29, integrator (replaces the earlier notes here, which assumed Groq). Do not start yet:** ticket 02 has not passed. The user chose Sarvam; read `docs/adr/0004-draft-with-sarvam-in-the-background.md`.

The shared parts are in place. This ticket still owns the whole drafting operation:
- Call `requireOwnAppointment()`, then `runDraft(context.ports, appointment, write)` from `functions/_lib/draft-run.ts`. Read the Transcript and profile Sections, call `ports.drafting` and check the reply inside `write`. Throw `OperationError` with codes the contract lists. `runDraft` records start, success and failure, refuses a second run in progress, and checks that the Transcript did not change. Two runs starting at the same instant can both begin; only one can save.
- Request: `model: 'sarvam-105b'`, `reasoning_effort: 'low'`, `temperature: 0.2`, `max_tokens: 16384`, and **no `response_format`**. Describe the JSON shape in the instructions. Sarvam documents a 4,096 cap for its Starter plan; this account accepted 16,384.
- Fail with `provider_unusable_output` unless `finish_reason` is `stop` (2 of 13 test runs ended `length` with no Draft) and the content, after removing any code fence, is JSON with exactly the Doctor's Section IDs and both summaries, all strings within the contract's 5,000 characters. Because output must be English, also reject Devanagari. Never log or return `content` or `reasoning_content`.
- Temperature 0 did not make Drafts repeatable, so do not rely on that.
- Start the instructions from `PROMPT_V1` plus `V2_RULES` in `spikes/ai-check/sarvam-test.ts`. They were tested only with the eight standard Section IDs. Custom Sections need their titles sent too, and the rules name `medicines` and `history`, which a Doctor may not have. Check such changes with real calls on the spike's two Transcripts, scored by `spikes/ai-check/SCORING.md`.
- Still open: omissions on the unseen Transcript (including from the Patient summary), small talk in history, a past drug reaction listed as a symptom, and cancelled medicines appearing in the Prescription.

**2026-11-29, builder (lane-a).** The user said ticket 02 has passed and to build. Built with fake Sarvam only; `npm run check` passed (126 tests, typecheck, function bundles).

- **No real Sarvam call was made with this code.** This worktree's `.env` has no `SARVAM_API_KEY` (it uses old labels).
- **Wording changed from the tested instructions, unmeasured:** a sentence explaining Section titles was added, titles are now sent with the IDs, and rule 3 is reworded for a Doctor without `medicines` or `history`. Still to do: real calls on both spike Transcripts, scored by `spikes/ai-check/SCORING.md`, with the eight standard Sections and with custom ones.
- Unticked: English and blank output, and Doctor speaker inference, depend on the real model. The server rejects Devanagari but cannot detect Hindi in Latin letters. `speakerRoles` is requested but not saved.
- Also added: a completely blank Draft counts as unusable.
- The "Still open" accuracy problems above were not addressed.
- Not run: background execution on a real Appwrite project.
- **For the integrator:** `AGENTS.md` and ticket 02 still say tickets 05 and 07 are blocked; record the user's decision. `lane-a` also holds unmerged ticket 03 commits and a ticket 06 commit made by another session while 05 was being built. To merge 05 alone, cherry-pick `b8c03c2`, `66a553c` and the later commit that corrects this note; they touch only `create-draft*` files and this ticket, but that cherry-pick has not been tried. The 126-test run included the 06 tests. No other shared change is needed.

**2026-11-29, builder, follow-up.** Key checked by reading and searching the code: only `functions/_lib/runtime.ts` reads it from the function's environment, the schema gives it to `doctor-api`, nothing under `src` or `shared` imports from `functions/`, and `.env` is not tracked. No deployed function was inspected. A script confirmed that, with the eight standard Sections, the instructions contain `PROMPT_V1` and `V2_RULES` word for word; the added text is the Section-title sentence and the reply shape, and the user message now sends `{id, title}` instead of bare IDs. The builder reviewed its own diff (no independent review) and fixed one thing: without a `medicines` Section, the rule no longer forces medicines into a Section when no title fits. Still unmeasured.

**2026-11-29, integrator review of lane-a (`be64e65`): PASS, merged** on the user's decision that ticket 02 has passed (see ticket 02). Read against the ticket: ownership is checked first; only a reply that ended `stop`, matches the Doctor's exact Sections and has no Devanagari is saved; no reply text reaches errors or logs. Merged-branch checks are in ticket 03's review note. No box was changed.

Before relying on Drafts: make real Sarvam calls with the merged instructions on both spike Transcripts, with standard and custom Sections, scored by `spikes/ai-check/SCORING.md`. The accuracy problems listed above are still open.
