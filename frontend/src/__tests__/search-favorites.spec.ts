import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

import type { CatalogItem } from '../services/catalog'
import { useAuthStore } from '../stores/auth'
import { useFavoritesStore } from '../stores/favorites'
import SearchView from '../views/SearchView.vue'

const emptyPage = { page: 1, totalPages: 1, totalResults: 0, results: [] }

vi.mock('../services/catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/catalog')>()
  return {
    ...actual,
    searchCatalog: vi.fn<(query: string) => Promise<CatalogItem[]>>(),
    // Parcours sans recherche : listes vides, le test ne s'intéresse qu'aux résultats de recherche
    getTopRated: vi.fn<() => Promise<typeof emptyPage>>(() => Promise.resolve(emptyPage)),
    getPopular: vi.fn<() => Promise<typeof emptyPage>>(() => Promise.resolve(emptyPage)),
  }
})

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRoute: () => ({ query: {} }),
    useRouter: () => ({ push: vi.fn<() => void>() }),
  }
})

const { searchCatalog } = await import('../services/catalog')

function movie(tmdbId: number, title: string): CatalogItem {
  return {
    tmdbId,
    type: 'movie',
    title,
    overview: '',
    posterPath: null,
    releaseDate: null,
    rating: 7,
    voteCount: 100,
    genreIds: [],
  }
}

const results = [movie(1, 'Alpha'), movie(2, 'Bravo'), movie(3, 'Charlie'), movie(4, 'Delta')]

// Lien de routeur minimal : affiche son contenu sans dépendre du routeur
const RouterLinkStub = defineComponent({
  setup(_, { slots }) {
    return () => h('a', slots.default?.())
  },
})

async function mountSearchWithResults() {
  vi.mocked(searchCatalog).mockResolvedValue(results)
  const wrapper = mount(SearchView, {
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  await wrapper.find('input[type="search"]').setValue('film')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  return wrapper
}

function displayedTitles(wrapper: ReturnType<typeof mount>): string[] {
  return wrapper.findAll('.results .card-title').map((node) => node.text())
}

describe('SearchView : tri et filtre par favoris', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    const favorites = useFavoritesStore()
    favorites.entries = [
      { id: 'f3', type: 'movie', tmdbId: 3 },
      { id: 'f2', type: 'movie', tmdbId: 2 },
    ] as typeof favorites.entries
  })

  afterEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('affiche les favoris en premier en conservant l’ordre des résultats', async () => {
    const wrapper = await mountSearchWithResults()
    expect(displayedTitles(wrapper)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta'])

    await wrapper.find('select').setValue('favorites-first')

    expect(displayedTitles(wrapper)).toEqual(['Bravo', 'Charlie', 'Alpha', 'Delta'])
  })

  it('affiche les favoris en dernier', async () => {
    const wrapper = await mountSearchWithResults()

    await wrapper.find('select').setValue('favorites-last')

    expect(displayedTitles(wrapper)).toEqual(['Alpha', 'Delta', 'Bravo', 'Charlie'])
  })

  it('filtre pour ne garder que les favoris', async () => {
    const wrapper = await mountSearchWithResults()

    await wrapper.find('.tool-check input').setValue(true)

    expect(displayedTitles(wrapper)).toEqual(['Bravo', 'Charlie'])
    expect(wrapper.find('.result-count').text()).toContain('2 résultats')
  })

  it('indique l’absence de favoris et permet de revenir à tous les résultats', async () => {
    useFavoritesStore().entries = []
    const wrapper = await mountSearchWithResults()

    await wrapper.find('.tool-check input').setValue(true)
    expect(wrapper.text()).toContain('Aucun favori parmi ces résultats.')

    await wrapper.find('.clear-btn').trigger('click')
    expect(displayedTitles(wrapper)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta'])
  })

  it('n’affiche pas les contrôles de tri quand l’utilisateur n’est pas connecté', async () => {
    useAuthStore().logout()
    const wrapper = await mountSearchWithResults()

    expect(wrapper.find('.list-tools').exists()).toBe(false)
    expect(displayedTitles(wrapper)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta'])
  })
})
