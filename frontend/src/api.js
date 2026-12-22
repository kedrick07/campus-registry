// Every call to the API goes through requestJson

// Empty in development (the Vite proxy handles /api); the API Worker's URL in production
const API_URL = `${import.meta.env.VITE_API_BASE_URL ?? ''}/api`
const TOKEN_KEY = 'campus-registry-token'

// Where to keep the token is a tradeoff:
// - memory only: injected scripts find it harder to steal, but every refresh logs you out
// - localStorage: survives refreshes and restarts, but any script on the page can read it
// - sessionStorage (used here): survives refresh, is cleared when the tab closes,
//   and is still readable by scripts, so it is no protection against XSS
export const getToken = () => sessionStorage.getItem(TOKEN_KEY)
export const saveToken = (token) => sessionStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => sessionStorage.removeItem(TOKEN_KEY)

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler
}

// fetch that sends the token and throws an Error with the API's message on failure
export async function requestJson(path, { method = 'GET', body, signal } = {}) {
  const token = getToken()
  const response = await fetch(`${API_URL}${path}`, {
    method,
    signal,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)

  // The token is missing, expired or invalid: go back to the login page
  if (response.status === 401 && token && token === getToken()) onUnauthorized()

  if (!response.ok || data === null) {
    throw new Error(data?.error || `Request failed with status ${response.status}.`)
  }
  return data
}
