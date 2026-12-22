import { useState } from 'react'
import { requestJson, saveToken } from '../api.js'

function LoginForm({ notice, onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function logIn(event) {
    event.preventDefault()
    setBusy(true)
    setErrorMessage('')
    try {
      const { token } = await requestJson('/auth/login', { method: 'POST', body: { username, password } })
      saveToken(token)
      onLogin()
    } catch (error) {
      console.error(error)
      setErrorMessage(`Could not log in. ${error.message}`)
      setBusy(false)
    }
  }

  return (
    <section className="form-section login" aria-labelledby="login-heading">
      <h2 id="login-heading">Log in</h2>
      <p className="section-description">Staff access only.</p>

      {errorMessage ? (
        <p className="error-message" role="alert">{errorMessage}</p>
      ) : (
        notice && <p className="notice" role="status">{notice}</p>
      )}

      <form onSubmit={logIn}>
        <label htmlFor="username">Username</label>
        <input id="username" autoComplete="username" maxLength={32} value={username} onChange={(event) => setUsername(event.target.value)} required />

        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete="current-password" maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} required />

        <button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : 'Log in'} <span aria-hidden="true">&rarr;</span>
        </button>
      </form>
    </section>
  )
}

export default LoginForm
