import { z } from "zod";

export const addPlaylistTrackSchema = z.object({
  trackId: z.number().int().positive(),
  expectedVersion: z.number().int().positive(),
});

export const reorderPlaylistTrackSchema = z.object({
  playlistTrackId: z.number().int().positive(),
  expectedVersion: z.number().int().positive(),
  prevTrackId: z.number().int().positive().nullable(),
  nextTrackId: z.number().int().positive().nullable(),
});

export const removePlaylistTrackSchema = z.object({
  playlistTrackId: z.number().int().positive(),
  expectedVersion: z.number().int().positive(),
});

export type AddPlaylistTrackDto = z.infer<typeof addPlaylistTrackSchema>;
export type ReorderPlaylistTrackDto = z.infer<typeof reorderPlaylistTrackSchema>;
export type RemovePlaylistTrackDto = z.infer<typeof removePlaylistTrackSchema>;