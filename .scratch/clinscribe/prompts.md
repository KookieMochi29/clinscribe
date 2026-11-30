# ClinScribe copy-paste prompts

Each prompt goes in as one message. A, B and C are builders; D reviews and merges. All use Claude Code. Order and folder setup are in `parallel-plan.md`.

## Prompts

### Ticket 1 (A, main folder)

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/01-scaffold-and-contracts.md
Follow "Ticket 1 rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 2 (B, main folder, beside Ticket 1)

Stop Codex first.

```text
Do .scratch/clinscribe/issues/02-ai-pipeline-check.md. Follow "Ticket 2 rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 3 (A) - needs 1

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/03-doctor-setup.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 4 (B) - needs 1

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/04-recorder.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 5 (C) - needs 1, and 2 passed and merged

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/05-draft-function.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 6 (A) - needs 1, 3

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/06-appointments.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 7 (B) - needs 1, 4, and 2 passed and merged

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/07-transcription.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 8 (C) - needs 1

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/08-approval-and-edit-functions.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 9 (A) - needs 5, 8

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/09-review-screen.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 10 (B) - needs 3, 8

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/10-prescription-pdf.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 11 (C) - needs 1, 8

```text
/mattpocock-skills:implement .scratch/clinscribe/issues/11-patient-access.md
Follow "Builder rules" in .scratch/clinscribe/prompts.md.
```

### Ticket 12 (D, main folder) - needs 3-11 merged

```text
Run .scratch/clinscribe/issues/12-end-to-end-check.md. Follow "Integrator rules" and "Ticket 12 rules" in .scratch/clinscribe/prompts.md.
```

## D's prompts

Start D after Ticket 1 is committed:

```text
You are the integrator. Follow "Integrator rules" in .scratch/clinscribe/prompts.md. First review Ticket 1, which is already committed on main.
```

Save Ticket 2, once it has finished and Ticket 1 has passed review:

```text
Review Ticket 2, then commit its spikes/ai-check/ work and ticket results, following the integrator rules.
```

After any of Tickets 3-11 (replace both blanks):

```text
Ticket [NUMBER] is finished on branch [lane-a / lane-b / lane-c]. Review it, merge it if it passes, and run the tests, following the integrator rules.
```

## Rules

### All sessions

- Read `AGENTS.md`, `.scratch/clinscribe/spec.md`, `.scratch/clinscribe/parallel-plan.md` and your ticket. The integrator reads each ticket it reviews.
- Never print secret values or commit secrets or audio. Do not push.
- Never delete or overwrite existing work, or start over, without asking.
- Tick only what you actually verified, and report what is untested.

### Ticket 1 rules

- Build only Ticket 1. Leave server functions as stubs.
- You may run `git init -b main`. Before building, commit the existing planning files only (not `.env`, `spikes/`, audio, `node_modules/` or the root package files). Use that commit as the starting point for the code review.
- `package.json`, `package-lock.json` and `node_modules` may already exist. Inspect them and build on them. Leave `spikes/ai-check/` to session B.
- If a scaffolding tool offers to clear the folder, refuse. Scaffold in a temporary folder and move the app files in.
- Commit your finished work.

### Ticket 2 rules

- Another tool started this work. First review the files in `spikes/ai-check/` and say what works and what is missing, then fix or finish them.
- Change only `spikes/ai-check/` and the Ticket 2 file. Session A owns the root package files; say if you need a change there.
- Build a local page the user can speak into: record, stop, then show the Transcript and Draft. Say how to open it, and wait for the user's speaking test before reporting live results.
- Run no Git commands.
- If either service cannot do the job, stop and tell the user.

### Builder rules (Tickets 3-11)

- Merge the latest local `main` into your branch. Confirm the required tickets are merged and any required service test passed. If not, stop and say so.
- Work only on this ticket. Do not change shared files (see `parallel-plan.md`); write any needed change under `## Comments` in the ticket and tell the user.
- Use `main` as the starting point for the code review.
- Run the tests and commit on your branch. Do not merge into `main` or deploy.
- At the end, report the branch name, what passed and what is untested.

### Integrator rules

- Review each ticket against its ticket file, the spec and the diff. Check Tickets 8 and 11 especially carefully: they control what a Patient can see.
- Send problems back by describing them to the user. Merge into `main` only work that passes, one branch at a time, then run the tests.
- Only you change shared files and the shared Appwrite project, and deploy functions from `main`.
- Commit merges and requested shared-file changes locally.

### Ticket 12 rules

- Use made-up information only. Run every manual check listed in the spec.
- Tell the user when you need them to speak or enter a login code.
- Fix shared and integration problems yourself. Report problems in a builder's ticket so the user can send them back.
