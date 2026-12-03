<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import MediaCard from '../components/MediaCard.vue'
import {
  getByGenre,
  getPopular,
  getTopRated,
  searchCatalog,
  type CatalogItem,
  type CatalogPage,
  type MediaType,
} from '../services/catalog'
import { useAuthStore } from '../stores/auth'
import { useFavoritesStore } from '../stores/favorites'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const favorites = useFavoritesStore()

// --- Recherche par titre (GET /movies/search) ---

const query = ref('')
const submittedQuery = ref('')
const isSearching = ref(false)
const searchResults = ref<CatalogItem[]>([])
const searchLoading = ref(false)
const searchError = ref<string | null>(null)

// Numéro de la dernière recherche lancée : une réponse plus ancienne est ignorée
let lastSearchId = 0

async function handleSearch() {
  const trimmed = query.value.trim()
  if (!trimmed) return

  submittedQuery.value = trimmed
  isSearching.value = true

  // Une recherche remplace le filtre de genre : on quitte donc le mode genre.
  if (genreFilter.value) {
    router.push({ name: 'search' })
  }

  const searchId = ++lastSearchId
  searchLoading.value = true
  searchError.value = null
  try {
    const found = await searchCatalog(trimmed)
    if (searchId === lastSearchId) searchResults.value = found
  } catch {
    if (searchId === lastSearchId) {
      searchResults.value = []
      searchError.value = 'La recherche a échoué. Réessayez dans un instant.'
    }
  } finally {
    if (searchId === lastSearchId) searchLoading.value = false
  }
}

// Retour au parcours du catalogue : la recherche en cours est abandonnée
function leaveSearch() {
  lastSearchId++
  query.value = ''
  submittedQuery.value = ''
  isSearching.value = false
  searchResults.value = []
  searchError.value = null
  searchLoading.value = false
}

// --- Parcours du catalogue : les mieux notés, ou les populaires (GET /movies/:type/top-rated|popular) ---

const browseType = ref<MediaType>('movie')
// Décoché : liste « les mieux notés ». Coché : liste « populaires ».
const popularOnly = ref(false)
const browseItems = ref<CatalogItem[]>([])
const browsePage = ref(0)
const browseTotalPages = ref(0)
const browseLoading = ref(false)
const browseError = ref<string | null>(null)

const hasMoreBrowse = computed(() => browsePage.value < browseTotalPages.value)

// Numéro de la dernière requête de parcours : une réponse plus ancienne est ignorée
let lastBrowseId = 0

async function loadBrowse(nextPageOnly: boolean) {
  const requestId = ++lastBrowseId
  const pageNumber = nextPageOnly ? browsePage.value + 1 : 1
  browseLoading.value = true
  browseError.value = null
  try {
    const page: CatalogPage = genreFilter.value
      ? await getByGenre(effectiveType.value, genreFilter.value.id, pageNumber)
      : popularOnly.value
        ? await getPopular(effectiveType.value, pageNumber)
        : await getTopRated(effectiveType.value, pageNumber)
    if (requestId !== lastBrowseId) return
    browseItems.value = nextPageOnly ? [...browseItems.value, ...page.results] : page.results
    browsePage.value = page.page
    browseTotalPages.value = page.totalPages
  } catch {
    if (requestId !== lastBrowseId) return
    browseError.value = 'Impossible de charger cette liste.'
    if (!nextPageOnly) browseItems.value = []
  } finally {
    if (requestId === lastBrowseId) browseLoading.value = false
  }
}

// --- Filtre de genre venant de la fiche : /search?genre=878&label=Science-Fiction&type=movie ---

// Les identifiants de genre diffèrent entre films et séries : le type accompagne donc le genre
const genreFilter = computed(() => {
  if (!route.query.genre) return null
  const id = Number(route.query.genre)
  if (!Number.isInteger(id)) return null
  return {
    id,
    type: (route.query.type === 'tv' ? 'tv' : 'movie') as MediaType,
    label: typeof route.query.label === 'string' ? route.query.label : `Genre ${id}`,
  }
})

// Avec un genre, le type est celui du genre (la liste vient de /discover, sans top-rated ni populaires)
const effectiveType = computed<MediaType>(() => genreFilter.value?.type ?? browseType.value)

watch(
  () => [effectiveType.value, popularOnly.value, genreFilter.value?.id],
  () => loadBrowse(false),
  { immediate: true },
)

// --- Liste affichée : résultats de la recherche ou parcours, filtrés par genre puis par favoris ---

// Tri et filtre par favoris (visibles uniquement si connecté)
type SortMode = 'default' | 'favorites-first' | 'favorites-last'
const sortMode = ref<SortMode>('default')
const favoritesOnly = ref(false)

const isFavorite = (item: CatalogItem) => favorites.isFavorite(item.tmdbId, item.type)

const sourceItems = computed(() => (isSearching.value ? searchResults.value : browseItems.value))

const visibleResults = computed(() => {
  if (!auth.isAuthenticated) return sourceItems.value

  const list = favoritesOnly.value ? sourceItems.value.filter(isFavorite) : sourceItems.value
  if (sortMode.value === 'default') return list

  // Rang 0 = favori, 1 = non favori ; l'ordre du tri est stable (les ex æquo gardent leur ordre)
  const rank = (item: CatalogItem) => (isFavorite(item) ? 0 : 1)
  const direction = sortMode.value === 'favorites-first' ? 1 : -1
  return [...list].sort((a, b) => direction * (rank(a) - rank(b)))
})

// Message affiché à la place des résultats (chargement, erreur, aucun résultat), sinon null
const stateMessage = computed<string | null>(() => {
  if (isSearching.value) {
    if (searchLoading.value) return 'Recherche en cours…'
    if (searchError.value) return searchError.value
    if (searchResults.value.length === 0) return `Aucun résultat pour « ${submittedQuery.value} ».`
    return null
  }
  if (browseLoading.value && browseItems.value.length === 0) return 'Chargement…'
  if (browseError.value && browseItems.value.length === 0) return browseError.value
  return null
})

const emptyLabel = computed(() => {
  if (favoritesOnly.value) return 'Aucun favori parmi ces résultats.'
  if (genreFilter.value) return 'Aucun résultat pour ce genre dans cette liste.'
  return 'Aucun résultat.'
})

const resultLabel = computed(() => {
  const count = visibleResults.value.length
  if (isSearching.value) {
    return `${count} résultat${count > 1 ? 's' : ''} pour « ${submittedQuery.value} »`
  }
  const noun =
    effectiveType.value === 'movie' ? `film${count > 1 ? 's' : ''}` : `série${count > 1 ? 's' : ''}`
  if (genreFilter.value) return `${count} ${noun} du genre ${genreFilter.value.label}`
  return `${count} ${noun} ${popularOnly.value ? 'populaires' : 'les mieux notés'}`
})
</script>

<template>
  <section class="search">
    <header class="search-header">
      <p class="eyebrow">Catalogue</p>
      <h1>Rechercher</h1>
      <p class="subtitle">Trouvez un film ou une série par une partie de son titre.</p>
    </header>

    <form class="search-bar" role="search" @submit.prevent="handleSearch">
      <input
        v-model="query"
        type="search"
        placeholder="Titre (ex. dune, breaking bad)"
        aria-label="Titre d'un film ou d'une série"
      />
      <button type="submit" class="search-btn" :disabled="!query.trim()">Rechercher</button>
    </form>

    <div v-if="genreFilter" class="genre-banner">
      <p>
        Genre <strong>{{ genreFilter.label }}</strong>
      </p>
      <RouterLink to="/search" class="clear-link">Effacer le filtre</RouterLink>
    </div>

    <div v-if="!isSearching && !genreFilter" class="browse-tools">
      <label class="tool-field">
        <span>Afficher</span>
        <select v-model="browseType">
          <option value="movie">Films</option>
          <option value="tv">Séries</option>
        </select>
      </label>

      <label class="tool-check">
        <input v-model="popularOnly" type="checkbox" />
        Filtrer sur les populaires
      </label>
    </div>

    <div v-if="stateMessage" class="state-card">
      <p>{{ stateMessage }}</p>
    </div>

    <template v-else>
      <div v-if="auth.isAuthenticated" class="list-tools">
        <label class="tool-field">
          <span>Trier</span>
          <select v-model="sortMode">
            <option value="default">Ordre par défaut</option>
            <option value="favorites-first">Favoris en premier</option>
            <option value="favorites-last">Favoris en dernier</option>
          </select>
        </label>

        <label class="tool-check">
          <input v-model="favoritesOnly" type="checkbox" />
          Favoris uniquement
        </label>
      </div>

      <div class="result-line">
        <p class="result-count">{{ resultLabel }}</p>
        <button v-if="isSearching" type="button" class="clear-link-btn" @click="leaveSearch">
          Parcourir le catalogue
        </button>
      </div>

      <div v-if="visibleResults.length === 0" class="state-card">
        <p>{{ emptyLabel }}</p>
        <button v-if="favoritesOnly" type="button" class="clear-btn" @click="favoritesOnly = false">
          Afficher tous les résultats
        </button>
      </div>

      <ul v-else class="results">
        <li v-for="item in visibleResults" :key="`${item.type}-${item.tmdbId}`">
          <MediaCard :item="item" />
        </li>
      </ul>

      <div v-if="!isSearching && hasMoreBrowse" class="load-more">
        <button type="button" class="clear-btn" :disabled="browseLoading" @click="loadBrowse(true)">
          {{ browseLoading ? 'Chargement…' : 'Charger plus' }}
        </button>
        <p v-if="browseError" class="load-error">{{ browseError }}</p>
      </div>
    </template>
  </section>
</template>

<style scoped>
.search {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.search-header h1 {
  margin: 0 0 0.25rem;
  font-size: 2rem;
  line-height: 1.2;
}

.eyebrow {
  margin: 0 0 0.25rem;
  font-size: 0.85rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #4338ca;
  font-weight: 600;
}

.subtitle {
  margin: 0;
  opacity: 0.75;
}

/* Barre de recherche : même esthétique que les cartes de l'accueil */
.search-bar {
  display: flex;
  gap: 0.5rem;
  padding: 0.5rem;
  border: 1px solid #8884;
  border-radius: 16px;
  background: Canvas;
  box-shadow: 0 6px 18px #0001;
  box-sizing: border-box;
}

.search-bar input {
  flex: 1;
  min-width: 0;
  padding: 0.7rem 0.9rem;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
}

.search-bar input:focus {
  outline: none;
  box-shadow: inset 0 0 0 2px #4338ca;
}

.search-btn {
  padding: 0.7rem 1.2rem;
  border: none;
  border-radius: 10px;
  background: #4338ca;
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.search-btn:hover:not(:disabled) {
  background: #3730a3;
}

.search-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.genre-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0;
}

.genre-banner p {
  margin: 0;
}

.clear-link-btn {
  padding: 0;
  border: none;
  background: none;
  color: #4338ca;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.clear-link {
  color: #4338ca;
  font-weight: 600;
}

/* Barres de tri et de filtre au-dessus des résultats */
.list-tools,
.browse-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
}

.tool-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.95rem;
}

.tool-field select {
  padding: 0.45rem 0.7rem;
  border: 1px solid #8884;
  border-radius: 10px;
  background: Canvas;
  color: inherit;
  font: inherit;
  font-size: 0.95rem;
}

.tool-field select:focus {
  outline: none;
  box-shadow: inset 0 0 0 2px #4338ca;
}

.tool-check {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.95rem;
  cursor: pointer;
}

.tool-check input {
  accent-color: #4338ca;
}

.clear-btn {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 10px;
  background: #4338ca;
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.clear-btn:hover {
  background: #3730a3;
}

.state-card {
  border: 1px solid #8884;
  border-radius: 16px;
  background: Canvas;
  box-shadow: 0 6px 18px #0001;
  box-sizing: border-box;
}

.state-card {
  padding: 2rem;
  text-align: center;
  opacity: 0.8;
}

.state-card p {
  margin: 0;
}

.result-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.result-count {
  margin: 0;
  font-size: 0.95rem;
  opacity: 0.75;
}

.load-more {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.load-error {
  margin: 0;
  color: #b91c1c;
}

.results {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  gap: 1rem;
}

.results > li {
  min-width: 0;
}

@media (max-width: 719px) {
  .search-header h1 {
    font-size: 1.6rem;
  }

  .search-bar {
    flex-direction: column;
  }
}
</style>
