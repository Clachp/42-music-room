import { PlaylistAccessPolicy } from "../domain/PlaylistAccessPolicy";
import { PlaylistDomainError } from "../domain/PlaylistErrors";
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
      throw new PlaylistDomainError("PLAYLIST_NOT_FOUND", "Playlist not found");
    }

    const canRemove = PlaylistAccessPolicy.canRemoveOrReorderTrack({
      playlist,
      requesterId: input.requesterId,
    });
    if (!canRemove) {
      throw new PlaylistDomainError("FORBIDDEN", "You are not allowed to remove tracks from this playlist");
    }

    if (playlist.version !== input.expectedVersion) {
      throw new PlaylistDomainError("CONFLICT", "Playlist version is outdated");
    }

    const trackToRemove = playlist.tracks.find((t) => t.id === input.playlistTrackId);
    if (!trackToRemove) {
      throw new PlaylistDomainError("TRACK_NOT_FOUND", "Track not found in playlist");
    }

    const { newVersion } = await this.repository.removeTrack({
      playlistId: input.playlistId,
      playlistTrackId: input.playlistTrackId,
      expectedVersion: input.expectedVersion,
    });

    return { newVersion };
  }
}