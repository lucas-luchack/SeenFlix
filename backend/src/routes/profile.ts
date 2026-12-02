import { requireAuth } from "@middlewares/auth.middleware";
import {
  getFavoritesQuerySchema,
  patchFavoriteSchema,
  postFavoriteSchema,
} from "@schemas/profile.schema";
import {
  addMovieToFavorite,
  getFavoriteMovies,
  removeMovieFromFavorite,
  updateMovieFavorite,
} from "@services/favorites.service";
import { Router } from "express";

export const profileRouter: Router = Router();

profileRouter.use(requireAuth);

profileRouter.get("/favorites", async (req, res) => {
  const filters = getFavoritesQuerySchema.parse(req.query);
  res.status(200).json(await getFavoriteMovies(req.user!.id, filters));
});

profileRouter.post("/favorites", async (req, res) => {
  const { tmdbId, type } = postFavoriteSchema.parse(req.body);
  res.status(201).json(await addMovieToFavorite(req.user!.id, tmdbId, type));
});

profileRouter.delete("/favorites/:id", async (req, res) => {
  await removeMovieFromFavorite(req.user!.id, req.params.id);
  res.status(204).end();
});

profileRouter.patch("/favorites/:id", async (req, res) => {
  const update = patchFavoriteSchema.parse(req.body);
  res.status(200).json(await updateMovieFavorite(req.user!.id, req.params.id, update));
});
