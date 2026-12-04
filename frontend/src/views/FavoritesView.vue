<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { RouterLink } from 'vue-router'

import { getMediaDetail, posterUrl, type CatalogItem } from '../services/catalog'
import type { FavoriteEntry } from '../services/favorites'
import { useFavoritesStore } from '../stores/favorites'

const favorites = useFavoritesStore()

// Les favoris ne stockent que l'identifiant TMDB : titre, affiche et note viennent du catalogue.
// Détails chargés par favori (clé `type:tmdbId`) ; les favoris dont le chargement échoue sont notés à part.
const details = reactive(new Map<string, CatalogItem>())
const failed = reactive(new Set<string>())

const typeLabel = { movie: 'Film', tv: 'Série' } as const

const keyOf = (entry: FavoriteEntry) => `${entry.type}:${entry.tmdbId}`

async function loadDetails(entries: FavoriteEntry[]) {
  const missing = entries.filter((entry) => !details.has(keyOf(entry)) && !failed.has(keyOf(entry)))

  await Promise.all(
    missing.map(async (entry) => {
      try {
        details.set(keyOf(entry), await getMediaDetail(entry.type, entry.tmdbId))
      } catch {
        failed.add(keyOf(entry))
      }
    }),
  )
}

watch(() => favorites.entries, loadDetails, { immediate: true })

const favoriteCount = computed(() => favorites.count)

function detailOf(entry: FavoriteEntry): CatalogItem | undefined {
  return details.get(keyOf(entry))
}

function titleOf(entry: FavoriteEntry): string {
  return detailOf(entry)?.title ?? `${typeLabel[entry.type]} #${entry.tmdbId}`
}
</script>

<template>
  <section class="favorites-page">
    <header class="page-header">
      <p class="eyebrow">Ma liste</p>
      <h1>Mes favoris</h1>
      <p class="subtitle">
        <template v-if="favoriteCount > 0">
          {{ favoriteCount }} œuvre{{ favoriteCount > 1 ? 's' : '' }} dans votre liste.
        </template>
        <template v-else>Les films et séries que vous ajoutez apparaîtront ici.</template>
      </p>
    </header>

    <div v-if="favorites.loading && favoriteCount === 0" class="state-card">
      <p>Chargement de vos favoris…</p>
    </div>

    <div v-else-if="favorites.loadError" class="state-card">
      <p>{{ favorites.loadError }}</p>
      <button type="button" class="cta-link" @click="favorites.load()">Réessayer</button>
    </div>

    <div v-else-if="favoriteCount === 0" class="state-card">
      <p>Vous n'avez encore aucun favori.</p>
      <RouterLink to="/search" class="cta-link">Rechercher un film ou une série</RouterLink>
    </div>

    <ul v-else class="favorite-list">
      <li v-for="favorite in favorites.entries" :key="favorite.id" class="favorite-card">
        <RouterLink
          :to="`/${favorite.type}/${favorite.tmdbId}`"
          class="favorite-poster"
          :aria-hidden="true"
          tabindex="-1"
        >
          <img
            v-if="detailOf(favorite) && posterUrl(detailOf(favorite)!.posterPath)"
            :src="posterUrl(detailOf(favorite)!.posterPath, 'w185') ?? undefined"
            :alt="`Affiche de ${titleOf(favorite)}`"
            loading="lazy"
          />
          <span v-else class="poster-placeholder">{{ titleOf(favorite) }}</span>
        </RouterLink>

        <div class="favorite-info">
          <span class="type-badge">{{ typeLabel[favorite.type] }}</span>

          <RouterLink :to="`/${favorite.type}/${favorite.tmdbId}`" class="favorite-title">
            {{ titleOf(favorite) }}
          </RouterLink>

          <span v-if="detailOf(favorite)" class="rating">
            ★ {{ detailOf(favorite)!.rating.toFixed(1) }}/10
          </span>
          <span v-else-if="failed.has(keyOf(favorite))" class="rating">
            Détails indisponibles
          </span>
          <span v-else class="rating">Chargement…</span>

          <button
            type="button"
            class="remove-btn"
            :disabled="favorites.isPending(favorite.tmdbId, favorite.type)"
            @click="favorites.removeEntry(favorite, titleOf(favorite))"
          >
            Retirer
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.favorites-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.page-header h1 {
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

.state-card,
.favorite-card {
  border: 1px solid #8884;
  border-radius: 16px;
  background: Canvas;
  box-shadow: 0 6px 18px #0001;
  box-sizing: border-box;
}

.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 2.5rem 2rem;
  text-align: center;
}

.state-card p {
  margin: 0;
  opacity: 0.8;
}

.cta-link {
  padding: 0.7rem 1.2rem;
  border: none;
  border-radius: 10px;
  background: #4338ca;
  color: #fff;
  font: inherit;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.cta-link:hover {
  background: #3730a3;
}

.favorite-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
  gap: 1rem;
}

.favorite-card {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  transition:
    transform 0.2s ease,
    border-color 0.2s ease;
}

.favorite-card:hover {
  transform: translateY(-2px);
  border-color: #4338ca;
}

/* Affiche miniature, ratio fixe comme sur les cartes du catalogue */
.favorite-poster {
  position: relative;
  flex: 0 0 5rem;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: 8px;
  background: #8882;
}

.favorite-poster img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.poster-placeholder {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.35rem;
  box-sizing: border-box;
  text-align: center;
  font-size: 0.7rem;
  font-weight: 600;
}

.favorite-info {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.4rem;
}

.type-badge {
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  background: #4338ca22;
  color: #4338ca;
  font-size: 0.8rem;
  font-weight: 600;
}

.favorite-title {
  font-size: 1.05rem;
  font-weight: 600;
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.favorite-title:hover {
  color: #4338ca;
  text-decoration: underline;
}

.rating {
  font-size: 0.9rem;
  opacity: 0.8;
}

.remove-btn {
  margin-top: auto;
  padding: 0.4rem 0.8rem;
  border: 1px solid #b91c1c;
  border-radius: 8px;
  background: transparent;
  color: #b91c1c;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
}

.remove-btn:hover:not(:disabled) {
  background: #b91c1c;
  color: #fff;
}

.remove-btn:disabled {
  opacity: 0.6;
  cursor: progress;
}

@media (max-width: 719px) {
  .page-header h1 {
    font-size: 1.6rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .favorite-card {
    transition: none;
  }
}
</style>
