import { MONGO_WEB_MODE } from '@/lib/constants'
import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { RoleRoute } from './RoleRoute'
import { ProtectedRoute } from './ProtectedRoute'
import { AppLayout } from '@/components/layout/AppLayout'

// Lazy-loaded pages
const ProviderReview = lazy(() => import('@/pages/ProviderReview'))
const PatientLinking = lazy(() => import('@/pages/PatientLinking'))
const AccessToken = lazy(() => import('@/pages/AccessToken'))
const MongoEmailAuth = lazy(() => import('@/pages/auth/MongoEmailAuth'))
const Login = lazy(() => import('@/pages/auth/Login'))
const Register = lazy(() => import('@/pages/auth/Register'))
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Patients = lazy(() => import('@/pages/Patients'))
const PatientDetails = lazy(() => import('@/pages/PatientDetails'))
const Reports = lazy(() => import('@/pages/Reports'))
const ReportDetails = lazy(() => import('@/pages/ReportDetails'))
const UploadReport = lazy(() => import('@/pages/UploadReport'))
const Verification = lazy(() => import('@/pages/Verification'))
const Sharing = lazy(() => import('@/pages/Sharing'))
const SharedAccess = lazy(() => import('@/pages/SharedAccess'))
const AccessLogs = lazy(() => import('@/pages/AccessLogs'))
const Profile = lazy(() => import('@/pages/Profile'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const Forbidden = lazy(() => import('@/pages/Forbidden'))

const PageLoader = () => (
  <div className="min-h-screen bg-slate-900 flex items-center justify-center">
    <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
  </div>
)

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={MONGO_WEB_MODE ? <MongoEmailAuth mode="login" /> : <Login />} />
        <Route path="/register" element={MONGO_WEB_MODE ? <MongoEmailAuth mode="register" /> : <Register />} />
        <Route path="/forgot-password" element={MONGO_WEB_MODE ? <Navigate to="/login" replace /> : <ForgotPassword />} />
        <Route path="/reset-password" element={MONGO_WEB_MODE ? <Navigate to="/login" replace /> : <ResetPassword />} />
        <Route path="/403" element={<Forbidden />} />

        {/* Protected routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="patients" element={<RoleRoute allowedRoles={['doctor', 'hospital_admin', 'admin']}><Patients /></RoleRoute>} />
          <Route path="patients/:patientId" element={<RoleRoute allowedRoles={['doctor', 'hospital_admin', 'admin']}><PatientDetails /></RoleRoute>} />
          <Route path="reports" element={<Reports />} />
          <Route path="reports/upload" element={<RoleRoute allowedRoles={['doctor', 'hospital_admin']}><UploadReport /></RoleRoute>} />
          <Route path="reports/:reportId" element={<ReportDetails />} />
          <Route path="verification" element={<Verification />} />
          <Route path="sharing" element={<RoleRoute allowedRoles={['patient']}><Sharing /></RoleRoute>} />
          <Route path="shared" element={<RoleRoute allowedRoles={['doctor']}><SharedAccess /></RoleRoute>} />
          <Route path="shared/:token" element={<RoleRoute allowedRoles={['doctor']}><SharedAccess /></RoleRoute>} />
          <Route path="access-logs" element={<AccessLogs />} />
          <Route path="linking" element={<RoleRoute allowedRoles={['patient','doctor','hospital_admin']}><PatientLinking /></RoleRoute>} />
          <Route path="access-token" element={<RoleRoute allowedRoles={['doctor']}><AccessToken /></RoleRoute>} />
          <Route path="provider-review" element={<RoleRoute allowedRoles={['admin']}><ProviderReview /></RoleRoute>} />
          <Route path="profile" element={<Profile />} />
        </Route>

        {/* 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
