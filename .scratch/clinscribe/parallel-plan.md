# ClinScribe parallel build plan

Four sessions: three builders (A, B, C) and one integrator and reviewer (D). Tickets are in `issues/`.

## Order

A ticket starts when everything in its "Blocked by" line is merged into `main`. Waves show the intended order; no session needs to wait for a whole wave to finish.

| Wave | A | B | C | D (integrator) |
|---|---|---|---|---|
| 0 | 01 Foundation | 02 AI check | wait | wait, then review 01 |
| 1 | 03 Doctor setup | 04 Recorder | 08 Approval and edit functions | review, merge |
| 2 | 06 Appointments | 07 Transcription | 05 Draft function | review, merge |
| 3 | 09 Review screen | 10 PDF | 11 Patient access | review, merge |
| 4 | fix findings | fix findings | fix findings | 12 End-to-end check |

- C takes 08 before 05 so it does not wait on the AI check.
- 05 and 07 need ticket 02 to pass. Do the speaking test early.
- **Smallest Doctor demo:** 01-10, plus the Doctor parts of 12. If time runs short, leave 11 for last.

All four sessions use Claude Code. Builders start tickets 01 and 03-11 with `/mattpocock-skills:implement <ticket file path>`, followed by the matching prompt below. Ticket 02 and the integrator use the plain prompts. Do not use `implement-spec`, which would build every ticket from one session.

Review matters most for 08 and 11, which control what a Patient can see. D must be a separate session that did not build the ticket, and reviews it from the ticket, spec and diff.

## Before starting

1. Rename the `.env` labels to the names in `.env.example`.
2. Create an Appwrite project and have its project ID and API endpoint ready.
3. For the ticket 02 speaking test, prepare a made-up 3-5 minute Hindi-English visit and, if possible, a second person to play the patient.
4. Allow the ticket 01 session to run `git init` and commit.

## Working folders

During wave 0 there is no Git yet. A and B share the project folder: B edits only `spikes/ai-check/` and runs no Git commands. D commits B's work after ticket 01 is committed, leaving out audio.

After ticket 01 is committed, D stays in the main folder on `main`. From the main folder, create one worktree per builder:

```sh
git worktree add ../clinscribe-a -b lane-a main
git worktree add ../clinscribe-b -b lane-b main
git worktree add ../clinscribe-c -b lane-c main
cp .env ../clinscribe-a/
cp .env ../clinscribe-b/
cp .env ../clinscribe-c/
```

`.env` is ignored by Git, so it must be copied. Each worktree also needs its own dependency install. Start a new agent session inside each folder.

## Shared files and services

- After ticket 01, only D changes the shared definitions and contracts, the Appwrite config, `package.json`, the lockfile and `AGENTS.md`.
- A builder that needs such a change writes it under `## Comments` in its ticket and tells the user. The user passes it to D.
- All sessions share one Appwrite project. Only D changes its collections, buckets and permissions. D also deploys functions, from `main`.
- The user assigns tickets. A status change on one branch is invisible to the others, so agents do not pick or claim tickets.

## Handoff loop

1. The builder finishes, runs the tests and commits on its own branch.
2. D reviews the diff against the ticket and spec, merges into `main` one branch at a time and runs the tests. D sends problems back to the builder.
3. Before its next ticket, a builder merges the latest `main` into its branch.

## Taking over work started in another tool

Stop the other tool's session before a Claude Code session works in the same folder. Keep its files. The new session reads them first, then fixes or continues them; it does not delete them or start over without asking.

## Prompts to paste

Use `prompts.md` in this folder. It has the prompt for every ticket and the rules each session follows.
