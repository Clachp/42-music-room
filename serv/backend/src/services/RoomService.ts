import { prisma } from "@lib/prisma";
import { OauthService } from "./OauthService.js";
import { SpotifyService } from "./SpotifyService.js";
import { NotFoundError } from "@lib/errors";

type RoomVotingMode = "EVERYONE" | "INVITED" | "PRESENT";

function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

type CreateRoomInput = {
  isPublic?: boolean;
  votingMode?: RoomVotingMode;
  eventLocation?: string | null;
  eventLatitude?: number | null;
  eventLongitude?: number | null;
  eventStartDate?: Date | string | null;
  eventEndDate?: Date | string | null;
  name: string;
  ownerId: string;
  spotifySession: {
    accessToken: string;
    expiresAt: number;
    refreshToken?: string;
    scope: string;
    tokenType: string;
  };
};

type UpdateRoomSettingsInput = {
  isPublic?: boolean | undefined;
  votingMode?: RoomVotingMode | undefined;
  eventLocation?: string | null | undefined;
  eventLatitude?: number | null | undefined;
  eventLongitude?: number | null | undefined;
  eventStartDate?: Date | string | null | undefined;
  eventEndDate?: Date | string | null | undefined;
};

type AddTrackToQueueInput = {
  roomId: number;
  track: {
    album: string;
    artist: string;
    name: string;
    path: string;
  };
  userId: string;
};

type VoteStatus = "upvote" | "downvote";

type VoteOnQueueItemInput = {
  queueItemId: number;
  userId: string;
  voteStatus: VoteStatus;
};

type RemoveQueueItemInput = {
  queueItemId: number;
  userId: string;
};

type RoomPlaybackInput = {
  roomId: number;
  userId: string;
};

type RoomPlaybackTrack = {
  album: string;
  artist: string;
  name: string;
  path: string;
};

type RoomPlaybackState = {
  currentTrack: RoomPlaybackTrack | null;
  expectedUri: string | null;
  trackStartedAt: number;
  isAdvancing: boolean;
};

type RoomSpotifyPlaybackSnapshot = {
  is_playing?: boolean;
  item?: { uri?: string; duration_ms?: number } | null;
  progress_ms?: number;
};

type RoomQueueSnapshotItem = {
  downvote: number;
  id: number;
  position: number;
  roomId: number;
  track: {
    album: string;
    artist: string;
    id: number;
    name: string;
    path: string;
  };
  trackId: number;
  upvote: number;
  userVote: VoteStatus | null;
};

type RoomLiveState = {
  name: string | null;
  ownerId: string | null;
  isPublic: boolean | null;
  votingMode: RoomVotingMode | null;
  eventLocation: string | null;
  eventLatitude: number | null;
  eventLongitude: number | null;
  eventStartDate: string | null;
  eventEndDate: string | null;
  canVoteBase: boolean;
  voteIneligibleReason: string | null;
  queue: RoomQueueSnapshotItem[];
  roomId: number | null;
  roomPlayback: {
    currentTrack: RoomPlaybackTrack | null;
    hasCustomQueue: boolean;
    upcomingTracks: RoomPlaybackTrack[];
  } | null;
  spotifyPlayback: {
    is_playing?: boolean;
    item: unknown | null;
    progress_ms?: number;
  } | null;
};

type RoomSpotifyCredentials = {
  accessToken: string;
  expiresAt: Date | null;
  refreshToken: string | null;
  scope: string | null;
  tokenType: string;
};

const accessibleRoomWhere = (roomId: number, userId: string) => ({
  id: roomId,
  OR: [
    { isPublic: true },
    { ownerId: userId },
    { invitedUsers: { some: { id: userId } } },
    { delegations: { some: { delegateId: userId, status: "ACCEPTED" } } }
  ]
});

const sortQueueItems = <
  T extends {
    downvote: number;
    id: number;
    position: number;
    upvote: number;
  }
>(
  queueItems: T[]
) =>
  [...queueItems].sort((left, right) => {
    const scoreDifference =
      right.upvote - right.downvote - (left.upvote - left.downvote);

    if (scoreDifference !== 0) {
      return scoreDifference;
    }

    if (left.position !== right.position) {
      return left.position - right.position;
    }

    return left.id - right.id;
  });

export class RoomService {
  private static roomPlaybackStates = new Map<number, RoomPlaybackState>();
  private static roomSubscribers = new Map<
    number,
    Set<{
      send: (payload: string) => void;
      userId: string;
    }>
  >();
  private static broadcastInterval: ReturnType<typeof setInterval> | null = null;
  private static readonly spotifyExpiryBufferMs = 60_000;
  // How long to wait after a track starts before trusting Spotify's playback
  // state as evidence the track ended, so a fresh play() call has time to land.
  private static readonly trackEndGraceMs = 3_000;
  // How close to the end of the track we treat a paused/stalled state as "finished".
  private static readonly trackEndToleranceMs = 1_500;

  // Most recent browser-reported position per user, pushed by the client while
  // it holds a PRESENT-mode room open. Used instead of the (rarely updated)
  // profile location so proximity checks reflect where the user actually is.
  private static liveLocations = new Map<
    string,
    { latitude: number; longitude: number; updatedAt: number }
  >();
  private static readonly liveLocationMaxAgeMs = 3 * 60_000;

  static setLiveLocation(userId: string, latitude: number, longitude: number) {
    this.liveLocations.set(userId, { latitude, longitude, updatedAt: Date.now() });
  }

  private static getFreshLiveLocation(userId: string) {
    const location = this.liveLocations.get(userId);
    if (!location) {
      return null;
    }
    if (Date.now() - location.updatedAt > this.liveLocationMaxAgeMs) {
      this.liveLocations.delete(userId);
      return null;
    }
    return location;
  }

  private static ensureBroadcastInterval() {
    if (this.broadcastInterval) {
      return;
    }

    this.broadcastInterval = setInterval(() => {
      for (const roomId of this.roomSubscribers.keys()) {
        void this.broadcastRoomState(roomId);
      }
    }, 4000);
  }

  // Returns null when the user is allowed to vote / propose songs in the room,
  // otherwise a human-readable reason for the rejection. PRESENT-mode location
  // proximity is evaluated against the user's most recent live position when
  // available (see liveLocations above), falling back to their saved profile
  // location otherwise.
  private static async getVoteIneligibilityReason(
    db: Pick<typeof prisma, "delegation" | "room" | "user">,
    room: {
      id: number;
      ownerId: string;
      votingMode: RoomVotingMode | null;
      eventLatitude: number | null;
      eventLongitude: number | null;
      eventStartDate: Date | string | null;
      eventEndDate: Date | string | null;
    },
    userId: string
  ): Promise<string | null> {
    if (room.ownerId === userId) {
      return null;
    }

    if (room.votingMode === "INVITED") {
      const delegation = await db.delegation.findFirst({
        where: {
          roomId: room.id,
          delegateId: userId,
          status: "ACCEPTED",
          isInvited: true
        }
      });
      const isInvitedUser = await db.room.findFirst({
        where: { id: room.id, invitedUsers: { some: { id: userId } } }
      });
      if (!delegation && !isInvitedUser) {
        return "Only invited users are allowed to vote in this room.";
      }
    } else if (room.votingMode === "PRESENT") {
      const now = new Date();
      const startDate = room.eventStartDate ? new Date(room.eventStartDate) : null;
      const endDate = room.eventEndDate ? new Date(room.eventEndDate) : null;

      if (startDate && now < startDate) {
        return "Voting is not open yet for this event.";
      }
      if (endDate && now > endDate) {
        return "Voting has closed for this event.";
      }
      if (room.eventLatitude != null && room.eventLongitude != null) {
        const liveLocation = this.getFreshLiveLocation(userId);

        let userLatitude = liveLocation?.latitude;
        let userLongitude = liveLocation?.longitude;

        if (userLatitude == null || userLongitude == null) {
          const profileUser = await db.user.findUnique({
            where: { id: userId },
            select: { latitude: true, longitude: true }
          });
          userLatitude = profileUser?.latitude ?? undefined;
          userLongitude = profileUser?.longitude ?? undefined;
        }

        if (userLatitude == null || userLongitude == null) {
          return "Enable location sharing (or set your location in your profile settings) to vote in Present mode.";
        }

        const dist = calculateDistanceKm(userLatitude, userLongitude, room.eventLatitude, room.eventLongitude);
        if (dist > 1.0) {
          return "You must be within 1km of the event location to vote.";
        }
      }
    }

    return null;
  }

  private static withUserVote<
    T extends {
      votes?: Array<{
        voteStatus: VoteStatus;
      }>;
    }
  >(queueItems: T[]) {
    return queueItems.map(({ votes, ...queueItem }) => ({
      ...queueItem,
      userVote: votes?.[0]?.voteStatus ?? null
    }));
  }

  private static getPlaybackState(roomId: number) {
    const existingState = this.roomPlaybackStates.get(roomId);

    if (existingState) {
      return existingState;
    }

    const nextState: RoomPlaybackState = {
      currentTrack: null,
      expectedUri: null,
      trackStartedAt: 0,
      isAdvancing: false
    };

    this.roomPlaybackStates.set(roomId, nextState);
    return nextState;
  }

  private static toPlaybackTrack(track: {
    album: string;
    artist: string;
    name: string;
    path: string;
  }): RoomPlaybackTrack {
    return {
      album: track.album,
      artist: track.artist,
      name: track.name,
      path: track.path
    };
  }

  private static async ensureRoomAccess(roomId: number, userId: string) {
    return prisma.room.findFirst({
      where: accessibleRoomWhere(roomId, userId),
      select: { id: true }
    });
  }

  static async canControlRoomPlayback(roomId: number, userId: string) {
    const room = await prisma.room.findFirst({
      where: {
        id: roomId,
        OR: [
          { ownerId: userId },
          {
            delegations: {
              some: {
                delegateId: userId,
                role: "COHOST",
                status: "ACCEPTED"
              }
            }
          }
        ]
      },
      select: { id: true }
    });

    return Boolean(room);
  }

  private static toRoomSpotifyCredentials(room: {
    spotifyAccessToken: string | null;
    spotifyExpiresAt: Date | null;
    spotifyRefreshToken: string | null;
    spotifyScope: string | null;
    spotifyTokenType: string | null;
  }): RoomSpotifyCredentials | null {
    if (!room.spotifyAccessToken) {
      return null;
    }

    return {
      accessToken: room.spotifyAccessToken,
      expiresAt: room.spotifyExpiresAt,
      refreshToken: room.spotifyRefreshToken,
      scope: room.spotifyScope,
      tokenType: room.spotifyTokenType ?? "Bearer"
    };
  }

  private static hasSpotifyTokenExpired(credentials: RoomSpotifyCredentials) {
    if (!credentials.expiresAt) {
      return false;
    }

    return credentials.expiresAt.getTime() <= Date.now() + this.spotifyExpiryBufferMs;
  }

  static async getRoomSpotifyCredentials(roomId: number, userId: string) {
    const room = await prisma.room.findFirst({
      where: accessibleRoomWhere(roomId, userId),
      select: {
        id: true,
        spotifyAccessToken: true,
        spotifyExpiresAt: true,
        spotifyRefreshToken: true,
        spotifyScope: true,
        spotifyTokenType: true
      }
    });

    if (!room) {
      return null;
    }

    const credentials = this.toRoomSpotifyCredentials(room);

    if (!credentials) {
      throw new Error("Spotify is not configured for this room.");
    }

    if (!this.hasSpotifyTokenExpired(credentials)) {
      return credentials;
    }

    if (!credentials.refreshToken) {
      throw new Error("The Spotify session for this room has expired. Please reconnect it.");
    }

    const refreshedTokens = await OauthService.refreshSpotifyAccessToken(credentials.refreshToken);
    const updatedRoom = await prisma.room.update({
      where: { id: room.id },
      data: {
        spotifyAccessToken: refreshedTokens.access_token,
        spotifyExpiresAt: new Date(Date.now() + refreshedTokens.expires_in * 1000),
        spotifyRefreshToken: refreshedTokens.refresh_token ?? credentials.refreshToken,
        spotifyScope: refreshedTokens.scope,
        spotifyTokenType: refreshedTokens.token_type
      },
      select: {
        spotifyAccessToken: true,
        spotifyExpiresAt: true,
        spotifyRefreshToken: true,
        spotifyScope: true,
        spotifyTokenType: true
      }
    });

    const nextCredentials = this.toRoomSpotifyCredentials(updatedRoom);

    if (!nextCredentials) {
      throw new Error("Spotify is not configured for this room.");
    }

    return nextCredentials;
  }

  private static async normalizeQueuePositions(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    roomId: number
  ) {
    const queueItems = await tx.queueItem.findMany({
      where: { roomId },
      include: {
        track: true
      },
      orderBy: [{ position: "asc" }, { id: "asc" }]
    });

    const orderedQueueItems = sortQueueItems(queueItems);

    for (const [index, item] of orderedQueueItems.entries()) {
      const nextPosition = index + 1;

      if (item.position === nextPosition) {
        continue;
      }

      await tx.queueItem.update({
        where: { id: item.id },
        data: { position: nextPosition }
      });
    }

    return orderedQueueItems.map((item, index) => ({
      ...item,
      position: index + 1
    }));
  }

  private static async consumeNextQueueTrack(roomId: number) {
    return prisma.$transaction(async (tx: any) => {
      const nextQueueItem = await tx.queueItem.findFirst({
        where: { roomId },
        include: {
          track: true
        },
        orderBy: [{ position: "asc" }, { id: "asc" }]
      });

      if (!nextQueueItem) {
        return null;
      }

      await this.removeQueueItemInTransaction(tx, roomId, nextQueueItem.id, nextQueueItem.trackId);
      return this.toPlaybackTrack(nextQueueItem.track);
    });
  }

  private static async removeQueueItemInTransaction(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    roomId: number,
    queueItemId: number,
    trackId: number
  ) {
    await tx.vote.deleteMany({
      where: { queueItemId }
    });

    await tx.queueItem.delete({
      where: { id: queueItemId }
    });

    await tx.track.delete({
      where: { id: trackId }
    });

    await this.normalizeQueuePositions(tx, roomId);
  }

  // Looks up the next queue track without removing it, so callers that must
  // confirm Spotify actually started playback before committing to it (the
  // auto-advance watcher) don't silently drop tracks when that call fails.
  private static peekNextQueueTrack(roomId: number) {
    return prisma.queueItem.findFirst({
      where: { roomId },
      include: { track: true },
      orderBy: [{ position: "asc" }, { id: "asc" }]
    });
  }

  private static async buildRoomPlaybackResponse(roomId: number, userId: string) {
    const queue = await this.getQueue(roomId, userId);

    if (!queue) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);
    const upcomingTracks = queue.map((queueItem) => this.toPlaybackTrack(queueItem.track));

    return {
      currentTrack: playbackState.currentTrack,
      hasCustomQueue: Boolean(playbackState.currentTrack || upcomingTracks.length > 0),
      upcomingTracks
    };
  }

  static createRoom({
    name,
    ownerId,
    isPublic = true,
    votingMode = "EVERYONE",
    eventLocation,
    eventLatitude,
    eventLongitude,
    eventStartDate,
    eventEndDate,
    spotifySession
  }: CreateRoomInput) {
    return prisma.room.create({
      data: {
        name,
        isPublic,
        votingMode,
        eventLocation: eventLocation ?? null,
        eventLatitude: typeof eventLatitude === "number" ? eventLatitude : null,
        eventLongitude: typeof eventLongitude === "number" ? eventLongitude : null,
        eventStartDate: eventStartDate ? new Date(eventStartDate) : null,
        eventEndDate: eventEndDate ? new Date(eventEndDate) : null,
        spotifyAccessToken: spotifySession.accessToken,
        spotifyExpiresAt: new Date(spotifySession.expiresAt),
        spotifyRefreshToken: spotifySession.refreshToken ?? null,
        spotifyScope: spotifySession.scope,
        spotifyTokenType: spotifySession.tokenType,
        owner: {
          connect: { id: ownerId }
        }
      },
      include: {
        owner: true
      }
    });
  }

  static async updateRoomSettings(userId: string, roomId: number, settings: UpdateRoomSettingsInput) {
    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room || room.ownerId !== userId) {
      throw new NotFoundError("Room");
    }

    const data: Record<string, unknown> = {};
    if (typeof settings.isPublic === "boolean") data.isPublic = settings.isPublic;
    if (settings.votingMode) data.votingMode = settings.votingMode;
    if (settings.eventLocation !== undefined) data.eventLocation = settings.eventLocation;
    if (settings.eventLatitude !== undefined) data.eventLatitude = settings.eventLatitude;
    if (settings.eventLongitude !== undefined) data.eventLongitude = settings.eventLongitude;
    if (settings.eventStartDate !== undefined) {
      data.eventStartDate = settings.eventStartDate ? new Date(settings.eventStartDate) : null;
    }
    if (settings.eventEndDate !== undefined) {
      data.eventEndDate = settings.eventEndDate ? new Date(settings.eventEndDate) : null;
    }

    return prisma.room.update({
      where: { id: roomId },
      data
    });
  }

  static async updateRoomVisibility(userId: string, roomId: number, isPublic: boolean) {
    return this.updateRoomSettings(userId, roomId, { isPublic });
  }

  static getRoomsForUser(userId: string) {
    return prisma.room.findMany({
      where: {
        OR: [
          { isPublic: true },
          { ownerId: userId },
          { invitedUsers: { some: { id: userId } } },
          { delegations: { some: { delegateId: userId, status: "ACCEPTED" } } }
        ]
      },
      select: {
        id: true,
        name: true,
        isPublic: true,
        votingMode: true,
        eventLocation: true,
        eventLatitude: true,
        eventLongitude: true,
        eventStartDate: true,
        eventEndDate: true,
        ownerId: true,
        owner: {
          select: { id: true, name: true, email: true }
        }
      }
    });
  }

  static async getRoomDetails(userId: string, roomId?: number) {
    let resolvedRoomId = roomId;

    if (!resolvedRoomId) {
      const ownedRoom = await prisma.room.findUnique({
        where: { ownerId: userId },
        select: { id: true, ownerId: true }
      });

      if (!ownedRoom) {
        return {
          ownerId: null,
          roomId: null,
          name: null,
          isPublic: null,
          votingMode: null,
          eventLocation: null,
          eventLatitude: null,
          eventLongitude: null,
          eventStartDate: null,
          eventEndDate: null,
          queue: []
        };
      }

      resolvedRoomId = ownedRoom.id;
    }

    const room = await prisma.room.findFirst({
      where: accessibleRoomWhere(resolvedRoomId, userId),
      select: {
        id: true,
        name: true,
        ownerId: true,
        isPublic: true,
        votingMode: true,
        eventLocation: true,
        eventLatitude: true,
        eventLongitude: true,
        eventStartDate: true,
        eventEndDate: true
      }
    });

    if (!room) {
      return null;
    }

    return {
      ownerId: room.ownerId,
      roomId: room.id,
      name: room.name,
      isPublic: room.isPublic,
      votingMode: room.votingMode,
      eventLocation: room.eventLocation,
      eventLatitude: room.eventLatitude,
      eventLongitude: room.eventLongitude,
      eventStartDate: room.eventStartDate ? room.eventStartDate.toISOString() : null,
      eventEndDate: room.eventEndDate ? room.eventEndDate.toISOString() : null,
      queue: await this.getQueue(resolvedRoomId, userId)
    };
  }

  static async getQueue(roomId: number, userId: string) {
    const room = await prisma.room.findFirst({
      where: accessibleRoomWhere(roomId, userId),
      select: { id: true }
    });

    if (!room) {
      return null;
    }

    const queueItems = await prisma.queueItem.findMany({
      where: { roomId },
      include: {
        track: true,
        votes: {
          where: { userId },
          select: {
            voteStatus: true
          },
          take: 1
        }
      },
      orderBy: [
        { position: "asc" },
        { id: "asc" }
      ]
    });

    return sortQueueItems(this.withUserVote(queueItems));
  }

  static async addTrackToQueue({ roomId, track, userId }: AddTrackToQueueInput) {
    const [user, room, lastQueueItem] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true }
      }),
      prisma.room.findFirst({
        where: accessibleRoomWhere(roomId, userId),
        select: {
          id: true,
          ownerId: true,
          votingMode: true,
          eventLatitude: true,
          eventLongitude: true,
          eventStartDate: true,
          eventEndDate: true
        }
      }),
      prisma.queueItem.findFirst({
        where: { roomId },
        orderBy: {
          position: "desc"
        },
        select: { position: true }
      })
    ]);

    if (!user) {
      throw new Error("User not found");
    }

    if (!room) {
      throw new Error("Room not found or access denied");
    }

    const ineligibilityReason = await this.getVoteIneligibilityReason(prisma, room, userId);
    if (ineligibilityReason) {
      throw new Error(ineligibilityReason);
    }

    const nextPosition = (lastQueueItem?.position ?? 0) + 1;

    return prisma.$transaction(async (tx) => {
      const createdTrack = await tx.track.create({
        data: {
          album: track.album,
          artist: track.artist,
          name: track.name,
          path: track.path
        }
      });

      return tx.queueItem.create({
        data: {
          downvote: 0,
          position: nextPosition,
          roomId,
          trackId: createdTrack.id,
          upvote: 0
        },
        include: {
          track: true
        }
      });
    });
  }

  static async voteOnQueueItem({ queueItemId, userId, voteStatus }: VoteOnQueueItemInput) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true }
      });
      const queueItem = await tx.queueItem.findUnique({
        where: { id: queueItemId },
        select: {
          id: true,
          roomId: true
        }
      });

      if (!user || !queueItem) {
        return null;
      }

      const room = await tx.room.findFirst({
        where: accessibleRoomWhere(queueItem.roomId, userId),
        select: {
          id: true,
          ownerId: true,
          isPublic: true,
          votingMode: true,
          eventLocation: true,
          eventLatitude: true,
          eventLongitude: true,
          eventStartDate: true,
          eventEndDate: true
        }
      });

      if (!room) {
        return null;
      }

      const ineligibilityReason = await this.getVoteIneligibilityReason(tx, room, userId);
      if (ineligibilityReason) {
        throw new Error(ineligibilityReason);
      }

      const existingVote = await tx.vote.findFirst({
        where: {
          queueItemId,
          roomId: queueItem.roomId,
          userId
        },
        select: {
          id: true,
          voteStatus: true
        }
      });

      if (existingVote?.voteStatus === voteStatus) {
        await tx.vote.delete({
          where: { id: existingVote.id }
        });
        await tx.queueItem.update({
          where: { id: queueItemId },
          data:
            voteStatus === "upvote"
              ? {
                  upvote: {
                    decrement: 1
                  }
                }
              : {
                  downvote: {
                    decrement: 1
                  }
                }
        });
      } else if (existingVote) {
        await tx.vote.update({
          where: { id: existingVote.id },
          data: { voteStatus }
        });
        await tx.queueItem.update({
          where: { id: queueItemId },
          data:
            voteStatus === "upvote"
              ? {
                  upvote: {
                    increment: 1
                  },
                  downvote: {
                    decrement: 1
                  }
                }
              : {
                  upvote: {
                    decrement: 1
                  },
                  downvote: {
                    increment: 1
                  }
                }
        });
      } else {
        await tx.vote.create({
          data: {
            queueItemId,
            roomId: queueItem.roomId,
            userId,
            voteStatus
          }
        });
        await tx.queueItem.update({
          where: { id: queueItemId },
          data:
            voteStatus === "upvote"
              ? {
                  upvote: {
                    increment: 1
                  }
                }
              : {
                  downvote: {
                    increment: 1
                  }
                }
        });
      }

      await this.normalizeQueuePositions(tx, queueItem.roomId);

      const updatedQueueItems = await tx.queueItem.findMany({
        where: { roomId: queueItem.roomId },
        include: {
          track: true,
          votes: {
            where: { userId },
            select: {
              voteStatus: true
            },
            take: 1
          }
        },
        orderBy: [{ position: "asc" }, { id: "asc" }]
      });

      return sortQueueItems(this.withUserVote(updatedQueueItems));
    });
  }

  static async removeQueueItem({ queueItemId, userId }: RemoveQueueItemInput) {
    return prisma.$transaction(async (tx) => {
      const queueItem = await tx.queueItem.findUnique({
        where: { id: queueItemId },
        select: {
          id: true,
          roomId: true,
          trackId: true
        }
      });

      if (!queueItem) {
        return null;
      }

      const room = await tx.room.findFirst({
        where: accessibleRoomWhere(queueItem.roomId, userId),
        select: { id: true }
      });

      if (!room) {
        return null;
      }

      await tx.vote.deleteMany({
        where: { queueItemId }
      });

      await tx.queueItem.delete({
        where: { id: queueItemId }
      });

      await tx.track.delete({
        where: { id: queueItem.trackId }
      });

      return this.normalizeQueuePositions(tx, queueItem.roomId);
    });
  }

  static async getRoomPlayback({ roomId, userId }: RoomPlaybackInput) {
    const room = await this.ensureRoomAccess(roomId, userId);

    if (!room) {
      return null;
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }

  static async getRoomLiveState(roomId: number, userId: string): Promise<RoomLiveState | null> {
    const room = await this.getRoomDetails(userId, roomId);

    if (!room?.roomId) {
      return null;
    }

    await this.checkAndAdvanceIfEnded(roomId);

    let spotifyPlayback: RoomLiveState["spotifyPlayback"] = null;

    try {
      spotifyPlayback = await SpotifyService.getCurrentlyPlaying({
        roomId,
        userId
      }) as RoomLiveState["spotifyPlayback"];
    } catch (error) {
      console.error(error);
    }

    const voteIneligibleReason = await this.getVoteIneligibilityReason(
      prisma,
      {
        id: room.roomId,
        ownerId: room.ownerId ?? "",
        votingMode: room.votingMode,
        eventLatitude: room.eventLatitude,
        eventLongitude: room.eventLongitude,
        eventStartDate: room.eventStartDate,
        eventEndDate: room.eventEndDate
      },
      userId
    );

    return {
      name: room.name,
      ownerId: room.ownerId,
      isPublic: room.isPublic,
      votingMode: room.votingMode,
      eventLocation: room.eventLocation,
      eventLatitude: room.eventLatitude,
      eventLongitude: room.eventLongitude,
      eventStartDate: room.eventStartDate,
      eventEndDate: room.eventEndDate,
      canVoteBase: voteIneligibleReason === null,
      voteIneligibleReason,
      queue: room.queue ?? [],
      roomId: room.roomId,
      roomPlayback: await this.getRoomPlayback({ roomId, userId }),
      spotifyPlayback
    };
  }

  static getQueueItemRoomId(queueItemId: number) {
    return prisma.queueItem.findUnique({
      where: { id: queueItemId },
      select: { roomId: true }
    });
  }

  static subscribeToRoom(roomId: number, userId: string, send: (payload: string) => void) {
    const roomSubscribers = this.roomSubscribers.get(roomId) ?? new Set();
    const subscriber = { send, userId };
    roomSubscribers.add(subscriber);
    this.roomSubscribers.set(roomId, roomSubscribers);
    this.ensureBroadcastInterval();

    return () => {
      const currentSubscribers = this.roomSubscribers.get(roomId);

      if (!currentSubscribers) {
        return;
      }

      currentSubscribers.delete(subscriber);

      if (currentSubscribers.size === 0) {
        this.roomSubscribers.delete(roomId);
      }

      if (this.roomSubscribers.size === 0 && this.broadcastInterval) {
        clearInterval(this.broadcastInterval);
        this.broadcastInterval = null;
      }
    };
  }

  static async broadcastRoomState(roomId: number) {
    const subscribers = this.roomSubscribers.get(roomId);

    if (!subscribers || subscribers.size === 0) {
      return;
    }

    await Promise.all(
      [...subscribers].map(async ({ send, userId }) => {
        const roomState = await this.getRoomLiveState(roomId, userId);

        if (!roomState) {
          return;
        }

        send(JSON.stringify(roomState));
      })
    );
  }

  static async startRoomPlayback({ roomId, userId }: RoomPlaybackInput) {
    if (!(await this.canControlRoomPlayback(roomId, userId))) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);

    if (!playbackState.currentTrack) {
      playbackState.currentTrack = await this.consumeNextQueueTrack(roomId);
      this.markTrackStarted(roomId, playbackState.currentTrack);
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }

  static async playNextRoomTrack({ roomId, userId }: RoomPlaybackInput) {
    if (!(await this.canControlRoomPlayback(roomId, userId))) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);
    const nextTrack = await this.consumeNextQueueTrack(roomId);

    if (nextTrack) {
      playbackState.currentTrack = nextTrack;
      this.markTrackStarted(roomId, nextTrack);
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }

  // Called once the frontend actually issues the Spotify play() call so the
  // auto-advance watcher tracks the URI Spotify is really being told to play,
  // regardless of whether it came from the custom queue or a direct search play.
  static registerActiveTrack(roomId: number, uri: string) {
    const state = this.getPlaybackState(roomId);
    state.expectedUri = uri;
    state.trackStartedAt = Date.now();
  }

  private static markTrackStarted(roomId: number, track: RoomPlaybackTrack | null) {
    const state = this.getPlaybackState(roomId);
    state.expectedUri = track?.path ?? null;
    state.trackStartedAt = Date.now();
  }

  // Polls the room's real Spotify playback state and, once the track we last told
  // Spotify to play has finished, pops the next track off the custom queue and
  // explicitly tells Spotify to play it -- instead of relying on Spotify's own
  // queue continuation (which ignores votes added after playback started) or
  // leaving playback stalled once nothing is queued on the device anymore.
  private static async checkAndAdvanceIfEnded(roomId: number) {
    const state = this.getPlaybackState(roomId);

    if (!state.expectedUri || state.isAdvancing) {
      return;
    }

    if (Date.now() - state.trackStartedAt < this.trackEndGraceMs) {
      return;
    }

    state.isAdvancing = true;

    try {
      const room = await prisma.room.findUnique({
        where: { id: roomId },
        select: { ownerId: true }
      });

      if (!room?.ownerId) {
        return;
      }

      let playback: RoomSpotifyPlaybackSnapshot | null = null;

      try {
        playback = (await SpotifyService.getCurrentlyPlaying({
          roomId,
          userId: room.ownerId
        })) as RoomSpotifyPlaybackSnapshot;
      } catch (error) {
        console.error(error);
        return;
      }

      const item = playback?.item ?? null;
      const isPlaying = Boolean(playback?.is_playing);
      const progressMs = playback?.progress_ms ?? 0;
      const matchesExpected = item?.uri === state.expectedUri;
      const nearEnd =
        matchesExpected &&
        typeof item?.duration_ms === "number" &&
        item.duration_ms > 0 &&
        progressMs >= item.duration_ms - this.trackEndToleranceMs;
      const stoppedAtStart = matchesExpected && !isPlaying && progressMs === 0;
      const trackEnded = !item || (matchesExpected && !isPlaying && (nearEnd || stoppedAtStart));

      if (!trackEnded) {
        return;
      }

      const nextQueueItem = await this.peekNextQueueTrack(roomId);

      if (!nextQueueItem) {
        state.currentTrack = null;
        state.expectedUri = null;
        return;
      }

      const nextTrack = this.toPlaybackTrack(nextQueueItem.track);

      // Only remove the track from the queue once Spotify has actually accepted
      // it, so a failed play() (e.g. no connected device) doesn't silently drain
      // the rest of the queue on the next poll -- it just retries this track.
      await SpotifyService.play({
        roomId,
        userId: room.ownerId,
        positionMs: 0,
        uris: [nextTrack.path]
      });

      await prisma.$transaction((tx: any) =>
        this.removeQueueItemInTransaction(tx, roomId, nextQueueItem.id, nextQueueItem.trackId)
      );

      state.currentTrack = nextTrack;
      state.expectedUri = nextTrack.path;
      state.trackStartedAt = Date.now();
    } catch (error) {
      console.error(error);
    } finally {
      state.isAdvancing = false;
    }
  }
}
