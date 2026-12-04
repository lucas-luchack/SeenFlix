// Commentaire personnel sur un film ou une série.
//
// Le backend n'a pas (encore) de modèle ni de route pour les commentaires : le texte est donc
// conservé dans le localStorage du navigateur, par utilisateur (clé = email de la session).
// Il n'est visible que par son auteur, sur cet appareil.

import type { MediaType } from './catalog'

export const MAX_COMMENT_LENGTH = 1000

const PREFIX = 'seenflix.comment'

function storageKey(owner: string, type: MediaType, tmdbId: number): string {
  return `${PREFIX}:${owner}:${type}:${tmdbId}`
}

// Commentaire enregistré pour cet utilisateur ('' si aucun)
export function readComment(owner: string, type: MediaType, tmdbId: number): string {
  return localStorage.getItem(storageKey(owner, type, tmdbId)) ?? ''
}

// Enregistre le commentaire ; un texte vide supprime le commentaire
export function saveComment(owner: string, type: MediaType, tmdbId: number, text: string): void {
  const key = storageKey(owner, type, tmdbId)
  const trimmed = text.trim()
  if (trimmed) {
    localStorage.setItem(key, trimmed.slice(0, MAX_COMMENT_LENGTH))
  } else {
    localStorage.removeItem(key)
  }
}
