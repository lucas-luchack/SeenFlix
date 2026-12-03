# backend

To install dependencies:

```bash
bun install
```

To run:

```bash
bun run index.ts
```

To type check:

```bash
bun check
```

## TMDB search and catalog

Movie and TV search endpoints:

- `GET /movies/search?q=...` — multi-search (kept as a compatibility alias)
- `GET /movies/search/multi?q=...`
- `GET /movies/search/movie?q=...`
- `GET /movies/search/tv?q=...`

Paginated catalog endpoints accept `page` from 1 to 500 (defaults to 1):

- `GET /movies/movie/popular?page=1`
- `GET /movies/tv/popular?page=1`
- `GET /movies/movie/top-rated?page=1`
- `GET /movies/tv/top-rated?page=1`

This project was created using `bun init` in bun v1.4.3. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.
