import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";

import { BadGatewayError, InternalServerError } from "../src/errors/index.ts";
import {
  getMediaDetails,
  getPopularMovies,
  getPopularTvShows,
  getTopRatedMovies,
  getTopRatedTvShows,
  searchMovies,
  searchMulti,
  searchTvShows,
} from "../src/services/movie.service.ts";

const originalFetch = globalThis.fetch;
const originalLog = console.log;
const originalDateNow = Date.now;

let responses: Response[];
let requestUrls: URL[];
let fetchError: Error | undefined;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  responses = [];
  requestUrls = [];
  fetchError = undefined;

  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, _init?: RequestInit) => {
      requestUrls.push(new URL(input instanceof Request ? input.url : String(input)));
      if (fetchError) throw fetchError;

      const response = responses.shift();
      if (!response) throw new Error("No mocked TMDB response configured");
      return response;
    },
    { preconnect: originalFetch.preconnect },
  );
  console.log = () => {};
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  console.log = originalLog;
  Date.now = originalDateNow;
});

describe("movie service", () => {
  test("builds a search request and reuses cached results for normalized queries", async () => {
    const query = `Cache Test ${randomUUID()}`;
    const result = { results: [{ id: 42, title: "Example" }] };
    responses.push(jsonResponse(result));

    const first = await searchMulti(`  ${query}  `);
    const second = await searchMulti(query.toLowerCase());

    expect(first).toEqual(result);
    expect(second).toEqual(result);
    expect(requestUrls).toHaveLength(1);
    expect(requestUrls[0].pathname).toBe("/3/search/multi");
    expect(requestUrls[0].searchParams.get("query")).toBe(query);
    expect(requestUrls[0].searchParams.get("include_adult")).toBe("false");
    expect(requestUrls[0].searchParams.get("api_key")).toBe("test-tmdb-api-key");
    expect(requestUrls[0].searchParams.get("language")).toBe("fr-FR");
  });

  test("requests movie and TV details from their respective endpoints", async () => {
    responses.push(jsonResponse({ id: 42 }), jsonResponse({ id: 42 }));

    await getMediaDetails("movie", 42);
    await getMediaDetails("tv", 42);

    expect(requestUrls.map((url) => url.pathname)).toEqual(["/3/movie/42", "/3/tv/42"]);
  });

  test("uses distinct TMDB endpoints for search and catalog functions", async () => {
    const query = `endpoint-test-${randomUUID()}`;
    const page = 3;
    responses.push(...Array.from({ length: 7 }, () => jsonResponse({ results: [] })));

    await searchMulti(query);
    await searchMovies(query);
    await searchTvShows(query);
    await getPopularMovies(page);
    await getPopularTvShows(page);
    await getTopRatedMovies(page);
    await getTopRatedTvShows(page);

    expect(requestUrls.map((url) => url.pathname)).toEqual([
      "/3/search/multi",
      "/3/search/movie",
      "/3/search/tv",
      "/3/movie/popular",
      "/3/tv/popular",
      "/3/movie/top_rated",
      "/3/tv/top_rated",
    ]);
    expect(requestUrls.slice(3).map((url) => url.searchParams.get("page"))).toEqual([
      String(page),
      String(page),
      String(page),
      String(page),
    ]);
    expect(requestUrls[1].searchParams.get("include_adult")).toBe("false");
    expect(requestUrls[2].searchParams.has("include_adult")).toBe(false);
  });

  test("fetches a new result after the cache TTL expires", async () => {
    const query = `ttl-${randomUUID()}`;
    let now = Date.now();
    Date.now = () => now;
    responses.push(jsonResponse({ version: 1 }), jsonResponse({ version: 2 }));

    const first = await searchMulti(query);
    now += 10 * 60 * 1000;
    const second = await searchMulti(query);

    expect(first).toEqual({ version: 1 });
    expect(second).toEqual({ version: 2 });
    expect(requestUrls).toHaveLength(2);
  });

  test("evicts the least recently used entry when the cache is full", async () => {
    const prefix = `lru-${randomUUID()}`;
    const queries = Array.from({ length: 100 }, (_, index) => `${prefix}-${index}`);
    const overflowQuery = `${prefix}-overflow`;
    responses.push(...Array.from({ length: 102 }, () => jsonResponse({ ok: true })));

    for (const query of queries) await searchMulti(query);
    await searchMulti(queries[0]);
    await searchMulti(overflowQuery);
    await searchMulti(queries[0]);
    expect(requestUrls).toHaveLength(101);

    await searchMulti(queries[1]);
    expect(requestUrls).toHaveLength(102);
  });

  test("maps upstream failures and does not cache failed requests", async () => {
    const query = `failure-${randomUUID()}`;
    fetchError = new Error("network unavailable");

    await expect(searchMulti(query)).rejects.toBeInstanceOf(BadGatewayError);

    fetchError = undefined;
    responses.push(jsonResponse({ results: [] }));
    await searchMulti(query);
    expect(requestUrls).toHaveLength(2);
  });

  test("maps a rejected TMDB API key to the configured auth error", async () => {
    responses.push(jsonResponse({ status_message: "Invalid API key" }, 401));

    await expect(searchMulti(`auth-${randomUUID()}`)).rejects.toBeInstanceOf(InternalServerError);
  });
});
