import { requireAuth } from "@middlewares/auth.middleware";
import { postFavoriteSchema } from "@schemas/profile.schema";
import {
  addMovieToFavorite,
  getFavoriteMovies,
  removeMovieFromFavorite,
} from "@services/favorites.service";
import { getUserRatings } from "@services/ratings.service";
import { getWatchedMovies } from "@services/watched.service";
import { Router } from "express";

export const profileRouter: Router = Router();

profileRouter.use(requireAuth);

profileRouter.get("/", async (req, res) => {
  res.status(200).json(req.user);
});

profileRouter.get("/favorites", async (req, res) => {
  res.status(200).json(await getFavoriteMovies(req.user!.id));
});

profileRouter.post("/favorites", async (req, res) => {
  const { tmdbId, type } = postFavoriteSchema.parse(req.body);
  res.status(201).json(await addMovieToFavorite(req.user!.id, tmdbId, type));
});

profileRouter.delete("/favorites/:id", async (req, res) => {
  await removeMovieFromFavorite(req.user!.id, req.params.id);
  res.status(204).end();
});

profileRouter.get("/watched", async (req, res) => {
  res.status(200).json(await getWatchedMovies(req.user!.id));
});

profileRouter.get("/ratings", async (req, res) => {
  res.status(200).json(await getUserRatings(req.user!.id));
});
