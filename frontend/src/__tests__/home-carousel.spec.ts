import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

import HomeView from '../views/HomeView.vue'
import { routes } from '../router'

function page(results: object[]): Response {
  return new Response(
    JSON.stringify({ page: 1, total_pages: 1, total_results: results.length, results }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

// Simule les endpoints du backend utilisés par l'accueil : /movies/{movie,tv}/popular
function stubPopularEndpoints() {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/movies/movie/popular') {
        return Promise.resolve(
          page([
            {
              id: 1,
              title: 'Dune',
              overview: '',
              poster_path: null,
              vote_average: 7,
              vote_count: 1,
            },
          ]),
        )
      }
      if (pathname === '/movies/tv/popular') {
        return Promise.resolve(
          page([
            {
              id: 2,
              name: 'Severance',
              overview: '',
              poster_path: null,
              vote_average: 8,
              vote_count: 1,
            },
          ]),
        )
      }
      return Promise.resolve(new Response('[]', { status: 404 }))
    }),
  )
}

describe('HomeView trending carousels', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders movie and tv carousels from the popular endpoints', async () => {
    stubPopularEndpoints()
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({ history: createMemoryHistory(), routes })
    router.push('/')
    await router.isReady()

    const wrapper = mount(HomeView, { global: { plugins: [router, pinia] } })
    await flushPromises()

    await vi.waitFor(() => {
      expect(
        wrapper
          .find('[aria-label="Films tendances"]')
          .findAll('.carousel-item')
          .map((n) => n.text()),
      ).toEqual([expect.stringContaining('Dune')])
      expect(
        wrapper
          .find('[aria-label="Séries tendances"]')
          .findAll('.carousel-item')
          .map((n) => n.text()),
      ).toEqual([expect.stringContaining('Severance')])
    })
  })
})
