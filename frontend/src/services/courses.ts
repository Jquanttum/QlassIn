import { apiDelete, apiGet, apiPatch, apiPost } from './http'

export const PAGE_SIZE = 50

export interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface Course {
  id: string
  code: string
  title: string
  academic_year: string
  semester: string
  section: string
  is_active: boolean
  institution: { id: string; name: string }
  department: { id: string; name: string }
  roster_count: number
}

export interface NewCourse {
  institution_id: string
  department_id?: string
  code: string
  title: string
  academic_year: string
  semester: string
  section?: string
}

export interface RosterEntry {
  id: string
  index_number: string
  full_name: string
}

export interface ImportReport {
  added: number
  reactivated: number
  skipped_existing: number
  error_count: number
  errors: { row: number; message: string }[]
}

export type CourseStatus = 'active' | 'archived' | 'all'

export function listCourses(params: { status: CourseStatus; q: string; offset: number }) {
  const query = new URLSearchParams({
    status: params.status,
    limit: String(PAGE_SIZE),
    offset: String(params.offset),
  })
  if (params.q) query.set('q', params.q)
  return apiGet<Page<Course>>(`/api/v1/courses/?${query.toString()}`)
}

export function getCourse(id: string) {
  return apiGet<Course>(`/api/v1/courses/${id}/`)
}

export function createCourse(payload: NewCourse) {
  return apiPost<Course>('/api/v1/courses/', payload)
}

export function updateCourse(id: string, changes: { title?: string; is_active?: boolean }) {
  return apiPatch<Course>(`/api/v1/courses/${id}/`, changes)
}

export function listRoster(courseId: string, params: { q: string; offset: number }) {
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(params.offset) })
  if (params.q) query.set('q', params.q)
  return apiGet<Page<RosterEntry>>(`/api/v1/courses/${courseId}/roster/?${query.toString()}`)
}

export function addRosterEntry(courseId: string, entry: { index_number: string; full_name: string }) {
  return apiPost<RosterEntry>(`/api/v1/courses/${courseId}/roster/`, entry)
}

export function removeRosterEntry(courseId: string, entryId: string) {
  return apiDelete(`/api/v1/courses/${courseId}/roster/${entryId}/`)
}

export function importRoster(courseId: string, file: File) {
  const form = new FormData()
  form.append('file', file)
  return apiPost<ImportReport>(`/api/v1/courses/${courseId}/roster/import/`, form)
}
