import { MONGO_WEB_MODE } from '@/lib/constants'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/context/AuthContext'
import { AppRoutes } from '@/routes/AppRoutes'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
})

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <div role="status" className="bg-amber-100 text-amber-900 text-center px-4 py-2 text-sm font-semibold">{MONGO_WEB_MODE ? 'MongoDB web staging — independent from mobile accounts and records. Synthetic records only; do not enter real medical information.' : 'Staging demonstration — synthetic records only. Do not enter real medical information.'}</div>
          <AppRoutes />
          <Toaster
            position="bottom-right"
            richColors
            theme="dark"
            toastOptions={{
              style: {
                background: '#1e293b',
                border: '1px solid #334155',
                color: '#f1f5f9',
              },
            }}
          />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
