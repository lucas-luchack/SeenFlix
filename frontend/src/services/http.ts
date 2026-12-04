// Client HTTP commun à tous les services (auth, favoris, catalogue).
//
// - L'URL de base vient de VITE_API_URL.
// - Une requête marquée `auth: true` envoie automatiquement `Authorization: Bearer <accessToken>`.
// - Si elle reçoit un 401, le client demande un nouveau token via le refresh token (une seule fois
//   pour toutes les requêtes concurrentes), puis rejoue la requête. Si le refresh échoue, la session
//   est terminée (handlers.onSessionExpired, branché sur le store d'auth).
//
// Le store d'auth fournit les tokens via setAuthHandlers : ce module ne dépend donc pas du store.

import { ApiError, NETWORK_ERROR_MESSAGE, readApiError } from './api-errors'

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '')

export type AuthHandlers = {
  // Access token courant, ou null si l'utilisateur n'est pas connecté
  getAccessToken: () => string | null
  // Renouvelle la session et renvoie le nouvel access token, ou null si la session est perdue
  refreshAccessToken: () => Promise<string | null>
}

let handlers: AuthHandlers | null = null

export function setAuthHandlers(next: AuthHandlers | null): void {
  handlers = next
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string>
  // true : requête protégée (Bearer + refresh automatique sur 401)
  auth?: boolean
}

// Refresh partagé : si plusieurs requêtes reçoivent un 401 en même temps, un seul appel /auth/refresh part
let refreshing: Promise<string | null> | null = null

function refreshOnce(): Promise<string | null> {
  if (!handlers) return Promise.resolve(null)
  if (!refreshing) {
    refreshing = handlers.refreshAccessToken().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

async function send(
  path: string,
  options: RequestOptions,
  token: string | null,
): Promise<Response> {
  const query = options.query ? `?${new URLSearchParams(options.query).toString()}` : ''
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  try {
    return await fetch(`${API_URL}${path}${query}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0)
  }
}

// Envoie une requête à l'API et renvoie le JSON de la réponse (undefined pour un 204)
export async function apiRequest<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
  const protectedRoute = options.auth === true
  const token = protectedRoute ? (handlers?.getAccessToken() ?? null) : null

  if (protectedRoute && !token) {
    throw new ApiError('Votre session a expiré. Veuillez vous reconnecter.', 401, 'MISSING_TOKEN')
  }

  let response = await send(path, options, token)

  if (response.status === 401 && protectedRoute) {
    const fresh = await refreshOnce()
    if (fresh) response = await send(path, options, fresh)
    // Sans nouveau token, la réponse 401 d'origine est traitée ci-dessous
  }

  if (!response.ok) {
    const { message, code } = await readApiError(response)
    throw new ApiError(message, response.status, code)
  }

  return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
}
