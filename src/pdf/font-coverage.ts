/**
 * The characters each PDF font can really print: hex code points and ranges present in both its
 * regular and bold files. Read from the installed font files with fontkit, because the ranges a font
 * package declares are wider than what its files hold. Regenerate after changing a font package.
 * Order matters: a character is printed with the first font here that has it.
 */
export const FONT_COVERAGE = {
  Latin:
    '20-7e a0-a3 a5 a7-ab ad-b0 b4 b6-b8 ba-bb bf-ff 131 152-153 2bc 2c6 2da 2dc 300-301 303-304 308 200b ' +
    '2013-2014 2018-201a 201c-201e 2022 2026 2039-203a 20ac 2122 2212',
  LatinExt:
    '20 a0 100-107 10a-113 116-11b 11e-123 126-127 12a-12b 12e-130 136-137 139-13e 141-148 150-151 ' +
    '154-155 158-15b 15e-161 164-165 16a-16b 16e-17e 218-21b 237 2bc 2c7 2c9 2dd 300-301 303-304 308 ' +
    '1e80-1e85 1e9e 1ef2-1ef3 20b9',
  Devanagari:
    '20 a0 2bc 900-97f 1cd0-1cf6 1cf8-1cf9 200b-200d 20b9 20f0 25cc a830-a839 a8e0-a8ff 11b00-11b09',
  Fallback:
    '20-7e a0-17f 18f 192 1a0-1a1 1af-1b0 1f0 1fa-1ff 218-21b 237 259 2bc 2c6-2c7 2c9 2d8-2dd 2f3 300-301 ' +
    '303 309 30f 323 384-38a 38c 38e-3a1 3a3-3ce 3d1-3d2 3d6 400-486 488-513 1e00-1e01 1e3e-1e3f ' +
    '1e80-1e85 1e9e 1ea0-1ef9 1f4d 2000-200b 2010-2011 2013-2015 2017-201e 2020-2022 2025-2027 2030 ' +
    '2032-2033 2039-203a 203c 2044 2070 2074-208e 20a3-20a4 20a6-20ac 20b1 20b9-20ba 20bc-20bd 20c1 2105 ' +
    '2113 2116 2122 2126 212e 215b-215e 2202 2206 220f 2211-2212 221a 221e 222b 2248 2260 2264-2265 25a0 ' +
    '25ca-25cb 25cf ee01-ee02 f6c3 fb01-fb04 feff fffc-fffd',
} as const
