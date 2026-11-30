# Appwrite Sites hosting

ClinScribe is a static Vite/React SPA. Deploy from the repository root with:

| Setting | Value |
| --- | --- |
| Runtime | Node 22.18 or later |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Rendering | Static |
| Fallback file | `index.html` |

The fallback is required for direct visits and reloads at `/doctor/appointments`, `/doctor/setup` and `/patient/prescriptions/...`. React Router handles those paths after the fallback loads. See [Appwrite SPA configuration](https://appwrite.io/docs/products/sites/rendering/static).

Set these public **build-time** environment variables on the site:

- `VITE_APPWRITE_ENDPOINT`: the project's HTTPS API endpoint, including `/v1`.
- `VITE_APPWRITE_PROJECT_ID`: the project ID.
- `VITE_USE_SAMPLE_DATA`: `false` or unset for the real app. `true` is only for made-up sample data.

Vite embeds these settings in the browser bundle. Do not put provider keys or `APPWRITE_API_KEY` into any `VITE_` variable. The static site needs no server key. Appwrite's injected `APPWRITE_SITE_*` variables do not replace the names this app reads. Redeploy after changing the variables. See [Appwrite environment variables](https://appwrite.io/docs/products/sites/environment-variables).

Add the actual site hostname as a Web platform in the same Appwrite project; include each custom or preview hostname used for sign-in. Keep `localhost` only for development. Use the HTTPS site URL for microphone access. The app uses relative routes and the configured API endpoint; its source contains no localhost URL or auth callback URL. See [Appwrite Web platform setup](https://appwrite.io/docs/quick-starts/web).

Enable Email OTP in Appwrite Auth and disable Email/Password (the account owner handles the console change). Both Doctors and Patients use `createEmailToken` then `createSession`; there is no separate account-creation or password-session call. See [Appwrite Email OTP](https://appwrite.io/docs/products/auth/email-otp).

The browser tab remembers an explicit Doctor or Patient entry choice for the current account. Opening the other area leads to its sign-in screen, which shows the existing email and asks the user to Continue as Doctor/Patient or Sign out. This only controls navigation. Both APIs require verified email, Doctor operations also require a profile, and Appointment ownership/Patient release checks still run on the server. No stored account role has been introduced.

## Checks after deploying

- Reload a Doctor route and a Patient prescription route directly: both should load the SPA.
- For both entry points, sign in with new and existing made-up email addresses. Confirm that Appwrite reports email verified; test a wrong code, expiry, resend, changing email and sign-out.
- Sign in as a Patient, then open Doctor setup: confirm that setup is not shown until an explicit Doctor entry choice. Check the reverse direction too.
- Check sign-in, profile save/read, function calls, recording and file downloads from the deployed HTTPS hostname. Local tests cannot prove CORS, session persistence, mail delivery or Appwrite permissions.
- Deploy the changed function bundles as well as the site so that the Doctor verified-email check is enforced remotely.

No live Appwrite configuration was changed for this task.
