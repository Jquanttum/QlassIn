import { apiGet } from './http'

export interface InstitutionResult {
  id: string
  name: string
  code: string
  verified: boolean
}

export interface DepartmentResult {
  id: string
  name: string
}

export function searchInstitutions(query: string): Promise<InstitutionResult[]> {
  return apiGet<InstitutionResult[]>(`/api/v1/institutions/search/?q=${encodeURIComponent(query)}`)
}

export function listDepartments(institutionId: string, query = ''): Promise<DepartmentResult[]> {
  const suffix = query ? `?q=${encodeURIComponent(query)}` : ''
  return apiGet<DepartmentResult[]>(`/api/v1/institutions/${institutionId}/departments/${suffix}`)
}
