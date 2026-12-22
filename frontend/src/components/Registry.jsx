import { useEffect, useState } from 'react'
import { requestJson } from '../api.js'
import CoursesSection from './CoursesSection.jsx'
import StudentForm from './StudentForm.jsx'
import StudentItem from './StudentItem.jsx'

const SORTS = [['name', 'Name'], ['email', 'Email'], ['id', 'ID']]

// The logged-in page
function Registry({ canEdit }) {
  const [searchText, setSearchText] = useState('') // what is typed
  const [query, setQuery] = useState({ search: '', sort: 'id', order: 'asc', page: 1 }) // what is fetched
  const [version, setVersion] = useState(0) // increase to fetch again

  const [result, setResult] = useState(null) // the current page from the API
  const [courses, setCourses] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [courseError, setCourseError] = useState('')

  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false) // a change is in progress
  const [errorMessage, setErrorMessage] = useState('')
  const [status, setStatus] = useState('')

  // Debounce: search only after typing pauses, starting again from page 1
  useEffect(() => {
    const search = searchText.trim()
    const timer = setTimeout(() => {
      setQuery((current) => (current.search === search ? current : { ...current, search, page: 1 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [searchText])

  useEffect(() => {
    // Cancels this request if a newer one replaces it, so old results never win
    const controller = new AbortController()

    async function loadStudents() {
      setLoading(true)
      try {
        const data = await requestJson(`/students?${new URLSearchParams(query)}`, { signal: controller.signal })
        // For example after deleting the only record on the last page
        if (data.totalPages > 0 && data.page > data.totalPages) {
          setQuery((current) => ({ ...current, page: data.totalPages }))
          return
        }
        setResult(data)
        setLoadError('')
      } catch (error) {
        if (controller.signal.aborted) return
        console.error(error)
        setResult(null)
        setLoadError(`Could not load students. ${error.message}`)
      }
      setLoading(false)
    }

    loadStudents()
    return () => controller.abort()
  }, [query, version])

  useEffect(() => {
    const controller = new AbortController()

    async function loadCourses() {
      try {
        setCourses(await requestJson('/courses', { signal: controller.signal }))
        setCourseError('')
      } catch (error) {
        if (controller.signal.aborted) return
        console.error(error)
        setCourseError(`Could not load courses. ${error.message}`)
      }
    }

    loadCourses()
    return () => controller.abort()
  }, [version])

  // Runs one change, then reloads the lists. Returns true if it worked
  async function change(path, options, failure, success) {
    setBusy(true)
    setErrorMessage('')
    setStatus('')
    try {
      await requestJson(path, options)
      setStatus(success)
      return true
    } catch (error) {
      console.error(error)
      setErrorMessage(`${failure} ${error.message}`)
      return false
    } finally {
      setBusy(false)
      setVersion((current) => current + 1)
    }
  }

  async function saveStudent(body) {
    const saved = editing
      ? await change(`/students?id=${editing.id}`, { method: 'PUT', body }, 'Could not update the student.', 'Changes saved.')
      : await change('/students', { method: 'POST', body }, 'Could not add the student.', `Added ${body.name.trim()}.`)
    if (saved) setEditing(null)
    return saved
  }

  async function deleteStudent(student) {
    const deleted = await change(`/students?id=${student.id}`, { method: 'DELETE' }, 'Could not delete the student.', `Deleted ${student.name}.`)
    if (deleted && editing?.id === student.id) setEditing(null)
  }

  const enrol = (student, courseId) =>
    change(`/students/${student.id}/courses`, { method: 'POST', body: { courseId } }, 'Could not enrol the student.', `Enrolled ${student.name}.`)

  const unenrol = (student, course) =>
    change(`/students/${student.id}/courses?courseId=${course.id}`, { method: 'DELETE' }, 'Could not remove the course.', `Removed ${student.name} from ${course.code}.`)

  const addCourse = (body) =>
    change('/courses', { method: 'POST', body }, 'Could not add the course.', 'Course added.')

  function deleteCourse(course) {
    if (!window.confirm(`Delete ${course.code}? All students will be removed from it.`)) return
    change(`/courses?id=${course.id}`, { method: 'DELETE' }, 'Could not delete the course.', `Deleted ${course.code}.`)
  }

  // Clicking the active column flips the direction
  function sortBy(sort) {
    setQuery((current) => ({
      ...current,
      sort,
      order: current.sort === sort && current.order === 'asc' ? 'desc' : 'asc',
      page: 1,
    }))
  }

  const goToPage = (page) => setQuery((current) => ({ ...current, page }))

  return (
    <>
      {[errorMessage, loadError, courseError].filter(Boolean).map((message) => (
        <p key={message} className="error-message" role="alert">{message}</p>
      ))}
      <p className="status-message" role="status">{status}</p>

      <div className="layout">
        <div className="side">
          {canEdit && <StudentForm key={editing?.id ?? 'new'} student={editing} disabled={busy} onSave={saveStudent} onCancel={() => setEditing(null)} />}
          <CoursesSection courses={courses} canEdit={canEdit} disabled={busy} onAdd={addCourse} onDelete={deleteCourse} />
        </div>

        <section className="list-section" aria-labelledby="students-heading">
          <div className="list-header">
            <div>
              <p className="section-number">02 / DIRECTORY</p>
              <h2 id="students-heading">Students</h2>
            </div>
            {result && <span className="count">{result.total} {result.total === 1 ? 'record' : 'records'}</span>}
          </div>

          <div className="controls">
            <input type="search" value={searchText} maxLength={100} onChange={(event) => setSearchText(event.target.value)} placeholder="Search name, email or course" aria-label="Search students" />
            <div className="sort" role="group" aria-label="Sort by">
              <span>Sort by</span>
              {SORTS.map(([key, label]) => (
                <button key={key} type="button" onClick={() => sortBy(key)} aria-pressed={query.sort === key}>
                  {label} {query.sort === key && (query.order === 'asc' ? '↑' : '↓')}
                </button>
              ))}
            </div>
          </div>

          {loading && <p className="empty" role="status">Loading students…</p>}

          {!loading && loadError && (
            <button className="edit-button" type="button" onClick={() => setVersion((current) => current + 1)}>
              Try again
            </button>
          )}

          {result && (
            <>
              {result.data.length === 0 ? (
                !loading && (
                  <p className="empty">
                    {query.search ? 'No students match your search.' : canEdit ? 'No students yet. Add the first record to get started.' : 'No students yet.'}
                  </p>
                )
              ) : (
                <ul className="student-list">
                  {result.data.map((student) => (
                    <StudentItem key={student.id} student={student} courses={courses ?? []} canEdit={canEdit} disabled={busy || loading} onEdit={setEditing} onDelete={deleteStudent} onEnrol={enrol} onUnenrol={unenrol} />
                  ))}
                </ul>
              )}

              <nav className="pagination" aria-label="Pages">
                <button type="button" onClick={() => goToPage(result.page - 1)} disabled={loading || result.page <= 1}>
                  &larr; Prev
                </button>
                <span>Page {result.page} of {Math.max(result.totalPages, 1)}</span>
                <button type="button" onClick={() => goToPage(result.page + 1)} disabled={loading || result.page >= result.totalPages}>
                  Next &rarr;
                </button>
              </nav>
            </>
          )}
        </section>
      </div>
    </>
  )
}

export default Registry
