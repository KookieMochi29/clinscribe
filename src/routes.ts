/** Every address in the app. Link with `paths`; never write an address by hand. */
export const routePatterns = {
  home: '/',
  doctorHome: '/doctor',
  patientHome: '/patient',
  doctorSignIn: '/doctor/sign-in',
  dashboard: '/doctor/dashboard',
  patients: '/doctor/patients',
  prescriptions: '/doctor/prescriptions',
  settings: '/doctor/settings',
  doctorSetup: '/doctor/setup',
  appointmentList: '/doctor/appointments',
  newAppointment: '/doctor/appointments/new',
  recording: '/doctor/appointments/:appointmentId/record',
  review: '/doctor/appointments/:appointmentId/review',
  patientSignIn: '/patient/sign-in',
  prescriptionList: '/patient/prescriptions',
  prescriptionDetails: '/patient/prescriptions/:appointmentId',
} as const

export const paths = {
  ...routePatterns,
  recording: (appointmentId: string) => `/doctor/appointments/${encodeURIComponent(appointmentId)}/record`,
  review: (appointmentId: string) => `/doctor/appointments/${encodeURIComponent(appointmentId)}/review`,
  prescriptionDetails: (appointmentId: string) => `/patient/prescriptions/${encodeURIComponent(appointmentId)}`,
}
