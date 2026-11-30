import { z } from 'zod'

/**
 * The required Sections. They are filled from the Appointment, not by the AI or by editing,
 * and are not part of the Doctor's Section list, so they cannot be removed.
 */
export const REQUIRED_FIELDS = [
  { id: 'date', title: 'Date' },
  { id: 'patient-name', title: 'Patient name' },
  { id: 'patient-email', title: 'Patient email' },
  { id: 'doctor-email', title: 'Doctor email' },
] as const

/** The optional Sections a Doctor can choose from. */
export const STANDARD_SECTIONS = [
  { id: 'symptoms', title: 'Symptoms' },
  { id: 'history', title: 'History' },
  { id: 'vitals', title: 'Vitals' },
  { id: 'diagnosis', title: 'Diagnosis' },
  { id: 'medicines', title: 'Medicines' },
  { id: 'tests', title: 'Tests' },
  { id: 'advice', title: 'Advice' },
  { id: 'follow-up', title: 'Follow-up' },
] as const

export const CUSTOM_SECTION_PREFIX = 'custom-'
export const MAX_SECTIONS = 30

const sectionId = z.string().regex(/^[a-z0-9-]{1,48}$/)
const sectionTitle = z.string().trim().min(1).max(80)

const standardIds: ReadonlySet<string> = new Set(STANDARD_SECTIONS.map((s) => s.id))

const isBodySectionId = (id: string) => standardIds.has(id) || id.startsWith(CUSTOM_SECTION_PREFIX)

/** One entry in the Doctor's chosen Section list. */
export const sectionDefSchema = z
  .strictObject({ id: sectionId, title: sectionTitle, kind: z.enum(['standard', 'custom']) })
  .refine((s) => (s.kind === 'standard' ? standardIds.has(s.id) : s.id.startsWith(CUSTOM_SECTION_PREFIX)), {
    message: 'A standard Section uses a standard ID; a custom Section ID starts with "custom-"',
  })

/** One filled Section of a Prescription. An empty body means the information is missing. */
export const prescriptionSectionSchema = z.strictObject({
  // This also keeps the required Sections' IDs out, so an edit cannot supply a second patient email.
  id: sectionId.refine(isBodySectionId, { message: 'Use a standard ID or one starting with "custom-"' }),
  title: sectionTitle,
  body: z.string().max(5000),
})

const uniqueIds = (sections: { id: string }[]) => new Set(sections.map((s) => s.id)).size === sections.length

export const sectionListSchema = z
  .array(sectionDefSchema)
  .max(MAX_SECTIONS)
  .refine(uniqueIds, { message: 'Section IDs must be unique' })

export const prescriptionSectionListSchema = z
  .array(prescriptionSectionSchema)
  .max(MAX_SECTIONS)
  .refine(uniqueIds, { message: 'Section IDs must be unique' })

export type SectionDef = z.infer<typeof sectionDefSchema>
export type PrescriptionSection = z.infer<typeof prescriptionSectionSchema>
