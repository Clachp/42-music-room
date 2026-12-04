import { describe, expect, test } from "bun:test";
import { RemoveTrack } from "./RemoveTrack";
import type { IPlaylistRepository, PlaylistAggregate } from "./IPlaylistRepository";

function createFakeRepo(playlist: PlaylistAggregate | null): IPlaylistRepository & { lastRemove: unknown } {
  const repo = {
    lastRemove: null as unknown,
    async findById() {
      return playlist;
    },
    async addTrack() {
      return { playlistTrackId: 1, newVersion: 1 };
    },
    async updateTrackPosition() {
      return { newVersion: 1 };
    },
    async removeTrack(params: Parameters<IPlaylistRepository["removeTrack"]>[0]) {
      repo.lastRemove = params;
      return { newVersion: params.expectedVersion + 1 };
    },
  };
  return repo;
}

const samplePlaylist: PlaylistAggregate = {
  id: 1,
  ownerId: "user-owner",
  visibility: "PUBLIC",
  editPolicy: "EVERYONE",
  version: 5,
  members: [{ userId: "user-editor", role: "EDITOR" }],
  tracks: [{ id: 10, trackId: 100, position: 1000, addedById: "user-editor" }],
};

describe("RemoveTrack", () => {
  test("throws FORBIDDEN when an EDITOR tries to remove a track (anti-vandalism)", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const removeTrack = new RemoveTrack(repo);

    await expect(
      removeTrack.execute({
        playlistId: 1,
        playlistTrackId: 10,
        requesterId: "user-editor",
        expectedVersion: 5,
      })
    ).rejects.toThrow("You are not allowed to remove tracks from this playlist");
  });

  test("removes track and increments version when requester is OWNER", async () => {
    const repo = createFakeRepo(samplePlaylist);
    const removeTrack = new RemoveTrack(repo);

    const result = await removeTrack.execute({
      playlistId: 1,
      playlistTrackId: 10,
      requesterId: "user-owner",
      expectedVersion: 5,
    });

    expect(result).toEqual({ newVersion: 6 });
    expect(repo.lastRemove).toEqual({
      playlistId: 1,
      playlistTrackId: 10,
      expectedVersion: 5,
    });
  });
});