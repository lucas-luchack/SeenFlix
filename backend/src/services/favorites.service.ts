import { NotFoundError } from "../errors/index.ts";
import {
  addFavorite,
  getOrCreateContract,
  listFavorites,
  removeFavorite,
  updateFavoriteDetails,
  type FavoriteListOptions,
  type FavoriteUpdate,
  type Favorite,
  type FavoriteWithContractAndRating,
  type MovieType,
} from "../models/index.ts";

export function getFavoriteMovies(
  userId: string,
  options: FavoriteListOptions = {},
): Promise<FavoriteWithContractAndRating[]> {
  return listFavorites(userId, options);
}

export async function addMovieToFavorite(
  userId: string,
  tmdbId: number,
  type: MovieType,
): Promise<Favorite> {
  const contract = await getOrCreateContract(tmdbId, type);
  return addFavorite(userId, contract.id);
}

export async function removeMovieFromFavorite(userId: string, favoriteId: string): Promise<void> {
  if (!(await removeFavorite(userId, favoriteId))) {
    throw new NotFoundError("Favorite not found", "FAVORITE_NOT_FOUND");
  }
}

export async function updateMovieFavorite(
  userId: string,
  favoriteId: string,
  update: FavoriteUpdate,
): Promise<FavoriteWithContractAndRating> {
  const favorite = await updateFavoriteDetails(userId, favoriteId, update);
  if (!favorite) {
    throw new NotFoundError("Favorite not found", "FAVORITE_NOT_FOUND");
  }
  return favorite;
}
