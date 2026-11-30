import { AppwriteException, Client } from 'node-appwrite'

/** An admin client for the setup scripts, from .env. Never prints a value. */
export function adminClient(): Client {
  return new Client()
    .setEndpoint(requireEnv('VITE_APPWRITE_ENDPOINT'))
    .setProject(requireEnv('VITE_APPWRITE_PROJECT_ID'))
    .setKey(requireEnv('APPWRITE_API_KEY'))
}

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    console.error(`${name} is missing from .env (see .env.example).`)
    process.exit(1)
  }
  return value
}

export async function exists(request: Promise<unknown>): Promise<boolean> {
  try {
    await request
    return true
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 404) return false
    throw error
  }
}
