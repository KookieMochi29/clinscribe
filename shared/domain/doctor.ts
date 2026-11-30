import { z } from 'zod'
import { sectionListSchema } from './sections.ts'

export const SPOKEN_LANGUAGES = ['hindi-english', 'english'] as const
export const spokenLanguageSchema = z.enum(SPOKEN_LANGUAGES)
export type SpokenLanguage = z.infer<typeof spokenLanguageSchema>

export const SPOKEN_LANGUAGE_LABELS: Record<SpokenLanguage, string> = {
  'hindi-english': 'Hindi + English',
  english: 'English',
}

/** The `language` value sent to Deepgram Nova-3. */
export const DEEPGRAM_LANGUAGE: Record<SpokenLanguage, 'multi' | 'en'> = {
  'hindi-english': 'multi',
  english: 'en',
}

export const OTHER_SPECIALIZATION = 'Other'

/** Suggested list for setup. Choosing "Other" stores the Doctor's own text as the specialization. */
export const SPECIALIZATIONS = [
  'General Physician',
  'Pediatrician',
  'Gynecologist',
  'Dermatologist',
  'Cardiologist',
  'Orthopedist',
  'ENT Specialist',
  'Psychiatrist',
  'Diabetologist',
  'Gastroenterologist',
  'Neurologist',
  'Ophthalmologist',
  'Pulmonologist',
  'Dentist',
  OTHER_SPECIALIZATION,
] as const

export const doctorProfileSchema = z.object({
  name: z.string().trim().min(1).max(120),
  specialization: z.string().trim().min(1).max(120),
  clinic: z.string().trim().min(1).max(200),
  registrationNumber: z.string().trim().min(1).max(60),
  letterheadFileId: z.string().min(1).max(36),
  spokenLanguage: spokenLanguageSchema,
  /** The chosen optional and custom Sections, in the order they are printed. */
  sections: sectionListSchema,
})
export type DoctorProfile = z.infer<typeof doctorProfileSchema>

/**
 * The profile is kept in the Doctor's own Appwrite account preferences. A client can write only
 * its own, so nobody can create a Doctor's profile first, as they could with a table row.
 * Null when missing or malformed: the browser writes it, so never trust its shape.
 */
export function profileFromPrefs(prefs: Record<string, unknown>): DoctorProfile | null {
  return doctorProfileSchema.safeParse(prefs.doctorProfile).data ?? null
}

/** The Doctor's details as printed on a Prescription. */
export const printedDoctorSchema = doctorProfileSchema.pick({
  name: true,
  specialization: true,
  clinic: true,
  registrationNumber: true,
})
export type PrintedDoctor = z.infer<typeof printedDoctorSchema>
