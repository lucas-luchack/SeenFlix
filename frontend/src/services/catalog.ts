// Accès aux données du catalogue, uniquement via le backend (proxy TMDB).
//
// Le backend renvoie les réponses TMDB telles quelles ; ce module les normalise en modèle interne.
// Les vues ne doivent jamais appeler TMDB directement : la clé API ne doit pas être dans le bundle.

import { ApiError } from './api-errors'
import { apiRequest } from './http'

export type MediaType = 'movie' | 'tv'

// Modèle interne, identique quel que soit le média (film ou série)
export type CatalogItem = {
  tmdbId: number
  type: MediaType
  title: string
  overview: string
  posterPath: string | null
  releaseDate: string | null
  rating: number
  voteCount: number
  genreIds: number[]
}

export type Genre = { id: number; name: string }

// Fiche détaillée : la durée n'existe que pour les films
export type MediaDetail = CatalogItem & {
  runtime: number | null
  genres: Genre[]
}

export type CatalogPage = {
  page: number
  totalPages: number
  totalResults: number
  results: CatalogItem[]
}

// Formes brutes renvoyées par TMDB (uniquement les champs utilisés)
type TmdbMovieListItem = {
  id: number
  title: string
  overview: string
  poster_path: string | null
  release_date: string | null
  vote_average: number
  vote_count: number
  genre_ids?: number[]
}

type TmdbTvListItem = {
  id: number
  name: string
  overview: string
  poster_path: string | null
  first_air_date: string | null
  vote_average: number
  vote_count: number
  genre_ids?: number[]
}

type TmdbMovieDetail = Omit<TmdbMovieListItem, 'genre_ids'> & {
  runtime: number | null
  genres: Genre[]
}

type TmdbTvDetail = Omit<TmdbTvListItem, 'genre_ids'> & {
  genres: Genre[]
}

type TmdbPage<T> = {
  page: number
  total_pages: number
  total_results: number
  results: T[]
}

// Résultat de /movies/search : réponse « multi » de TMDB (films, séries, personnes)
type TmdbMultiItem = (TmdbMovieListItem | TmdbTvListItem) & { media_type?: string }

export type PosterSize = 'w185' | 'w342' | 'w500' | 'w780'

// URL d'affichage d'une affiche TMDB (null si l'API n'en fournit pas)
export function posterUrl(posterPath: string | null, size: PosterSize = 'w342'): string | null {
  return posterPath ? `https://image.tmdb.org/t/p/${size}${posterPath}` : null
}

export class CatalogError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message)
    this.name = 'CatalogError'
  }
}

// --- Normalisation : forme TMDB -> modèle interne ---

function movieToItem(raw: TmdbMovieListItem): CatalogItem {
  return {
    tmdbId: raw.id,
    type: 'movie',
    title: raw.title,
    overview: raw.overview,
    posterPath: raw.poster_path,
    releaseDate: raw.release_date,
    rating: raw.vote_average,
    voteCount: raw.vote_count,
    genreIds: raw.genre_ids ?? [],
  }
}

function tvToItem(raw: TmdbTvListItem): CatalogItem {
  return {
    tmdbId: raw.id,
    type: 'tv',
    title: raw.name,
    overview: raw.overview,
    posterPath: raw.poster_path,
    releaseDate: raw.first_air_date,
    rating: raw.vote_average,
    voteCount: raw.vote_count,
    genreIds: raw.genre_ids ?? [],
  }
}

function toPage<T>(raw: TmdbPage<T>, map: (item: T) => CatalogItem): CatalogPage {
  return {
    page: raw.page,
    totalPages: raw.total_pages,
    totalResults: raw.total_results,
    results: raw.results.map(map),
  }
}

function toMediaDetail(item: CatalogItem, runtime: number | null, genres: Genre[]): MediaDetail {
  return { ...item, genreIds: genres.map((g) => g.id), runtime, genres }
}

// Genres de films TMDB (liste fixe côté TMDB). Sert à afficher le nom des genres à partir des ids.
export const MOVIE_GENRES: Genre[] = [
  { id: 28, name: 'Action' },
  { id: 12, name: 'Aventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comédie' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentaire' },
  { id: 18, name: 'Drame' },
  { id: 10751, name: 'Familial' },
  { id: 14, name: 'Fantastique' },
  { id: 36, name: 'Histoire' },
  { id: 27, name: 'Horreur' },
  { id: 10402, name: 'Musique' },
  { id: 9648, name: 'Mystère' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Science-Fiction' },
  { id: 10770, name: 'Téléfilm' },
  { id: 53, name: 'Thriller' },
  { id: 10752, name: 'Guerre' },
  { id: 37, name: 'Western' },
]

// Genres de séries TMDB (distincts de ceux des films, ex. 10759 « Action & Aventure »).
export const TV_GENRES: Genre[] = [
  { id: 10759, name: 'Action & Aventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comédie' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentaire' },
  { id: 18, name: 'Drame' },
  { id: 10751, name: 'Familial' },
  { id: 10762, name: 'Enfants' },
  { id: 9648, name: 'Mystère' },
  { id: 10763, name: 'Actualités' },
  { id: 10764, name: 'Télé-réalité' },
  { id: 10765, name: 'Science-Fiction & Fantastique' },
  { id: 10766, name: 'Feuilleton' },
  { id: 10767, name: 'Talk-show' },
  { id: 10768, name: 'Guerre & Politique' },
  { id: 37, name: 'Western' },
]

// Genres d'un élément de liste, résolus en noms (les ids inconnus sont ignorés)
export function genresOf(item: CatalogItem): Genre[] {
  const known = item.type === 'movie' ? MOVIE_GENRES : TV_GENRES
  return item.genreIds
    .map((id) => known.find((g) => g.id === id))
    .filter((g): g is Genre => g !== undefined)
}

// --- Appels au backend ---

async function fetchJson<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  try {
    return await apiRequest<T>(path, { query: params })
  } catch (error) {
    if (error instanceof ApiError) {
      throw new CatalogError(`Requête échouée : ${error.status}`, error.status)
    }
    throw error
  }
}

// Fiche détaillée d'un film ou d'une série (GET /movies/:type/:id)
export async function getMediaDetail(type: MediaType, tmdbId: number): Promise<MediaDetail> {
  if (type === 'movie') {
    const raw = await fetchJson<TmdbMovieDetail>(`/movies/movie/${tmdbId}`)
    return toMediaDetail(movieToItem({ ...raw, genre_ids: [] }), raw.runtime, raw.genres)
  }
  const raw = await fetchJson<TmdbTvDetail>(`/movies/tv/${tmdbId}`)
  return toMediaDetail(tvToItem({ ...raw, genre_ids: [] }), null, raw.genres)
}

// Liste paginée des films ou séries populaires (GET /movies/:type/popular)
export function getPopular(type: MediaType, page = 1): Promise<CatalogPage> {
  return getList(type, 'popular', page)
}

// Liste paginée des films ou séries les mieux notés (GET /movies/:type/top-rated)
export function getTopRated(type: MediaType, page = 1): Promise<CatalogPage> {
  return getList(type, 'top-rated', page)
}

// Films ou séries d'un genre, les plus populaires d'abord (GET /movies/:type/discover?genre=)
export async function getByGenre(type: MediaType, genreId: number, page = 1): Promise<CatalogPage> {
  const params = { genre: String(genreId), page: String(page) }
  if (type === 'movie') {
    return toPage(
      await fetchJson<TmdbPage<TmdbMovieListItem>>('/movies/movie/discover', params),
      movieToItem,
    )
  }
  return toPage(await fetchJson<TmdbPage<TmdbTvListItem>>('/movies/tv/discover', params), tvToItem)
}

async function getList(
  type: MediaType,
  list: 'popular' | 'top-rated',
  page: number,
): Promise<CatalogPage> {
  const params = { page: String(page) }
  if (type === 'movie') {
    return toPage(
      await fetchJson<TmdbPage<TmdbMovieListItem>>(`/movies/movie/${list}`, params),
      movieToItem,
    )
  }
  return toPage(await fetchJson<TmdbPage<TmdbTvListItem>>(`/movies/tv/${list}`, params), tvToItem)
}

// Recherche par titre (GET /movies/search) : films et séries, les personnes sont ignorées
export async function searchCatalog(query: string): Promise<CatalogItem[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const raw = await fetchJson<TmdbPage<TmdbMultiItem>>('/movies/search', { q: trimmed })
  return raw.results.map(multiToItem).filter((item): item is CatalogItem => item !== null)
}

function multiToItem(raw: TmdbMultiItem): CatalogItem | null {
  if (raw.media_type === 'movie' && 'title' in raw) return movieToItem(raw)
  if (raw.media_type === 'tv' && 'name' in raw) return tvToItem(raw)
  return null
}
