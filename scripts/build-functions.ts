/** Bundles each server function, with everything it imports, into dist-functions/<name>/. */
import { mkdir, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { FUNCTIONS } from '../shared/appwrite-ids.ts'

for (const name of Object.values(FUNCTIONS)) {
  const outdir = `dist-functions/${name}`
  await mkdir(outdir, { recursive: true })
  await build({
    entryPoints: [`functions/${name}/main.ts`],
    outfile: `${outdir}/main.js`,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    // Some dependencies are CommonJS and call require().
    banner: { js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);" },
    logLevel: 'warning',
  })
  await writeFile(`${outdir}/package.json`, `${JSON.stringify({ name, type: 'module' }, null, 2)}\n`)
  console.log(`Built ${outdir}/main.js`)
}
