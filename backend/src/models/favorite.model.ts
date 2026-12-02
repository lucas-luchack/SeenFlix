import type { Contract, Favorite, Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../prisma/client.ts";
import type { MovieType } from "./contract.model.ts";

export type { Favorite };
export type FavoriteWithContract = Favorite & { contract: Contract };
export type FavoriteWithContractAndRating = FavoriteWithContract & { rating: number | null };

export interface FavoriteListOptions {
  type?: MovieType;
  rating?: number;
  order?: "asc" | "desc";
}

export interface FavoriteUpdate {
  rating?: number | null;
  comment?: string | null;
}

export async function listFavorites(
  userId: string,
  options: FavoriteListOptions = {},
): Promise<FavoriteWithContractAndRating[]> {
  const matchingRatings =
    options.rating === undefined
      ? undefined
      : await prisma.rating.findMany({
          where: { userId, rating: options.rating },
          select: { contractId: true },
        });

  const where: Prisma.FavoriteWhereInput = { userId };
  if (options.type !== undefined) {
    where.contract = { type: options.type };
  }
  if (matchingRatings !== undefined) {
    where.contractId = {
      in: matchingRatings.map((matchingRating) => matchingRating.contractId),
    };
  }

  const favorites = await prisma.favorite.findMany({
    where,
    include: { contract: true },
    orderBy: { createdAt: options.order ?? "desc" },
  });

  if (!favorites.length) return [];

  const ratings = await prisma.rating.findMany({
    where: {
      userId,
      contractId: { in: favorites.map(({ contractId }) => contractId) },
    },
    select: { contractId: true, rating: true },
  });
  const ratingsByContract = new Map(ratings.map(({ contractId, rating }) => [contractId, rating]));

  return favorites.map((favorite) => {
    const rating = ratingsByContract.get(favorite.contractId) ?? null;
    return {
      id: favorite.id,
      userId: favorite.userId,
      contractId: favorite.contractId,
      comment: favorite.comment,
      createdAt: favorite.createdAt,
      updatedAt: favorite.updatedAt,
      contract: favorite.contract,
      rating,
    };
  });
}

export function findFavorite(userId: string, contractId: string): Promise<Favorite | null> {
  return prisma.favorite.findFirst({ where: { userId, contractId } });
}

export async function addFavorite(userId: string, contractId: string): Promise<Favorite> {
  return (
    (await findFavorite(userId, contractId)) ??
    prisma.favorite.create({ data: { userId, contractId } })
  );
}

export async function removeFavorite(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.favorite.deleteMany({ where: { id, userId } });
  return count > 0;
}

export function updateFavoriteDetails(
  userId: string,
  favoriteId: string,
  update: FavoriteUpdate,
): Promise<FavoriteWithContractAndRating | null> {
  return prisma.$transaction(async (transaction) => {
    const favorite = await transaction.favorite.findFirst({
      where: { id: favoriteId, userId },
    });
    if (!favorite) return null;

    if (update.comment !== undefined) {
      await transaction.favorite.update({
        where: { id: favorite.id },
        data: { comment: update.comment },
      });
    }

    if (update.rating !== undefined) {
      const existingRating = await transaction.rating.findFirst({
        where: { userId, contractId: favorite.contractId },
      });

      if (update.rating === null) {
        await transaction.rating.deleteMany({
          where: { userId, contractId: favorite.contractId },
        });
      } else if (existingRating) {
        await transaction.rating.update({
          where: { id: existingRating.id },
          data: { rating: update.rating },
        });
      } else {
        await transaction.rating.create({
          data: { userId, contractId: favorite.contractId, rating: update.rating },
        });
      }
    }

    const updatedFavorite = await transaction.favorite.findFirst({
      where: { id: favorite.id, userId },
      include: { contract: true },
    });
    if (!updatedFavorite) return null;

    const rating = await transaction.rating.findFirst({
      where: { userId, contractId: favorite.contractId },
      select: { rating: true },
    });

    return { ...updatedFavorite, rating: rating?.rating ?? null };
  });
}
