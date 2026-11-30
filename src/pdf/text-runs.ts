/**
 * pdfmake has no font fallback: a character its font lacks silently vanishes from the page. So every
 * piece of text is cut into runs, each in a font that can print it, and a character that no font has
 * is reported, never dropped or swapped, because either could change what a Prescription says.
 */
import { FONT_COVERAGE } from './font-coverage.ts'

export type PdfFont = keyof typeof FONT_COVERAGE

export interface TextRun {
  text: string
  font: PdfFont
}

const FONTS = (Object.keys(FONT_COVERAGE) as PdfFont[]).map((name) => ({
  name,
  ranges: FONT_COVERAGE[name].split(' ').map((range) => {
    const [first, last = first] = range.split('-').map((hex) => parseInt(hex, 16))
    return [first, last] as const
  }),
}))

const fontsWith = (character: string) => {
  const code = character.codePointAt(0)!
  return FONTS.filter(({ ranges }) => ranges.some(([first, last]) => code >= first && code <= last))
}

/** Spaces, joiners and accents stay in the font of the letter before them, so words are shaped whole. */
const STAYS_WITH_PREVIOUS = /[\s\p{M}\u200c\u200d]/u

/** Takes out what has no visible form, so that it is never reported as unprintable. */
export function cleanText(text: string): string {
  return (
    text
      .normalize('NFC')
      .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n')
      .replace(/\t/g, '    ')
      .replace(/\p{Zs}/gu, (space) => (fontsWith(space).length ? space : ' '))
      // Invisible formatting marks. Any other control character is reported: it may separate two values.
      .replace(/[\u00ad\u200b\u200e\u200f\u2060\ufe0e\ufe0f\ufeff]/g, '')
  )
}

/** The characters in `text` that no font can print, each listed once. */
export function unprintableCharacters(text: string): string[] {
  return [...new Set(cleanText(text))].filter((character) => character !== '\n' && !fontsWith(character).length)
}

/**
 * pdfmake keeps the runs of one word on one line, so a word that changes font many times could run
 * off the page. A long one may therefore also break where its font changes.
 */
const LONGEST_UNBROKEN = 30

/** Cuts text into runs. Throws on an unprintable character: check with unprintableCharacters() first. */
export function textRuns(text: string): TextRun[] {
  const runs: TextRun[] = []
  const add = (piece: string, font: PdfFont) => {
    const last = runs.at(-1)
    if (last?.font === font) last.text += piece
    else runs.push({ text: piece, font })
  }
  let unbroken = 0
  for (const character of cleanText(text)) {
    const previous = runs.at(-1)?.font
    const capable = fontsWith(character).map((f) => f.name)
    const keepsFont =
      previous && (character === '\n' || (STAYS_WITH_PREVIOUS.test(character) && capable.includes(previous)))
    const font = keepsFont ? previous : character === '\n' ? FONTS[0].name : capable[0]
    if (!font) throw new Error('Unprintable character in PDF text')
    if (previous && font !== previous && unbroken >= LONGEST_UNBROKEN) {
      // A zero-width space: nothing to see, but a line may end there.
      add('\u200b', FONTS[0].name)
      unbroken = 0
    }
    unbroken = /\s/.test(character) ? 0 : unbroken + 1
    add(character, font)
  }
  return runs
}
