import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSarvam } from './sarvam.ts'

const KEY = 'LONG-LIVED-SARVAM-KEY'

function answer(status: number, body: string) {
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => new Response(body, { status }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('the Sarvam adapter', () => {
  it('sends the key only in the header Sarvam expects, and returns the parsed reply', async () => {
    const fetch = answer(200, '{"choices":[]}')

    const reply = await createSarvam(KEY).createChatCompletion({ model: 'sarvam-105b' })

    expect(reply).toEqual({ choices: [] })
    const [url, options] = fetch.mock.calls[0]!
    expect(url).toBe('https://api.sarvam.ai/v1/chat/completions')
    expect(options.headers).toMatchObject({ 'api-subscription-key': KEY })
    expect(options.body).not.toContain(KEY)
  })

  it.each([
    [429, 'provider_rate_limited'],
    [503, 'provider_rate_limited'],
    [402, 'provider_error'],
    [403, 'provider_error'],
    [422, 'provider_error'],
    [500, 'provider_error'],
  ])('turns HTTP %i into %s without passing the reply body on', async (status, code) => {
    answer(status, `what the Patient said ${KEY}`)

    const failure = (await createSarvam(KEY)
      .createChatCompletion({})
      .catch((error: unknown) => error)) as Error

    expect(failure).toMatchObject({ code })
    expect(failure.message).not.toMatch(/Patient said|LONG-LIVED/)
  })

  it('reports a reply that is not JSON as unusable', async () => {
    answer(200, 'not json')

    await expect(createSarvam(KEY).createChatCompletion({})).rejects.toMatchObject({
      code: 'provider_unusable_output',
    })
  })

  it('reports no answer as a provider error', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('network')
    })

    await expect(createSarvam(KEY).createChatCompletion({})).rejects.toMatchObject({ code: 'provider_error' })
  })
})
