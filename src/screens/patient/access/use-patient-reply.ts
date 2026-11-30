import { useCallback, useEffect, useState } from 'react'
import { data } from '../../../data/index.ts'
import type { ApiResult } from '../../../../shared/contracts/errors.ts'
import type { OperationsFor, RequestOf, ResponseOf } from '../../../../shared/contracts/operations.ts'

/** True when the server will not serve this session: it has ended, or its email is not verified. */
export const needsSignIn = (reply: ApiResult<unknown>) =>
  !reply.ok && (reply.error.code === 'unauthenticated' || reply.error.code === 'forbidden')

/**
 * Reads from patient-api when the screen opens, when the request changes, when `reload` is called
 * and when the Patient comes back to the tab, since the Doctor may have started a correction.
 * `reply` is undefined while loading, so an answer is never shown for a different request. Reading
 * the same request again keeps a good answer on screen until the new one arrives.
 */
export function usePatientReply<N extends OperationsFor<'patient'>>(operation: N, request: RequestOf<N>) {
  const [attempt, setAttempt] = useState(0)
  const key = `${operation} ${JSON.stringify(request)}`
  const [loaded, setLoaded] = useState<{ key: string; attempt: number; reply: ApiResult<ResponseOf<N>> }>()
  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    let cancelled = false
    data.call(operation, request).then((reply) => !cancelled && setLoaded({ key, attempt, reply }))
    return () => {
      cancelled = true
    }
    // `key` stands for the operation and the request, which is a new object on every render.
  }, [key, attempt])

  useEffect(() => {
    const onVisibilityChange = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [reload])

  const current = loaded?.key === key && (loaded.attempt === attempt || loaded.reply.ok)
  return { reply: current ? loaded.reply : undefined, reload }
}
