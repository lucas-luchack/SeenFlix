import { Router } from "express";

import { requireAuth } from "../middlewares/auth.middleware.ts";
import { validateRequest } from "../middlewares/validate-request.middleware.ts";
import {
  discoverQuerySchema,
  mediaTypeSchema,
  movieDetailsParamsSchema,
  putRatingSchema,
  searchQuerySchema,
  catalogPageQuerySchema,
} from "../schemas/movie.schema.ts";
import {
  discoverByGenre,
  getMediaDetails,
  getPopularMovies,
  getPopularTvShows,
  getTopRatedMovies,
  getTopRatedTvShows,
  searchMovies,
  searchMulti,
  searchTvShows,
} from "../services/movie.service.ts";
import { deleteRating, getUserRating, rateMovie } from "../services/ratings.service.ts";
import { isWatched, markAsWatched, unmarkAsWatched } from "../services/watched.service.ts";

export const moviesRouter = Router();

const validateMovieParams = validateRequest("params", movieDetailsParamsSchema);

moviesRouter.get(
  "/search/multi",
  validateRequest("query", searchQuerySchema),
  async (_req, res) => {
    const result = await searchMulti(res.locals.validated.q);
    res.json(result);
  },
);

// Keep the original URL as an alias for multi-search clients.
moviesRouter.get("/search", validateRequest("query", searchQuerySchema), async (_req, res) => {
  res.json(await searchMulti(res.locals.validated.q));
});

moviesRouter.get(
  "/search/movie",
  validateRequest("query", searchQuerySchema),
  async (_req, res) => {
    res.json(await searchMovies(res.locals.validated.q));
  },
);

moviesRouter.get("/search/tv", validateRequest("query", searchQuerySchema), async (_req, res) => {
  res.json(await searchTvShows(res.locals.validated.q));
});

const validateCatalogPage = validateRequest("query", catalogPageQuerySchema);

moviesRouter.get("/movie/popular", validateCatalogPage, async (_req, res) => {
  res.json(await getPopularMovies(res.locals.validated.page));
});

moviesRouter.get("/tv/popular", validateCatalogPage, async (_req, res) => {
  res.json(await getPopularTvShows(res.locals.validated.page));
});

moviesRouter.get("/movie/top-rated", validateCatalogPage, async (_req, res) => {
  res.json(await getTopRatedMovies(res.locals.validated.page));
});

moviesRouter.get("/tv/top-rated", validateCatalogPage, async (_req, res) => {
  res.json(await getTopRatedTvShows(res.locals.validated.page));
});

moviesRouter.get(
  "/:type/discover",
  validateRequest("query", discoverQuerySchema),
  async (req, res) => {
    const type = mediaTypeSchema.parse(req.params.type);
    const { genre, page } = res.locals.validated;
    res.json(await discoverByGenre(type, genre, page));
  },
);

moviesRouter.get("/:type/:id", validateMovieParams, async (_req, res) => {
  const { type, id } = res.locals.validated;
  const result = await getMediaDetails(type, id);
  res.json(result);
});

// Watched status

moviesRouter.put("/:type/:id/watched", requireAuth, validateMovieParams, async (req, res) => {
  const { type, id } = res.locals.validated;
  res.status(200).json(await markAsWatched(req.user!.id, id, type));
});

moviesRouter.get("/:type/:id/watched", requireAuth, validateMovieParams, async (req, res) => {
  const { type, id } = res.locals.validated;
  res.status(200).json({ watched: await isWatched(req.user!.id, id, type) });
});

moviesRouter.delete("/:type/:id/watched", requireAuth, validateMovieParams, async (req, res) => {
  const { type, id } = res.locals.validated;
  await unmarkAsWatched(req.user!.id, id, type);
  res.status(204).end();
});

// Rating

moviesRouter.put("/:type/:id/rating", requireAuth, validateMovieParams, async (req, res) => {
  const { type, id } = res.locals.validated;
  const { rating } = putRatingSchema.parse(req.body);
  res.status(200).json(await rateMovie(req.user!.id, id, type, rating));
});

moviesRouter.get("/:type/:id/rating", requireAuth, validateMovieParams, async (req, res) => {
  const { type, id } = res.locals.validated;
  res.status(200).json({ rating: (await getUserRating(req.user!.id, id, type))?.rating ?? null });
});

moviesRouter.delete("/:type/:id/rating", requireAuth, validateMovieParams, async (req, res) => {
  const { type, id } = res.locals.validated;
  await deleteRating(req.user!.id, id, type);
  res.status(204).end();
});
