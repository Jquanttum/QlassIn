import { apiGet, apiPost } from './http'

export interface InstitutionSummary {
  id: string
  name: string
  code: string
  kind: string
  verification: string
}

export interface MembershipSummary {
  id: string
  role: string
  member_id: string
  verified: boolean
  department: { id: string; name: string } | null
  institution: InstitutionSummary
}

export interface CurrentUser {
  user: { id: string; full_name: string; email: string }
  memberships: MembershipSummary[]
}

export interface SignupPayload {
  full_name: string
  email: string
  password: string
  mode: 'institution' | 'personal'
  institution_id?: string
  new_institution?: { name: string; timezone: string }
  department_id?: string
  new_department?: { name: string }
}

export function login(email: string, password: string): Promise<CurrentUser> {
  return apiPost<CurrentUser>('/api/v1/auth/login/', { email, password })
}

export function signUpLecturer(payload: SignupPayload): Promise<CurrentUser> {
  return apiPost<CurrentUser>('/api/v1/auth/signup/lecturer/', payload)
}

export function logout(): Promise<null> {
  return apiPost<null>('/api/v1/auth/logout/')
}

export function getCurrentUser(): Promise<CurrentUser> {
  return apiGet<CurrentUser>('/api/v1/auth/me/')
}
