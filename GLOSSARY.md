# ClinScribe

The language for turning a doctor-patient visit into a prescription the doctor has approved.

## Language

**Doctor**:
The clinician who records appointments and approves prescriptions.
_Avoid_: Provider, user

**Patient**:
The person seen in an appointment, identified by their email address.
_Avoid_: Client, customer

**Appointment**:
One visit between a doctor and a patient, created by the doctor with the patient's email.
_Avoid_: Session, consultation record

**Recording**:
The temporary audio of an appointment.

**Transcript**:
The text of a recording, split by speaker. Only the doctor sees it.

**Prescription**:
The single document a doctor produces for an appointment, made of a letterhead and sections.
_Avoid_: Report, medical report

**Draft**:
A prescription and its summaries that the doctor has not yet approved.

**Approval**:
The doctor's confirmation that releases the prescription and patient summary to the patient.
_Avoid_: Publish, submit

**Letterhead**:
The doctor's uploaded image shown at the top of every prescription.
_Avoid_: Template, prescription format

**Section**:
A titled part of a prescription, either required, optional, or custom to the doctor.

**Doctor summary**:
A short account of the appointment written for the doctor.

**Patient summary**:
A short account of the appointment written for the patient.
