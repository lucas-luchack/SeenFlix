import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { loginAccount, logoutAccount, refreshAccount, registerAccount } from '../services/auth'
import { ApiError } from '../services/api-errors'
import { setAuthHandlers } from '../services/http'

// Clés de stockage de la session côté client (cf. ProjetWeb.md §9.3 : persistance de la session)
const ACCESS_TOKEN_KEY = 'seenflix.accessToken'
const REFRESH_TOKEN_KEY = 'seenflix.refreshToken'
const USER_KEY = 'seenflix.user'

export type AuthUser = {
  email: string
}

export type AuthSession = {
  accessToken: string
  refreshToken?: string
  user?: AuthUser
}

function readStorage(key: string): string | null {
  return localStorage.getItem(key)
}

function readUser(): AuthUser | null {
  const raw = readStorage(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as AuthUser
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', () => {
  // Hydratation depuis le localStorage : la session survit au rechargement de la page
  const accessToken = ref<string | null>(readStorage(ACCESS_TOKEN_KEY))
  const refreshToken = ref<string | null>(readStorage(REFRESH_TOKEN_KEY))
  const user = ref<AuthUser | null>(readUser())

  const isAuthenticated = computed(() => accessToken.value !== null)

  // Enregistre la session renvoyée par l'API (login, puis refresh)
  function setSession(session: AuthSession) {
    accessToken.value = session.accessToken
    refreshToken.value = session.refreshToken ?? null
    user.value = session.user ?? user.value

    localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken)
    if (session.refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken)
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    }
    if (session.user) {
      localStorage.setItem(USER_KEY, JSON.stringify(session.user))
    }
  }

  // Connexion : appelle POST /auth/login puis enregistre la session
  async function login(email: string, password: string) {
    const tokens = await loginAccount(email, password)
    setSession({ ...tokens, user: { email } })
  }

  // Inscription : appelle POST /auth/register (qui ne renvoie pas de tokens), puis connecte l'utilisateur
  async function register(email: string, password: string, confirmPassword: string) {
    await registerAccount(email, password, confirmPassword)
    await login(email, password)
  }

  // Vide la session côté client (sans appel réseau)
  function clearSession() {
    accessToken.value = null
    refreshToken.value = null
    user.value = null

    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }

  // Déconnexion : la session locale est vidée immédiatement, puis le refresh token est révoqué
  // côté backend (POST /auth/logout). Une erreur réseau n'empêche pas la déconnexion locale.
  async function logout() {
    const token = refreshToken.value
    clearSession()
    if (!token) return
    try {
      await logoutAccount(token)
    } catch {
      // Le backend est injoignable ou le token déjà invalide : la session locale reste supprimée
    }
  }

  // Renouvelle la session avec le refresh token (appelé par le client HTTP sur un 401).
  // Renvoie le nouvel access token, ou null si le refresh est refusé : la session est alors terminée.
  async function refreshSession(): Promise<string | null> {
    if (!refreshToken.value) {
      clearSession()
      return null
    }
    try {
      const tokens = await refreshAccount(refreshToken.value)
      setSession({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken })
      return tokens.accessToken
    } catch (error) {
      // Refresh refusé (401) : session expirée, le token est déjà invalide côté backend.
      // Une erreur réseau ne déconnecte pas l'utilisateur.
      if (error instanceof ApiError && error.status === 401) clearSession()
      return null
    }
  }

  // Branche le client HTTP sur cette session (tokens ajoutés aux requêtes, refresh sur 401)
  setAuthHandlers({
    getAccessToken: () => accessToken.value,
    refreshAccessToken: refreshSession,
  })

  return {
    accessToken,
    refreshToken,
    user,
    isAuthenticated,
    setSession,
    login,
    register,
    logout,
  }
})
