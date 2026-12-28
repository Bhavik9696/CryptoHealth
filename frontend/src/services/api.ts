import { authStorage } from '@/lib/authStorage'
import axios from 'axios'
import { API_URL } from '@/lib/constants'

const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Attach access token to every request from sessionStorage
apiClient.interceptors.request.use(async (config) => {
  const token = authStorage.getItem('crypto_health_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle global error responses
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
      authStorage.removeItem('crypto_health_token')
      authStorage.removeItem('crypto_health_user')
      authStorage.removeItem('crypto_health_profile')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export default apiClient
