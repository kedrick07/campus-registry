import { useState } from 'react'

// Add form, or edit form when "student" is given (the parent sets a key to reset it)
function StudentForm({ student, disabled, onSave, onCancel }) {
  const [name, setName] = useState(student?.name ?? '')
  const [email, setEmail] = useState(student?.email ?? '')

  async function submit(event) {
    event.preventDefault()
    const saved = await onSave({ name, email })
    // Keep what was typed if saving failed
    if (saved && !student) {
      setName('')
      setEmail('')
    }
  }

  return (
    <section className="form-section" aria-labelledby="form-heading">
      <p className="section-number">{student ? '01 / EDIT RECORD' : '01 / NEW RECORD'}</p>
      <h2 id="form-heading">{student ? 'Edit a student' : 'Add a student'}</h2>
      <p className="section-description">
        {student
          ? 'Update their details and save your changes.'
          : 'Enter their details, then enrol them from the list.'}
      </p>

      <form onSubmit={submit}>
        <label htmlFor="name">Full name</label>
        <input id="name" value={name} onChange={(event) => setName(event.target.value)} required />

        <label htmlFor="email">Email address</label>
        <input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />

        <button type="submit" disabled={disabled}>
          {disabled ? 'Please wait…' : student ? 'Save changes' : 'Add student'} <span aria-hidden="true">&rarr;</span>
        </button>
        {student && (
          <button className="cancel-button" type="button" onClick={onCancel} disabled={disabled}>
            Cancel
          </button>
        )}
      </form>
    </section>
  )
}

export default StudentForm
