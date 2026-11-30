import { routePatterns } from '../routes.ts'
import { createAppwriteClient } from './appwrite-client.ts'
import { createSampleClient, sampleControls } from './sample-client.ts'
import type { DataClient } from './types.ts'

export type { DataClient, SessionUser } from './types.ts'

export const usingSampleData = import.meta.env.VITE_USE_SAMPLE_DATA === 'true'

export const data: DataClient = usingSampleData
  ? createSampleClient(window.location.pathname.startsWith(routePatterns.patientHome) ? 'patient' : 'doctor')
  : createAppwriteClient(import.meta.env.VITE_APPWRITE_ENDPOINT, import.meta.env.VITE_APPWRITE_PROJECT_ID)

if (usingSampleData) Object.assign(window, { clinscribeSample: sampleControls })
