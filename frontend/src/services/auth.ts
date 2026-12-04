// Appels HTTP vers les endpoints d'authentification du backend (cf. ProjetWeb.md §7.3).
//
// Le backend convertit les clés JSON en snake_case (caseConverter) : les réponses de login et de
// refresh contiennent donc `token` et `refresh_token`. Les erreurs sont traduites par le client HTTP
// (cf. http.ts et api-errors.ts).

import { apiRequest } from './http'

export type Tokens = {
  accessToken: string
  refreshToken: string
}

type ApiTokens = {
  token: string
  refresh_token: string
}

function toTokens(data: ApiTokens): Tokens {
  return { accessToken: data.token, refreshToken: data.refresh_token }
}

// POST /auth/register : crée le compte (201, sans tokens)
export async function registerAccount(
  email: string,
  password: string,
  confirmPassword: string,
): Promise<void> {
  await apiRequest('/auth/register', {
    method: 'POST',
    body: { email, password, confirmPassword },
  })
}

// POST /auth/login : renvoie les tokens (200)
export async function loginAccount(email: string, password: string): Promise<Tokens> {
  return toTokens(
    await apiRequest<ApiTokens>('/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  )
}

// POST /auth/refresh : échange le refresh token contre une nouvelle paire (rotation côté backend)
export async function refreshAccount(refreshToken: string): Promise<Tokens> {
  return toTokens(
    await apiRequest<ApiTokens>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    }),
  )
}

// POST /auth/logout : révoque le refresh token côté backend (204)
export async function logoutAccount(refreshToken: string): Promise<void> {
  await apiRequest('/auth/logout', {
    method: 'POST',
    body: { refreshToken },
  })
}
