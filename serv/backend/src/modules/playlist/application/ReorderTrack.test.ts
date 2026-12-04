import { describe, expect, test } from "bun:test";
import { ReorderTrack } from "./ReorderTrack";
import type { IPlaylistRepository, PlaylistAggregate } from "./IPlaylistRepository";

function createFakeRepo(playlist: PlaylistAggregate | null): IPlaylistRepository & { lastUpdate: unknown } {
  const repo = {
    lastUpdate: null as unknown,
    async findById() {
      return playlist;
    },
    async addTrack() {
      return { playlistTrackId: 1, newVersion: 1 };
    },
    async updateTrackPosition(params: Parameters<IPlaylistRepository["updateTrackPosition"]>[0]) {
      repo.lastUpdate = params;
      return { newVersion: params.expectedVersion + 1 };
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
  visibility: "PUBLIC",
  editPolicy: "EVERYONE",
  version: 3,
  members: [{ userId: "user-editor", role: "EDITOR" }],
  tracks: [
    { id: 10, trackId: 100, position: 1000, addedById: "user-owner" },
    { id: 20, trackId: 200, position: 2000, addedById: "user-editor" },
    { id: 30, trackId: 300, position: 3000, addedById: "user-editor" },
  ],
};

describe("ReorderTrack", () => {
  test("throws NOT_FOUND when playlist does not exist", async () => {
    const repo = createFakeRepo(null);
    const reorder = new ReorderTrack(repo);

    await expect(
      reorder.execute({
        playlistId: 999,
        playlistTrackId: 30,
        requesterId: "user-owner",
        expectedVersion: 3,
        prevTrackId: 10,
        nextTrackId: 20,
      })
    ).rejects.toThrow("Playlist not found");
  });

  test("throws FORBIDDEN when an EDITOR tries to reorder a track", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const reorder = new ReorderTrack(repo);

    await expect(
      reorder.execute({
        playlistId: 1,
        playlistTrackId: 30,
        requesterId: "user-editor",
        expectedVersion: 3,
        prevTrackId: 10,
        nextTrackId: 20,
      })
    ).rejects.toThrow("You are not allowed to reorder tracks in this playlist");
  });

  test("throws CONFLICT when expectedVersion does not match current playlist version", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const reorder = new ReorderTrack(repo);

    await expect(
      reorder.execute({
        playlistId: 1,
        playlistTrackId: 30,
        requesterId: "user-owner",
        expectedVersion: 2,
        prevTrackId: 10,
        nextTrackId: 20,
      })
    ).rejects.toThrow("Playlist version is outdated");
  });

  test("reorders track between two neighbors and increments version when requester is OWNER", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const reorder = new ReorderTrack(repo);

    const result = await reorder.execute({
      playlistId: 1,
      playlistTrackId: 30,
      requesterId: "user-owner",
      expectedVersion: 3,
      prevTrackId: 10,
      nextTrackId: 20,
    });

    expect(result).toEqual({ newPosition: 1500, newVersion: 4 });
    expect(repo.lastUpdate).toEqual({
      playlistId: 1,
      playlistTrackId: 30,
      newPosition: 1500,
      expectedVersion: 3,
      needsRebalance: false,
    });
  });
});