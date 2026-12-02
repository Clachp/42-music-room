import { PlaylistAccessPolicy } from "../domain/PlaylistAccessPolicy";
import { TrackPositionCalculator } from "../domain/TrackPositionCalculator";
import type { IPlaylistRepository } from "./IPlaylistRepository";

export type ReorderTrackInput = {
  playlistId: number;
  playlistTrackId: number;
  requesterId: string;
  expectedVersion: number;
  prevTrackId: number | null;
  nextTrackId: number | null;
};

export type ReorderTrackOutput = {
  newPosition: number;
  newVersion: number;
};

export class ReorderTrack {
  constructor(private readonly repository: IPlaylistRepository) {}

  async execute(input: ReorderTrackInput): Promise<ReorderTrackOutput> {
    const playlist = await this.repository.findById(input.playlistId);
    if (!playlist) {
      throw new Error("NOT_FOUND");
    }

    const canReorder = PlaylistAccessPolicy.canRemoveOrReorderTrack({
      playlist,
      requesterId: input.requesterId,
    });
    if (!canReorder) {
      throw new Error("FORBIDDEN");
    }

    if (playlist.version !== input.expectedVersion) {
      throw new Error("CONFLICT");
    }

    const trackToMove = playlist.tracks.find((t) => t.id === input.playlistTrackId);
    if (!trackToMove) {
      throw new Error("TRACK_NOT_FOUND");
    }

    const prevTrack =
      input.prevTrackId !== null
        ? playlist.tracks.find((t) => t.id === input.prevTrackId) ?? null
        : null;
    const nextTrack =
      input.nextTrackId !== null
        ? playlist.tracks.find((t) => t.id === input.nextTrackId) ?? null
        : null;

    const { position, needsRebalance } = TrackPositionCalculator.computeMovePosition({
      prevPosition: prevTrack ? prevTrack.position : null,
      nextPosition: nextTrack ? nextTrack.position : null,
    });

    const { newVersion } = await this.repository.updateTrackPosition({
      playlistId: input.playlistId,
      playlistTrackId: input.playlistTrackId,
      newPosition: position,
      expectedVersion: input.expectedVersion,
      needsRebalance,
    });

    return { newPosition: position, newVersion };
  }
}