import { useState, type FormEvent } from 'react'
import { importRoster, type ImportReport } from '../../services/courses'
import { describeApiError, fieldProblems } from '../../services/problems'

const TEMPLATE_HREF = 'data:text/csv;charset=utf-8,index_number%2Cfull_name%0A'

interface Props {
  courseId: string
  disabled: boolean
  onImported: () => void
}

function ImportPanel({ courseId, disabled, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy) return
    setBusy(true)
    setMessage(null)
    setReport(null)
    try {
      setReport(await importRoster(courseId, file))
      onImported()
    } catch (error) {
      setMessage(fieldProblems(error).file ?? describeApiError(error))
    }
    setBusy(false)
  }

  return (
    <section className="card" aria-labelledby="import-heading">
      <h2 id="import-heading">Upload a class list</h2>
      <p className="muted">
        Use a CSV file with the columns <code>index_number</code> and <code>full_name</code>.{' '}
        <a href={TEMPLATE_HREF} download="class-list-template.csv">
          Download a template
        </a>
        .
      </p>
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="roster-file">CSV file</label>
          <input
            id="roster-file"
            type="file"
            accept=".csv,text/csv"
            disabled={disabled || busy}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </div>
        <button type="submit" disabled={disabled || busy || !file}>
          {busy ? 'Uploading...' : 'Upload class list'}
        </button>
      </form>

      {message ? (
        <p role="alert" className="form-error">
          {message}
        </p>
      ) : null}

      {report ? (
        <div role="status" className="import-report">
          <p>
            <strong>
              Added {report.added}
              {report.reactivated > 0 ? `, restored ${report.reactivated}` : ''}.
            </strong>{' '}
            {report.skipped_existing} already on the list.
            {report.error_count > 0 ? ` ${report.error_count} rows could not be used.` : ''}
          </p>
          {report.errors.length > 0 ? (
            <ul>
              {report.errors.map((problem) => (
                <li key={problem.row}>
                  Row {problem.row}: {problem.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

export default ImportPanel
