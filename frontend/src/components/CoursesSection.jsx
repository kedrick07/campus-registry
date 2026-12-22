import { useState } from 'react'

function CoursesSection({ courses, canEdit, disabled, onAdd, onDelete }) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (await onAdd({ code, name })) {
      setCode('')
      setName('')
    }
  }

  return (
    <section className="form-section" aria-labelledby="courses-heading">
      <p className="section-number">03 / COURSES</p>
      <h2 id="courses-heading">Courses</h2>

      {courses === null ? (
        <p className="empty">Courses are not loaded yet.</p>
      ) : courses.length === 0 ? (
        <p className="empty">No courses yet.</p>
      ) : (
        <ul className="course-list">
          {courses.map((course) => (
            <li key={course.id}>
              <span><strong>{course.code}</strong> {course.name}</span>
              {canEdit && <button className="delete-button" type="button" onClick={() => onDelete(course)} disabled={disabled} aria-label={`Delete course ${course.code}`}>
                Delete
              </button>}
            </li>
          ))}
        </ul>
      )}

      {canEdit && <form onSubmit={submit}>
        <label htmlFor="course-code">Course code</label>
        <input id="course-code" maxLength={20} pattern="\s*[A-Za-z0-9_\-]+\s*" title="Letters, digits, - and _" value={code} onChange={(event) => setCode(event.target.value)} required />

        <label htmlFor="course-name">Course name</label>
        <input id="course-name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} required />

        <button type="submit" disabled={disabled}>
          Add course <span aria-hidden="true">&rarr;</span>
        </button>
      </form>}
    </section>
  )
}

export default CoursesSection
