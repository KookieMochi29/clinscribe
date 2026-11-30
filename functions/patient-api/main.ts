import { appwriteFunction } from '../_lib/runtime.ts'
import { createPatientApi } from './api.ts'

export default appwriteFunction(createPatientApi)
