import { PAGE_SIZE } from '../services/courses'

interface Props {
  count: number
  offset: number
  onChange: (offset: number) => void
}

/** Previous and Next buttons for a paged list. Renders nothing when everything fits on one page. */
function Pager({ count, offset, onChange }: Props) {
  if (count <= PAGE_SIZE) return null
  const first = offset + 1
  const last = Math.min(offset + PAGE_SIZE, count)
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" className="secondary" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - PAGE_SIZE))}>
        Previous
      </button>
      <span aria-live="polite">
        Showing {first} to {last} of {count}
      </span>
      <button type="button" className="secondary" disabled={last >= count} onClick={() => onChange(offset + PAGE_SIZE)}>
        Next
      </button>
    </nav>
  )
}

export default Pager
