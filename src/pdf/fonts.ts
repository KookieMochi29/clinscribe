/** The font files behind each name in FONT_COVERAGE. Each Noto file holds only one script. */
import devanagariBold from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-700-normal.woff?url'
import devanagari from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff?url'
import latinExtBold from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-latin-ext-700-normal.woff?url'
import latinExt from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-latin-ext-400-normal.woff?url'
import latinBold from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-latin-700-normal.woff?url'
import latin from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-latin-400-normal.woff?url'
// For signs medical text uses that Noto's subsets lack, such as ≥ and μ. Ships with pdfmake.
import fallbackBold from 'pdfmake/build/fonts/Roboto/Roboto-Medium.ttf?url'
import fallback from 'pdfmake/build/fonts/Roboto/Roboto-Regular.ttf?url'
import type { PdfFont } from './text-runs.ts'

export const FONT_FILES: Record<PdfFont, { regular: string; bold: string }> = {
  Latin: { regular: latin, bold: latinBold },
  LatinExt: { regular: latinExt, bold: latinExtBold },
  Devanagari: { regular: devanagari, bold: devanagariBold },
  Fallback: { regular: fallback, bold: fallbackBold },
}
