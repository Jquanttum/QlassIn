export type Route =
  | { name: 'home' }
  | { name: 'classes' }
  | { name: 'class-new' }
  | { name: 'class'; id: string }
  | { name: 'not-found' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Turns a location hash such as "#/classes/<id>" into a route. Unknown paths become not-found. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/'
  if (path === '/') return { name: 'home' }
  if (path === '/classes') return { name: 'classes' }
  if (path === '/classes/new') return { name: 'class-new' }
  const match = /^\/classes\/([^/]+)$/.exec(path)
  if (match && UUID.test(match[1])) return { name: 'class', id: match[1] }
  return { name: 'not-found' }
}

export const links = {
  home: '#/',
  classes: '#/classes',
  newClass: '#/classes/new',
  classPage: (id: string) => `#/classes/${id}`,
}

export function goTo(href: string) {
  window.location.hash = href
}
