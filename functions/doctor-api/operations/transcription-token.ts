import type { Operation } from '../../_lib/operation.ts'

/** The handler has already checked that the caller is a Doctor. The adapter checks Deepgram's reply. */
export const transcriptionToken: Operation<'transcription-token'> = async ({ ports }) => ports.deepgram.grantToken()
