import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

import type { MediaDetail } from '../services/catalog'
import { useAuthStore } from '../stores/auth'
import { useFavoritesStore } from '../stores/favorites'
import MovieDetailView from '../views/MovieDetailView.vue'

vi.mock('../services/catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/catalog')>()
  return {
    ...actual,
    getMediaDetail: vi.fn<(type: 'movie' | 'tv', id: number) => Promise<MediaDetail>>(),
  }
})

const { getMediaDetail } = await import('../services/catalog')

const movie: MediaDetail = {
  tmdbId: 550,
  type: 'movie',
  title: 'Fight Club',
  overview: '',
  posterPath: null,
  releaseDate: null,
  rating: 8.4,
  voteCount: 1000,
  genreIds: [],
  runtime: null,
  genres: [],
}

const RouterLinkStub = defineComponent({
  setup(_, { slots }) {
    return () => h('a', slots.default?.())
  },
})

async function mountDetail() {
  vi.mocked(getMediaDetail).mockResolvedValue(movie)
  const wrapper = mount(MovieDetailView, {
    props: { type: 'movie', id: 550 },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  await flushPromises()
  return wrapper
}

describe('MovieDetailView : bouton favoris', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(getMediaDetail).mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is hidden for anonymous users', async () => {
    const wrapper = await mountDetail()
    expect(wrapper.find('.favorite-toggle').exists()).toBe(false)
  })

  it('adds the movie to favorites when not yet a favorite', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    const favorites = useFavoritesStore()
    const toggle = vi.spyOn(favorites, 'toggle').mockResolvedValue()

    const wrapper = await mountDetail()
    const button = wrapper.find('.favorite-toggle')

    expect(button.text()).toContain('Ajouter aux favoris')
    expect(button.attributes('aria-pressed')).toBe('false')
    await button.trigger('click')
    expect(toggle).toHaveBeenCalledWith(movie)
  })

  it('shows removal when the movie is already a favorite', async () => {
    useAuthStore().setSession({ accessToken: 'token', user: { email: 'alice@example.org' } })
    const favorites = useFavoritesStore()
    favorites.entries = [{ id: 'f1', type: 'movie', tmdbId: 550, createdAt: null }]
    const toggle = vi.spyOn(favorites, 'toggle').mockResolvedValue()

    const wrapper = await mountDetail()
    const button = wrapper.find('.favorite-toggle')

    expect(button.text()).toContain('Retirer des favoris')
    expect(button.attributes('aria-pressed')).toBe('true')
    await button.trigger('click')
    expect(toggle).toHaveBeenCalledWith(movie)
  })
})
