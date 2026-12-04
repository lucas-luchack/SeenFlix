// Appels HTTP vers les routes de la note et du statut « vu » d'un film ou d'une série
// (cf. backend/src/routes/movies.ts). Toutes sont protégées et propres à l'utilisateur connecté :
//   GET    /movies/:type/:id/rating  -> { rating: number | null }
//   PUT    /movies/:type/:id/rating  -> { rating } (entier de 1 à 5, marque aussi comme vu)
//   DELETE /movies/:type/:id/rating  -> 204
//   GET    /movies/:type/:id/watched -> { watched: boolean }
//   PUT    /movies/:type/:id/watched -> marque comme vu
//   DELETE /movies/:type/:id/watched -> retire le statut « vu »

import type { MediaType } from './catalog'
import { apiRequest } from './http'

// Note maximale (les notes sont des entiers, sans demi-étoile)
export const MAX_RATING = 5

function userMediaPath(type: MediaType, tmdbId: number, resource: 'rating' | 'watched'): string {
  return `/movies/${type}/${tmdbId}/${resource}`
}

// GET /movies/:type/:id/rating
export async function fetchRating(type: MediaType, tmdbId: number): Promise<number | null> {
  const data = await apiRequest<{ rating: number | null }>(userMediaPath(type, tmdbId, 'rating'), {
    auth: true,
  })
  return data.rating
}

// PUT /movies/:type/:id/rating
export async function saveRating(type: MediaType, tmdbId: number, rating: number): Promise<void> {
  await apiRequest(userMediaPath(type, tmdbId, 'rating'), {
    method: 'PUT',
    body: { rating },
    auth: true,
  })
}

// DELETE /movies/:type/:id/rating
export async function removeRating(type: MediaType, tmdbId: number): Promise<void> {
  await apiRequest(userMediaPath(type, tmdbId, 'rating'), { method: 'DELETE', auth: true })
}

// GET /movies/:type/:id/watched
export async function fetchWatched(type: MediaType, tmdbId: number): Promise<boolean> {
  const data = await apiRequest<{ watched: boolean }>(userMediaPath(type, tmdbId, 'watched'), {
    auth: true,
  })
  return data.watched
}

// PUT /movies/:type/:id/watched
export async function markWatched(type: MediaType, tmdbId: number): Promise<void> {
  await apiRequest(userMediaPath(type, tmdbId, 'watched'), { method: 'PUT', auth: true })
}

// DELETE /movies/:type/:id/watched
export async function unmarkWatched(type: MediaType, tmdbId: number): Promise<void> {
  await apiRequest(userMediaPath(type, tmdbId, 'watched'), { method: 'DELETE', auth: true })
}
