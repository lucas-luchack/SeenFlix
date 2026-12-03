import { BadGatewayError, InternalServerError } from "../errors/index.ts";
import { logger } from "../logger.ts";
import type { MovieType } from "../models/index.ts";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, " ").toLowerCase();
}

function getCache(key: string): unknown | undefined {
  const entry = cache.get(key);

  if (!entry) return undefined;

  if (Date.now() >= entry.expiresAt) {
    cache.delete(key);
    return undefined;
  }

  cache.delete(key);
  cache.set(key, entry);
  return entry.value;
}

function setCache(key: string, value: unknown): void {
  cache.delete(key);
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });

  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;

    if (oldestKey) {
      cache.delete(oldestKey);
    }
  }
}

async function getCachedTmdbResponse(
  path: string,
  params: Record<string, string>,
  cacheIdentifier: string,
): Promise<unknown> {
  const language = process.env.TMDB_LANGUAGE ?? "fr-FR";
  const key = `${language}:${cacheIdentifier}`;
  const cached = getCache(key);

  if (cached !== undefined) {
    logger.info({ event: "TMDB_CACHE", result: "HIT", key });
    return cached;
  }

  logger.info({ event: "TMDB_CACHE", result: "MISS", key });
  const result = await tmdbRequest(path, params);
  setCache(key, result);
  return result;
}

async function tmdbRequest(path: string, params: Record<string, string> = {}): Promise<unknown> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    throw new InternalServerError("TMDB_API_KEY is not configured", "TMDB_CONFIG_ERROR");
  }

  const url = new URL(`${TMDB_BASE_URL}${path}`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("language", process.env.TMDB_LANGUAGE ?? "fr-FR");

  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  let response: globalThis.Response;
  try {
    response = await fetch(url);
  } catch {
    throw new BadGatewayError("Unable to reach TMDB", "TMDB_UPSTREAM_ERROR");
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new InternalServerError("TMDB rejected the configured API key", "TMDB_AUTH_ERROR");
    }

    throw new BadGatewayError(`TMDB returned status ${response.status}`, "TMDB_UPSTREAM_ERROR");
  }

  try {
    return await response.json();
  } catch {
    throw new BadGatewayError("TMDB returned an invalid response", "TMDB_INVALID_RESPONSE");
  }
}

export function searchMulti(query: string): Promise<unknown> {
  return getCachedTmdbResponse(
    "/search/multi",
    { query: query.trim(), include_adult: "false" },
    `search:multi:${normalizeQuery(query)}`,
  );
}

export function searchMovies(query: string): Promise<unknown> {
  return getCachedTmdbResponse(
    "/search/movie",
    { query: query.trim(), include_adult: "false" },
    `search:movie:${normalizeQuery(query)}`,
  );
}

export function searchTvShows(query: string): Promise<unknown> {
  return getCachedTmdbResponse(
    "/search/tv",
    { query: query.trim() },
    `search:tv:${normalizeQuery(query)}`,
  );
}

export function getPopularMovies(page: number): Promise<unknown> {
  return getCachedTmdbResponse(
    "/movie/popular",
    { page: String(page) },
    `catalog:movie:popular:${page}`,
  );
}

export function getPopularTvShows(page: number): Promise<unknown> {
  return getCachedTmdbResponse("/tv/popular", { page: String(page) }, `catalog:tv:popular:${page}`);
}

export function getTopRatedMovies(page: number): Promise<unknown> {
  return getCachedTmdbResponse(
    "/movie/top_rated",
    { page: String(page) },
    `catalog:movie:top_rated:${page}`,
  );
}

export function getTopRatedTvShows(page: number): Promise<unknown> {
  return getCachedTmdbResponse(
    "/tv/top_rated",
    { page: String(page) },
    `catalog:tv:top_rated:${page}`,
  );
}

// Films ou séries d'un genre, les plus populaires d'abord (TMDB discover)
export function discoverByGenre(type: MovieType, genre: number, page: number): Promise<unknown> {
  return getCachedTmdbResponse(
    `/discover/${type}`,
    { with_genres: String(genre), page: String(page), sort_by: "popularity.desc" },
    `discover:${type}:${genre}:${page}`,
  );
}

export function getMediaDetails(type: MovieType, id: number): Promise<unknown> {
  return getCachedTmdbResponse(`/${type}/${id}`, {}, `detail:${type}:${id}`);
}
