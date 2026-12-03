import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { errorResponse, jsonResponse, mockApi, requested, sentTo, type Handler } from '../../test/mockApi'

const SIGNUP = '/api/v1/auth/signup/lecturer/'

function founded(overrides: object = {}) {
  return {
    user: { id: 'u1', full_name: 'Ama Mensah', email: 'ama@example.com' },
    memberships: [
      {
        id: 'm1',
        role: 'lecturer',
        member_id: '',
        verified: false,
        department: { id: 'd1', name: 'Physics' },
        institution: { id: 'i1', name: 'University of Ghana', code: 'ug', verification: 'self_declared' },
      },
    ],
    ...overrides,
  }
}

const BASE_ROUTES: Record<string, Handler> = {
  'GET /api/v1/auth/me/': () => errorResponse('not_authenticated', 403),
  'GET /api/v1/health/': () => jsonResponse({ status: 'ok', database: 'ok' }),
}

async function openSignup() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Create an account' }))
  await onStep('Create your account')
}

function onStep(title: string) {
  return screen.findByRole('heading', { name: title })
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}

async function completeAccountStep() {
  await openSignup()
  type('Full name', 'Ama Mensah')
  type('Email', 'ama@example.com')
  type('Password', 'Correct-horse-battery-9')
  click('Next')
  await onStep('Where do you teach?')
}

async function chooseInstitutionMode() {
  fireEvent.click(screen.getByLabelText(/At a university or college/))
  click('Next')
  await onStep('Find your institution')
}

beforeEach(() => {
  document.cookie = 'csrftoken=test-token; path=/'
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

describe('lecturer sign-up', () => {
  it('asks for missing account details before going further', async () => {
    mockApi(BASE_ROUTES)
    await openSignup()
    click('Next')

    expect(screen.getByText('Enter your full name.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('Choose a password.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Where do you teach?' })).not.toBeInTheDocument()
  })

  it('creates a personal workspace and signs the lecturer in', async () => {
    const fetchMock = mockApi({ ...BASE_ROUTES, [`POST ${SIGNUP}`]: () => jsonResponse(founded(), 201) })
    await completeAccountStep()
    fireEvent.click(screen.getByLabelText(/I teach on my own/))
    click('Create my account')

    expect(await screen.findByText('Welcome, Ama Mensah')).toBeInTheDocument()
    expect(sentTo(fetchMock, 'POST', SIGNUP)).toEqual([
      {
        full_name: 'Ama Mensah',
        email: 'ama@example.com',
        password: 'Correct-horse-battery-9',
        mode: 'personal',
      },
    ])
  })

  it('selects an existing institution and department from the search results', async () => {
    const fetchMock = mockApi({
      ...BASE_ROUTES,
      'GET /api/v1/institutions/search/?q=ghana': () =>
        jsonResponse([{ id: 'i1', name: 'University of Ghana', code: 'ug', verified: false }]),
      'GET /api/v1/institutions/i1/departments/': () => jsonResponse([{ id: 'd1', name: 'Physics' }]),
      [`POST ${SIGNUP}`]: () => jsonResponse(founded(), 201),
    })
    await completeAccountStep()
    await chooseInstitutionMode()

    type('Search for your institution', 'ghana')
    fireEvent.click(await screen.findByLabelText('University of Ghana'))
    click('Next')

    await onStep('Choose your department')
    fireEvent.click(await screen.findByLabelText('Physics'))
    click('Create my account')

    expect(await screen.findByText('Welcome, Ama Mensah')).toBeInTheDocument()
    expect(sentTo(fetchMock, 'POST', SIGNUP)[0]).toMatchObject({
      mode: 'institution',
      institution_id: 'i1',
      department_id: 'd1',
    })
  })

  it('does not search until three letters have been typed', async () => {
    const fetchMock = mockApi(BASE_ROUTES)
    await completeAccountStep()
    await chooseInstitutionMode()

    type('Search for your institution', 'gh')
    await new Promise((resolve) => setTimeout(resolve, 450))

    expect(screen.getByText('Type at least 3 letters to search.')).toBeInTheDocument()
    expect(requested(fetchMock, '/api/v1/institutions/search/?q=gh')).toBe(false)
  })

  it('shows a clear message when the search cannot reach the server', async () => {
    mockApi({
      ...BASE_ROUTES,
      'GET /api/v1/institutions/search/?q=ghana': () => {
        throw new TypeError('Failed to fetch')
      },
    })
    await completeAccountStep()
    await chooseInstitutionMode()
    type('Search for your institution', 'ghana')

    expect(
      await screen.findByText('Cannot reach the QlassIn server. Check your connection and try again.'),
    ).toBeInTheDocument()
  })

  it('creates a new institution and department when nothing matches', async () => {
    const fetchMock = mockApi({
      ...BASE_ROUTES,
      'GET /api/v1/institutions/search/?q=ashesi': () => jsonResponse([]),
      [`POST ${SIGNUP}`]: () => jsonResponse(founded(), 201),
    })
    await completeAccountStep()
    await chooseInstitutionMode()

    type('Search for your institution', 'ashesi')
    expect(await screen.findByText('No institution found with that name.')).toBeInTheDocument()
    click('My institution is not listed')

    expect(screen.getByLabelText('Institution name')).toHaveValue('ashesi')
    type('Institution name', 'Ashesi University')
    fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Africa/Accra' } })
    click('Next')

    await onStep('Choose your department')
    expect(screen.getByText(/\(new\)/)).toBeInTheDocument()
    type('Department name', 'Computer Science')
    click('Create my account')

    expect(await screen.findByText('Welcome, Ama Mensah')).toBeInTheDocument()
    expect(sentTo(fetchMock, 'POST', SIGNUP)[0]).toMatchObject({
      new_institution: { name: 'Ashesi University', timezone: 'Africa/Accra' },
      new_department: { name: 'Computer Science' },
    })
  })

  it('switches to the existing institution when the server reports a duplicate name', async () => {
    let posts = 0
    const fetchMock = mockApi({
      ...BASE_ROUTES,
      'GET /api/v1/institutions/search/?q=ashesi': () => jsonResponse([]),
      'GET /api/v1/institutions/i9/departments/': () => jsonResponse([]),
      [`POST ${SIGNUP}`]: () => {
        posts += 1
        if (posts === 1) {
          return errorResponse('duplicate_name', 409, {
            details: { kind: 'institution', existing_id: 'i9' },
          })
        }
        return jsonResponse(founded(), 201)
      },
    })
    await completeAccountStep()
    await chooseInstitutionMode()
    type('Search for your institution', 'ashesi')
    await screen.findByText('No institution found with that name.')
    click('My institution is not listed')
    type('Institution name', 'Ashesi University')
    click('Next')
    await onStep('Choose your department')
    type('Department name', 'Computer Science')
    click('Create my account')

    expect(await screen.findByText(/already registered, so we selected it/)).toBeInTheDocument()
    expect(screen.getByLabelText('Department name')).toHaveValue('Computer Science')

    click('Create my account')
    expect(await screen.findByText('Welcome, Ama Mensah')).toBeInTheDocument()
    expect(sentTo(fetchMock, 'POST', SIGNUP)[1]).toMatchObject({
      institution_id: 'i9',
      new_department: { name: 'Computer Science' },
    })
  })

  it('switches to the existing department when the server reports a duplicate name', async () => {
    let posts = 0
    const fetchMock = mockApi({
      ...BASE_ROUTES,
      'GET /api/v1/institutions/search/?q=ghana': () =>
        jsonResponse([{ id: 'i1', name: 'University of Ghana', code: 'ug', verified: true }]),
      'GET /api/v1/institutions/i1/departments/': () => jsonResponse([]),
      [`POST ${SIGNUP}`]: () => {
        posts += 1
        if (posts === 1) {
          return errorResponse('duplicate_name', 409, {
            details: { kind: 'department', existing_id: 'd7' },
          })
        }
        return jsonResponse(founded(), 201)
      },
    })
    await completeAccountStep()
    await chooseInstitutionMode()
    type('Search for your institution', 'ghana')
    expect(await screen.findByText('Verified')).toBeInTheDocument()
    fireEvent.click(await screen.findByLabelText(/University of Ghana/))
    click('Next')
    await onStep('Choose your department')
    click('My department is not listed')
    type('Department name', 'physics')
    click('Create my account')

    expect(await screen.findByText(/That department already exists/)).toBeInTheDocument()
    click('Create my account')

    expect(await screen.findByText('Welcome, Ama Mensah')).toBeInTheDocument()
    expect(sentTo(fetchMock, 'POST', SIGNUP)[1]).toMatchObject({
      institution_id: 'i1',
      department_id: 'd7',
    })
  })

  it('returns to the account step when the email is already registered, keeping what was typed', async () => {
    mockApi({
      ...BASE_ROUTES,
      [`POST ${SIGNUP}`]: () =>
        errorResponse('validation_error', 400, {
          details: { email: ['An account with this email already exists. Try signing in instead.'] },
        }),
    })
    await completeAccountStep()
    fireEvent.click(screen.getByLabelText(/I teach on my own/))
    click('Create my account')

    expect(await onStep('Create your account')).toBeInTheDocument()
    expect(screen.getAllByText('An account with this email already exists. Try signing in instead.')).not.toHaveLength(0)
    expect(screen.getByLabelText('Email')).toHaveValue('ama@example.com')
    expect(screen.getByLabelText('Full name')).toHaveValue('Ama Mensah')
  })

  it('tells the user how long to wait when sign-ups are rate limited', async () => {
    mockApi({
      ...BASE_ROUTES,
      [`POST ${SIGNUP}`]: () => errorResponse('rate_limited', 429, { retry_after_seconds: 120 }),
    })
    await completeAccountStep()
    fireEvent.click(screen.getByLabelText(/I teach on my own/))
    click('Create my account')

    expect(await screen.findByRole('alert')).toHaveTextContent('Please wait 120 seconds')
    expect(screen.getByRole('button', { name: 'Create my account' })).toBeEnabled()
  })

  it('goes back to the sign-in form', async () => {
    mockApi(BASE_ROUTES)
    await openSignup()
    click('Back to sign in')
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  })
})
