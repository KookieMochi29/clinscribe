# ClinScribe

ClinScribe turns a doctor–patient consultation into a doctor-approved prescription and downloadable PDF.

Doctors sign in with email OTP, configure their letterhead and prescription sections, record a visit in the browser, transcribe it with **Deepgram (Nova-3)**, and generate a structured prescription draft with **Sarvam (`sarvam-105b`)**. After reviewing and editing the draft, the doctor approves it to release the prescription, patient summary, and PDF to the patient portal.

> **Disclaimer:** Do not use real patient data. AI drafts can contain errors—every medicine name and dosage must be verified by a clinician before approval. This project makes no claim of healthcare privacy-law compliance.

---

## Architecture

| Component | Stack / Runtime | Where it runs |
| --- | --- | --- |
| **Web app** | Vite, React 19, TypeScript, React Router, pdfmake | Appwrite Sites (static SPA) or Docker + Nginx |
| **`doctor-api`** | Appwrite Function (Node 22, 180s timeout) | Appwrite Functions |
| **`patient-api`** | Appwrite Function (Node 22, 30s timeout) | Appwrite Functions |
| **Auth, DB, Storage** | Appwrite Email OTP, TablesDB (`clinscribe`), Storage (`letterheads`) | Appwrite Cloud |
| **Speech-to-text** | Deepgram Nova-3 (short-lived browser tokens) | Key stored as secret on `doctor-api` |
| **Draft generation** | Sarvam `sarvam-105b` | Key stored as secret on `doctor-api` |

Key security properties:
- **Row-level & file-level isolation:** Appointments, transcripts, letterheads, and prescription PDFs are scoped per user. Patients can only read prescriptions explicitly approved and released to their email through `patient-api`, and never see transcripts or unapproved drafts.
- **No secrets in the frontend:** Only public `VITE_*` variables are compiled into the browser bundle. `DEEPGRAM_API_KEY` and `SARVAM_API_KEY` live strictly as encrypted secret variables on `doctor-api`.

---

## Prerequisites

- **Node.js 22.18+** (includes `npm`)
- **Docker** (optional, for running the website container locally)
- **Appwrite Cloud** account (for Auth, TablesDB, Storage, Functions, and Sites)
- **Deepgram** API key (**Member** role or higher) & **Sarvam** API subscription key

---

## Quick Start (Local Development)

1. **Install dependencies and run checks:**
   ```bash
   npm ci
   npm run check
   ```
   `npm run check` runs TypeScript type-checking, the Vitest unit test suite, and builds both Appwrite Functions into `dist-functions/`.

2. **Try sample-data mode (no Appwrite or API keys required):**
   ```bash
   VITE_USE_SAMPLE_DATA=true npm run dev
   ```
   Sample mode uses local mock data so you can explore the UI without backend accounts.

3. **Run against your Appwrite project:**
   Copy `.env.example` to `.env` and fill in the public Appwrite values:
   ```dotenv
   VITE_APPWRITE_ENDPOINT=https://<your-region>.cloud.appwrite.io/v1
   VITE_APPWRITE_PROJECT_ID=<your-project-id>
   VITE_USE_SAMPLE_DATA=
   ```
   Make sure `localhost` is registered as a Web platform in your Appwrite project, then start the dev server:
   ```bash
   npm run dev
   ```

---

## Running the Website with Docker

`Dockerfile` and `compose.yaml` build and serve the **ClinScribe static website** with Nginx (including SPA fallback to `index.html` via `nginx.conf`).

> **Note:** Docker runs the web frontend only. The Appwrite backend (`doctor-api`, `patient-api`, Auth, TablesDB, and Storage) still runs on Appwrite.

### Using Docker Compose (recommended)

```bash
docker compose up --build
```

Then open **http://localhost:8080**.

- `compose.yaml` reads `.env` **only** for the three public build arguments (`VITE_APPWRITE_ENDPOINT`, `VITE_APPWRITE_PROJECT_ID`, `VITE_USE_SAMPLE_DATA`). Secret keys are never passed into the Docker build or container.
- If none of those three variables are set, the image automatically builds with `VITE_USE_SAMPLE_DATA=true` so the app opens in sample-data mode.
- If connecting to a real Appwrite project on `http://localhost:8080`, ensure `localhost` is added as a Web platform in Appwrite (and note that browser microphone recording requires `localhost` or HTTPS).

### Using `docker build` / `docker run` directly

With sample data:
```bash
docker build -t clinscribe-web .
docker run --rm -p 127.0.0.1:8080:80 clinscribe-web
```

Connected to your Appwrite project:
```bash
docker build \
  --build-arg VITE_APPWRITE_ENDPOINT=https://<your-region>.cloud.appwrite.io/v1 \
  --build-arg VITE_APPWRITE_PROJECT_ID=<your-project-id> \
  -t clinscribe-web .
docker run --rm -p 127.0.0.1:8080:80 clinscribe-web
```

---

## Hosting on Appwrite (Full Setup)

For the complete step-by-step handover and setup checklist, see **[TRANSFER.md](TRANSFER.md)** and **[docs/appwrite-sites.md](docs/appwrite-sites.md)**.

### 1. Provision Appwrite resources & deploy functions

Provision the `clinscribe` database (`appointments` and `transcripts` tables), `letterheads` storage bucket, and `doctor-api` / `patient-api` functions:

```bash
npm run appwrite:provision
```

Build and deploy both functions (and sync `DEEPGRAM_API_KEY` / `SARVAM_API_KEY` as secret variables on `doctor-api`):

```bash
npm run check
npm run appwrite:deploy
```

*(Alternatively, you can add `DEEPGRAM_API_KEY` and `SARVAM_API_KEY` directly as **Secret** variables under **Functions → `doctor-api` → Settings → Variables** in the Appwrite Console without storing them in `.env`.)*

### 2. Host the frontend on Appwrite Sites

In your Appwrite project, go to **Sites → Create site → Connect a Git repository** and configure:

| Setting | Value |
| --- | --- |
| **Production branch** | `main` |
| **Root directory** | `./` |
| **Framework** | `Vite` |
| **Install command** | `npm ci` |
| **Build command** | `npm run build` |
| **Output directory** | `./dist` |
| **Runtime** | `Node 22` (22.18+) |
| **Rendering** | `Static` |
| **Fallback file** | `index.html` |

Add **only** these two public build-time environment variables to the Site:
- `VITE_APPWRITE_ENDPOINT`
- `VITE_APPWRITE_PROJECT_ID`

After deploying, add your site's hostname (without `https://`) under **Overview → Add platform → Web**.

---

## Project Structure

```text
src/            React frontend (doctor & patient portals, recorder, PDF generator)
functions/      Appwrite Functions (doctor-api, patient-api) and unit tests
shared/         Shared domain types, contracts, permissions, and Appwrite IDs
appwrite/       Schema definition, provisioning, and deployment scripts
docs/           Architecture decision records (ADRs), UI design, and hosting docs
Dockerfile      Multi-stage Node 22 + Nginx build for the static web app
compose.yaml    Local Docker Compose setup (http://localhost:8080)
TRANSFER.md     End-to-end handover, setup, and verification guide
```

---

## Useful Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start local Vite dev server |
| `npm run build` | Type-check and build the static site into `dist/` |
| `npm run typecheck` | Run TypeScript checks for app and node configs |
| `npm test` | Run Vitest unit tests |
| `npm run build:functions` | Bundle `doctor-api` and `patient-api` into `dist-functions/` |
| `npm run check` | Run typecheck, tests, and function builds |
| `npm run appwrite:provision` | Create/update Appwrite database, tables, bucket, and functions |
| `npm run appwrite:deploy` | Build and upload both Appwrite Functions |
