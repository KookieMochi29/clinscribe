# One private storage bucket

The target Free project refused a second bucket with `403 additional_resource_not_allowed`.
Keep the Free plan and reuse the existing `letterheads` bucket for both Letterheads and
Prescription PDFs. `STORAGE_BUCKET_ID` is the sole bucket identifier. Provisioning updates
that bucket in place; it does not rename or delete existing Letterheads or change their IDs.

The bucket has file security enabled, only `create("users")` permission, PNG/JPEG/PDF extensions
and a 5,000,000-byte limit. Never grant bucket-wide read, update or delete, including to signed-in
users: Appwrite allows access through **either** bucket or file permissions.
See [Appwrite's storage permission rules](https://appwrite.io/docs/products/storage/permissions).

The browser gives each Letterhead its uploader's read/update/delete permissions. The setup
form still checks PNG/JPEG contents and the 2,000,000-byte Letterhead limit. A signed-in Patient
can create their own files under the bucket's creation rule, but gains no rights on any Doctor's files.

PDFs receive exactly `read("user:<doctor-id>")` at creation, with no client update or delete
rights, even for their Doctor. Approval requires those exact permissions, the version-specific
filename, PDF MIME type and a nonzero size within the PDF limit. It never rewrites permissions.
This avoids checking an editable file and then accidentally locking a replacement uploaded
under the same ID. The functions need file reads only; `files.write` is removed from their scopes.
Approval checks metadata, not whether the PDF's text matches the saved Prescription.

Patients receive PDF bytes through `patient-api` only, after verified-email and current-Approval
checks. They have no direct storage permission before or after Approval. Corrections use a new PDF
and require Approval again. Unused immutable PDFs remain in storage; only an administrator can
clean them up. No cleanup job is included.

The failed second-bucket creation means no PDF migration is expected on this target. If a different
project already holds PDFs in the former `prescription_pdfs` bucket, migrate those files with their
IDs and read-only permissions intact before switching that project. This change does not migrate
or delete files.

## Required proof on the real project

Use made-up information and separate Doctor, other-user and Patient sessions. Local tests check
the schema, SDK requests and function access decisions; they cannot prove Appwrite permissions.
This hardening task does not run provisioning or deployment. Before using the app on the project:

1. Apply `appwrite/schema.ts` to the existing bucket. Confirm there is exactly one bucket,
   file security is on, the extension/size settings match, and its only permission is CREATE
   for signed-in users. Never upgrade the plan. Existing Letterheads must still load by their IDs.
2. Upload a Letterhead and a PDF through the app. Inspect the files' actual permissions: the
   Letterhead belongs only to its uploader; the PDF has only its Doctor's READ permission,
   immediately after upload. The Doctor can download both. The Doctor can change/delete their
   Letterhead, but cannot update, rename, re-permission or delete the PDF, even before Approval.
3. As a Patient, another Doctor and a logged-out caller, try known file IDs through storage
   metadata, list, view, preview and download endpoints. No other user's file or metadata may
   be returned. Attempt update, permission change, delete and upload under an existing file ID;
   none may change or replace the file. Repeat for the PDF before and after Approval. Test the
   Doctor's own attempts to replace their immutable PDF under the same ID too.
4. Try Approval with a mutable own PDF, another Doctor's read-only PDF, a public/shared PDF,
   and an image renamed as a PDF. All must fail without changing the file or Appointment.
   Retry a valid immutable PDF after an Approval database failure; it must succeed. Confirm
   Approval works with the deployed function scopes lacking `files.write`.
5. The matching verified Patient can download through `patient-api` only after Approval.
   An unverified or other-email caller gets nothing. Edit the Prescription: function download
   must stop until re-Approval, then return the new PDF. Direct storage must remain blocked.
6. Upload a valid PDF near 5 MB, approve it, then download as both Doctor and Patient. Confirm
   the base64 function response, duration and bytes survive Appwrite's real limits. Repeat the
   overlapping-Approval and Transcript/drafting transaction checks in `AGENTS.md`.
