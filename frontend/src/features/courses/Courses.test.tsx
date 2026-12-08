import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { errorResponse, jsonResponse, mockApi, requests, sentTo, type Handler } from '../../test/mockApi'
import { defaultAcademicYear } from './format'

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'
const OTHER_ID = '9b2e5c10-1c3d-4f6a-8d1e-5a6b7c8d9e01'

function me(kind = 'institution') {
  return {
    user: { id: 'u1', full_name: 'Ama Mensah', email: 'ama@example.com' },
    memberships: [
      {
        id: 'm1',
        role: 'lecturer',
        member_id: '',
        verified: false,
        department: kind === 'institution' ? { id: 'd1', name: 'Physics' } : null,
        institution: { id: 'i1', name: 'Test University', code: 'tu', kind, verification: 'self_declared' },
      },
    ],
  }
}

function course(overrides: object = {}) {
  return {
    id: ID,
    code: 'PHY 101',
    title: 'Mechanics',
    academic_year: '2026/2027',
    semester: 'first',
    section: '',
    is_active: true,
    institution: { id: 'i1', name: 'Test University' },
    department: { id: 'd1', name: 'Physics' },
    roster_count: 2,
    ...overrides,
  }
}

function page<T>(results: T[], count = results.length) {
  return jsonResponse({ count, next: null, previous: null, results })
}

const STUDENTS = [
  { id: 'e1', index_number: '10001', full_name: 'Ama Owusu' },
  { id: 'e2', index_number: '10002', full_name: 'Yaw Boateng' },
]

const BASE: Record<string, Handler> = {
  'GET /api/v1/auth/me/': () => jsonResponse(me()),
  'GET /api/v1/health/': () => jsonResponse({ status: 'ok', database: 'ok' }),
}

async function openAt(hash: string, heading: string | RegExp) {
  window.location.hash = hash
  render(<App />)
  return screen.findByRole('heading', { name: heading })
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

beforeEach(() => {
  document.cookie = 'csrftoken=test-token; path=/'
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.location.hash = ''
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

describe('navigation', () => {
  it('moves between pages with the header links and keeps sign out in the header', async () => {
    mockApi({ ...BASE, 'GET /api/v1/courses/': () => page([course()]) })
    render(<App />)
    await screen.findByRole('heading', { name: 'Welcome, Ama Mensah' })
    const nav = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')

    fireEvent.click(nav.getByRole('link', { name: 'My classes' }))
    expect(await screen.findByRole('heading', { name: 'My classes' })).toBeInTheDocument()
    expect(nav.getByRole('link', { name: 'My classes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('says so when a page does not exist', async () => {
    mockApi(BASE)
    expect(await openAt('#/nowhere', 'Page not found')).toBeInTheDocument()
  })

  it('returns to sign-in when the session has ended', async () => {
    mockApi({ ...BASE, 'GET /api/v1/courses/': () => errorResponse('not_authenticated', 403) })
    window.location.hash = '#/classes'
    render(<App />)
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })
})

describe('my classes', () => {
  it('lists classes with their details', async () => {
    mockApi({
      ...BASE,
      'GET /api/v1/courses/': () =>
        page([course(), course({ id: OTHER_ID, code: 'PHY 201', title: 'Optics', is_active: false, roster_count: 1, section: 'B' })]),
    })
    await openAt('#/classes', 'My classes')

    expect(await screen.findByRole('link', { name: /PHY 101 Mechanics/ })).toHaveAttribute('href', `#/classes/${ID}`)
    expect(screen.getByText('2026/2027, First semester')).toBeInTheDocument()
    expect(screen.getByText('Physics, 2 students')).toBeInTheDocument()
    expect(screen.getByText('2026/2027, First semester, Section B')).toBeInTheDocument()
    expect(screen.getByText('Archived')).toBeInTheDocument()
  })

  it('invites the lecturer to create the first class', async () => {
    mockApi({ ...BASE, 'GET /api/v1/courses/': () => page([]) })
    await openAt('#/classes', 'My classes')
    expect(await screen.findByText(/You have no classes yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create a class' })).toHaveAttribute('href', '#/classes/new')
  })

  it('sends the search text and the status filter to the server', async () => {
    const fetchMock = mockApi({ ...BASE, 'GET /api/v1/courses/': () => page([]) })
    await openAt('#/classes', 'My classes')
    await screen.findByText(/You have no classes yet/)

    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'archived' } })
    await waitFor(() => expect(requests(fetchMock)).toContain('GET /api/v1/courses/?status=archived&limit=50&offset=0'))

    type('Search classes', 'optics')
    await waitFor(() => expect(requests(fetchMock)).toContain('GET /api/v1/courses/?status=archived&limit=50&offset=0&q=optics'))
    expect(await screen.findByText('No classes match. Try a different search or filter.')).toBeInTheDocument()
  })

  it('pages through long lists', async () => {
    const fetchMock = mockApi({
      ...BASE,
      'GET /api/v1/courses/': (_body, url) =>
        page([course({ code: url.includes('offset=50') ? 'SECOND PAGE' : 'FIRST PAGE' })], 120),
    })
    await openAt('#/classes', 'My classes')
    await screen.findByText(/FIRST PAGE/)
    expect(screen.getByText('Showing 1 to 50 of 120')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()

    click('Next')
    expect(await screen.findByText(/SECOND PAGE/)).toBeInTheDocument()
    expect(requests(fetchMock)).toContain('GET /api/v1/courses/?status=active&limit=50&offset=50')
  })

  it('explains a failure and lets the user retry', async () => {
    let calls = 0
    mockApi({
      ...BASE,
      'GET /api/v1/courses/': () => {
        calls += 1
        if (calls === 1) throw new TypeError('Failed to fetch')
        return page([course()])
      },
    })
    await openAt('#/classes', 'My classes')
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the QlassIn server')
    click('Try again')
    expect(await screen.findByRole('link', { name: /PHY 101 Mechanics/ })).toBeInTheDocument()
  })
})

describe('create a class', () => {
  const DEPARTMENTS: Record<string, Handler> = {
    'GET /api/v1/institutions/i1/departments/': () =>
      jsonResponse([{ id: 'd1', name: 'Physics' }, { id: 'd2', name: 'Chemistry' }]),
  }

  it('preselects the lecturers own department and opens the new class', async () => {
    const fetchMock = mockApi({
      ...BASE,
      ...DEPARTMENTS,
      'POST /api/v1/courses/': () => jsonResponse(course(), 201),
      [`GET /api/v1/courses/${ID}/`]: () => jsonResponse(course()),
      [`GET /api/v1/courses/${ID}/roster/`]: () => page([]),
    })
    await openAt('#/classes/new', 'Create a class')
    expect(screen.getByLabelText('Department')).toHaveValue('d1')
    expect(screen.getByLabelText('Academic year')).toHaveValue(defaultAcademicYear())

    type('Course code', 'PHY 101')
    type('Class title', 'Mechanics')
    click('Create class')

    expect(await screen.findByRole('heading', { name: 'PHY 101 - Mechanics' })).toBeInTheDocument()
    expect(window.location.hash).toBe(`#/classes/${ID}`)
    expect(sentTo(fetchMock, 'POST', '/api/v1/courses/')[0]).toEqual({
      institution_id: 'i1',
      department_id: 'd1',
      code: 'PHY 101',
      title: 'Mechanics',
      academic_year: defaultAcademicYear(),
      semester: 'first',
      section: '',
    })
  })

  it('checks the required details before asking the server', async () => {
    const fetchMock = mockApi({ ...BASE, ...DEPARTMENTS })
    await openAt('#/classes/new', 'Create a class')
    click('Create class')

    expect(screen.getByText('Enter the course code, for example PHY 101.')).toBeInTheDocument()
    expect(screen.getByText('Enter the class title.')).toBeInTheDocument()
    expect(requests(fetchMock).some((r) => r.startsWith('POST'))).toBe(false)
  })

  it('offers the existing class when the server reports a duplicate', async () => {
    mockApi({
      ...BASE,
      ...DEPARTMENTS,
      'POST /api/v1/courses/': () =>
        jsonResponse(
          { error: { code: 'duplicate_course', message: 'A class with that code already exists. Add a section.', details: { existing_id: ID } } },
          409,
        ),
    })
    await openAt('#/classes/new', 'Create a class')
    type('Course code', 'PHY 101')
    type('Class title', 'Mechanics')
    click('Create class')

    expect(await screen.findByRole('alert')).toHaveTextContent('Add a section.')
    expect(screen.getByRole('link', { name: 'Open the existing class' })).toHaveAttribute('href', `#/classes/${ID}`)
    expect(screen.getByRole('button', { name: 'Create class' })).toBeEnabled()
  })

  it('shows the servers field messages next to the fields', async () => {
    mockApi({
      ...BASE,
      ...DEPARTMENTS,
      'POST /api/v1/courses/': () =>
        errorResponse('validation_error', 400, { details: { academic_year: ['Use two consecutive years, for example 2026/2027.'] } }),
    })
    await openAt('#/classes/new', 'Create a class')
    type('Course code', 'PHY 101')
    type('Class title', 'Mechanics')
    type('Academic year', '2026/2030')
    click('Create class')

    expect(await screen.findByText('Use two consecutive years, for example 2026/2027.')).toBeInTheDocument()
    expect(screen.getByLabelText('Academic year')).toHaveAttribute('aria-invalid', 'true')
  })

  it('does not ask a personal-workspace lecturer for a department', async () => {
    const fetchMock = mockApi({
      'GET /api/v1/auth/me/': () => jsonResponse(me('personal')),
      'POST /api/v1/courses/': () => jsonResponse(course(), 201),
      [`GET /api/v1/courses/${ID}/`]: () => jsonResponse(course()),
      [`GET /api/v1/courses/${ID}/roster/`]: () => page([]),
    })
    await openAt('#/classes/new', 'Create a class')
    expect(screen.queryByLabelText('Department')).not.toBeInTheDocument()

    type('Course code', 'ENG 101')
    type('Class title', 'Writing skills')
    click('Create class')
    await screen.findByRole('heading', { name: 'PHY 101 - Mechanics' })
    expect(sentTo(fetchMock, 'POST', '/api/v1/courses/')[0]).not.toHaveProperty('department_id')
  })
})

describe('a class and its class list', () => {
  function classRoutes(extra: Record<string, Handler> = {}, initial = STUDENTS) {
    const roster = [...initial]
    const routes: Record<string, Handler> = {
      ...BASE,
      [`GET /api/v1/courses/${ID}/`]: () => jsonResponse(course({ roster_count: roster.length })),
      [`GET /api/v1/courses/${ID}/roster/`]: () => page(roster),
      [`POST /api/v1/courses/${ID}/roster/`]: (body) => {
        const entry = { id: `e${roster.length + 1}`, ...(body as { index_number: string; full_name: string }) }
        roster.push(entry)
        return jsonResponse(entry, 201)
      },
      [`DELETE /api/v1/courses/${ID}/roster/e1/`]: () => {
        roster.splice(0, 1)
        return new Response(null, { status: 204 })
      },
      ...extra,
    }
    return routes
  }

  it('shows the class and its students', async () => {
    mockApi(classRoutes())
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    expect(await screen.findByText('Ama Owusu')).toBeInTheDocument()
    expect(screen.getByText('10002')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Class list (2 students)' })).toBeInTheDocument()
    expect(screen.getByText('Physics, Test University')).toBeInTheDocument()
  })

  it('says so when the class does not exist or belongs to someone else', async () => {
    mockApi({ ...BASE, [`GET /api/v1/courses/${ID}/`]: () => errorResponse('not_found', 404) })
    expect(await openAt(`#/classes/${ID}`, 'Class not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to my classes' })).toBeInTheDocument()
  })

  it('adds a student and shows them in the list', async () => {
    const fetchMock = mockApi(classRoutes())
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')

    type('Index number', '10003')
    type('Full name', 'Kofi Mensah')
    click('Add student')

    expect(await screen.findByText('Added Kofi Mensah (10003).')).toBeInTheDocument()
    expect(await screen.findByText('Kofi Mensah')).toBeInTheDocument()
    expect(screen.getByLabelText('Index number')).toHaveValue('')
    expect(sentTo(fetchMock, 'POST', `/api/v1/courses/${ID}/roster/`)[0]).toEqual({
      index_number: '10003',
      full_name: 'Kofi Mensah',
    })
  })

  it('explains a duplicate index number and a refused name', async () => {
    let attempt = 0
    mockApi(
      classRoutes({
        [`POST /api/v1/courses/${ID}/roster/`]: () => {
          attempt += 1
          if (attempt === 1) {
            return jsonResponse({ error: { code: 'already_on_roster', message: 'That index number is already on this class list.' } }, 409)
          }
          return errorResponse('validation_error', 400, { details: { full_name: ['A name cannot start with = + - or @.'] } })
        },
      }),
    )
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')

    type('Index number', '10001')
    type('Full name', 'Ama Owusu')
    click('Add student')
    expect(await screen.findByText('That index number is already on this class list.')).toBeInTheDocument()

    type('Full name', '=SUM(A1)')
    click('Add student')
    expect(await screen.findByText('A name cannot start with = + - or @.')).toBeInTheDocument()
  })

  it('checks the add form before asking the server', async () => {
    const fetchMock = mockApi(classRoutes())
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')
    click('Add student')
    expect(screen.getByText('Enter the index number.')).toBeInTheDocument()
    expect(screen.getByText('Enter the full name.')).toBeInTheDocument()
    expect(requests(fetchMock).some((r) => r.startsWith('POST'))).toBe(false)
  })

  it('asks for confirmation before removing a student', async () => {
    mockApi(classRoutes())
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')

    click('Remove Ama Owusu')
    click('Cancel')
    expect(screen.getByText('Ama Owusu')).toBeInTheDocument()

    click('Remove Ama Owusu')
    click('Yes, remove Ama Owusu')
    expect(await screen.findByText('Removed Ama Owusu (10001).')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('10001')).not.toBeInTheDocument())
  })

  it('searches the class list on the server', async () => {
    const fetchMock = mockApi(classRoutes())
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')
    type('Search the class list', 'boat')
    await waitFor(() =>
      expect(requests(fetchMock)).toContain(`GET /api/v1/courses/${ID}/roster/?limit=50&offset=0&q=boat`),
    )
  })

  it('uploads a CSV file and reports what happened, including problem rows', async () => {
    const fetchMock = mockApi(
      classRoutes({
        [`POST /api/v1/courses/${ID}/roster/import/`]: () =>
          jsonResponse({
            added: 3, reactivated: 1, skipped_existing: 2, error_count: 1,
            errors: [{ row: 4, message: 'The index number is missing.' }],
          }),
      }),
    )
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')

    const file = new File(['index_number,full_name\n1,Aa\n'], 'roster.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText('CSV file'), { target: { files: [file] } })
    click('Upload class list')

    expect(await screen.findByText(/Added 3, restored 1/)).toBeInTheDocument()
    expect(screen.getByText(/2 already on the list/)).toBeInTheDocument()
    expect(screen.getByText('Row 4: The index number is missing.')).toBeInTheDocument()

    const upload = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/roster/import/'))!
    const init = upload[1] as RequestInit
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get('file')).toBeInstanceOf(File)
  })

  it('shows the servers reason when a file cannot be used', async () => {
    mockApi(
      classRoutes({
        [`POST /api/v1/courses/${ID}/roster/import/`]: () =>
          errorResponse('validation_error', 400, { details: { file: ['The first row must have two columns: index_number and full_name.'] } }),
      }),
    )
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')
    const file = new File(['x'], 'bad.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText('CSV file'), { target: { files: [file] } })
    click('Upload class list')

    expect(await screen.findByRole('alert')).toHaveTextContent('The first row must have two columns')
  })

  it('archives after confirmation, locks the class list, and can re-open', async () => {
    let active = true
    const fetchMock = mockApi(
      classRoutes({
        [`GET /api/v1/courses/${ID}/`]: () => jsonResponse(course({ is_active: active })),
        [`PATCH /api/v1/courses/${ID}/`]: (body) => {
          active = (body as { is_active: boolean }).is_active
          return jsonResponse(course({ is_active: active }))
        },
      }),
    )
    await openAt(`#/classes/${ID}`, 'PHY 101 - Mechanics')
    await screen.findByText('Ama Owusu')

    click('Archive this class')
    click('Cancel')
    expect(screen.queryByText(/Archive this class\? It will leave/)).not.toBeInTheDocument()

    click('Archive this class')
    expect(screen.getByText(/Archive this class\? It will leave/)).toBeInTheDocument()
    click('Yes, archive this class')

    expect(await screen.findByText('This class is archived. Re-open it to change the class list.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add student' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove Ama Owusu' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('CSV file')).toBeDisabled()
    expect(sentTo(fetchMock, 'PATCH', `/api/v1/courses/${ID}/`)[0]).toEqual({ is_active: false })

    click('Re-open this class')
    expect(await screen.findByRole('button', { name: 'Add student' })).toBeInTheDocument()
    expect(sentTo(fetchMock, 'PATCH', `/api/v1/courses/${ID}/`)[1]).toEqual({ is_active: true })
  })
})
