import { LIMITS } from '../../shared/appwrite-ids.ts'
import type { BuildPrescriptionPdf, Letterhead } from '../../shared/pdf.ts'
import { prescriptionDocument, PrescriptionPdfError } from './document.ts'

const UNREADABLE_LETTERHEAD = 'The Letterhead image could not be read. Upload it again on your Profile.'

/**
 * See shared/pdf.ts. Rejects with a PrescriptionPdfError, whose message the Doctor can be shown,
 * when the content or the Letterhead cannot be made into an acceptable PDF. Any other rejection
 * means the PDF tools did not load or run.
 */
export const buildPrescriptionPdf: BuildPrescriptionPdf = async (input) => {
  const definition = prescriptionDocument(input)
  await requireReadableImage(input.letterhead)
  // Loaded only when a PDF is built: pdfmake and the fonts are large.
  const { loadPdfMake } = await import('./pdfmake.ts')
  const pdfMake = await loadPdfMake()

  let pdf: Blob
  try {
    pdf = await pdfMake.createPdf(definition).getBlob()
  } catch (error) {
    if (!String(error).includes('Invalid image')) throw error
    throw new PrescriptionPdfError(UNREADABLE_LETTERHEAD)
  }
  if (pdf.size > LIMITS.prescriptionPdfMaxBytes) {
    throw new PrescriptionPdfError(
      `The PDF is larger than ${LIMITS.prescriptionPdfMaxBytes / 1_000_000} MB. ` +
        'Upload a smaller Letterhead image on your Profile.',
    )
  }
  return new Blob([pdf], { type: 'application/pdf' })
}

/** pdfmake copies some damaged images into a PDF without complaint, so the browser opens it first. */
async function requireReadableImage({ bytes, mimeType }: Letterhead) {
  try {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: mimeType }))
    bitmap.close()
  } catch {
    throw new PrescriptionPdfError(UNREADABLE_LETTERHEAD)
  }
}
