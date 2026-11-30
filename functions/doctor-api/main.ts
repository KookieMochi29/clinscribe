import { appwriteFunction } from '../_lib/runtime.ts'
import { createDoctorApi } from './api.ts'

export default appwriteFunction(createDoctorApi)
