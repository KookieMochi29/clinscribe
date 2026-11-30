/** The rules behind the Doctor setup form. No React or browser calls, so each can be run on its own. */
import { LIMITS } from '../../../../shared/appwrite-ids.ts'
import { doctorProfileSchema, OTHER_SPECIALIZATION, SPECIALIZATIONS } from '../../../../shared/domain/doctor.ts'
import type { DoctorProfile, SpokenLanguage } from '../../../../shared/domain/doctor.ts'
import {
  CUSTOM_SECTION_PREFIX,
  MAX_SECTIONS,
  REQUIRED_FIELDS,
  sectionDefSchema,
  STANDARD_SECTIONS,
} from '../../../../shared/domain/sections.ts'
import type { SectionDef } from '../../../../shared/domain/sections.ts'

export interface SetupForm {
  name: string
  /** An entry in SPECIALIZATIONS, or "" before one is chosen. */
  specializationChoice: string
  /** Used only when the choice is "Other". */
  otherSpecialization: string
  clinic: string
  registrationNumber: string
  spokenLanguage: SpokenLanguage
  sections: SectionDef[]
}

export type ProfileDetails = Omit<DoctorProfile, 'letterheadFileId'>

const { name, specialization, clinic, registrationNumber } = doctorProfileSchema.shape
/** The longest text each typed detail may be. */
export const MAX_LENGTH = {
  name: name.maxLength!,
  specialization: specialization.maxLength!,
  clinic: clinic.maxLength!,
  registrationNumber: registrationNumber.maxLength!,
}

export const LETTERHEAD_MAX_MB = LIMITS.letterheadMaxBytes / 1_000_000

const isListed = (specialization: string) =>
  specialization !== OTHER_SPECIALIZATION && (SPECIALIZATIONS as readonly string[]).includes(specialization)

export const standardSection = ({ id, title }: { id: string; title: string }): SectionDef => ({
  id,
  title,
  kind: 'standard',
})

/** First-time setup starts with every optional Section, for the Doctor to trim. */
export function formFromProfile(profile: DoctorProfile | null): SetupForm {
  if (!profile) {
    return {
      name: '',
      specializationChoice: '',
      otherSpecialization: '',
      clinic: '',
      registrationNumber: '',
      spokenLanguage: 'hindi-english',
      sections: STANDARD_SECTIONS.map(standardSection),
    }
  }
  const { letterheadFileId: _, specialization, ...saved } = profile
  const listed = isListed(specialization)
  return {
    ...saved,
    specializationChoice: listed ? specialization : OTHER_SPECIALIZATION,
    otherSpecialization: listed ? '' : specialization,
  }
}

const DETAIL_MESSAGES = {
  name: 'Enter your name.',
  specialization: 'Choose your specialization. For "Other", type it in.',
  clinic: 'Enter your hospital or clinic.',
  registrationNumber: 'Enter your medical registration number.',
} as const

export type DetailField = keyof typeof DETAIL_MESSAGES
export type DetailErrors = Partial<Record<DetailField | 'sections', string>>

/** Everything the profile needs apart from the Letterhead, trimmed and ready to save. */
export function readDetails(
  form: SetupForm,
): { ok: true; details: ProfileDetails } | { ok: false; errors: DetailErrors } {
  const { specializationChoice, otherSpecialization, ...rest } = form
  const typed = otherSpecialization.trim()
  // "Other" is a prompt for the Doctor's own words, so the word itself is never saved.
  const specialization =
    specializationChoice !== OTHER_SPECIALIZATION
      ? specializationChoice
      : typed.toLowerCase() === OTHER_SPECIALIZATION.toLowerCase()
        ? ''
        : typed
  const parsed = doctorProfileSchema.omit({ letterheadFileId: true }).safeParse({ ...rest, specialization })
  if (parsed.success) return { ok: true, details: parsed.data }

  const errors: DetailErrors = {}
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0])
    if (field in DETAIL_MESSAGES) errors[field as DetailField] = DETAIL_MESSAGES[field as DetailField]
    else if (field === 'sections') errors.sections = 'Check your Sections, then save again.'
  }
  return { ok: false, errors }
}

/** "custom-" plus the title in plain letters and digits. Titles written in Hindi get "custom-section". */
function customSectionId(title: string, sections: SectionDef[]): string {
  // Short enough that the prefix and a number still fit in the 48 characters an ID may have.
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 36)
      .replace(/^-+|-+$/g, '') || 'section'
  const taken = new Set(sections.map((s) => s.id))
  let id = CUSTOM_SECTION_PREFIX + slug
  for (let n = 2; taken.has(id); n++) id = `${CUSTOM_SECTION_PREFIX}${slug}-${n}`
  return id
}

export const SECTION_TITLE_MAX = sectionDefSchema.shape.title.maxLength!

export function addCustomSection(
  sections: SectionDef[],
  rawTitle: string,
): { ok: true; sections: SectionDef[] } | { ok: false; error: string } {
  const title = rawTitle.trim().replace(/\s+/g, ' ')
  const same = (other: { title: string }) => other.title.toLowerCase() === title.toLowerCase()
  if (!title) return { ok: false, error: 'Type a title for the new Section.' }
  if (title.length > SECTION_TITLE_MAX) {
    return { ok: false, error: `Keep the title within ${SECTION_TITLE_MAX} characters.` }
  }
  if (sections.length >= MAX_SECTIONS) {
    return { ok: false, error: `A Prescription can have at most ${MAX_SECTIONS} of these Sections.` }
  }
  // A second "Patient email" or "Medicines" heading would make the Prescription ambiguous.
  if (REQUIRED_FIELDS.some(same)) return { ok: false, error: `"${title}" is always included already.` }
  if (sections.some(same)) return { ok: false, error: `"${title}" is already on your list.` }
  if (STANDARD_SECTIONS.some(same)) {
    return { ok: false, error: `"${title}" is a standard Section. Add it from the standard list.` }
  }
  return { ok: true, sections: [...sections, { id: customSectionId(title, sections), title, kind: 'custom' }] }
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff]

/** Checks the chosen image by its contents, not its name, and gives it a name the bucket accepts. */
export async function readLetterhead(chosen: File): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  if (chosen.size > LIMITS.letterheadMaxBytes) {
    return { ok: false, error: `The image must be ${LETTERHEAD_MAX_MB} MB or smaller.` }
  }
  const start = new Uint8Array(await chosen.slice(0, PNG_SIGNATURE.length).arrayBuffer())
  const startsWith = (signature: number[]) => signature.every((byte, i) => start[i] === byte)
  const type = startsWith(PNG_SIGNATURE) ? 'image/png' : startsWith(JPEG_SIGNATURE) ? 'image/jpeg' : null
  if (!type) return { ok: false, error: 'Choose a PNG or JPEG image.' }
  const name = type === 'image/png' ? 'letterhead.png' : 'letterhead.jpg'
  return { ok: true, file: new File([chosen], name, { type }) }
}
