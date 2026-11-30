/** pdfmake in the browser, with the Prescription's fonts. */
import pdfMake from 'pdfmake/build/pdfmake'
import { toBase64 } from './base64.ts'
import { FONT_FILES } from './fonts.ts'

let ready: Promise<typeof pdfMake> | null = null

/** Loads the fonts once. A failed load is forgotten, so the next try starts again. */
export function loadPdfMake() {
  ready ??= addFonts().catch((error: unknown) => {
    ready = null
    throw error
  })
  return ready
}

async function addFonts() {
  const files: Record<string, string> = {}
  const fonts = await Promise.all(
    Object.entries(FONT_FILES).map(async ([name, urls]) => {
      const [regular, bold] = await Promise.all(
        Object.entries(urls).map(async ([weight, url]) => {
          const fileName = `${name}-${weight}`
          files[fileName] = await readBase64(url)
          return fileName
        }),
      )
      // The Prescription has no italics, but pdfmake expects all four.
      return [name, { normal: regular, bold, italics: regular, bolditalics: bold }] as const
    }),
  )
  pdfMake.addVirtualFileSystem(files)
  pdfMake.setFonts(Object.fromEntries(fonts))
  return pdfMake
}

async function readBase64(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('A PDF font did not load')
  return toBase64(new Uint8Array(await response.arrayBuffer()))
}
