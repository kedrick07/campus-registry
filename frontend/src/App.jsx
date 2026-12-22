import { useEffect, useState } from 'react'

function App() {
  const [students, setStudents] = useState([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')

  useEffect(() => {
    async function loadStudents() {
      try {
        const response = await fetch('/api/students')
        if (!response.ok) throw new Error('Failed to load students')
        setStudents(await response.json())
      } catch (error) {
        console.error(error)
        window.alert('Could not load students. Check that the Worker is running.')
      }
    }

    loadStudents()
  }, [])

  async function addStudent(event) {
    event.preventDefault()

    try {
      const response = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email }),
      })
      if (!response.ok) throw new Error('Failed to add student')

      const student = await response.json()
      setStudents((current) => [...current, student])
      setName('')
      setEmail('')
    } catch (error) {
      console.error(error)
      window.alert('Could not add the student. Please try again.')
    }
  }

  async function deleteStudent(id) {
    try {
      const response = await fetch(`/api/students?id=${id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Failed to delete student')

      setStudents((current) => current.filter((student) => student.id !== id))
    } catch (error) {
      console.error(error)
      window.alert('Could not delete the student. Please try again.')
    }
  }

  return (
    <main className="page">
      <header className="page-header">
        <p className="eyebrow">Campus records / 01</p>
        <h1>Student registry<span>.</span></h1>
        <p>Keep your student records together, in one place.</p>
      </header>

      <div className="layout">
        <section className="form-section" aria-labelledby="add-heading">
          <p className="section-number">01 / NEW RECORD</p>
          <h2 id="add-heading">Add a student</h2>
          <p className="section-description">Enter their details to add them to the registry.</p>

          <form onSubmit={addStudent}>
            <label htmlFor="name">Full name</label>
            <input id="name" value={name} onChange={(event) => setName(event.target.value)} required />

            <label htmlFor="email">Email address</label>
            <input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />

            <button type="submit">Add student <span aria-hidden="true">&rarr;</span></button>
          </form>
        </section>

        <section className="list-section" aria-labelledby="students-heading">
          <div className="list-header">
            <div>
              <p className="section-number">02 / DIRECTORY</p>
              <h2 id="students-heading">Students</h2>
            </div>
            <span className="count">{students.length} {students.length === 1 ? 'record' : 'records'}</span>
          </div>

          {students.length === 0 ? (
            <p className="empty">No students yet. Add the first record to get started.</p>
          ) : (
            <ul className="student-list">
              {students.map((student) => (
                <li key={student.id}>
                  <div className="student-details">
                    <strong>{student.name}</strong>
                    <span>{student.email}</span>
                  </div>
                  <button
                    className="delete-button"
                    type="button"
                    onClick={() => deleteStudent(student.id)}
                    aria-label={`Delete ${student.name}`}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}

export default App
