# 10: Prescription PDF

**What to build:** An approved Prescription becomes a PDF with the Doctor's Letterhead on top, which the Doctor can download.

**Blocked by:** 03, 08

**Status:** ready-for-agent

- [x] The Letterhead is on top and the chosen Sections are below
- [x] The Doctor's medical registration number is printed
- [x] Long content and multiple pages stay readable
- [x] Hindi names or text, if present, render correctly or the limitation is reported
- [ ] The file is stored for Approval using the agreed interface and cannot be read directly by Patients
- [ ] The Doctor can download it

## Comments

**2026-11-29, integrator.** Checked in Node with the installed packages: pdfmake embeds the `.woff` files from `@fontsource/noto-sans-devanagari`, and "आशा वर्मा" rendered correctly. But the `devanagari` subset has no Latin letters, and the `latin` subset has no Hindi. pdfmake does not fall back between fonts, so register both and choose the font for each run of text. Check digits, spaces and punctuation in mixed lines. The browser build was not tried. Only the look was right: text extracted from that PDF read "वमार" for "वर्मा", so copying or searching Hindi in the PDF can give wrong characters.

**2026-11-29, integrator.** The PDF must say it was drafted with AI and approved by the Doctor (spec, "AI disclosure"). It is fixed text, so the builder interface does not change.

**2026-11-29, session B.** Built on `lane-b`, in `src/pdf/` only. The last two boxes stay unticked: they need a real Appwrite project.

How it was checked (temporary scripts, not committed; no automated tests added, because the agreed test point is server requests and this ticket has no operation):
- `npm run check`: typecheck, 179 tests, both function bundles.
- Node, same layout and font files as the browser, pages viewed or measured: Letterhead on top, registration number, blank Section left blank, 11-page long content, long email and unbroken words wrapped inside the margins, no Section title left alone at a page foot, and the AI disclosure, Patient name, date and page number at the foot of each page.
- Headless Chrome, sample data: build, upload, approve, then download gave the stored bytes back. No download offered for unapproved or edited Appointments. Download failure and retry worked, and leaving mid-download saved nothing. No console errors, and only the local server was contacted.
- A production bundle of the builder alone built a PDF in Chrome (viewed). Damaged Letterheads gave a clear error. The whole app's build does not include the builder until ticket 09 imports it.

Hindi: the samples looked right, including conjuncts and mixed lines. **Limitation:** copying or searching Hindi in the PDF can give wrong characters ("वर्मा" extracts as "वमार्", "दिन" as "िदन").

Other limitation: the PDF prints Latin, Devanagari and what Roboto adds (such as ≥, μ and Greek letters). For any other character, including → ↑ ✓, emoji and other Indian scripts, the builder refuses and names it, so nothing is silently dropped or replaced. A real Draft could contain one; the Doctor then has to replace it.

Untested: real Appwrite upload, Doctor-only file permissions (so also that a Patient cannot read the file directly) and real download; browsers other than headless Chrome, phones and paper printing; rotated (EXIF) or interlaced Letterhead images. The date is printed in the browser's time zone.

For ticket 09:
- `buildPrescriptionPdf` rejects with `PrescriptionPdfError` (from `src/pdf/document.ts`) when the Doctor can fix the problem: show its message. For any other error, show a general retry message. Build before uploading, so a refused PDF never reaches Approval.
- `PrescriptionDownload` trusts the Appointment it is given and does not re-read it. In a stale tab, after a change made elsewhere, it could download the earlier approved PDF. Left as is: the contract asks for the current Appointment.

For the integrator (not changed here):
1. `shared/pdf.ts` could state the `PrescriptionPdfError` contract above.
2. `src/pdf/font-coverage.ts` was generated from the installed fonts with fontkit. No generator or check is committed (`scripts/` and the Vitest `include` are yours). Regenerate it if either font package changes.
3. The fallback font is the Roboto shipped inside `pdfmake`; no package was added.
4. Ticket 11's AI wording could match the PDF's: "This Prescription was drafted with AI and approved by the Doctor."
5. Minor: `src/pdf/base64.ts` repeats an encoding in `src/data/sample-client.ts`.

Code review against `main` (one standards pass, one spec pass). Fixed: some control characters were deleted, which could join two values; a long word that kept changing font ran off the page; a damaged Letterhead could give a broken PDF or an unclear error; `textRuns` now throws on a character no font has; a few names.

