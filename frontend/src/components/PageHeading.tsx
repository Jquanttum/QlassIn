import { useEffect, useRef } from 'react'

/** The page's main heading. Sets the tab title and moves focus here when the page opens. */
function PageHeading({ title }: { title: string }) {
  const ref = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    document.title = `${title} - QlassIn`
  }, [title])

  useEffect(() => {
    ref.current?.focus()
  }, [])

  return (
    <h1 ref={ref} tabIndex={-1}>
      {title}
    </h1>
  )
}

export default PageHeading
