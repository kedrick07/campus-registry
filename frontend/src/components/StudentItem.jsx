import { useState } from 'react'

function StudentItem({ student, courses, canEdit, disabled, onEdit, onDelete, onEnrol, onUnenrol }) {
  const [courseId, setCourseId] = useState('')
  const available = courses.filter((course) => !student.courses.some((taken) => taken.id === course.id))
  // Forget a selection that is no longer offered
  const selected = available.some((course) => String(course.id) === courseId) ? courseId : ''

  return (
    <li>
      <div className="student-details">
        <strong>{student.name}</strong>
        <span>{student.email}</span>

        {student.courses.length === 0 ? (
          <span>Not enrolled in a course</span>
        ) : (
          <ul className="chips">
            {student.courses.map((course) => (
              <li key={course.id} title={course.name}>
                {course.code} · {course.name}
                {canEdit && <button type="button" onClick={() => onUnenrol(student, course)} disabled={disabled} aria-label={`Remove ${student.name} from ${course.code}`}>
                  ×
                </button>}
              </li>
            ))}
          </ul>
        )}

        {canEdit && available.length > 0 && (
          <div className="enrol">
            <select value={selected} onChange={(event) => setCourseId(event.target.value)} aria-label={`Course for ${student.name}`}>
              <option value="">Choose a course…</option>
              {available.map((course) => (
                <option key={course.id} value={course.id}>{course.code} · {course.name}</option>
              ))}
            </select>
            <button className="edit-button" type="button" onClick={() => onEnrol(student, Number(selected))} disabled={disabled || !selected}>
              Enrol
            </button>
          </div>
        )}
      </div>

      {canEdit && <div className="student-actions">
        <button className="edit-button" type="button" onClick={() => onEdit(student)} disabled={disabled} aria-label={`Edit ${student.name}`}>
          Edit
        </button>
        <button className="delete-button" type="button" onClick={() => onDelete(student)} disabled={disabled} aria-label={`Delete ${student.name}`}>
          Delete
        </button>
      </div>}
    </li>
  )
}

export default StudentItem
