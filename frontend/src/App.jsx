import { useEffect, useState } from 'react'
import { clearToken, getToken, requestJson, setUnauthorizedHandler } from './api.js'
import ChangePassword from './components/ChangePassword.jsx'
import LoginForm from './components/LoginForm.jsx'
import Registry from './components/Registry.jsx'
import UsersPage from './components/UsersPage.jsx'

function App() {
  const [loggedIn, setLoggedIn] = useState(() => getToken() !== null)
  const [notice, setNotice] = useState('')
  const [user, setUser] = useState(null)
  const [page, setPage] = useState('registry')
  const [userError, setUserError] = useState('')
  const [retry, setRetry] = useState(0)

  function logOut(message = '') {
    clearToken()
    setNotice(message)
    setUser(null)
    setPage('registry')
    setLoggedIn(false)
  }

  // Any 401 from the API (for example an expired token) returns to the login page
  useEffect(() => {
    setUnauthorizedHandler(() => logOut('Your session has ended. Please log in again.'))
  }, [])

  useEffect(() => {
    if (!loggedIn) return
    const controller = new AbortController()
    setUser(null)
    setUserError('')
    requestJson('/auth/me', { signal: controller.signal })
      .then(setUser)
      .catch((error) => {
        if (!controller.signal.aborted) setUserError(`Could not load your account. ${error.message}`)
      })
    return () => controller.abort()
  }, [loggedIn, retry])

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

      {loggedIn && user && (
        <nav className="account-nav" aria-label="Account navigation">
          <span>Signed in as <strong>{user.username}</strong> / {user.role}</span>
          <button type="button" aria-current={page === 'registry' ? 'page' : undefined} onClick={() => setPage('registry')}>Registry</button>
          {user.role === 'admin' && <button type="button" aria-current={page === 'users' ? 'page' : undefined} onClick={() => setPage('users')}>Users</button>}
          <button type="button" aria-current={page === 'password' ? 'page' : undefined} onClick={() => setPage('password')}>Change my password</button>
        </nav>
      )}
      {!loggedIn ? <LoginForm notice={notice} onLogin={() => setLoggedIn(true)} /> : userError ? (
        <div><p className="error-message" role="alert">{userError}</p><button className="edit-button" type="button" onClick={() => setRetry((n) => n + 1)}>Try again</button></div>
      ) : !user ? <p className="empty" role="status">Loading your account…</p> : page === 'password' ? (
        <ChangePassword user={user} />
      ) : page === 'users' && user.role === 'admin' ? <UsersPage currentUser={user} /> : <Registry canEdit={user.role === 'admin'} />}
    </main>
  )
}

export default App
