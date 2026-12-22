import { useState } from 'react'
import { requestJson, saveToken } from '../api.js'

function LoginForm({ notice, onLogin }) {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [registering, setRegistering] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function logIn(event) {
    event.preventDefault()
    setBusy(true)
    setErrorMessage('')
    try {
      const { token } = await requestJson(registering ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: registering ? { email, password } : { username, password },
      })
      saveToken(token)
      onLogin()
    } catch (error) {
      console.error(error)
      setErrorMessage(`${registering ? 'Could not create account.' : 'Could not log in.'} ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="form-section login" aria-labelledby="login-heading">
      <h2 id="login-heading">{registering ? 'Create account' : 'Log in'}</h2>
      <p className="section-description">{registering ? 'Student accounts have read-only access.' : 'Use your username or student email.'}</p>

      {errorMessage ? (
        <p className="error-message" role="alert">{errorMessage}</p>
      ) : (
        notice && <p className="notice" role="status">{notice}</p>
      )}

      <form onSubmit={logIn}>
        {registering ? (
          <>
            <label htmlFor="registration-email">Student email</label>
            <input id="registration-email" type="email" autoComplete="email" maxLength={254} placeholder="you@student.upm.edu.my" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </>
        ) : (
          <>
            <label htmlFor="username">Username or email</label>
            <input id="username" autoComplete="username" maxLength={254} value={username} onChange={(event) => setUsername(event.target.value)} required />
          </>
        )}

        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 10 : undefined} maxLength={registering ? 72 : 200} aria-describedby={registering ? 'password-hint' : undefined} value={password} onChange={(event) => setPassword(event.target.value)} required />
        {registering && <p id="password-hint" className="password-hint">Use 10–72 characters.</p>}

        <button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : registering ? 'Create account' : 'Log in'} <span aria-hidden="true">&rarr;</span>
        </button>
      </form>
      <button className="edit-button login-toggle" type="button" disabled={busy} onClick={() => { setRegistering(!registering); setErrorMessage(''); setPassword('') }}>
        {registering ? 'Already have an account? Log in' : 'Create account'}
      </button>
    </section>
  )
}

export default LoginForm
