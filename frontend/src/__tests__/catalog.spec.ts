import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

import {
  CatalogError,
  getByGenre,
  getMediaDetail,
  getPopular,
  getTopRated,
  searchCatalog,
} from '../services/catalog'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Simule le backend : une réponse par chemin (sans query string), et on garde les appels
function stubBackend(responses: Record<string, { status?: number; body: unknown }>) {
  const fetchMock = vi.fn<typeof fetch>((input) => {
    const url = new URL(String(input))
    const response = responses[url.pathname]
    if (!response) return Promise.resolve(jsonResponse({ error: { message: 'x', code: 'X' } }, 404))
    return Promise.resolve(jsonResponse(response.body, response.status ?? 200))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function calledUrl(fetchMock: ReturnType<typeof stubBackend>, index = 0): URL {
  return new URL(String(fetchMock.mock.calls[index]?.[0]))
}

const movieDetail = {
  id: 550,
  title: 'Fight Club',
  overview: 'Un homme…',
  poster_path: '/poster.jpg',
  release_date: '1999-10-15',
  vote_average: 8.4,
  vote_count: 27000,
  runtime: 139,
  genres: [{ id: 18, name: 'Drame' }],
}

const tvDetail = {
  id: 1399,
  name: 'Game of Thrones',
  overview: 'Sept familles…',
  poster_path: null,
  first_air_date: '2011-04-17',
  vote_average: 8.3,
  vote_count: 20000,
  genres: [{ id: 10765, name: 'Science-Fiction & Fantastique' }],
}

describe('catalog service (backend)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads a movie detail from /movies/movie/:id and normalizes it', async () => {
    const fetchMock = stubBackend({ '/movies/movie/550': { body: movieDetail } })

    const movie = await getMediaDetail('movie', 550)

    expect(calledUrl(fetchMock).pathname).toBe('/movies/movie/550')
    expect(movie).toMatchObject({
      tmdbId: 550,
      type: 'movie',
      title: 'Fight Club',
      runtime: 139,
      genreIds: [18],
    })
    expect(movie.genres).toEqual([{ id: 18, name: 'Drame' }])
  })

  it('loads a tv detail from /movies/tv/:id: name becomes title, no runtime', async () => {
    stubBackend({ '/movies/tv/1399': { body: tvDetail } })

    const show = await getMediaDetail('tv', 1399)

    expect(show).toMatchObject({
      tmdbId: 1399,
      type: 'tv',
      title: 'Game of Thrones',
      runtime: null,
    })
    expect(show.genreIds).toEqual([10765])
  })

  it('loads popular movies with the requested page', async () => {
    const fetchMock = stubBackend({
      '/movies/movie/popular': {
        body: {
          page: 2,
          total_pages: 10,
          total_results: 200,
          results: [
            {
              id: 1,
              title: 'Dune',
              overview: '',
              poster_path: null,
              release_date: '2021-09-15',
              vote_average: 7.8,
              vote_count: 10,
              genre_ids: [878],
            },
          ],
        },
      },
    })

    const page = await getPopular('movie', 2)

    expect(calledUrl(fetchMock).searchParams.get('page')).toBe('2')
    expect(page).toMatchObject({ page: 2, totalPages: 10, totalResults: 200 })
    expect(page.results[0]).toMatchObject({ title: 'Dune', type: 'movie', genreIds: [878] })
  })

  it('loads top-rated series from /movies/tv/top-rated: name becomes title', async () => {
    const fetchMock = stubBackend({
      '/movies/tv/top-rated': {
        body: {
          page: 1,
          total_pages: 1,
          total_results: 1,
          results: [
            {
              id: 1399,
              name: 'Game of Thrones',
              overview: '',
              poster_path: null,
              first_air_date: '2011-04-17',
              vote_average: 8.3,
              vote_count: 20000,
            },
          ],
        },
      },
    })

    const page = await getTopRated('tv')

    expect(calledUrl(fetchMock).pathname).toBe('/movies/tv/top-rated')
    expect(page.results[0]).toMatchObject({ type: 'tv', title: 'Game of Thrones', genreIds: [] })
  })

  it('keeps movies and series from the search and drops people', async () => {
    const fetchMock = stubBackend({
      '/movies/search': {
        body: {
          page: 1,
          total_pages: 1,
          total_results: 3,
          results: [
            {
              id: 1,
              media_type: 'movie',
              title: 'Dune',
              overview: '',
              poster_path: null,
              release_date: '2021-09-15',
              vote_average: 7.8,
              vote_count: 10,
            },
            {
              id: 2,
              media_type: 'person',
              name: 'Timothée Chalamet',
              overview: '',
              poster_path: null,
              vote_average: 0,
              vote_count: 0,
            },
            {
              id: 3,
              media_type: 'tv',
              name: 'Dune: Prophecy',
              overview: '',
              poster_path: null,
              first_air_date: '2024-11-17',
              vote_average: 7,
              vote_count: 5,
            },
          ],
        },
      },
    })

    const found = await searchCatalog('  dune ')

    expect(calledUrl(fetchMock).searchParams.get('q')).toBe('dune')
    expect(found.map((item) => [item.type, item.title])).toEqual([
      ['movie', 'Dune'],
      ['tv', 'Dune: Prophecy'],
    ])
  })

  it('lists a genre from /movies/:type/discover with the genre and page', async () => {
    const fetchMock = stubBackend({
      '/movies/tv/discover': {
        body: {
          page: 2,
          total_pages: 4,
          total_results: 80,
          results: [
            {
              id: 9,
              name: 'Stranger Things',
              overview: '',
              poster_path: null,
              first_air_date: '2016-07-15',
              vote_average: 8.6,
              vote_count: 1,
              genre_ids: [10765],
            },
          ],
        },
      },
    })

    const page = await getByGenre('tv', 10765, 2)

    const url = calledUrl(fetchMock)
    expect(url.pathname).toBe('/movies/tv/discover')
    expect(url.searchParams.get('genre')).toBe('10765')
    expect(url.searchParams.get('page')).toBe('2')
    expect(page).toMatchObject({ page: 2, totalPages: 4 })
    expect(page.results[0]).toMatchObject({
      type: 'tv',
      title: 'Stranger Things',
      genreIds: [10765],
    })
  })

  it('does not call the backend for a blank query', async () => {
    const fetchMock = stubBackend({})

    expect(await searchCatalog('   ')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports backend errors as CatalogError with the HTTP status', async () => {
    stubBackend({
      '/movies/movie/1': {
        status: 404,
        body: { error: { message: 'Not found', code: 'NOT_FOUND' } },
      },
    })

    await expect(getMediaDetail('movie', 1)).rejects.toBeInstanceOf(CatalogError)
    await expect(getMediaDetail('movie', 1)).rejects.toMatchObject({ status: 404 })
  })
})
