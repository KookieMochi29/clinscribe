/**
 * Every screen in the spec already has a route here, so tickets fill in screen files and do not
 * edit this one. Sign-in redirects belong in DoctorGate and PatientGate.
 */
import { createBrowserRouter, redirect } from 'react-router'
import { routePatterns } from './routes.ts'
import { Home } from './screens/Home.tsx'
import { NotFound } from './screens/NotFound.tsx'
import { AppointmentListScreen } from './screens/doctor/AppointmentListScreen.tsx'
import { DashboardScreen } from './screens/doctor/DashboardScreen.tsx'
import { PatientsScreen } from './screens/doctor/PatientsScreen.tsx'
import { PrescriptionsScreen } from './screens/doctor/PrescriptionsScreen.tsx'
import { SettingsScreen } from './screens/doctor/SettingsScreen.tsx'
import { DoctorGate } from './screens/doctor/DoctorGate.tsx'
import { NewAppointmentScreen } from './screens/doctor/NewAppointmentScreen.tsx'
import { RecordingScreen } from './screens/doctor/RecordingScreen.tsx'
import { ReviewScreen } from './screens/doctor/ReviewScreen.tsx'
import { SetupScreen } from './screens/doctor/SetupScreen.tsx'
import { DoctorSignInScreen } from './screens/doctor/SignInScreen.tsx'
import { PatientGate } from './screens/patient/PatientGate.tsx'
import { PrescriptionDetailsScreen } from './screens/patient/PrescriptionDetailsScreen.tsx'
import { PrescriptionListScreen } from './screens/patient/PrescriptionListScreen.tsx'
import { PatientSignInScreen } from './screens/patient/SignInScreen.tsx'

export const router = createBrowserRouter([
  { path: routePatterns.home, Component: Home },

  { path: routePatterns.doctorHome, loader: () => redirect(routePatterns.dashboard) },
  { path: routePatterns.doctorSignIn, Component: DoctorSignInScreen },
  {
    Component: DoctorGate,
    children: [
      { path: routePatterns.dashboard, Component: DashboardScreen },
      { path: routePatterns.patients, Component: PatientsScreen },
      { path: routePatterns.prescriptions, Component: PrescriptionsScreen },
      { path: routePatterns.settings, Component: SettingsScreen },
      { path: routePatterns.doctorSetup, Component: SetupScreen },
      { path: routePatterns.appointmentList, Component: AppointmentListScreen },
      { path: routePatterns.newAppointment, Component: NewAppointmentScreen },
      { path: routePatterns.recording, Component: RecordingScreen },
      { path: routePatterns.review, Component: ReviewScreen },
    ],
  },

  { path: routePatterns.patientHome, loader: () => redirect(routePatterns.prescriptionList) },
  { path: routePatterns.patientSignIn, Component: PatientSignInScreen },
  {
    Component: PatientGate,
    children: [
      { path: routePatterns.prescriptionList, Component: PrescriptionListScreen },
      { path: routePatterns.prescriptionDetails, Component: PrescriptionDetailsScreen },
    ],
  },

  { path: '*', Component: NotFound },
])
