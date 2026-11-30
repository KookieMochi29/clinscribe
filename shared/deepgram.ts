/**
 * The only places a Deepgram URL is built. Every Deepgram request must send mip_opt_out=true,
 * so never write one by hand.
 */
import { DEEPGRAM_LANGUAGE } from './domain/doctor.ts'
import type { SpokenLanguage } from './domain/doctor.ts'

export const DEEPGRAM_GRANT_URL = 'https://api.deepgram.com/v1/auth/grant?mip_opt_out=true'

/** For transcribing a finished Recording. The browser sends "Authorization: Bearer <short-lived token>". */
export function deepgramListenUrl(spokenLanguage: SpokenLanguage): string {
  const query = new URLSearchParams({
    model: 'nova-3',
    language: DEEPGRAM_LANGUAGE[spokenLanguage],
    diarize_model: 'latest',
    mip_opt_out: 'true',
    smart_format: 'true',
    utterances: 'true',
  })
  return `https://api.deepgram.com/v1/listen?${query}`
}
