import { z } from "zod";

export const postFavoriteSchema = z.object({
  tmdbId: z.coerce.number().int().positive(),
  type: z.enum(["movie", "tv"]).default("movie"),
});

export const patchFavoriteSchema = z
  .object({
    rating: z.union([z.null(), z.coerce.number().int().min(1).max(5)]).optional(),
    comment: z.string().trim().max(500).nullable().optional(),
  })
  .refine((input) => input.rating !== undefined || input.comment !== undefined, {
    message: "At least one field must be provided",
  });

export const getFavoritesQuerySchema = z.object({
  type: z.enum(["movie", "tv"]).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  sortBy: z.enum(["createdAt"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export type PostFavoriteInput = z.infer<typeof postFavoriteSchema>;
export type PatchFavoriteInput = z.infer<typeof patchFavoriteSchema>;
export type GetFavoritesQuery = z.infer<typeof getFavoritesQuerySchema>;
