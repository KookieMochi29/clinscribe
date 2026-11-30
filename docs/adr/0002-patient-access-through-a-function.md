# Patients read their records through an Appwrite Function

A doctor creates an appointment using only the patient's email, possibly before that patient has an account. Rather than granting per-record permissions, an Appwrite Function takes the logged-in patient's verified email and returns only approved prescriptions and patient summaries that match it. PDF downloads pass the same check, so patients get no direct read access to stored records or files.

## Consequences

A mistyped patient email could expose a prescription to someone else, so the doctor confirms the email before starting the appointment.
