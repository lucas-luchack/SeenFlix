import { afterEach, describe, expect, test } from "bun:test";

import request from "supertest";

import { createApp } from "../src/app.ts";

const originalFetch = globalThis.fetch;
const requestedPaths: string[] = [];

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedPaths.length = 0;
});

describe("movie catalog routes", () => {
  test("routes searches and paginated movie and TV lists to TMDB", async () => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        requestedPaths.push(url.pathname);
        return Response.json({ path: url.pathname, page: url.searchParams.get("page") });
      },
      { preconnect: originalFetch.preconnect },
    );

    const app = createApp({ corsOrigins: [] });
    const paths = [
      ["/movies/search?q=matrix-alias", "/3/search/multi"],
      ["/movies/search/multi?q=matrix-multi", "/3/search/multi"],
      ["/movies/search/movie?q=matrix-movie", "/3/search/movie"],
      ["/movies/search/tv?q=matrix-tv", "/3/search/tv"],
      ["/movies/movie/popular?page=2", "/3/movie/popular"],
      ["/movies/tv/popular?page=2", "/3/tv/popular"],
      ["/movies/movie/top-rated?page=2", "/3/movie/top_rated"],
      ["/movies/tv/top-rated?page=2", "/3/tv/top_rated"],
    ];

    for (const [route, tmdbPath] of paths) {
      const response = await request(app).get(route);
      expect(response.status).toBe(200);
      expect(response.body.path).toBe(tmdbPath);
      if (route.includes("popular") || route.includes("top-rated")) {
        expect(response.body.page).toBe("2");
      }
    }

    expect(requestedPaths).toEqual(paths.map(([, tmdbPath]) => tmdbPath));
  });

  test("routes genre discovery to TMDB with the genre and page", async () => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        return Response.json({
          path: url.pathname,
          genre: url.searchParams.get("with_genres"),
          page: url.searchParams.get("page"),
        });
      },
      { preconnect: originalFetch.preconnect },
    );
    const app = createApp({ corsOrigins: [] });

    const horror = await request(app).get("/movies/movie/discover?genre=27&page=3");
    expect(horror.status).toBe(200);
    expect(horror.body).toMatchObject({ path: "/3/discover/movie", genre: "27", page: "3" });

    const sciFi = await request(app).get("/movies/tv/discover?genre=10765");
    expect(sciFi.body).toMatchObject({ path: "/3/discover/tv", genre: "10765", page: "1" });

    const badGenre = await request(app).get("/movies/movie/discover?genre=abc");
    expect(badGenre.status).toBe(422);

    const badType = await request(app).get("/movies/book/discover?genre=27");
    expect(badType.status).toBe(422);
  });

  test("defaults catalog requests to the first page", async () => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        return Response.json({ page: url.searchParams.get("page") });
      },
      { preconnect: originalFetch.preconnect },
    );

    const response = await request(createApp({ corsOrigins: [] })).get("/movies/movie/popular");

    expect(response.status).toBe(200);
    expect(response.body.page).toBe("1");
  });
});
