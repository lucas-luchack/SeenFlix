import { z } from "zod";

export const searchQuerySchema = z.object({
  q: z
    .string({ error: "Query parameter 'q' is required" })
    .trim()
    .min(1, "Query parameter 'q' is required"),
});

export const catalogPageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export const discoverQuerySchema = z.object({
  genre: z.coerce
    .number({ error: "Query parameter 'genre' must be a positive integer" })
    .int("Query parameter 'genre' must be a positive integer")
    .positive("Query parameter 'genre' must be a positive integer"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export const mediaTypeSchema = z.enum(["movie", "tv"], {
  error: "Parameter 'type' must be 'movie' or 'tv'",
});

export const movieDetailsParamsSchema = z.object({
  type: z.enum(["movie", "tv"], {
    error: "Parameter 'type' must be 'movie' or 'tv'",
  }),
  id: z.coerce
    .number({ error: "Parameter 'id' must be a positive integer" })
    .int("Parameter 'id' must be a positive integer")
    .positive("Parameter 'id' must be a positive integer"),
});

export const putRatingSchema = z.object({
  rating: z
    .number({ error: "Field 'rating' must be an integer between 1 and 5" })
    .int("Field 'rating' must be an integer between 1 and 5")
    .min(1, "Field 'rating' must be an integer between 1 and 5")
    .max(5, "Field 'rating' must be an integer between 1 and 5"),
});

export type SearchQuery = z.output<typeof searchQuerySchema>;
export type CatalogPageQuery = z.output<typeof catalogPageQuerySchema>;
export type DiscoverQuery = z.output<typeof discoverQuerySchema>;
export type MovieDetailsParams = z.output<typeof movieDetailsParamsSchema>;
export type PutRatingInput = z.output<typeof putRatingSchema>;
