import { describe, expect, test } from "bun:test";
import {
  PlaylistAccessPolicy,
  type PlaylistAccessContext,
} from "./PlaylistAccessPolicy";

const basePlaylist = {
  ownerId: "user-owner",
  visibility: "PUBLIC" as const,
  editPolicy: "EVERYONE" as const,
  members: [
    { userId: "user-viewer", role: "VIEWER" as const },
    { userId: "user-editor", role: "EDITOR" as const },
  ],
};

describe("PlaylistAccessPolicy", () => {
  describe("canRead", () => {
    test("allows any authenticated user to read a PUBLIC playlist", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PUBLIC" },
        requesterId: "user-stranger",
      };
      expect(PlaylistAccessPolicy.canRead(ctx)).toBe(true);
    });

    test("denies an uninvited user from reading a PRIVATE playlist", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PRIVATE" },
        requesterId: "user-stranger",
      };
      expect(PlaylistAccessPolicy.canRead(ctx)).toBe(false);
    });

    test("allows an invited VIEWER to read a PRIVATE playlist", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PRIVATE" },
        requesterId: "user-viewer",
      };
      expect(PlaylistAccessPolicy.canRead(ctx)).toBe(true);
    });
  });

  describe("canAddTrack", () => {
    test("allows any authenticated user when PUBLIC and EVERYONE", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PUBLIC", editPolicy: "EVERYONE" },
        requesterId: "user-stranger",
      };
      expect(PlaylistAccessPolicy.canAddTrack(ctx)).toBe(true);
    });

    test("denies an uninvited user even if editPolicy is EVERYONE when playlist is PRIVATE", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PRIVATE", editPolicy: "EVERYONE" },
        requesterId: "user-stranger",
      };
      expect(PlaylistAccessPolicy.canAddTrack(ctx)).toBe(false);
    });

    test("denies a VIEWER when editPolicy is INVITED_ONLY", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PRIVATE", editPolicy: "INVITED_ONLY" },
        requesterId: "user-viewer",
      };
      expect(PlaylistAccessPolicy.canAddTrack(ctx)).toBe(false);
    });

    test("allows an invited EDITOR when editPolicy is INVITED_ONLY", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PRIVATE", editPolicy: "INVITED_ONLY" },
        requesterId: "user-editor",
      };
      expect(PlaylistAccessPolicy.canAddTrack(ctx)).toBe(true);
    });

     test("allows a VIEWER when visibility is PRIVATE and editPolicy is EVERYONE", () => {
      const ctx: PlaylistAccessContext = {
        playlist: { ...basePlaylist, visibility: "PRIVATE", editPolicy: "EVERYONE" },
        requesterId: "user-viewer",
      };
      expect(PlaylistAccessPolicy.canAddTrack(ctx)).toBe(true);
    });


  });

  describe("canRemoveOrReorderTrack", () => {
    test("allows only the OWNER to remove or reorder tracks", () => {
      expect(
        PlaylistAccessPolicy.canRemoveOrReorderTrack({
          playlist: basePlaylist,
          requesterId: "user-owner",
        })
      ).toBe(true);
    });

    test("denies an EDITOR from removing or reordering tracks", () => {
      expect(
        PlaylistAccessPolicy.canRemoveOrReorderTrack({
          playlist: basePlaylist,
          requesterId: "user-editor",
        })
      ).toBe(false);
    });
  });
});