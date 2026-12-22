import { useState } from 'react'
import { requestJson } from '../api.js'

function ChangePassword({ user }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await requestJson(`/users/${user.id}/password`, { method: 'PUT', body: { currentPassword, password } })
      setCurrentPassword('')
      setPassword('')
      setStatus('Password updated.')
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="form-section account-form" aria-labelledby="change-password-heading">
      <p className="section-number">ACCOUNT / SECURITY</p>
      <h2 id="change-password-heading">Change my password</h2>
      <p className="section-description">Choose a new password of 10–72 characters.</p>
      {error && <p className="error-message" role="alert">{error}</p>}
      <p className="status-message" role="status">{status}</p>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label htmlFor="current-password">Current password</label>
          <input id="current-password" type="password" autoComplete="current-password" maxLength={200} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
          <label htmlFor="new-password">New password</label>
          <input id="new-password" type="password" autoComplete="new-password" minLength={10} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button type="submit">{busy ? 'Saving…' : 'Update password'} <span aria-hidden="true">&rarr;</span></button>
        </fieldset>
      </form>
    </section>
  )
}

export default ChangePassword
