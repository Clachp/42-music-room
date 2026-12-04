import { describe, expect, test } from "bun:test";
import { AddTrackToPlaylist } from "./AddTrackToPlaylist";
import type { IPlaylistRepository, PlaylistAggregate } from "./IPlaylistRepository";

function createFakeRepo(playlist: PlaylistAggregate | null): IPlaylistRepository & { lastAdd: unknown } {
  const repo = {
    lastAdd: null as unknown,
    async findById() {
      return playlist;
    },
    async addTrack(params: Parameters<IPlaylistRepository["addTrack"]>[0]) {
      repo.lastAdd = params;
      return { playlistTrackId: 99, newVersion: params.expectedVersion + 1 };
    },
    async updateTrackPosition() {
      return { newVersion: 1 };
    },
    async removeTrack() {
      return { newVersion: 1 };
    },
  };
  return repo;
}

const samplePlaylist: PlaylistAggregate = {
  id: 1,
  ownerId: "user-owner",
  visibility: "PRIVATE",
  editPolicy: "INVITED_ONLY",
  version: 2,
  members: [
    { userId: "user-viewer", role: "VIEWER" },
    { userId: "user-editor", role: "EDITOR" },
  ],
  tracks: [
    { id: 10, trackId: 100, position: 1000, addedById: "user-owner" },
    { id: 20, trackId: 200, position: 2000, addedById: "user-editor" },
  ],
};

describe("AddTrackToPlaylist", () => {
  test("throws FORBIDDEN when a VIEWER tries to add a track to an INVITED_ONLY playlist", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const addTrack = new AddTrackToPlaylist(repo);

    await expect(
      addTrack.execute({
        playlistId: 1,
        trackId: 300,
        requesterId: "user-viewer",
        expectedVersion: 2,
      })
    ).rejects.toThrow("You are not allowed to add tracks to this playlist");
  });

  test("throws DUPLICATE_TRACK when trackId is already in the playlist", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const addTrack = new AddTrackToPlaylist(repo);

    await expect(
      addTrack.execute({
        playlistId: 1,
        trackId: 200, // Already present
        requesterId: "user-editor",
        expectedVersion: 2,
      })
    ).rejects.toThrow("Track is already in the playlist");
  });

  test("throws CONFLICT when expectedVersion is stale", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const addTrack = new AddTrackToPlaylist(repo);

    await expect(
      addTrack.execute({
        playlistId: 1,
        trackId: 300,
        requesterId: "user-editor",
        expectedVersion: 1,
      })
    ).rejects.toThrow("Playlist version is outdated");
  });

  test("appends track at next fractional position (3000) when requester is EDITOR", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const addTrack = new AddTrackToPlaylist(repo);

    const result = await addTrack.execute({
      playlistId: 1,
      trackId: 300,
      requesterId: "user-editor",
      expectedVersion: 2,
    });

    expect(result).toEqual({ playlistTrackId: 99, position: 3000, newVersion: 3 });
    expect(repo.lastAdd).toEqual({
      playlistId: 1,
      trackId: 300,
      addedById: "user-editor",
      position: 3000,
      expectedVersion: 2,
    });
  });
});