import { useEffect, useState } from 'react'
import { clearToken, getToken, setUnauthorizedHandler } from './api.js'
import LoginForm from './components/LoginForm.jsx'
import Registry from './components/Registry.jsx'

function App() {
  const [loggedIn, setLoggedIn] = useState(() => getToken() !== null)
  const [notice, setNotice] = useState('')

  function logOut(message = '') {
    clearToken()
    setNotice(message)
    setLoggedIn(false)
  }

  // Any 401 from the API (for example an expired token) returns to the login page
  useEffect(() => {
    setUnauthorizedHandler(() => logOut('Your session has ended. Please log in again.'))
  }, [])

  return (
    <main className="page">
      <header className="page-header">
        <p className="eyebrow">Campus records / 01</p>
        <h1>Student registry<span>.</span></h1>
        <p>Keep your student records together, in one place.</p>
        {loggedIn && (
          <button className="logout" type="button" onClick={() => logOut()}>Log out</button>
        )}
      </header>

      {loggedIn ? <Registry /> : <LoginForm notice={notice} onLogin={() => setLoggedIn(true)} />}
    </main>
  )
}

export default App
