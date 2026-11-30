# ClinScribe: handover and hosting guide

This guide takes the code in this zip to your own GitHub, Appwrite project and API keys. Follow the parts in order.

**What moves:** the code. **What does not move:** accounts, API keys, users, appointments, uploaded files and the website address. You start with an empty app. The zip has no `.env` and no Git history, so your repository starts with one new commit.

Console menu names can change. If a label differs, look for the closest one. Plan limits and prices below were seen on 29 November 2026, so check the current ones.

## Master checklist

- [ ] 0. Create the accounts and install the tools
- [ ] 1. Unzip and check the code on your computer
- [ ] 2. Push the code to your GitHub
- [ ] 3. Create the Appwrite project
- [ ] 4. Set up sign-in
- [ ] 5. Add the `localhost` Web platform
- [ ] 6. Create the three keys (Appwrite, Deepgram, Sarvam)
- [ ] 7. Create `.env`
- [ ] 8. Create the database, storage and functions (`provision`)
- [ ] 9. Upload the function code and provider keys (`deploy`)
- [ ] 10. Host the website on Appwrite Sites
- [ ] 11. Add the website's hostname as a Web platform
- [ ] 12. Test the live app
- [ ] 13. Learn how to release later changes

## How the app is put together

| Part | Where it runs | How it gets there |
| --- | --- | --- |
| Website (Vite + React) | Appwrite Sites | Builds automatically from your GitHub `main` branch |
| `doctor-api`, `patient-api` | Appwrite Functions | **You** run `npm run appwrite:deploy`. A Git push does not update them |
| Sign-in, database, file storage | Appwrite | `npm run appwrite:provision`, plus a few console settings |
| Speech-to-text | Deepgram (Nova-3) | Your API key, held by `doctor-api` |
| Draft writing | Sarvam (`sarvam-105b`) | Your API key, held by `doctor-api` |

---

## 0. Accounts and tools

Accounts: [GitHub](https://github.com), [Appwrite Cloud](https://cloud.appwrite.io), [Deepgram](https://console.deepgram.com), [Sarvam](https://dashboard.sarvam.ai). Deepgram and Sarvam calls use your account's credit.

Install:

- **Node.js 22.18 or later** (this includes npm). Older versions will not run the setup scripts.
- **Git**.
- A terminal. macOS and Linux work as written. On Windows, use PowerShell; `tar` must be available (it is built into current Windows 10 and 11). These steps have not been tried on Windows.

Check:

```bash
node -v    # v22.18.0 or higher
npm -v
git --version
```

## 1. Unzip and check the code

1. Unzip `clinscribe-transfer.zip`.
2. Open a terminal in the `clinscribe` folder. **Run every command in this guide from that folder.**
3. Install and check:

```bash
npm ci
npm run check
```

`npm run check` runs the type check and tests, and builds both functions. It must finish without errors.

4. Optional: try the app on made-up data, with no accounts or keys.

macOS / Linux:

```bash
VITE_USE_SAMPLE_DATA=true npm run dev
```

Windows PowerShell:

```powershell
$env:VITE_USE_SAMPLE_DATA="true"; npm run dev
```

Open the address it prints. Stop it with `Ctrl+C`. In PowerShell, then run `Remove-Item Env:VITE_USE_SAMPLE_DATA`. Sample mode is an imitation; it does not prove that real sign-in, transcription or drafting work.

Prefer Docker? You can run the website without installing Node: see [Optional: run with Docker](#optional-run-with-docker).

## 2. Push the code to your GitHub

1. On GitHub, choose **New repository**.
2. Name it (for example `clinscribe`) and select **Private**.
3. Do **not** add a README, `.gitignore` or license. The repository must be empty.
4. In the `clinscribe` folder:

```bash
git init -b main
git add .
git status
```

5. **Before committing, read the `git status` list.** It must not include `.env`, `node_modules/`, `dist/` or any audio file. The included `.gitignore` excludes them. `.env.example` should be there; it has names only.
6. Commit and push. Replace `YOUR-USERNAME`:

```bash
git commit -m "Initial import of ClinScribe"
git remote add origin https://github.com/YOUR-USERNAME/clinscribe.git
git push -u origin main
```

If Git asks you to sign in, use the browser sign-in, or install the GitHub CLI and run `gh auth login`. GitHub does not accept your account password for a push. If the commit asks for your identity, set `git config user.name "..."` and `git config user.email "..."`.

7. Refresh the repository page and confirm that the files are there and `.env` is not.

## 3. Create the Appwrite project

1. In [Appwrite Cloud](https://cloud.appwrite.io), create a **new, empty project**. Pick a region. The original used Singapore.
2. Open the project settings (or the overview page) and copy:
   - **Project ID**
   - **API Endpoint**: it starts with `https://` and **ends in `/v1`**. Copy the one shown for your region.

Both are public values.

**Free plan limits seen:** 1 database, 1 storage bucket, 2 functions, unlimited sites, 5 GB bandwidth, 15-minute builds. This app uses exactly 1 database, 1 bucket and 2 functions, so do not reuse a project that already has any. **A Free project pauses after 1 week without activity.** Check it before any demo.

You do **not** need to create tables, buckets or functions by hand. Step 8 does that.

## 4. Set up sign-in

Doctors and patients both sign in with a code sent by email.

In **Auth → Settings** (auth methods):

| Method | Setting |
| --- | --- |
| **Email OTP** | **On** (required) |
| **JWT** | **On** (required) |
| **Email/Password** | **Off** (required) |
| Phone, Magic URL, Anonymous, Team Invites | The app does not use them. The original left them on. Turning them off is sensible; test sign-in afterwards |

## 5. Add the `localhost` Web platform

On the project **Overview** page: **Add platform → Web**.

- Name: `Local development`
- Hostname: `localhost`

Enter only the hostname: no `https://`, port or path. Skip any SDK installation steps the console shows; the code already has them.

## 6. Create the three keys

Treat all three like passwords. Never put them in Git, chat, email or screenshots. Create your own; do not reuse anyone else's.

### 6a. Appwrite API key

In your project, open **API keys** (from the Overview page or settings) and create one named `clinscribe-setup`.

| Scope group | Select |
| --- | --- |
| Databases | **All** scopes in the group (databases, tables, columns, indexes, rows, transactions if listed) |
| Storage | **All** scopes in the group (buckets, files) |
| Functions | **All** scopes in the group |
| Auth | **Only `users.read`** |

**Do not skip `users.read`.** Provisioning gives `doctor-api` that permission, and on the original project the functions could not be created while the setup key lacked it.

Set an expiry date. The key is used only by the setup and deploy commands on your computer, so the running app does not need it. When it expires, create a new one and update `.env`. Copy it straight into `.env`.

### 6b. Deepgram API key

In the Deepgram Console, open **API Keys** and create a key with the **Member** role or higher. `doctor-api` uses it to create short-lived tokens for the browser, and [Deepgram requires at least Member for that](https://developers.deepgram.com/docs/token-based-authentication). A lower role causes transcription to fail.

### 6c. Sarvam API key

In the Sarvam dashboard, create an API subscription key. Make sure the account has credit.

## 7. Create `.env`

```bash
cp .env.example .env
```

(Windows PowerShell: `Copy-Item .env.example .env`)

Open `.env` in a text editor and fill it in. No spaces around `=`.

```dotenv
DEEPGRAM_API_KEY=your-deepgram-key
SARVAM_API_KEY=your-sarvam-key

VITE_APPWRITE_ENDPOINT=https://YOUR-REGION-HOST/v1
VITE_APPWRITE_PROJECT_ID=your-project-id

APPWRITE_API_KEY=your-appwrite-api-key

VITE_USE_SAMPLE_DATA=
```

| Name | Secret? | Used by | Also goes to |
| --- | --- | --- | --- |
| `DEEPGRAM_API_KEY` | **Yes** | `appwrite:deploy` | `doctor-api`, as a secret variable (done by the script) |
| `SARVAM_API_KEY` | **Yes** | `appwrite:deploy` | `doctor-api`, as a secret variable (done by the script) |
| `APPWRITE_API_KEY` | **Yes** | `provision` and `deploy` | **Nowhere.** Never add it to the site or a function |
| `VITE_APPWRITE_ENDPOINT` | No | Local app and scripts | The Appwrite Site (step 10) |
| `VITE_APPWRITE_PROJECT_ID` | No | Local app and scripts | The Appwrite Site (step 10) |
| `VITE_USE_SAMPLE_DATA` | No | Local app | Leave empty. Leave it off the site, or set `false` |

**Anything starting with `VITE_` is visible to everyone who opens the website.** Never give a secret that prefix.

`patient-api` needs no keys. Appwrite supplies the `APPWRITE_FUNCTION_*` variables to functions itself; do not add them.

Run `git status`. `.env` must not appear.

## 8. Create the database, storage and functions

```bash
npm run appwrite:provision
```

It creates the items below. It deletes nothing, and you can run it again. On an existing table it updates permissions but does not add missing columns; it prints a warning instead.

| Check in the console | Expected |
| --- | --- |
| Databases | `clinscribe`, with tables `appointments` and `transcripts`. Row security on; no table-wide permissions |
| `appointments` | All columns and 3 indexes: `by_doctorId`, `by_patientEmail`, `by_createdAt` |
| Storage | One bucket with ID `letterheads` (it holds letterheads **and** PDFs). File security on; only **Create** for signed-in users; `png`, `jpg`, `jpeg`, `pdf`; 5,000,000 bytes |
| Functions | `doctor-api` (180 s timeout) and `patient-api` (30 s timeout), Node 22, entry point `main.js`, execute access for signed-in users only |
| Function scopes | `doctor-api`: rows read and write, files read, users read. `patient-api`: rows read, files read |

**Never add bucket-wide read, update or delete permission.** It would let users reach each other's files. See `docs/appwrite-storage.md`.

Doctor profiles are stored in each doctor's Appwrite account preferences, so there is no doctors table.

The original project already had its bucket when this script ran, so wait for the `Created bucket letterheads` line and check the bucket's settings carefully.

## 9. Upload the function code and provider keys

```bash
npm run check
npm run appwrite:deploy
```

`deploy` builds both functions, saves `DEEPGRAM_API_KEY` and `SARVAM_API_KEY` as secret variables on `doctor-api`, then uploads and activates both. You do not type these two keys into the console.

In **Functions**, for **each** function:

- [ ] The latest deployment shows **Ready** and **Active**. The command ends after uploading, so wait for the build here. If it fails, open the build log.
- [ ] `doctor-api` → **Settings → Variables** shows both provider keys, marked secret.

Optional check that signed-out callers are refused. Replace the two placeholders; both values are public. Repeat with `patient-api`:

```bash
curl -i -X POST "YOUR_ENDPOINT/functions/doctor-api/executions" \
  -H "X-Appwrite-Project: YOUR_PROJECT_ID" \
  -H "Content-Type: application/json" \
  -d '{}'
```

Expected: HTTP `401`. (On Windows, use `curl.exe` and put the command on one line.)

## 10. Host the website on Appwrite Sites

In the same project: **Sites → Create site → connect a Git repository**.

1. Connect GitHub. When installing the Appwrite GitHub app, choose **Only select repositories** and pick your ClinScribe repository.
2. Use these settings:

| Setting | Value |
| --- | --- |
| Name | `clinscribe` |
| Production branch | `main` |
| Root directory | `./` (repository root) |
| Framework | Vite (if not offered, Other) |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `./dist` |
| Runtime | Node 22 (22.18 or later) |
| Rendering | **Static** |
| **Fallback file** | **`index.html`** |

If the fallback file field is not in the creation screen, add it afterwards in the site's build settings and redeploy. Without it, reloading a page such as `/doctor/appointments` fails.

3. Add exactly these environment variables to the site, with the same values as your `.env`:

| Name | Value |
| --- | --- |
| `VITE_APPWRITE_ENDPOINT` | Your endpoint, ending in `/v1` |
| `VITE_APPWRITE_PROJECT_ID` | Your project ID |

**Do not add any of the three secret keys to the site.**

4. Choose an available site address, such as `clinscribe-yourname.appwrite.network`. The name from another deployment may already be taken.
5. Deploy and wait until it is **Ready**.

The variables are built into the website. **If you change one, redeploy the site.** The app has no address hard-coded in it, so any hostname works once step 11 is done.

## 11. Add the website's hostname

**Overview → Add platform → Web**:

- Hostname: your site's hostname only, such as `clinscribe-yourname.appwrite.network`

Do this even if sign-in already seems to work. Add every custom domain or preview hostname on which people will sign in. For a custom domain, also add it under the site's **Domains** and follow the DNS instructions.

## 12. Test the live app

Use **made-up medical information only**, and two email addresses you can open. Use the HTTPS site address; the microphone needs it. A laptop in Chrome is the easiest first test.

| # | Do this | Pass when |
| --- | --- | --- |
| 1 | Open `/doctor/sign-in` and sign in with email A | The code arrives (check spam) and signs you in |
| 2 | Try a wrong code once | It is refused |
| 3 | Complete doctor setup with a harmless letterhead image, then **refresh** | The setup is still there. This proves the `users.read` path |
| 4 | Reload `/doctor/appointments` directly | The page loads, not a 404 |
| 5 | Create an appointment using email B as the patient | It appears in the list |
| 6 | Confirm consent, record 1–2 minutes of a made-up consultation | A transcript appears |
| 7 | Wait for the draft (it can take a few minutes) | A draft appears, labelled as a draft |
| 8 | In a private window, sign in at `/patient/sign-in` as email B | **Nothing** is shown before approval |
| 9 | As the doctor, check every medicine name and dose, edit, approve, download the PDF | The PDF is correct and says it was drafted with AI and approved by the doctor |
| 10 | Refresh as the patient | The approved prescription and PDF appear, with no transcript |
| 11 | As the doctor, edit it again; refresh as the patient | It is hidden until you approve again |
| 12 | Sign in with a third email as a patient | None of the above is visible |

**AI drafts can be wrong.** An earlier speaking test heard one medicine name wrong by a letter. A doctor must check names and doses every time.

Then work through `docs/appwrite-storage.md` ("Required proof on the real project") and the sign-in checks in `docs/appwrite-sites.md`.

### What has been checked on the original deployment

- **Reported as passing:** sign-in with an existing session, doctor setup surviving a reload, creating an appointment, transcribing a short recording and producing a draft. The original developer also reported that the app works well.
- **Checked before sign-in moved to email codes:** overlapping writes and approvals, rollback of a failed transcript save, and blocking of signed-out access to a test file.
- **No detailed record of a check:** approval, PDF and patient view on the live site, isolation between signed-in users, PDFs near 5 MB, a full 30–35 minute visit, recording with a locked phone screen, and iPhone. `AGENTS.md` ("Not yet proven") has the full list; its notes predate some of the checks above.

Do not use real patient data. This project makes no claim of privacy-law compliance.

## 13. Releasing later changes

| What changed | What to run |
| --- | --- |
| Website only (`src/`) | `npm run check`, then commit and `git push`. The site rebuilds |
| Functions (`functions/`) | `npm run check`, `npm run appwrite:deploy`, then commit and push |
| Shared code (`shared/`) | Both: deploy the functions and push |
| Appwrite setup (`appwrite/schema.ts`) | `npm run appwrite:provision`, then deploy. Add any new table columns by hand |
| A provider key | Update `.env`, then `npm run appwrite:deploy` |
| A site variable | Change it in the site settings, then redeploy the site |

A push to `main` publishes the website immediately, so check before pushing. Deploy functions only from a checked, committed `main`.

`AGENTS.md` and `.scratch/` hold the original development rules, spec and tickets. Their statements about "the project" and "the live site" refer to the original deployment, not yours.

## Troubleshooting

| Problem | Likely cause and fix |
| --- | --- |
| `... is missing from .env` | Add that name to `.env`; run from the project folder |
| Scripts fail on a `.ts` file | Node is older than 22.18 |
| `provision` reports a missing scope or `401` | Check the API key's scopes (6a), including `users.read`, and its expiry, endpoint and project ID. Run it again |
| `403 additional_resource_not_allowed` | A Free plan limit. The project probably already has another database, bucket or function. Use an empty project |
| Sign-in fails with a CORS, origin or platform error | Add the exact hostname (steps 5 and 11) |
| No email code | Check spam, confirm Email OTP is on, wait before resending |
| Password sign-in returns `501` | Expected. Email/Password is off and the app does not use it |
| Reloading a page gives 404 | Set the fallback file to `index.html` and redeploy the site |
| Site cannot connect to Appwrite | Check both site variables (endpoint ends in `/v1`), then redeploy |
| Site shows made-up data | Remove `VITE_USE_SAMPLE_DATA` or set it to `false`, then redeploy |
| "Transcription is not set up" or "Drafting is not set up" | The key is missing on `doctor-api`. Check `.env` and run `deploy` |
| Transcription service fails with `401` or `403` | Wrong Deepgram key, or its role is below Member |
| Drafting says the key was refused or credit ran out | Check the Sarvam key and credit, then run `deploy` if the key changed |
| "Could not reach the server" | Check that both functions are Ready, then read **Functions → Executions** and logs |
| Microphone does not work | Use the HTTPS address and allow the microphone in the browser |
| Everything stopped after a quiet week | The Free project may be paused. Restore it in the console |

## Optional: run with Docker

Needs Docker with Docker Compose (Docker Desktop includes both). Run from the `clinscribe` folder:

```bash
docker compose up --build
```

Open `http://localhost:8080`. Stop it with `Ctrl+C`, then run `docker compose down`.

| What you want | What to put in `.env` |
| --- | --- |
| Made-up data, no accounts or keys | No `.env` needed. If you have one, set `VITE_USE_SAMPLE_DATA=true` |
| Your own Appwrite project | `VITE_APPWRITE_ENDPOINT` and `VITE_APPWRITE_PROJECT_ID`; leave `VITE_USE_SAMPLE_DATA` blank |

- Run with `--build` again after changing any of those values or the code.
- Docker runs **only the website**. The two functions, database and storage stay on Appwrite: the real app still needs steps 3-9, and `provision` and `deploy` need Node on your computer. The `localhost` platform from step 5 covers this address.
- Only the three `VITE_` values reach the image. `.dockerignore` keeps `.env` out, so the secret keys are never copied in.
- It listens on your own computer only. Hosting it for other people needs HTTPS (the microphone requires it) and the hostname added as a Web platform.

## Optional: storage cleanup

PDFs cannot be changed after upload. A corrected prescription creates a new one, and old unused PDFs stay in storage until an administrator removes them. No automatic cleanup is included. Do not delete a file that an appointment still uses.
