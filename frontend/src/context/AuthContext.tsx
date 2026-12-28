import { authStorage } from '@/lib/authStorage'
import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { authService } from '@/services/auth.service'
import type { AuthContextType, User, Profile } from '@/types/auth'

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  async function fetchProfile() {
    try {
      const profileData = await authService.getProfile()
      setProfile(profileData)

      // Also update user from profile data
      if (profileData) {
        setUser({
          id: profileData.id || profileData.user_id,
          email: profileData.email,
          created_at: profileData.created_at,
        })
      }
    } catch {
      // Profile fetch failed — token may be expired
      // Clear auth state so ProtectedRoute redirects to login
      authStorage.removeItem('crypto_health_token')
      authStorage.removeItem('crypto_health_user')
      authStorage.removeItem('crypto_health_profile')
      setUser(null)
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }

  async function checkAuth() {
    const storedToken = authStorage.getItem('crypto_health_token')
    const storedUser = authStorage.getItem('crypto_health_user')
    const storedProfile = authStorage.getItem('crypto_health_profile')

    if (storedToken && storedUser) {
      try {
        setUser(JSON.parse(storedUser))
        if (storedProfile) {
          setProfile(JSON.parse(storedProfile))
        }
        // Set loading to false early to prevent UI flickering on initial load
        // while we fetch the updated profile in the background.
        setLoading(true)
        // Verify session is still valid by fetching profile from backend
        await fetchProfile()
        return
      } catch (err) {
        console.error('Failed to restore auth session', err)
        // Clear invalid stored data
        authStorage.removeItem('crypto_health_token')
        authStorage.removeItem('crypto_health_user')
        authStorage.removeItem('crypto_health_profile')
      }
    }

    // No valid stored session
    setUser(null)
    setProfile(null)
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-compiler/react-compiler
    checkAuth()

    // Listen for auth changes from authService (login/logout/register)
    const handleAuthChange = () => {
      // eslint-disable-next-line react-compiler/react-compiler
      queryClient.clear()
      checkAuth()
    }
    window.addEventListener('crypto_health_auth_change', handleAuthChange)

    return () => {
      window.removeEventListener('crypto_health_auth_change', handleAuthChange)
    }
  }, [queryClient])

  async function signOut() {
    await authService.signOut()
    queryClient.clear()
    setUser(null)
    setProfile(null)
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
