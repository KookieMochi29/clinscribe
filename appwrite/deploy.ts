/**
 * Uploads the built functions and their secret variables. Provision first.
 * Run by the integrator, from main: npm run appwrite:deploy
 */
import { execFileSync } from 'node:child_process'
import { Functions, ID } from 'node-appwrite'
import { InputFile } from 'node-appwrite/file'
import { adminClient, requireEnv } from './connect.ts'
import { FUNCTION_SCHEMAS } from './schema.ts'

const functions = new Functions(adminClient())

for (const { functionId, entrypoint, secrets } of FUNCTION_SCHEMAS) {
  const { variables } = await functions.listVariables({ functionId })
  for (const key of secrets) {
    const value = requireEnv(key)
    const current = variables.find((v) => v.key === key)
    await (current
      ? functions.updateVariable({ functionId, variableId: current.$id, key, value, secret: true })
      : functions.createVariable({ functionId, variableId: ID.unique(), key, value, secret: true }))
    console.log(`Set ${key} on ${functionId}`)
  }

  const archive = `dist-functions/${functionId}.tar.gz`
  execFileSync('tar', ['-czf', archive, '-C', `dist-functions/${functionId}`, '.'])
  const deployment = await functions.createDeployment({
    functionId,
    code: InputFile.fromPath(archive, `${functionId}.tar.gz`),
    activate: true,
    entrypoint,
  })
  console.log(`Uploaded ${functionId} (deployment ${deployment.$id}). Check its build status in the console.`)
}
