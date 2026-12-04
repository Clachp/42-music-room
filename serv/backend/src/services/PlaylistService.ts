import { prisma } from "@lib/prisma";
import { SpotifyService, type SpotifySearchType } from "@services/SpotifyService";
import { BadRequestError, ForbiddenError, NotFoundError } from "@lib/errors";
import { PlaylistAccessPolicy } from "../modules/playlist/domain/PlaylistAccessPolicy";

type PlaylistRole = "VIEWER" | "EDITOR";
type PlaylistSubscriber = { send: (payload: string) => void };

const userSelect = { id: true, name: true, email: true } as const;

const playlistInclude = {
  owner: { select: userSelect },
  members: { include: { user: { select: userSelect } } },
  tracks: {
    include: { track: true },
    orderBy: { position: "asc" as const },
  },
} as const;

export class PlaylistService {
  private static subscribers = new Map<number, Set<PlaylistSubscriber>>();

  static subscribe(playlistId: number, sub: PlaylistSubscriber) {
    if (!this.subscribers.has(playlistId)) {
      this.subscribers.set(playlistId, new Set());
    }
    this.subscribers.get(playlistId)!.add(sub);

    return () => {
      const subs = this.subscribers.get(playlistId);
      if (subs) {
        subs.delete(sub);
        if (subs.size === 0) this.subscribers.delete(playlistId);
      }
    };
  }

  static broadcast(playlistId: number, payload: unknown) {
    const subs = this.subscribers.get(playlistId);
    if (!subs) return;
    const data = JSON.stringify(payload);
    for (const sub of subs) sub.send(data);
  }

  private static async loadPlaylistWithAccess(playlistId: number) {
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      include: playlistInclude,
    });
    if (!playlist) throw new NotFoundError("Playlist");
    return playlist;
  }

  private static async assertCanRead(userId: string, playlistId: number) {
    const playlist = await this.loadPlaylistWithAccess(playlistId);
    const canRead = PlaylistAccessPolicy.canRead({
      playlist,
      requesterId: userId,
    });
    if (!canRead) throw new ForbiddenError("You do not have access to this playlist");
    return playlist;
  }

  private static async assertIsOwner(userId: string, playlistId: number) {
    const playlist = await this.loadPlaylistWithAccess(playlistId);
    const isOwner = PlaylistAccessPolicy.canRemoveOrReorderTrack({
      playlist,
      requesterId: userId,
    });
    if (!isOwner) throw new ForbiddenError("Only the owner can manage this playlist");
    return playlist;
  }

  static async createPlaylist(ownerId: string, name: string, isPublic: boolean) {
    const owner = await prisma.user.findUnique({
      where: { id: ownerId },
      select: { spotifyAccessToken: true },
    });

    if (!owner?.spotifyAccessToken) {
      throw new BadRequestError("Connect your Spotify account before creating a playlist.");
    }

    const spotifyPlaylistId = await SpotifyService.createPlaylistForUser(ownerId, name, isPublic);

    return prisma.playlist.create({
      data: {
        name,
        visibility: isPublic ? "PUBLIC" : "PRIVATE",
        spotifyPlaylistId,
        ownerId,
      },
      include: playlistInclude,
    });
  }

  static async getPlaylists(userId: string, limit = 50) {
    return prisma.playlist.findMany({
      where: {
        OR: [
          { visibility: "PUBLIC" },
          { ownerId: userId },
          { members: { some: { userId } } },
        ],
      },
      include: playlistInclude,
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }

  static async getPlaylist(userId: string, playlistId: number) {
    return this.assertCanRead(userId, playlistId);
  }

  static async updatePlaylist(
    userId: string,
    playlistId: number,
    data: { name?: string; isPublic?: boolean }
  ) {
    await this.assertIsOwner(userId, playlistId);

    const updated = await prisma.playlist.update({
      where: { id: playlistId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.isPublic !== undefined
          ? { visibility: data.isPublic ? "PUBLIC" : "PRIVATE" }
          : {}),
        version: { increment: 1 },
      },
      include: playlistInclude,
    });

    this.broadcast(playlistId, { type: "playlist_updated", version: updated.version });
    return updated;
  }

  static async deletePlaylist(userId: string, playlistId: number) {
    const playlist = await this.assertIsOwner(userId, playlistId);

    try {
      await SpotifyService.unfollowPlaylist(playlist.ownerId, playlist.spotifyPlaylistId);
    } catch (err) {
      console.error(err);
    }

    await prisma.playlist.delete({ where: { id: playlistId } });
    this.broadcast(playlistId, { type: "playlist_deleted" });
    return { ok: true };
  }

  static async joinPlaylist(userId: string, playlistId: number) {
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId } });

    if (!playlist) throw new NotFoundError("Playlist");
    if (playlist.visibility !== "PUBLIC") throw new ForbiddenError("This playlist is not public");
    if (playlist.ownerId === userId) throw new BadRequestError("You already own this playlist");

    const existing = await prisma.playlistMember.findUnique({
      where: { userId_playlistId: { userId, playlistId } },
    });
    if (existing) throw new BadRequestError("You are already a member of this playlist");

    const member = await prisma.playlistMember.create({
      data: { userId, playlistId, role: "VIEWER" },
      include: { user: { select: userSelect } },
    });

    this.broadcast(playlistId, { type: "members_updated" });
    return member;
  }

  static async leavePlaylist(userId: string, playlistId: number) {
    const member = await prisma.playlistMember.findUnique({
      where: { userId_playlistId: { userId, playlistId } },
    });
    if (!member) throw new NotFoundError("Playlist member");

    await prisma.playlistMember.delete({ where: { id: member.id } });
    this.broadcast(playlistId, { type: "members_updated" });
    return { ok: true };
  }

  static async addMember(ownerId: string, playlistId: number, targetUserId: string, role: PlaylistRole) {
    await this.assertIsOwner(ownerId, playlistId);

    if (targetUserId === ownerId) {
      throw new BadRequestError("The owner is already the owner of this playlist");
    }

    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser) throw new NotFoundError("User");

    const existing = await prisma.playlistMember.findUnique({
      where: { userId_playlistId: { userId: targetUserId, playlistId } },
    });
    if (existing) throw new BadRequestError("This user is already a member of this playlist");

    const member = await prisma.playlistMember.create({
      data: { userId: targetUserId, playlistId, role },
      include: { user: { select: userSelect } },
    });

    this.broadcast(playlistId, { type: "members_updated" });
    return member;
  }

  static async removeMember(ownerId: string, playlistId: number, targetUserId: string) {
    await this.assertIsOwner(ownerId, playlistId);

    const member = await prisma.playlistMember.findUnique({
      where: { userId_playlistId: { userId: targetUserId, playlistId } },
    });
    if (!member) throw new NotFoundError("Playlist member");

    await prisma.playlistMember.delete({ where: { id: member.id } });
    this.broadcast(playlistId, { type: "members_updated" });
    return { ok: true };
  }

  static async updateMemberRole(
    ownerId: string,
    playlistId: number,
    targetUserId: string,
    role: PlaylistRole
  ) {
    await this.assertIsOwner(ownerId, playlistId);

    const member = await prisma.playlistMember.findUnique({
      where: { userId_playlistId: { userId: targetUserId, playlistId } },
    });
    if (!member) throw new NotFoundError("Playlist member");

    const updated = await prisma.playlistMember.update({
      where: { id: member.id },
      data: { role },
      include: { user: { select: userSelect } },
    });

    this.broadcast(playlistId, { type: "members_updated" });
    return updated;
  }

  static async getTracks(userId: string, playlistId: number) {
    const playlist = await this.assertCanRead(userId, playlistId);
    return playlist.tracks;
  }

  static async searchTracks(
    userId: string,
    playlistId: number,
    query: string,
    types: SpotifySearchType[] = ["track"],
    limit: number = 10
  ) {
    const playlist = await this.loadPlaylistWithAccess(playlistId);
    const canAdd = PlaylistAccessPolicy.canAddTrack({
      playlist,
      requesterId: userId,
    });
    if (!canAdd) throw new ForbiddenError("You cannot search tracks for this playlist");

    return SpotifyService.searchForUser(playlist.ownerId, query, types, limit);
  }

  static async getAlbumTracks(userId: string, playlistId: number, albumId: string) {
    const playlist = await this.loadPlaylistWithAccess(playlistId);
    const canAdd = PlaylistAccessPolicy.canAddTrack({
      playlist,
      requesterId: userId,
    });
    if (!canAdd) throw new ForbiddenError("You cannot browse album tracks for this playlist");

    return SpotifyService.getAlbumTracksForUser(playlist.ownerId, albumId);
  }
}