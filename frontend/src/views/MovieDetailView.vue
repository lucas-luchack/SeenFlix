<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import StarRating from '../components/StarRating.vue'
import { errorMessage } from '../services/api-errors'
import { getMediaDetail, posterUrl, type MediaDetail, type MediaType } from '../services/catalog'
import { MAX_COMMENT_LENGTH, readComment, saveComment } from '../services/personal-comment'
import {
  MAX_RATING,
  fetchRating,
  fetchWatched,
  markWatched,
  removeRating,
  saveRating,
  unmarkWatched,
} from '../services/user-media'
import { useAuthStore } from '../stores/auth'
import { useFavoritesStore } from '../stores/favorites'
import { useToastStore } from '../stores/toast'

const props = defineProps<{
  type: 'movie' | 'tv'
  id: number
}>()

const typeLabel = computed(() => (props.type === 'movie' ? 'Film' : 'Série'))

const auth = useAuthStore()
const favorites = useFavoritesStore()
const toast = useToastStore()

const isFavorite = computed(() =>
  movie.value ? favorites.isFavorite(movie.value.tmdbId, movie.value.type) : false,
)
const favoriteBusy = computed(() =>
  movie.value ? favorites.isPending(movie.value.tmdbId, movie.value.type) : false,
)
const favoriteLabel = computed(() =>
  isFavorite.value ? 'Retirer des favoris' : 'Ajouter aux favoris',
)

function toggleFavorite() {
  if (movie.value) favorites.toggle(movie.value)
}

const movie = ref<MediaDetail | null>(null)

// Retour contextuel : l'accueil si la fiche a été ouverte depuis l'accueil, sinon la recherche.
// L'historique du navigateur garde la page précédente (vue-router y écrit `back`).
const cameFromHome = ref(false)
const backTo = computed(() => (cameFromHome.value ? '/' : '/search'))
const backLabel = computed(() =>
  cameFromHome.value ? '← Retour à l’accueil' : '← Retour à la recherche',
)
const loading = ref(false)
const error = ref<string | null>(null)

const posterSrc = computed(() => (movie.value ? posterUrl(movie.value.posterPath, 'w780') : null))
const posterSrcset = computed(() => {
  if (!movie.value) return undefined
  const small = posterUrl(movie.value.posterPath, 'w500')
  const large = posterUrl(movie.value.posterPath, 'w780')
  return small && large ? `${small} 500w, ${large} 780w` : undefined
})

const releaseDateLabel = computed(() => {
  if (!movie.value?.releaseDate) return null
  return new Date(`${movie.value.releaseDate}T00:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
})

const votesLabel = computed(() => {
  if (!movie.value) return ''
  return `${movie.value.voteCount.toLocaleString('fr-FR')} vote${movie.value.voteCount > 1 ? 's' : ''}`
})

async function load() {
  movie.value = null
  error.value = null
  cameFromHome.value = window.history.state?.back === '/'

  loading.value = true
  try {
    movie.value = await getMediaDetail(props.type, props.id)
  } catch {
    error.value = 'Impossible de charger la fiche.'
  } finally {
    loading.value = false
  }

  if (movie.value) void loadUserData(movie.value.type, movie.value.tmdbId)
}

// --- Données personnelles : note, statut « vu » et commentaire (visibles par l'utilisateur seul) ---

const myRating = ref<number | null>(null)
const ratingReady = ref(false)
const ratingBusy = ref(false)
const watched = ref(false)
const watchedBusy = ref(false)
const commentSaved = ref('')
const commentDraft = ref('')

// Le commentaire est rattaché à l'email de la session (cf. personal-comment.ts)
const commentOwner = computed(() => auth.user?.email ?? null)
const commentDirty = computed(() => commentDraft.value.trim() !== commentSaved.value)
const watchedLabel = computed(() => (watched.value ? 'Vu' : 'Marquer comme vu'))

function resetUserData() {
  myRating.value = null
  ratingReady.value = false
  watched.value = false
  commentSaved.value = ''
  commentDraft.value = ''
}

async function loadUserData(type: MediaType, tmdbId: number) {
  resetUserData()
  if (!auth.isAuthenticated) return

  if (commentOwner.value) {
    commentSaved.value = readComment(commentOwner.value, type, tmdbId)
    commentDraft.value = commentSaved.value
  }

  try {
    const [rating, isWatched] = await Promise.all([
      fetchRating(type, tmdbId),
      fetchWatched(type, tmdbId),
    ])
    // Ignore la réponse si l'utilisateur a changé de fiche entre-temps
    if (props.type !== type || props.id !== tmdbId) return
    myRating.value = rating
    watched.value = isWatched
    ratingReady.value = true
  } catch (error) {
    if (props.type === type && props.id === tmdbId) toast.error(errorMessage(error))
  }
}

// PUT /movies/:type/:id/rating (le backend marque aussi le titre comme vu)
async function setRating(value: number) {
  if (!movie.value || ratingBusy.value) return
  const { type, tmdbId } = movie.value
  const previous = myRating.value

  ratingBusy.value = true
  myRating.value = value
  try {
    await saveRating(type, tmdbId, value)
    watched.value = true
    toast.success(`Note enregistrée : ${value} / ${MAX_RATING}.`)
  } catch (error) {
    myRating.value = previous
    toast.error(errorMessage(error))
  } finally {
    ratingBusy.value = false
  }
}

// DELETE /movies/:type/:id/rating
async function clearRating() {
  if (!movie.value || ratingBusy.value || myRating.value === null) return
  const { type, tmdbId } = movie.value
  const previous = myRating.value

  ratingBusy.value = true
  myRating.value = null
  try {
    await removeRating(type, tmdbId)
    toast.success('Note retirée.')
  } catch (error) {
    myRating.value = previous
    toast.error(errorMessage(error))
  } finally {
    ratingBusy.value = false
  }
}

// PUT ou DELETE /movies/:type/:id/watched selon l'état actuel
async function toggleWatched() {
  if (!movie.value || watchedBusy.value) return
  const { type, tmdbId } = movie.value
  const next = !watched.value

  watchedBusy.value = true
  try {
    if (next) await markWatched(type, tmdbId)
    else await unmarkWatched(type, tmdbId)
    watched.value = next
    toast.success(next ? 'Marqué comme vu.' : 'Retiré des vus.')
  } catch (error) {
    toast.error(errorMessage(error))
  } finally {
    watchedBusy.value = false
  }
}

function saveCommentDraft() {
  if (!movie.value || !commentOwner.value) return
  saveComment(commentOwner.value, movie.value.type, movie.value.tmdbId, commentDraft.value)
  commentSaved.value = commentDraft.value.trim().slice(0, MAX_COMMENT_LENGTH)
  commentDraft.value = commentSaved.value
  toast.success('Commentaire enregistré.')
}

function deleteComment() {
  if (!movie.value || !commentOwner.value) return
  saveComment(commentOwner.value, movie.value.type, movie.value.tmdbId, '')
  commentSaved.value = ''
  commentDraft.value = ''
  toast.success('Commentaire supprimé.')
}

watch(() => [props.type, props.id], load, { immediate: true })
</script>

<template>
  <section class="page detail">
    <RouterLink :to="backTo" class="back-link">{{ backLabel }}</RouterLink>

    <div v-if="movie" class="detail-layout">
      <figure class="poster">
        <img
          v-if="posterSrc"
          :src="posterSrc"
          :srcset="posterSrcset"
          sizes="(min-width: 720px) 50vw, 100vw"
          :alt="`Affiche de ${movie.title}`"
        />
        <div v-else class="poster-placeholder" aria-hidden="true">{{ movie.title }}</div>
      </figure>

      <div class="info">
        <h1>{{ movie.title }}</h1>

        <p class="meta">
          <span class="type-badge">{{ typeLabel }}</span>
          <span v-if="releaseDateLabel">Sortie le {{ releaseDateLabel }}</span>
        </p>

        <p class="rating" aria-label="Note moyenne">
          <span class="star" aria-hidden="true">★</span>
          <strong>{{ movie.rating.toFixed(1) }}</strong>
          <span class="rating-max">/ 10</span>
          <span class="votes">· {{ votesLabel }}</span>
        </p>

        <div v-if="auth.isAuthenticated" class="my-rating">
          <span class="my-rating__label">Ma note</span>
          <StarRating
            :model-value="myRating"
            :disabled="!ratingReady || ratingBusy"
            @update:model-value="setRating"
          />
          <button
            v-if="myRating !== null"
            type="button"
            class="link-button"
            :disabled="ratingBusy"
            @click="clearRating"
          >
            Retirer ma note
          </button>
        </div>

        <div v-if="auth.isAuthenticated" class="actions">
          <button
            type="button"
            class="favorite-toggle"
            :class="{ 'favorite-toggle--active': isFavorite }"
            :aria-pressed="isFavorite"
            :disabled="favoriteBusy"
            @click="toggleFavorite"
          >
            <span aria-hidden="true">{{ isFavorite ? '★' : '☆' }}</span>
            {{ favoriteLabel }}
          </button>
          <button
            type="button"
            class="watched-toggle"
            :class="{ 'watched-toggle--active': watched }"
            :aria-pressed="watched"
            :disabled="!ratingReady || watchedBusy"
            @click="toggleWatched"
          >
            <span aria-hidden="true">{{ watched ? '✓' : '○' }}</span>
            {{ watchedLabel }}
          </button>
        </div>

        <p class="overview">{{ movie.overview || 'Pas de description possible en français' }}</p>

        <ul v-if="movie.genres.length" class="genres" aria-label="Genres">
          <li v-for="genre in movie.genres" :key="genre.id">
            <RouterLink
              :to="{
                name: 'search',
                query: { genre: genre.id, label: genre.name, type: movie.type },
              }"
              class="genre-card"
            >
              {{ genre.name }}
            </RouterLink>
          </li>
        </ul>
      </div>
    </div>

    <template v-else>
      <h1>{{ typeLabel }} #{{ id }}</h1>
      <p v-if="error" class="empty">{{ error }}</p>
      <p v-else-if="loading" class="empty">Chargement de la fiche…</p>
    </template>

    <!-- Commentaire personnel, en bas de la fiche -->
    <section
      v-if="movie && commentOwner"
      class="personal-comment"
      aria-labelledby="personal-comment-title"
    >
      <h2 id="personal-comment-title">Mon commentaire</h2>
      <p class="personal-comment__hint">Visible uniquement par vous, sur cet appareil.</p>
      <textarea
        v-model="commentDraft"
        class="personal-comment__input"
        rows="4"
        :maxlength="MAX_COMMENT_LENGTH"
        placeholder="Votre avis sur ce titre…"
        aria-label="Mon commentaire"
      />
      <div class="personal-comment__footer">
        <span class="personal-comment__count">
          {{ commentDraft.length }} / {{ MAX_COMMENT_LENGTH }}
        </span>
        <div class="personal-comment__actions">
          <button v-if="commentSaved" type="button" class="link-button" @click="deleteComment">
            Supprimer
          </button>
          <button
            type="button"
            class="comment-save"
            :disabled="!commentDirty"
            @click="saveCommentDraft"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </section>
  </section>
</template>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.back-link {
  align-self: flex-start;
  color: inherit;
  opacity: 0.8;
  text-decoration: none;
}

.back-link:hover {
  color: #4338ca;
  opacity: 1;
}

.detail-layout {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 4fr);
  gap: 2.5rem;
  align-items: start;
}

/* Affiche en grand, sur toute la colonne de gauche */
.poster {
  margin: 0;
}

.poster img,
.poster-placeholder {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 16px;
  box-shadow: 0 12px 32px #0003;
}

.poster-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  box-sizing: border-box;
  background: #8882;
  text-align: center;
  font-weight: 600;
}

.info {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.info h1 {
  margin: 0;
  font-size: 2.2rem;
  line-height: 1.2;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
  opacity: 0.85;
}

.type-badge {
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  background: #4338ca22;
  color: #4338ca;
  font-size: 0.8rem;
  font-weight: 600;
}

.rating {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35rem;
  margin: 0;
  font-size: 1.15rem;
}

.star {
  color: #f5b301;
}

.rating-max,
.votes {
  opacity: 0.7;
  font-size: 0.95rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.favorite-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 1rem;
  border: 1px solid #4338ca;
  border-radius: 12px;
  background: #4338ca11;
  color: #4338ca;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.2s ease,
    color 0.2s ease;
}

.favorite-toggle:hover,
.favorite-toggle:focus-visible {
  background: #4338ca;
  color: #fff;
}

.favorite-toggle--active {
  border-color: #ca8a04;
  background: #facc1522;
  color: #a16207;
}

.favorite-toggle--active:hover,
.favorite-toggle--active:focus-visible {
  background: #ca8a04;
  color: #fff;
}

.favorite-toggle:disabled {
  opacity: 0.6;
  cursor: progress;
}

.overview {
  margin: 0;
  line-height: 1.6;
}

.genres {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  list-style: none;
  padding: 0;
  margin: 0.5rem 0 0;
}

.genre-card {
  display: inline-block;
  padding: 0.5rem 0.9rem;
  border: 1px solid #4338ca;
  border-radius: 12px;
  background: #4338ca11;
  color: #4338ca;
  font-weight: 600;
  text-decoration: none;
  transition:
    background 0.2s ease,
    color 0.2s ease;
}

.genre-card:hover {
  background: #4338ca;
  color: #fff;
}

.my-rating {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.my-rating__label {
  font-weight: 600;
}

.link-button {
  padding: 0;
  border: none;
  background: none;
  color: #4338ca;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}

.link-button:disabled {
  opacity: 0.6;
  cursor: progress;
}

.watched-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 1rem;
  border: 1px solid #15803d;
  border-radius: 12px;
  background: #15803d11;
  color: #15803d;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.2s ease,
    color 0.2s ease;
}

.watched-toggle:hover,
.watched-toggle:focus-visible {
  background: #15803d;
  color: #fff;
}

.watched-toggle--active {
  background: #15803d;
  color: #fff;
}

.watched-toggle:disabled {
  opacity: 0.6;
  cursor: progress;
}

.personal-comment {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding-top: 1.5rem;
  border-top: 1px solid #8883;
}

.personal-comment h2 {
  margin: 0;
  font-size: 1.4rem;
}

.personal-comment__hint {
  margin: 0;
  font-size: 0.9rem;
  opacity: 0.7;
}

.personal-comment__input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.75rem 1rem;
  border: 1px solid #8884;
  border-radius: 12px;
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 1.5;
  resize: vertical;
}

.personal-comment__input:focus-visible {
  outline: 2px solid #4338ca;
  outline-offset: 2px;
}

.personal-comment__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.personal-comment__count {
  font-size: 0.85rem;
  opacity: 0.7;
}

.personal-comment__actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.comment-save {
  padding: 0.55rem 1.1rem;
  border: 1px solid #4338ca;
  border-radius: 12px;
  background: #4338ca;
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.comment-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 719px) {
  .detail-layout {
    grid-template-columns: 1fr;
    gap: 1.5rem;
  }

  .poster {
    max-width: 22rem;
    width: 100%;
    margin: 0 auto;
  }

  .info h1 {
    font-size: 1.7rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .genre-card,
  .favorite-toggle {
    transition: none;
  }
}
</style>
