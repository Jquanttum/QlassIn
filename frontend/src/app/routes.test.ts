import { describe, expect, it } from 'vitest'
import { parseRoute } from './routes'

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'

describe('parseRoute', () => {
  it('maps the known pages', () => {
    expect(parseRoute('')).toEqual({ name: 'home' })
    expect(parseRoute('#/')).toEqual({ name: 'home' })
    expect(parseRoute('#/classes')).toEqual({ name: 'classes' })
    expect(parseRoute('#/classes/')).toEqual({ name: 'classes' })
    expect(parseRoute('#/classes/new')).toEqual({ name: 'class-new' })
    expect(parseRoute(`#/classes/${ID}`)).toEqual({ name: 'class', id: ID })
  })

  it('treats anything else as not found, including ids that are not real ids', () => {
    expect(parseRoute('#/nowhere')).toEqual({ name: 'not-found' })
    expect(parseRoute('#/classes/not-an-id')).toEqual({ name: 'not-found' })
    expect(parseRoute(`#/classes/${ID}/extra`)).toEqual({ name: 'not-found' })
    expect(parseRoute('#/classes/../admin')).toEqual({ name: 'not-found' })
  })
})
