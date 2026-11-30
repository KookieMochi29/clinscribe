/**
 * What is on the Prescription PDF and where. Nothing here touches the browser, the fonts' files or
 * pdfmake itself, so the same layout can be run in Node.
 */
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces'
import { REQUIRED_FIELDS } from '../../shared/domain/sections.ts'
import type { PrescriptionPdfInput } from '../../shared/pdf.ts'
import { toBase64 } from './base64.ts'
import { textRuns, unprintableCharacters } from './text-runs.ts'

/** A failure the Doctor can act on. The message is safe to show them. */
export class PrescriptionPdfError extends Error {
  override name = 'PrescriptionPdfError'
}

const AI_DISCLOSURE = 'This Prescription was drafted with AI and approved by the Doctor.'

const PAGE_WIDTH = 595.28 // A4, in points
const MARGIN = 40
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN
const LETTERHEAD_MAX_HEIGHT = 160

export function prescriptionDocument(input: PrescriptionPdfInput): TDocumentDefinitions {
  const { appointment, doctor, letterhead, sections } = input
  const date = new Date(appointment.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })
  const requiredValues: Record<(typeof REQUIRED_FIELDS)[number]['id'], string> = {
    date,
    'patient-name': appointment.patientName,
    'patient-email': appointment.patientEmail,
    'doctor-email': appointment.doctorEmail,
  }
  requirePrintable([
    ["Doctor's name", doctor.name],
    ['specialization', doctor.specialization],
    ['hospital or clinic', doctor.clinic],
    ['registration number', doctor.registrationNumber],
    ...REQUIRED_FIELDS.map(({ id, title }): [string, string] => [title, requiredValues[id]]),
    ...sections.flatMap(({ title, body }): [string, string][] => [
      ['a Section title', title],
      [title, body],
    ]),
  ])

  return {
    pageSize: 'A4',
    pageMargins: [MARGIN, MARGIN, MARGIN, 64],
    defaultStyle: { font: 'Latin', fontSize: 10.5, lineHeight: 1.1 },
    content: [
      {
        image: `data:${letterhead.mimeType};base64,${toBase64(letterhead.bytes)}`,
        fit: [CONTENT_WIDTH, LETTERHEAD_MAX_HEIGHT],
        alignment: 'center',
        margin: [0, 0, 0, 8],
      },
      rule(),
      { text: textRuns(doctor.name), bold: true, fontSize: 13 },
      { text: textRuns(doctor.specialization) },
      { text: textRuns(doctor.clinic) },
      { text: textRuns(`Medical registration no.: ${doctor.registrationNumber}`), margin: [0, 0, 0, 8] },
      rule(),
      // Plain lines, not a table: a table column would grow past the page to fit a long email.
      ...REQUIRED_FIELDS.map(
        ({ id, title }): Content => ({
          text: [{ text: `${title}: `, bold: true }, ...textRuns(requiredValues[id])],
        }),
      ),
      ...sections.flatMap(({ title, body }): Content[] => [
        { text: textRuns(title), bold: true, fontSize: 12, headlineLevel: 1, margin: [0, 10, 0, 2] },
        // A blank Section stays blank. The space keeps its line, so its title is not left on its own.
        { text: body.trim() ? textRuns(body) : ' ', preserveLeadingSpaces: true },
      ]),
    ],
    // Moves a Section title that would be left alone at the foot of a page.
    pageBreakBefore: (node, queries) => node.headlineLevel === 1 && queries.getFollowingNodesOnPage().length === 0,
    // Every page says whose it is, so a loose page cannot pass for another Patient's.
    footer: (page, pageCount) => ({
      margin: [MARGIN, 14, MARGIN, 0],
      alignment: 'center',
      fontSize: 8,
      color: '#444444',
      stack: [
        { text: textRuns(`${appointment.patientName} · ${date} · Page ${page} of ${pageCount}`) },
        { text: AI_DISCLOSURE },
      ],
    }),
  }
}

const rule = (): Content => ({
  canvas: [{ type: 'line', x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.5, lineColor: '#888888' }],
  margin: [0, 0, 0, 8],
})

/** Each entry is [what the Doctor calls it, its text]. */
function requirePrintable(fields: [string, string][]) {
  const problems = fields.flatMap(([where, text]) => {
    const found = unprintableCharacters(text)
    return found.length ? [`${found.map(describe).join(', ')} in ${where}`] : []
  })
  if (problems.length) {
    throw new PrescriptionPdfError(`The PDF cannot print ${problems.join('; ')}. Replace these, then try again.`)
  }
}

const describe = (character: string) =>
  `"${character}" (U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')})`
