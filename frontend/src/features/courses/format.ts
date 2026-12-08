const SEMESTERS: Record<string, string> = {
  first: 'First semester',
  second: 'Second semester',
  third: 'Third semester',
}

export const SEMESTER_OPTIONS = Object.entries(SEMESTERS).map(([value, label]) => ({ value, label }))

export function semesterLabel(value: string): string {
  return SEMESTERS[value] ?? value
}

/** The academic year in progress: from August it is this year/next year, before that last year/this year. */
export function defaultAcademicYear(now: Date = new Date()): string {
  const year = now.getFullYear()
  return now.getMonth() >= 7 ? `${year}/${year + 1}` : `${year - 1}/${year}`
}

export function describeOffering(course: {
  academic_year: string
  semester: string
  section: string
}): string {
  const parts = [course.academic_year, semesterLabel(course.semester)]
  if (course.section) parts.push(`Section ${course.section}`)
  return parts.join(', ')
}

export function studentCount(count: number): string {
  return count === 1 ? '1 student' : `${count} students`
}
