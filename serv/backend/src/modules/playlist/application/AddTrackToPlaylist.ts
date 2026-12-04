import { PlaylistAccessPolicy } from "../domain/PlaylistAccessPolicy";
import { TrackPositionCalculator } from "../domain/TrackPositionCalculator";
import type { IPlaylistRepository } from "./IPlaylistRepository";

export type AddTrackInput = {
  playlistId: number;
  trackId: number;
  requesterId: string;
  expectedVersion: number;
};

export type AddTrackOutput = {
  playlistTrackId: number;
  position: number;
  newVersion: number;
};

export class AddTrackToPlaylist {
  constructor(private readonly repository: IPlaylistRepository) {}

  async execute(input: AddTrackInput): Promise<AddTrackOutput> {
    const playlist = await this.repository.findById(input.playlistId);
    if (!playlist) {
      throw new Error("NOT_FOUND");
    }

    const canAdd = PlaylistAccessPolicy.canAddTrack({
      playlist,
      requesterId: input.requesterId,
    });
    if (!canAdd) {
      throw new Error("FORBIDDEN");
    }

    if (playlist.version !== input.expectedVersion) {
      throw new Error("CONFLICT");
    }

    const isDuplicate = playlist.tracks.some((t) => t.trackId === input.trackId);
    if (isDuplicate) {
      throw new Error("DUPLICATE_TRACK");
    }

    const position = TrackPositionCalculator.computeAppendPosition(
      playlist.tracks.map((t) => t.position)
    );

    const { playlistTrackId, newVersion } = await this.repository.addTrack({
      playlistId: input.playlistId,
      trackId: input.trackId,
      addedById: input.requesterId,
      position,
      expectedVersion: input.expectedVersion,
    });

    return { playlistTrackId, position, newVersion };
  }
}   