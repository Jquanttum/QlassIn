import { describe, expect, it } from 'vitest'
import { defaultAcademicYear, describeOffering, semesterLabel, studentCount } from './format'

describe('class formatting', () => {
  it('starts the academic year in August', () => {
    expect(defaultAcademicYear(new Date(2026, 7, 1))).toBe('2026/2027')
    expect(defaultAcademicYear(new Date(2026, 11, 4))).toBe('2026/2027')
    expect(defaultAcademicYear(new Date(2027, 0, 15))).toBe('2026/2027')
    expect(defaultAcademicYear(new Date(2027, 6, 31))).toBe('2026/2027')
  })

  it('describes an offering with and without a section', () => {
    const base = { academic_year: '2026/2027', semester: 'second' }
    expect(describeOffering({ ...base, section: '' })).toBe('2026/2027, Second semester')
    expect(describeOffering({ ...base, section: 'B' })).toBe('2026/2027, Second semester, Section B')
  })

  it('labels semesters and counts students', () => {
    expect(semesterLabel('third')).toBe('Third semester')
    expect(semesterLabel('odd')).toBe('odd')
    expect(studentCount(1)).toBe('1 student')
    expect(studentCount(0)).toBe('0 students')
    expect(studentCount(12)).toBe('12 students')
  })
})
