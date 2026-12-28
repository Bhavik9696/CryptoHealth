import apiClient from './api'
import type { AuditLog } from '@/types/api'
import type { PaginatedResponse } from '@/types/api'

export const auditService = {
  async getLogs(params?: Record<string, unknown>): Promise<PaginatedResponse<AuditLog>> {
    const response = await apiClient.get('/audit/logs', { params })
    return {...response.data, data: (response.data.data ?? []).map((row: Record<string, string>) => ({...row, user_id:row.actor_id, user_name:row.actor_role, status: row.result === 'success' ? 'SUCCESS' : row.result === 'denied' ? 'DENIED' : 'ERROR'}))}
  },
}
