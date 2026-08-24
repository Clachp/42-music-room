import { prisma } from "@lib/prisma";
import { NotFoundError, BadRequestError } from "@lib/errors";
import { SpotifyService } from "@services/SpotifyService";
import type { ProfileResponse } from "@dto/Profile";
import type { UpdateProfileInput } from "@shared/validations/profile.schema";

const PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  location: true,
  latitude: true,
  longitude: true,
  locationVisibility: true,
  musicPreferences: true,
  musicPreferencesVisibility: true,
  roomVisibility: true,
  playlistsVisibility: true,
  friendsVisibility: true,
  ownedRoom: { select: { id: true, name: true } },
  ownedPlaylists: { where: { isPublic: true }, select: { id: true, name: true } },
  receivedFriendRequests: {
    where: { status: "ACCEPTED" as const },
    select: { requester: { select: { id: true, name: true } } },
  },
  sentFriendRequests: {
    where: { status: "ACCEPTED" as const },
    select: { addressee: { select: { id: true, name: true } } },
  },
} as const;

export class ProfileService {
  static async getProfile(targetId: string, viewerId: string): Promise<ProfileResponse> {
    const target = await prisma.user.findUnique({ where: { id: targetId }, select: PROFILE_SELECT });
    if (!target) {
      throw new NotFoundError("User");
    }

    const isSelf = targetId === viewerId;

    let isFriend = false;
    if (!isSelf) {
      const friendship = await prisma.friendship.findFirst({
        where: {
          status: "ACCEPTED",
          OR: [
            { requesterId: viewerId, addresseeId: targetId },
            { requesterId: targetId, addresseeId: viewerId },
          ],
        },
      });
      isFriend = !!friendship;
    }

    const canSee = (visibility: "PUBLIC" | "FRIENDS_ONLY") =>
      isSelf || isFriend || visibility === "PUBLIC";

    const friends = [
      ...target.receivedFriendRequests.map((friendship) => friendship.requester),
      ...target.sentFriendRequests.map((friendship) => friendship.addressee),
    ];

    return {
      id: target.id,
      name: target.name,
      email: target.email,
      isSelf,
      isFriend,
      location: canSee(target.locationVisibility) ? target.location : null,
      latitude: canSee(target.locationVisibility) ? target.latitude : null,
      longitude: canSee(target.locationVisibility) ? target.longitude : null,
      locationVisibility: target.locationVisibility,
      musicPreferences: canSee(target.musicPreferencesVisibility) ? target.musicPreferences : [],
      musicPreferencesVisibility: target.musicPreferencesVisibility,
      room: canSee(target.roomVisibility) ? target.ownedRoom : null,
      roomVisibility: target.roomVisibility,
      playlists: canSee(target.playlistsVisibility) ? target.ownedPlaylists : [],
      playlistsVisibility: target.playlistsVisibility,
      friends: canSee(target.friendsVisibility) ? friends : [],
      friendsVisibility: target.friendsVisibility,
    };
  }

  static async updateProfile(userId: string, data: UpdateProfileInput): Promise<ProfileResponse> {
    if (data.musicPreferences.length > 0) {
      const availableArtists = new Set(await SpotifyService.getTopArtists(userId));
      const invalidPreferences = data.musicPreferences.filter((artist) => !availableArtists.has(artist));

      if (invalidPreferences.length > 0) {
        throw new BadRequestError(`Invalid music preferences: ${invalidPreferences.join(", ")}`);
      }
    }

    await prisma.user.update({ where: { id: userId }, data });
    return this.getProfile(userId, userId);
  }
}
