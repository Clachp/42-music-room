import { PlaylistAccessPolicy } from "../domain/PlaylistAccessPolicy";
import type { IPlaylistRepository } from "./IPlaylistRepository";

export type RemoveTrackInput = {
  playlistId: number;
  playlistTrackId: number;
  requesterId: string;
  expectedVersion: number;
};

export type RemoveTrackOutput = {
  newVersion: number;
};

export class RemoveTrack {
  constructor(private readonly repository: IPlaylistRepository) {}

  async execute(input: RemoveTrackInput): Promise<RemoveTrackOutput> {
    const playlist = await this.repository.findById(input.playlistId);
    if (!playlist) {
      throw new Error("NOT_FOUND");
    }

    const canRemove = PlaylistAccessPolicy.canRemoveOrReorderTrack({
      playlist,
      requesterId: input.requesterId,
    });
    if (!canRemove) {
      throw new Error("FORBIDDEN");
    }

    if (playlist.version !== input.expectedVersion) {
      throw new Error("CONFLICT");
    }

    const trackToRemove = playlist.tracks.find((t) => t.id === input.playlistTrackId);
    if (!trackToRemove) {
      throw new Error("TRACK_NOT_FOUND");
    }

    const { newVersion } = await this.repository.removeTrack({
      playlistId: input.playlistId,
      playlistTrackId: input.playlistTrackId,
      expectedVersion: input.expectedVersion,
    });

    return { newVersion };
  }
}