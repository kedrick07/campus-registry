import { useEffect, useState } from 'react'
import { requestJson } from '../api.js'

function UsersPage({ currentUser }) {
  const [users, setUsers] = useState(null)
  const [version, setVersion] = useState(0)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('user')
  const [resetUser, setResetUser] = useState(null)
  const [resetPassword, setResetPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    requestJson('/users', { signal: controller.signal })
      .then((data) => { setUsers(data); setError('') })
      .catch((error) => { if (!controller.signal.aborted) { setUsers(null); setError(`Could not load users. ${error.message}`) } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [version])

  async function change(path, options, message) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await requestJson(path, options)
      setStatus(message)
      setVersion((n) => n + 1)
      return true
    } catch (error) {
      setError(error.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function create(event) {
    event.preventDefault()
    if (await change('/users', { method: 'POST', body: { username, password, role } }, 'User created.')) {
      setUsername('')
      setPassword('')
      setRole('user')
    }
  }

  async function reset(event) {
    event.preventDefault()
    if (await change(`/users/${resetUser.id}/password`, { method: 'PUT', body: { password: resetPassword } }, `Password reset for ${resetUser.username}.`)) {
      setResetUser(null)
      setResetPassword('')
    }
  }

  function remove(user) {
    if (window.confirm(`Delete user ${user.username}?`)) {
      change(`/users?id=${user.id}`, { method: 'DELETE' }, `Deleted ${user.username}.`)
    }
  }

  return (
    <>
      {error && <p className="error-message" role="alert">{error}</p>}
      <p className="status-message" role="status">{status}</p>
      <div className="layout">
        <div className="side">
          <section className="form-section" aria-labelledby="create-user-heading">
            <p className="section-number">04 / ACCESS</p>
            <h2 id="create-user-heading">Create user</h2>
            <p className="section-description">Add a staff account to the registry.</p>
            <form onSubmit={create}>
              <fieldset disabled={busy || loading}>
                <label htmlFor="new-username">Username</label>
                <input id="new-username" autoComplete="off" minLength={3} maxLength={32} pattern="[A-Za-z0-9_]+" title="Letters, numbers and underscores only" value={username} onChange={(event) => setUsername(event.target.value)} required />
                <label htmlFor="user-password">Password</label>
                <input id="user-password" type="password" autoComplete="new-password" minLength={10} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required />
                <label htmlFor="user-role">Role</label>
                <select id="user-role" value={role} onChange={(event) => setRole(event.target.value)}><option value="user">User</option><option value="admin">Admin</option></select>
                <button type="submit">Create user <span aria-hidden="true">&rarr;</span></button>
              </fieldset>
            </form>
          </section>
          {resetUser && (
            <section className="form-section" aria-labelledby="reset-heading">
              <h2 id="reset-heading">Reset password</h2>
              <p className="section-description">Set a new password for {resetUser.username}.</p>
              <form onSubmit={reset}>
                <fieldset disabled={busy}>
                  <label htmlFor="reset-password">New password</label>
                  <input id="reset-password" type="password" autoComplete="new-password" minLength={10} maxLength={72} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} required />
                  <button type="submit">Reset password <span aria-hidden="true">&rarr;</span></button>
                  <button className="cancel-button" type="button" onClick={() => { setResetUser(null); setResetPassword('') }}>Cancel</button>
                </fieldset>
              </form>
            </section>
          )}
        </div>
        <section className="list-section" aria-labelledby="users-heading">
          <div className="list-header"><div><p className="section-number">05 / DIRECTORY</p><h2 id="users-heading">Users</h2></div>{users && <span className="count">{users.length} accounts</span>}</div>
          {loading && <p className="empty" role="status">Loading users…</p>}
          {!loading && !users && <button className="edit-button" type="button" onClick={() => setVersion((n) => n + 1)}>Try again</button>}
          {users && <div className="table-scroll"><table className="users-table"><thead><tr><th>Username</th><th>Role</th><th>Created</th><th>Actions</th></tr></thead><tbody>
            {users.map((user) => <tr key={user.id}><td>{user.username}{user.id === currentUser.id && ' (you)'}</td><td>{user.role}</td><td>{user.created_at}</td><td><div className="user-actions">
              <button className="edit-button" type="button" disabled={busy || loading || user.id === currentUser.id} onClick={() => { setResetUser(user); setResetPassword('') }}>Reset password</button>
              <button className="delete-button" type="button" disabled={busy || loading || user.id === currentUser.id} onClick={() => remove(user)}>Delete</button>
            </div></td></tr>)}
          </tbody></table></div>}
        </section>
      </div>
    </>
  )
}

export default UsersPage
